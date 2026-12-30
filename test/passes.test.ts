import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { decodeAbiParameters, encodeAbiParameters, getAddress, keccak256, recoverMessageAddress, toHex, type Address, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount, setSignEntropy } from 'viem/accounts';
import { Identity } from '@semaphore-protocol/identity';
import { generateProof } from '@semaphore-protocol/proof';
import { poseidon2 } from 'poseidon-lite/poseidon2';
import { commitmentOf, crowd, listTree, nullifierOf, passesAbi, passPath, passText, usePass } from '../src/core/pass.ts';
import { accounts, actor, chain, deploy, files } from './chain.ts';

const person = (i: number) => getAddress(`0x${keccak256(toHex(`person ${i}`)).slice(26)}`);
const secret = (i: number) => `secret of person ${i}`;
const members = Array.from({ length: 23 }, (_, i) => person(i));
const list = listTree(members).root;
const TOKEN = person(1000);
const FRESH = person(2000);
const FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const proofType = [{ type: 'tuple', components: [{ name: 'root', type: 'uint256' }, { name: 'nullifier', type: 'uint256' }, { name: 'points', type: 'uint256[8]' }] }] as const;
const open = (proof: Hex) => decodeAbiParameters(proofType, proof)[0];

let passes: Address;
const read = () => chain.readContract({ address: passes, abi: passesAbi, functionName: 'passesOf', args: [BigInt(list)] });
const take = async (i: number, over: { from?: Address; commitment?: bigint; path?: Hex[]; list?: Hex } = {}) => {
  const account = await actor(over.from ?? members[i]);
  const args = [BigInt(over.list ?? list), over.commitment ?? commitmentOf(secret(i)), over.path ?? listTree(members, members[i]).path!] as const;
  const { request } = await chain.simulateContract({ address: passes, abi: passesAbi, functionName: 'take', args, account });
  return chain.waitForTransactionReceipt({ hash: await chain.writeContract(request) });
};
const check = (proof: ReturnType<typeof open>, over: { holder?: Address; token?: Address; crowd?: bigint; list?: Hex } = {}) =>
  chain.readContract({ address: passes, abi: passesAbi, functionName: 'check', args: [BigInt(over.list ?? list), over.holder ?? FRESH, BigInt(over.token ?? TOKEN), over.crowd ?? 10n, proof] });

before(async () => {
  const verifier = await deploy('SemaphoreVerifier');
  passes = (await deploy('Passes', [verifier.address])).address;
});
after(() => (globalThis as { curve_bn128?: { terminate(): void } }).curve_bn128?.terminate());

test('every wallet on the list can take a pass, once, and nobody else can', async () => {
  for (let i = 0; i < 12; i++) await take(i);
  assert.equal(await chain.readContract({ address: passes, abi: passesAbi, functionName: 'crowdOf', args: [BigInt(list)] }), 12n);
  assert.equal((await read()).length, 12);
  await assert.rejects(take(0, { commitment: commitmentOf('a second secret') }), /AlreadyTaken/);
  await assert.rejects(take(12, { from: person(500) }), /NotOnList/);
  await assert.rejects(take(12, { path: [] }), /NotOnList/);
  // The same wallet on another list: its path does not lead to that root.
  await assert.rejects(take(12, { list: listTree(members.slice(0, 5)).root }), /NotOnList/);
});

test('a pass shows only that it is one of the crowd, and works for the wallet it was made for', async () => {
  const proof = open(await usePass(secret(3), await read(), TOKEN, FRESH, files));
  await assert.rejects(check(proof), /StillResting/, 'the last pass was taken a moment ago');
  await chain.increaseTime({ seconds: 3600 });
  await chain.mine({ blocks: 1 });
  await check(proof);

  await assert.rejects(check(proof, { holder: person(2001) }), /BadProof/, 'copied by another wallet');
  await assert.rejects(check(proof, { token: person(1001) }), /BadProof/, 'moved to another launch');
  await assert.rejects(check(proof, { crowd: 13n }), /CrowdTooSmall/);
  await assert.rejects(check({ ...proof, nullifier: proof.nullifier + 1n }), /BadProof/, 'a nullifier of its own choice');
  // In the proof's arithmetic n and n + FIELD are the same number. To a "used" list they would be two.
  await assert.rejects(check({ ...proof, nullifier: proof.nullifier + FIELD }), /BadProof/, 'the same pass under a second name');
  await assert.rejects(check({ ...proof, root: proof.root + 1n }), /UnknownRoot/);
  await assert.rejects(check(proof, { list: listTree(members.slice(0, 5)).root }), /UnknownRoot/, 'a pass of another list');
  const points = [...proof.points] as unknown as typeof proof.points;
  (points as unknown as bigint[])[0] += 1n;
  await assert.rejects(check({ ...proof, points }), /BadProof/);
});

