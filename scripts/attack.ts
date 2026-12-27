// Tries to get past the lane of the practice launch in every way we could think of. Each try is the exact buy a bot
// would send to OpenFour's Core, run as a read-only call, so nothing is bought and no funds are needed.
import { readFileSync } from 'node:fs';
import { encodeAbiParameters, decodeAbiParameters, parseEther, toHex, type Address, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';
import { coreAbi, practiceClient, refusal, type Practice } from '../src/core/openfour.ts';
import { commitmentOf, passesAbi, passText, usePass } from '../src/core/pass.ts';
import { passHolder, PASSES } from '../src/core/practice.ts';

const lane: Practice = JSON.parse(readFileSync(process.env.LANE_JSON ?? 'src/web/lane.json', 'utf8'));
const chain = practiceClient(lane);
const files = { wasm: 'public/zk/semaphore-16.wasm', zkey: 'public/zk/semaphore-16.zkey' };
const SOME = 1_000_000n * 10n ** 18n;
const members = await chain.readContract({ address: lane.passes, abi: passesAbi, functionName: 'passesOf', args: [BigInt(lane.list)] });
const stranger = () => privateKeyToAddress(generatePrivateKey());
const secret = (pass: number) => passHolder(pass).signMessage({ message: passText(lane.list) });
const bytes = (n: number) => toHex(crypto.getRandomValues(new Uint8Array(n)));

type Try = { who: Address; proof: Hex; amount?: bigint };
/** A new wallet with a good proof that it holds a pass nobody has used yet. */
const regular = async (i: number, token: Address = lane.token): Promise<Try> => {
  const who = stranger();
  return { who, proof: await usePass(await secret(1 + (i % (PASSES - 1))), members, token, who, files) };
};
const shape = [{ type: 'tuple', components: [{ name: 'root', type: 'uint256' }, { name: 'nullifier', type: 'uint256' }, { name: 'points', type: 'uint256[8]' }] }] as const;
/** The same proof with one of its ten numbers changed. */
function bent(proof: Hex, i: number): Hex {
  const [p] = decodeAbiParameters(shape, proof);
  const all = [p.root, p.nullifier, ...p.points];
  all[i % 10] ^= 1n;
  return encodeAbiParameters(shape, [{ root: all[0], nullifier: all[1], points: all.slice(2) as unknown as typeof p.points }]);
}

const good: Try[] = [];
for (let i = 0; i < 20; i++) good.push(await regular(i));
const madeUp = async (): Promise<Try> => {
  const who = stranger(), mine = bytes(32), crowd = [commitmentOf(mine), ...Array.from({ length: 24 }, () => commitmentOf(bytes(32)))];
  return { who, proof: await usePass(mine, crowd, lane.token, who, files) };
};
const many = async (n: number, make: (i: number) => Try | Promise<Try>) => {
  const all: Try[] = [];
  for (let i = 0; i < n; i++) all.push(await make(i));
  return all;
};
const KINDS: [what: string, tries: Try[]][] = [
  ['no proof', await many(20, () => ({ who: stranger(), proof: '0x' }))],
  ['random bytes instead of a proof', await many(20, () => ({ who: stranger(), proof: bytes(320) }))],
  ['a proof copied from a waiting buy', await many(20, (i) => ({ who: stranger(), proof: good[i].proof }))],
  ['a proof with one number changed', await many(20, (i) => ({ who: good[i].who, proof: bent(good[i].proof, i) }))],
  ['a proof made for another launch', await many(10, (i) => regular(i, stranger()))],
  ['a proof about a crowd the bot made up', await many(10, madeUp)],
  ['a pass that has already bought', lane.usedPass === undefined ? [] : await many(10, async () => { const who = stranger(); return { who, proof: await usePass(await secret(lane.usedPass!), members, lane.token, who, files) }; })],
  ['a good pass, but more than the limit', good.slice(0, 10).map((t) => ({ ...t, amount: BigInt(lane.maxPerPass) + 10n ** 18n }))],
];

/** Null if Core would take the buy, or else the lane's reason. */
async function send({ who, proof, amount = SOME }: Try): Promise<string | null> {
  const value = parseEther('1');
  const taken = await chain.simulateContract({ address: lane.core, abi: coreAbi, functionName: 'buy', args: [lane.token, amount, value, 0n, proof], value, account: who, stateOverride: [{ address: who, balance: parseEther('2') }] }).then(() => true, () => false);
  if (taken) return null;
  return (await refusal(chain, lane.trade, lane.token, who, amount, proof).catch(() => null))?.errorName ?? 'refused by Core';
}
async function run(what: string, tries: Try[], letIn: boolean) {
  const answers: (string | null)[] = [];
  for (let i = 0; i < tries.length; i += 5) answers.push(...(await Promise.all(tries.slice(i, i + 5).map(send))));
  const right = answers.filter((a) => (a === null) === letIn).length;
  const why = [...new Set(answers.filter((a) => a !== null))].join(', ');
  console.log(`${String(right).padStart(3)} of ${String(tries.length).padStart(2)} ${letIn ? 'let in ' : 'refused'}  ${what}${why ? `: ${why}` : ''}`);
  return tries.length - right;
}
console.log(`The lane of ${lane.token}, ${members.length} passes taken.`);
let wrong = 0, bots = 0;
for (const [what, tries] of KINDS) (wrong += await run(what, tries, false)), (bots += tries.length);
wrong += await run('a new wallet with a good pass', good, true);
console.log(wrong ? `${wrong} tries did not end the way they should.` : `All ${bots} tries of a bot were refused, and all ${good.length} regulars got in.`);
process.exit(wrong ? 1 : 0);
