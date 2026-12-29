// The lane on the real OpenFour. This needs a local fork of BSC testnet on which OpenFour's own fork script has run:
// see "Test it on OpenFour" in the README. OpenFour's Core, Registry, FeeRouter and modules are the deployed ones.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { createTestClient, createWalletClient, erc20Abi, getAddress, http, keccak256, parseEther, parseEventLogs, publicActions, toHex, walletActions, type Address, type Hex } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { commitmentOf, listTree, passesAbi, usePass } from '../src/core/pass.ts';
import { coreAbi, laneAbi, refusal, toolsAbi, type LaunchOptions } from '../src/core/openfour.ts';
import { createLaunch, deployPasses, register, type Client, type Lane, type OpenFour } from '../scripts/lane.ts';

const transport = http(process.env.FORK_URL ?? 'http://127.0.0.1:8546', { timeout: 60_000 });
const openfour: OpenFour = JSON.parse(readFileSync(process.env.FORK_JSON!, 'utf8')).addresses;
const files = { wasm: resolve('public/zk/semaphore-16.wasm'), zkey: resolve('public/zk/semaphore-16.zkey') };
const abi = [...coreAbi, ...toolsAbi, ...laneAbi, ...passesAbi] as const;

const fork = createTestClient({ mode: 'hardhat', chain: bscTestnet, transport, cacheTime: 0, pollingInterval: 50 }).extend(publicActions).extend(walletActions);
// Hardhat's public test account 0 owns this fork of OpenFour, because the fork script was run with it.
const owner = createWalletClient({ account: mnemonicToAccount('test test test test test test test test test test test junk'), chain: bscTestnet, transport, cacheTime: 0, pollingInterval: 50 }).extend(publicActions) as unknown as Client;

const person = (i: number) => getAddress(`0x${keccak256(toHex(`lane person ${i}`)).slice(26)}`);
const secret = (i: number) => `lane secret ${i}`;
const members = Array.from({ length: 14 }, (_, i) => person(i));
const list = listTree(members).root;
const LIMIT = parseEther('4000000'); // half a percent of the sale
const options: LaunchOptions = { list, laneSeconds: 600, maxPerPass: LIMIT, minCrowd: 12, name: 'Lane test', symbol: 'LANE' };

let lane: Omit<Lane, 'verifier' | 'poseidon'>;
let commitments: readonly bigint[];
const fund = async (address: Address) => (await fork.impersonateAccount({ address }), await fork.setBalance({ address, value: parseEther('100') }), address);
/** Core has to refuse the buy, and the module has to give the right reason. */
const refused = async (why: string, token: Address, trader: Address, amount: bigint, proof: Hex = '0x', note?: string) => {
  await assert.rejects(buy(token, trader, amount, proof), /CoreErrTrade(Rejected|Max)|reverted/, note);
  const { trade } = await modules(token);
  assert.equal((await refusal(fork as never, trade, token, trader, amount, proof))?.errorName, why, note);
};
const quote = async (token: Address, trader: Address, amount: bigint, proof: Hex = '0x') => (await fork.simulateContract({ address: openfour.tools, abi, functionName: 'estimateBuy', args: [token, trader, amount, 0n, proof] })).result;
const buy = async (token: Address, trader: Address, amount: bigint, proof: Hex = '0x', value = parseEther('1')) => {
  const { request } = await fork.simulateContract({ address: openfour.core, abi, functionName: 'buy', args: [token, amount, value, 0n, proof], value, account: trader });
  return fork.waitForTransactionReceipt({ hash: await fork.writeContract(request) });
};
const modules = async (token: Address) => {
  const t = await fork.readContract({ address: openfour.core, abi, functionName: 'tokens', args: [token] });
  return { trade: t[12], data: t[15] };
};
const pass = (who: number, token: Address, buyer: Address) => usePass(secret(who), commitments, token, buyer, files);
const later = async (seconds: number) => (await fork.increaseTime({ seconds }), await fork.mine({ blocks: 1 }));

before(async () => {
  const { passes } = await deployPasses(owner);
  lane = { passes, ...(await register(owner, openfour, passes)) };
  for (const [i, wallet] of members.entries()) {
    const account = await fund(wallet);
    await fork.waitForTransactionReceipt({ hash: await fork.writeContract({ address: passes, abi, functionName: 'take', args: [BigInt(list), commitmentOf(secret(i)), listTree(members, wallet).path!], account }) });
  }
  commitments = await fork.readContract({ address: passes, abi, functionName: 'passesOf', args: [BigInt(list)] });
  await later(3601);
});
after(() => (globalThis as { curve_bn128?: { terminate(): void } }).curve_bn128?.terminate());