test('one pass gives one nullifier for each launch, whoever uses it, and unrelated ones across launches', async () => {
  const all = await read();
  const n = async (who: number, token: Address, buyer: Address) => open(await usePass(secret(who), all, token, buyer, files)).nullifier;
  const [a, b, c, d] = [await n(3, TOKEN, FRESH), await n(3, TOKEN, person(2001)), await n(3, person(1001), FRESH), await n(4, TOKEN, FRESH)];
  assert.equal(a, b, 'a second wallet does not make it a second pass');
  assert.notEqual(a, c);
  assert.notEqual(a, d);
  assert.equal(nullifierOf(secret(3), TOKEN), a, 'known without making the proof');
});

test('a pass taken later does not break older proofs, and rests on its own', async () => {
  const before = await usePass(secret(5), await read(), TOKEN, FRESH, files);
  await take(12);
  await check(open(before));
  const late = open(await usePass(secret(12), await read(), TOKEN, FRESH, files));
  await assert.rejects(check(late), /StillResting/);
  // So a page proves it about the passes that have rested, which are the first twelve.
  const { all, rested } = await crowd(chain as never, passes, list);
  assert.deepEqual([all.length, rested], [13, 12]);
  await check(open(await usePass(secret(6), all.slice(0, rested), TOKEN, FRESH, files)));
  await assert.rejects(usePass(secret(13), await read(), TOKEN, FRESH, files), /not been taken/);
});

test('copying somebody’s waiting `take` costs the copier a pass and the victim nothing', async () => {
  await take(15, { commitment: commitmentOf(secret(14)) }); // person 15 was faster, with the number of person 14
  await assert.rejects(take(14), /reverted/, 'that number is already in the tree');
  await assert.rejects(take(15), /AlreadyTaken/);
  await chain.increaseTime({ seconds: 3600 });
  await chain.mine({ blocks: 1 });
  await check(open(await usePass(secret(14), await read(), TOKEN, FRESH, files)));
});

test('one wallet cannot hide several passes behind the one it takes', async () => {
  // Found in a review on 29 December 2026. A wallet takes, as its pass, the root of a small tree of four passes of its
  // own, and each of the four tries to prove that it is in the tree through that root, with a nullifier of its own.
  // The circuit takes paths of up to 16 steps and every pass is 16 steps below the root, so the four run out of steps.
  const ids = [0, 1, 2, 3].map((k) => new Identity(`hidden pass ${k}`));
  const [a, b] = [poseidon2([ids[0].commitment, ids[1].commitment]), poseidon2([ids[2].commitment, ids[3].commitment])];
  const all = [...(await read()), poseidon2([a, b])];
  await take(16, { commitment: all.at(-1)! });
  await chain.increaseTime({ seconds: 3600 });
  await chain.mine({ blocks: 1 });
  const { root, index, siblings } = passPath(all, all.length - 1);
  for (const [k, id] of ids.entries()) {
    const hidden = { root, leaf: id.commitment, index: ((index << 2) | k) & 0xffff, siblings: [ids[k ^ 1].commitment, k < 2 ? b : a, ...siblings].slice(0, 16) };
    const p = await generateProof(id, hidden, BigInt(FRESH), BigInt(TOKEN), 16, files);
    await assert.rejects(check({ root: BigInt(p.merkleTreeRoot), nullifier: BigInt(p.nullifier), points: p.points.map(BigInt) as never }), /BadProof/, `hidden pass ${k} got in`);
  }
  // The wallet's own pass is still one pass: the crowd grew by one.
  assert.equal((await read()).length, all.length);
});

test('the site may ask the nodes of the two practice launches, and no other host', () => {
  const policy: string = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.flatMap((h: any) => h.headers).find((h: any) => h.key === 'Content-Security-Policy').value;
  const hosts = policy.match(/https?:\/\/[^\s;]+/g);
  assert.deepEqual(hosts, ['lane', 'testnet'].map((name) => JSON.parse(readFileSync(`src/web/${name}.json`, 'utf8')).rpc));
});

test('the tree of a list is the one OpenZeppelin documents', () => {
  // From the README of @openzeppelin/merkle-tree, reduced to our case: leaves are double hashes, sorted, in a heap.
  const leaf = (a: Address) => keccak256(keccak256(encodeAbiParameters([{ type: 'address' }], [a])));
  const [a, b] = [person(1), person(2)];
  const [x, y] = [leaf(a), leaf(b)].sort();
  assert.equal(listTree([a, b]).root, keccak256(`0x${x.slice(2)}${y.slice(2)}`));
  assert.deepEqual(listTree([a, b]).root, listTree([b, a]).root, 'the order of the addresses does not matter');
  assert.equal(listTree([a, b], person(3)).path, null);
});

test('why a pass is taken in public first: one wallet can sign one text in many ways', async () => {
  // "One wallet, one use" cannot rest on a signature alone. Each signature may use a new random number and all of them
  // are valid, so a number made from a signature would let one wallet in as often as it likes.
  const me = privateKeyToAccount(generatePrivateKey()), message = passText(list);
  setSignEntropy(true);
  const [a, b] = [await me.signMessage({ message }), await me.signMessage({ message })];
  for (const signature of [a, b]) assert.equal(await recoverMessageAddress({ message, signature }), me.address);
  assert.notEqual(commitmentOf(a), commitmentOf(b));
});
