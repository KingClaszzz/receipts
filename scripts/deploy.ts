// Puts the practice launch on BSC testnet: Passes, the lane modules on your own OpenFour fork, 25 practice wallets that
// each take a pass, and one launch whose lane stays open for months so that anyone can try it. It spends testnet BNB.
//
//   OPENFOUR_JSON=<fork-deployment.json from OpenFour's developer/fork-deploy> TESTNET_KEY=0x… npm run deploy
//
// A pass rests for an hour before it works. Run the same command again after that: it makes the one real buy the page
// needs to show a used pass, and sends three buys that the lane refuses, so that both can be looked up on the chain.
// Everything it did is in src/web/lane.json, which the site reads. If it stops half-way, run it again: it goes on there.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createWalletClient, http, parseAbi, parseEther, publicActions, toHex, type Address, type Hex } from 'viem';
import { generatePrivateKey, nonceManager, privateKeyToAccount, privateKeyToAddress } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { coreAbi, refusal, toolsAbi, type Practice } from '../src/core/openfour.ts';
import { commitmentOf, listTree, passesAbi, passText, usePass } from '../src/core/pass.ts';
import { passHolder, PASSES } from '../src/core/practice.ts';
import { createLaunch, deployPasses, done, register, type Client, type Lane, type OpenFour } from './lane.ts';

const RPC = process.env.RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com';
const OUT = process.env.LANE_JSON ?? 'src/web/lane.json';
const MAX = 5_000_000n * 10n ** 18n; // half a percent of the supply for one pass
const DAYS = 150;

if (!process.env.OPENFOUR_JSON || !process.env.TESTNET_KEY) throw new Error('Set OPENFOUR_JSON and TESTNET_KEY. See the top of this file.');
const connect = (key: Hex) => createWalletClient({ account: privateKeyToAccount(key, { nonceManager }), chain: bscTestnet, transport: http(RPC) }).extend(publicActions) as Client;
const me = connect(process.env.TESTNET_KEY as Hex);
if ((await me.getChainId()) !== bscTestnet.id) throw new Error('This only runs on BSC testnet.');
const openfour: OpenFour = JSON.parse(readFileSync(process.env.OPENFOUR_JSON, 'utf8')).addresses;

type Saved = Partial<Practice> & { lane?: Partial<Lane> };
const found: Saved = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) ?? {}) : {};
const saved: Saved = found.state ? {} : found; // the launch of scripts/overlay.ts is on no chain
const save = (more: Saved) => writeFileSync(OUT, JSON.stringify(Object.assign(saved, more), null, 2) + '\n');
const holders = Array.from({ length: PASSES }, (_, i) => passHolder(i));
const list = listTree(holders.map((h) => h.address)).root;

if (!saved.lane) {
  const lane = await deployPasses(me);
  save({ rpc: RPC, explorer: 'https://testnet.bscscan.com', core: openfour.core, tools: openfour.tools, passes: lane.passes, list, maxPerPass: String(MAX), txs: {}, lane });
  console.log('Passes deployed', lane.passes);
}
if (!saved.lane!.presetId) {
  save({ lane: { ...saved.lane, ...(await register(me, openfour)) } });
  console.log('modules and preset registered', saved.lane);
}

// Each practice wallet takes its own pass, so each needs a little gas.
const passes = { address: saved.passes!, abi: passesAbi } as const;
for (const [i, holder] of holders.entries()) {
  if (await me.readContract({ ...passes, functionName: 'taken', args: [BigInt(list), holder.address] })) continue;
  const { path } = listTree(holders.map((h) => h.address), holder.address);
  const args = [BigInt(list), commitmentOf(await holder.signMessage({ message: passText(list) })), path!] as const;
  const wallet = createWalletClient({ account: holder, chain: bscTestnet, transport: http(RPC) }).extend(publicActions) as Client;
  const gas = ((await me.estimateContractGas({ ...passes, functionName: 'take', args, account: holder.address })) * 12n) / 10n;
  const gasPrice = await me.getGasPrice();
  await done(me, await me.sendTransaction({ to: holder.address, value: gas * gasPrice }));
  const hash = await wallet.writeContract({ ...passes, functionName: 'take', args, gas, gasPrice });
  save({ txs: { ...saved.txs, passes: [...(saved.txs?.passes ?? []), hash] } });
  await done(me, hash);
  console.log(`pass ${i + 1} of ${PASSES} taken`);
}

