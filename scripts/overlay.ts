// Makes the practice launch of /launch for a chain where our modules are not registered: OpenFour's mainnet. It builds
// the launch on a local copy of BNB Smart Chain, looks up which code and storage a buy reads, and writes down what is
// different from the real chain. Nodes let a read-only call carry such differences along (geth calls it a state
// override), so anyone can then ask OpenFour's live Core what it would answer. Nothing is ever sent to the real chain.
//
//   1. a copy, as in "Test it on OpenFour" in the README    2. npm run overlay
import { writeFileSync } from 'node:fs';
import { createPublicClient, encodeFunctionData, http, parseEther, type Address, type Hex } from 'viem';
import { bsc } from 'viem/chains';
import { coreAbi, toolsAbi } from '../src/core/openfour.ts';
import { commitmentOf, listTree, passText, usePass } from '../src/core/pass.ts';
import { passHolder, PASSES } from '../src/core/practice.ts';
import { abi, addLane, as, copy, me, nobody, openfour, wait } from './copy.ts';
import { createLaunch } from './lane.ts';

const OUT = process.env.LANE_JSON ?? 'src/web/lane.json';
const MAX = 5_000_000n * 10n ** 18n;
const SOME = 1_000_000n * 10n ** 18n;
const files = { wasm: 'public/zk/semaphore-16.wasm', zkey: 'public/zk/semaphore-16.zkey' };
const real = createPublicClient({ chain: bsc, transport: http('https://bsc.rpc.sentio.xyz', { retryCount: 5 }) }); // keeps old blocks
/** Without viem, because the record of one buy is bigger than viem lets an answer be. */
const raw = async (method: string, ...params: unknown[]): Promise<any> => {
  const answer = await fetch(copy.transport.url!, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const { result, error } = await answer.json();
  if (error) throw new Error(error.message);
  return result;
};
const { forkBlockNumber } = (await raw('hardhat_metadata')).forkedNetwork;

const lane = await addLane(150 * 86_400);
const holders = Array.from({ length: PASSES }, (_, i) => passHolder(i));
const addresses = holders.map((h) => h.address);
const list = listTree(addresses).root;
const secrets = await Promise.all(holders.map((h) => h.signMessage({ message: passText(list) })));
for (const [i, who] of addresses.entries()) {
  const args = [BigInt(list), commitmentOf(secrets[i]), listTree(addresses, who).path!] as const;
  await copy.waitForTransactionReceipt({ hash: await copy.writeContract({ address: lane.passes, abi, functionName: 'take', args, account: await as(who) }) });
}
const token = await createLaunch(me, openfour, lane, { list, laneSeconds: 150 * 86_400, maxPerPass: MAX, minCrowd: 10, name: 'Receipts practice launch', symbol: 'PRACTICE' });
const t = await copy.readContract({ address: openfour.core, abi: coreAbi, functionName: 'tokens', args: [token] });
const [trade, data] = [t[12], t[15]];
await wait(3601);
const crowd = await copy.readContract({ address: lane.passes, abi, functionName: 'passesOf', args: [BigInt(list)] });
const show = (pass: number, who: Address) => usePass(secrets[pass], crowd, token, who, files);
const first = await nobody('the regular who already bought'), next = await nobody('the next regular');
const value = parseEther('1');
const buy = async (pass: number, who: Address) => [token, SOME, value, 0n, await show(pass, who)] as const;
await copy.waitForTransactionReceipt({ hash: await copy.writeContract({ address: openfour.core, abi: coreAbi, functionName: 'buy', args: await buy(0, first), value, account: first }) });
console.log('practice launch', token, 'on a copy of block', forkBlockNumber);

// Every contract and every storage slot that is read when somebody buys, or when the page asks how many have.
const code = new Set<Address>(), slots = new Map<Address, Set<Hex>>();
const address = (word: string) => `0x${word.replace(/^0x/, '').padStart(64, '0').slice(24)}` as Address;
async function look(to: Address, input: Hex, from: Address = next, pay = 0n) {
  const call = { from, to, data: input, value: `0x${pay.toString(16)}`, gas: '0xf42400' };
  const { structLogs: logs, failed } = await raw('debug_traceCall', call, 'latest', { disableMemory: true, disableStorage: true });
  if (failed) throw new Error(`the call to ${to} failed on the copy`);
  const owner: Address[] = [to.toLowerCase() as Address]; // whose storage is in use, for each level of calls
  code.add(owner[0]);
  for (const [i, { op, depth, stack }] of logs.entries()) {
    owner.length = depth - logs[0].depth + 1;
    const here = owner.at(-1)!, top = stack.at(-1);
    if (op === 'SLOAD') slots.set(here, (slots.get(here) ?? new Set()).add(`0x${top.replace(/^0x/, '').padStart(64, '0')}`));
    if (/^EXTCODE/.test(op)) code.add(address(top));
    if (/CALL(CODE)?$/.test(op)) {
      const target = address(stack.at(-2));
      code.add(target);
      if (logs[i + 1]?.depth > depth) owner.push(/^(DELEGATECALL|CALLCODE)$/.test(op) ? here : target);
    }
  }
}
const [toCore, toTools] = [encodeFunctionData({ abi: coreAbi, functionName: 'buy', args: await buy(1, next) }), encodeFunctionData({ abi: toolsAbi, functionName: 'estimateBuy', args: [token, next, SOME, 0n, await show(1, next)] })];
await look(openfour.core, toCore, next, value);
await look(openfour.tools, toTools);
for (const functionName of ['passesOf', 'crowdOf'] as const) await look(lane.passes, encodeFunctionData({ abi, functionName, args: [BigInt(list)] }));
await look(data, encodeFunctionData({ abi, functionName: 'passBuys' }));
await look(data, encodeFunctionData({ abi, functionName: 'used', args: [BigInt(`0x${(await show(0, next)).slice(66, 130)}`)] })); // the pass that has bought

const blockNumber = BigInt(forkBlockNumber);
const state: Record<Address, { code?: Hex; stateDiff?: Record<Hex, Hex> }> = {};
await Promise.all([...code].map(async (at) => {
  const [mine, theirs] = await Promise.all([copy.getCode({ address: at }), real.getCode({ address: at, blockNumber })]);
  if (mine !== theirs) (state[at] ??= {}).code = mine;
}));
for (const [at, all] of slots)
  await Promise.all([...all].map(async (slot) => {
    const [mine, theirs] = await Promise.all([copy.getStorageAt({ address: at, slot }), real.getStorageAt({ address: at, slot, blockNumber })]);
    if (BigInt(mine ?? 0) !== BigInt(theirs ?? 0)) ((state[at] ??= {}).stateDiff ??= {})[slot] = mine!;
  }));
const opensAt = Number(await copy.readContract({ address: trade, abi, functionName: 'opensAt' }));
writeFileSync(OUT, JSON.stringify({ rpc: 'https://bsc-rpc.publicnode.com', explorer: 'https://bscscan.com', ...openfour, passes: lane.passes, trade, data, token, list, opensAt, maxPerPass: String(MAX), usedPass: 0, txs: {}, state }) + '\n');
for (const [at, s] of Object.entries(state)) console.log(at, s.code ? `code, ${s.code.length / 2 - 1} bytes` : 'OpenFour’s own code', `and ${Object.keys(s.stateDiff ?? {}).length} of ${slots.get(at as Address)?.size ?? 0} slots`);
const { timestamp } = await copy.getBlock();
console.log(`Wrote ${OUT}. The passes have rested by ${new Date(Number(timestamp) * 1000).toISOString()}. After that: npm run attack`);
process.exit(0);