test('in the lane OpenFour sells to a pass, once, and to nobody else', async () => {
  const token = await createLaunch(owner, openfour, lane, options);
  const [fresh, sniper] = [await fund(person(100)), await fund(person(101))];

  await refused('LaneNeedsPass', token, sniper, LIMIT);
  await refused('LaneNeedsPass', token, sniper, LIMIT, '0x1234');
  await refused('LaneNeedsPass', token, owner.account.address, LIMIT, '0x', 'the creator waits like everyone else');

  const proof = await pass(3, token, fresh);
  const { userPays, tokenAmount } = await quote(token, fresh, LIMIT, proof);
  assert.equal(tokenAmount, LIMIT);
  assert.ok(userPays > 0n);
  await refused('BadProof', token, sniper, LIMIT, proof, 'a copied proof');
  await refused('TooMuch', token, fresh, LIMIT + 1n, proof, 'more than one pass may buy');

  const receipt = await buy(token, fresh, LIMIT, proof);
  assert.equal(await fork.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [fresh] }), LIMIT);
  const [event] = parseEventLogs({ abi, eventName: 'PassUsed', logs: receipt.logs });
  assert.equal(event.args.amount, LIMIT);
  console.log(`  gas of a buy with a pass: ${receipt.gasUsed}`);

  await refused('PassAlreadyUsed', token, fresh, LIMIT, proof);
  const second = await fund(person(102));
  await refused('PassAlreadyUsed', token, second, LIMIT, await pass(3, token, second), 'the same pass from another wallet');
  await buy(token, second, LIMIT, await pass(4, token, second));
  const { data } = await modules(token);
  assert.equal(await fork.readContract({ address: data, abi, functionName: 'passBuys' }), 2n);
  assert.equal(await fork.readContract({ address: data, abi, functionName: 'passTokens' }), 2n * LIMIT);
});

test('nothing on chain names the wallet that holds the pass', async () => {
  const token = await createLaunch(owner, openfour, lane, options);
  const fresh = await fund(person(110));
  const hash = (await buy(token, fresh, LIMIT, await pass(5, token, fresh))).transactionHash;
  const [tx, receipt] = [await fork.getTransaction({ hash }), await fork.getTransactionReceipt({ hash })];
  const seen = (tx.input + receipt.logs.map((l) => l.data + l.topics.join('')).join('')).toLowerCase();
  for (const [i, wallet] of members.entries()) {
    assert.ok(!seen.includes(wallet.slice(2).toLowerCase()), `wallet ${i}`);
    assert.ok(!seen.includes(commitmentOf(secret(i)).toString(16)), `commitment ${i}`);
  }
});

test('when the lane ends the launch is an ordinary one', async () => {
  const token = await createLaunch(owner, openfour, lane, options);
  const [fresh, anyone] = [await fund(person(120)), await fund(person(121))];
  const proof = await pass(6, token, fresh);
  await buy(token, fresh, LIMIT, proof);
  // Selling works during the lane.
  await fork.waitForTransactionReceipt({ hash: await fork.writeContract({ address: token, abi: erc20Abi, functionName: 'approve', args: [openfour.core, LIMIT], account: fresh }) });
  await fork.waitForTransactionReceipt({ hash: await fork.writeContract({ address: openfour.core, abi, functionName: 'sell', args: [token, LIMIT / 2n, 0n, 0n, '0x'], account: fresh }) });
  await later(601);
  await buy(token, anyone, LIMIT * 5n);
  // A leftover proof does no harm, and uses nothing up.
  await buy(token, anyone, LIMIT, await pass(7, token, anyone));
  const { data } = await modules(token);
  assert.equal(await fork.readContract({ address: data, abi, functionName: 'passBuys' }), 1n);
});

test('a launch cannot be created with a lane that protects nobody', async () => {
  const create = (o: Partial<LaunchOptions>) => createLaunch(owner, openfour, lane, { ...options, ...o });
  await assert.rejects(create({ minCrowd: 9 }), /crowd too small/);
  await assert.rejects(create({ maxPerPass: parseEther('80000000') }), /too much for one pass/, 'twelve passes could buy more than the sale');
  await assert.rejects(create({ laneSeconds: 3601 }), /too long/);
  const { passes } = await deployPasses(owner);
  await assert.rejects(createLaunch(owner, openfour, { ...lane, passes }, options), /unknown passes contract/, 'passes from a contract of the creator’s own');
  await assert.rejects(create({ firstBuy: parseEther('0.01') }), /CoreErrTradeRejected|LaneNeedsPass/, 'no head start for the creator');
});

test('a lane that wants a bigger crowd than there is stays shut', async () => {
  const token = await createLaunch(owner, openfour, lane, { ...options, minCrowd: 15 });
  const fresh = await fund(person(130));
  await refused('CrowdTooSmall', token, fresh, LIMIT, await pass(8, token, fresh));
});

test('a buy with a budget goes through the same door', async () => {
  const token = await createLaunch(owner, openfour, lane, options);
  const [fresh, sniper] = [await fund(person(140)), await fund(person(141))];
  const spend = async (trader: Address, budget: bigint, proof: Hex) => {
    const { request } = await fork.simulateContract({ address: openfour.core, abi, functionName: 'buyByBudget', args: [token, budget, 0n, 0n, proof], value: budget, account: trader });
    await fork.waitForTransactionReceipt({ hash: await fork.writeContract(request) });
    return fork.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [trader] });
  };
  const proof = await pass(9, token, fresh);
  await assert.rejects(spend(sniper, parseEther('0.01'), '0x'), /CoreErr|reverted/);
  await assert.rejects(spend(sniper, parseEther('0.01'), proof), /CoreErr|reverted/, 'a copied proof');
  const got = await spend(fresh, parseEther('1'), proof); // enough for much more than the limit
  assert.ok(got > 0n && got <= LIMIT, `bought ${got}`);
  await assert.rejects(spend(fresh, parseEther('0.01'), proof), /CoreErr|reverted/, 'the pass is used up');
});
