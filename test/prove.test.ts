// One real proof, then every way of cheating we could think of. Slow (about 15 s): it starts the proving library.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toHex, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { nameFor, nameKey, refusal } from '../src/core/answer.ts';
import { cardId, message, pack, publicInputs, unpack, type Card } from '../src/core/card.ts';
import { SAMPLE } from '../src/core/practice.ts';
import { NotOnList, prove as proveWith } from '../src/core/prove.ts';
import { order, tree, type Rule } from '../src/core/tree.ts';
import { close, verify } from '../src/core/verify.ts';

const points = new Uint8Array(readFileSync('public/zk/g1.dat'));
const prove = (...args: [string[], Rule, string, Hex, Hex]) => proveWith(...args, points);

const me = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const others = Array.from({ length: 199 }, () => privateKeyToAccount(generatePrivateKey()).address);
const list = [...others, me.address];
const rule = { token: '0x00000000000000000000000000000000000000aa', claim: 'x2', from: 1 };
const root = toHex(tree(list, rule).root, { size: 32 });
const note = '@someone', nonce = '0x0000000000000000000000000a0b0c0d';
const sign = (who: typeof me, r = root, n = note) => who.signMessage({ message: message(r, cardId(n, nonce)) });

let card: Card;
before(async () => {
  card = await prove(list, rule, note, nonce, await sign(me));
});
after(close);

test('a wallet on the list gets a card that verifies', async () => {
  assert.equal(card.root, root);
  assert.equal(await verify(card), true);
});

test('the card does not contain the wallet, its key or its signature', async () => {
  const text = JSON.stringify(card).toLowerCase();
  const signature = await sign(me);
  assert.ok(!text.includes(me.address.slice(2).toLowerCase()));
  assert.ok(!text.includes(me.publicKey.slice(4, 68).toLowerCase()));
  assert.ok(!text.includes(signature.slice(2, 66).toLowerCase()));
  assert.ok(!text.includes(signature.slice(66, 130).toLowerCase()));
});

test('two cards from the same wallet share nothing but the list', async () => {
  const other = '0x00000000000000000000000000000099';
  const second = await prove(list, rule, note, other, await me.signMessage({ message: message(root, cardId(note, other)) }));
  assert.equal(await verify(second), true);
  assert.notEqual(second.proof, card.proof);
  assert.deepEqual(publicInputs(second)[0], publicInputs(card)[0]);
  for (const i of [1, 2, 3]) assert.notEqual(publicInputs(second)[i], publicInputs(card)[i]);
});

test('changing the note, the nonce or the list breaks the card', async () => {
  assert.equal(await verify({ ...card, note: '@thief' }), false);
  assert.equal(await verify({ ...card, nonce: '0x00000000000000000000000000000005' }), false);
  assert.equal(await verify({ ...card, root: toHex(tree(others, rule).root, { size: 32 }) }), false);
});

test('a damaged or empty proof is rejected', async () => {
  const flipped = (card.proof.slice(0, 200) + (card.proof[200] === '0' ? '1' : '0') + card.proof.slice(201)) as Card['proof'];
  assert.equal(await verify({ ...card, proof: flipped }), false);
  assert.equal(await verify({ ...card, proof: '0x' }), false);
});

test('a wallet that is not on the list cannot make a card', async () => {
  await assert.rejects(prove(list, rule, note, nonce, await sign(stranger)), NotOnList);
});

test('a signature made for another list or another note is no use', async () => {
  const otherRoot = toHex(tree(others, rule).root, { size: 32 });
  // The signer recovered from the wrong text is some unrelated address, so it is not on the list.
  await assert.rejects(prove(list, rule, note, nonce, await sign(me, otherRoot)), NotOnList);
  await assert.rejects(prove(list, rule, note, nonce, await sign(me, root, '@other')), NotOnList);
});

test('a card survives being packed into a link and back', async () => {
  const back = unpack(pack(card));
  assert.deepEqual(back, card);
  assert.equal(await verify(back), true);
  assert.throws(() => unpack('bm90IGEgY2FyZA'));
});

test('the example card on the check page is valid, for a practice list we publish', async () => {
  const example = unpack(readFileSync('public/example.txt', 'utf8'));
  assert.equal(await verify(example), true);
  assert.equal(example.root, JSON.parse(readFileSync('public/lists/index.json', 'utf8')).practice.graduate[0]);
});

test('a group lets in the sample cards that answer it, and says why it refuses the others', async () => {
  const samples = readFileSync('public/samples.txt', 'utf8').trim().split('\n').map(unpack);
  const asked = { ...SAMPLE, token: '*' };
  const door = async (sample: boolean) => {
    const names = new Set<string>(), answers: (string | null)[] = [];
    for (const it of samples) {
      const why = refusal(it, await verify(it), JSON.parse(readFileSync(`public/lists/${it.root}.json`, 'utf8')), asked, names, sample);
      if (!why) names.add(nameKey(nameFor(it.note, asked.group)!));
      answers.push(why);
    }
    return answers;
  };
  assert.deepEqual(await door(true), [null, null, 'The proof is fake', 'Not made for this group', 'Not the card you asked for', 'This name is in already']);
  // For a real request a practice card is worth nothing, because its key is public.
  assert.ok((await door(false)).every((why) => why === 'A practice card' || why === 'The proof is fake'));
  assert.equal(refusal(card, true, null, asked, new Set()), 'It is for a list we do not publish');
  // A list that was replaced by a stricter one, and a name that only looks different, do not get in either.
  const list = { claim: asked.claim, token: asked.token };
  assert.equal(refusal(card, true, { ...list, replaced: '2026-12-29' }, asked, new Set()), 'Made with a list we replaced');
  for (const twin of ['@k\u200bai', '\uff20kai', '@k\u0430i', '@ka\u03b9']) // a hidden space, a full-width @, a Cyrillic a, a Greek iota
    assert.equal(refusal({ ...card, note: `${twin} for ${asked.group}` }, true, list, asked, new Set([nameKey('@Kai')])), 'This name is in already');
  assert.equal(refusal({ ...card, note: `@kia for ${asked.group}` }, true, list, asked, new Set([nameKey('@Kai')])), null);
});

test('the same wallets under another rule are another list', async () => {
  const x5 = { ...rule, claim: 'x5' };
  assert.notEqual(tree(list, x5).root, tree(list, rule).root);
  assert.equal(await verify({ ...card, root: toHex(tree(list, x5).root, { size: 32 }) }), false);
  // A signature for the x2 list does not make an x5 card either.
  await assert.rejects(prove(list, x5, note, nonce, await sign(me)), NotOnList);
});

test('the order the list arrives in does not change the root', () => {
  const shuffled = [...list].reverse().map((a, i) => (i % 2 ? a.toUpperCase().replace('0X', '0x') : a));
  assert.equal(tree(shuffled, rule).root, tree(list, rule).root);
  assert.equal(order([...list, me.address]).length, 200);
});