if (!saved.token) {
  const token = await createLaunch(me, openfour, saved.lane as Lane, { list, laneSeconds: DAYS * 86_400, maxPerPass: MAX, minCrowd: 10, name: 'Receipts practice launch', symbol: 'PRACTICE' });
  const t = await me.readContract({ address: openfour.core, abi: coreAbi, functionName: 'tokens', args: [token] });
  const opensAt = Number(await me.readContract({ address: t[12], abi: parseAbi(['function opensAt() view returns (uint256)']), functionName: 'opensAt' }));
  save({ token, trade: t[12], data: t[15], opensAt });
  console.log('practice launch', token);
}

const amount = 1_000_000n * 10n ** 18n;
/** A proof that `who` holds one of the practice passes. */
const show = async (pass: number, who: Address) =>
  usePass(await holders[pass].signMessage({ message: passText(list) }), await me.readContract({ ...passes, functionName: 'passesOf', args: [BigInt(list)] }), saved.token!, who, { wasm: 'public/zk/semaphore-16.wasm', zkey: 'public/zk/semaphore-16.zkey' });

if (saved.usedPass === undefined) {
  // One real buy with pass 0, from a wallet nobody has seen before.
  const buyer = connect(generatePrivateKey());
  const proof = await show(0, buyer.account.address);
  const why = await refusal(me, saved.trade!, saved.token!, buyer.account.address, amount, proof);
  if (why?.errorName === 'StillResting') {
    console.log(`Passes are resting until ${new Date(Number((why.args as readonly [bigint])[0]) * 1000).toISOString()}. Run this again after that.`);
    process.exit(0);
  }
  if (why) throw new Error(`The lane refused the pass: ${why.errorName}`);
  const { result } = await me.simulateContract({ address: openfour.tools, abi: toolsAbi, functionName: 'estimateBuy', args: [saved.token!, buyer.account.address, amount, 0n, proof] });
  await done(me, await me.sendTransaction({ to: buyer.account.address, value: result.userPays * 2n + parseEther('0.002') }));
  const hash = await buyer.writeContract({ address: openfour.core, abi: coreAbi, functionName: 'buy', args: [saved.token!, amount, result.userPays * 2n, 0n, proof], value: result.userPays * 2n });
  save({ usedPass: 0, txs: { ...saved.txs, buy: hash } });
  await done(me, hash);
  console.log('bought with a pass', hash);
}

if (!saved.txs?.refused) {
  // No pass, a proof made for somebody else, and the pass that has already bought. The gas is set by hand, because a
  // node will not estimate a transaction that fails.
  const refused: Record<string, Hex> = {};
  for (const proof of ['0x', await show(1, privateKeyToAddress(generatePrivateKey())), await show(0, me.account.address)] as Hex[]) {
    const why = await refusal(me, saved.trade!, saved.token!, me.account.address, amount, proof);
    if (!why) throw new Error('The lane would let in a buy that it has to refuse.');
    const value = parseEther('0.001');
    const hash = await me.writeContract({ address: openfour.core, abi: coreAbi, functionName: 'buy', args: [saved.token!, amount, value, 0n, proof], value, gas: 1_500_000n });
    if ((await me.waitForTransactionReceipt({ hash })).status !== 'reverted') throw new Error(`${hash} should have failed`);
    refused[why.errorName] = hash;
    console.log('refused on chain', why.errorName, hash);
  }
  save({ txs: { ...saved.txs, refused } });
}
console.log(`Ready. ${OUT} has the addresses.`, toHex(BigInt(list)).slice(0, 10));
process.exit(0);
