// The lane inside OpenFour's Core as it runs on BNB Smart Chain today, with every wallet of December's list. All of it
// happens on a copy of mainnet on this machine: see scripts/copy.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { parseEther, type Address, type Hex } from 'viem';
import { refusal } from '../src/core/openfour.ts';
import { commitmentOf, listTree, usePass } from '../src/core/pass.ts';
import { abi, addLane, as, copy, me, nobody, openfour, wait } from '../scripts/copy.ts';
import { createLaunch } from '../scripts/lane.ts';

const files = { wasm: resolve('public/zk/semaphore-16.wasm'), zkey: resolve('public/zk/semaphore-16.zkey') };
const { season, all, pass } = JSON.parse(readFileSync('public/lists/index.json', 'utf8'));
const wallets: Address[] = JSON.parse(readFileSync(`public/lists/${all.steady[0]}.json`, 'utf8')).wallets;
const list = listTree(wallets).root;
const secret = (i: number) => `mainnet copy, pass ${i}`;
const LIMIT = parseEther('4000000');

let lane: Awaited<ReturnType<typeof addLane>>;
let commitments: readonly bigint[];
before(async () => void (lane = await addLane()));
after(() => (globalThis as { curve_bn128?: { terminate(): void } }).curve_bn128?.terminate());

test(`every wallet on the list of ${season.name} can take a pass, and nobody else can`, async () => {
  assert.equal(list, pass.list);
  const take = (who: Address, i: number, path: Hex[]) => copy.simulateContract({ address: lane.passes, abi, functionName: 'take', args: [BigInt(list), commitmentOf(secret(i)), path], account: who });
  for (const [i, wallet] of wallets.entries()) {
    const { request } = await take(await as(wallet), i, listTree(wallets, wallet).path!);
    await copy.waitForTransactionReceipt({ hash: await copy.writeContract(request) });
  }
  commitments = await copy.readContract({ address: lane.passes, abi, functionName: 'passesOf', args: [BigInt(list)] });
  assert.equal(commitments.length, wallets.length);
  await assert.rejects(take(await nobody('a stranger'), 999, listTree(wallets, wallets[0]).path!), /NotOnList/);
  await assert.rejects(take(wallets[0], 999, listTree(wallets, wallets[0]).path!), /AlreadyTaken/);
  console.log(`  ${wallets.length} wallets took a pass`);
});

test('OpenFour’s mainnet Core sells to each pass once, and to nobody else', async () => {
  await wait(3601);
  const token = await createLaunch(me, openfour, lane, { list, laneSeconds: 600, maxPerPass: LIMIT, minCrowd: 100, name: 'Lane on mainnet', symbol: 'LANE' });
  const trade = (await copy.readContract({ address: openfour.core, abi, functionName: 'tokens', args: [token] }))[12];
  const buy = async (trader: Address, amount: bigint, proof: Hex) => {
    const value = parseEther('1');
    const { request } = await copy.simulateContract({ address: openfour.core, abi, functionName: 'buy', args: [token, amount, value, 0n, proof], value, account: trader });
    return copy.waitForTransactionReceipt({ hash: await copy.writeContract(request) });
  };
  const refused = async (why: string, trader: Address, amount: bigint, proof: Hex = '0x') => {
    await assert.rejects(buy(trader, amount, proof), /CoreErrTrade(Rejected|Max)|reverted/);
    assert.equal((await refusal(copy as never, trade, token, trader, amount, proof))?.errorName, why);
  };
  let gas = 0n;
  const step = Math.floor(wallets.length / 10); // ten passes from all over the list
  for (let i = 0; i < 10; i++) {
    const fresh = await nobody(`regular ${i}`), bot = await nobody(`bot ${i}`);
    const proof = await usePass(secret(i * step), commitments, token, fresh, files);
    await refused('LaneNeedsPass', bot, LIMIT);
    await refused('BadProof', bot, LIMIT, proof);
    await refused('TooMuch', fresh, LIMIT + 1n, proof);
    gas = (await buy(fresh, LIMIT, proof)).gasUsed;
    await refused('PassAlreadyUsed', bot, LIMIT, await usePass(secret(i * step), commitments, token, bot, files));
  }
  await wait(601);
  const open = await buy(await nobody('anyone'), LIMIT, '0x');
  console.log(`  10 passes bought, 40 other tries were refused, then the launch opened to everyone`);
  console.log(`  gas of a buy with a pass: ${gas}, and after the lane: ${open.gasUsed}`);
});
