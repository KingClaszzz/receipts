// Makes the cards people can try the site with, all real proofs by the practice wallet: public/example.txt for the check
// page, and public/samples.txt, what a group might get when it asks its members for one card. Run after the lists,
// because a card is about one exact list.
import { readFileSync, writeFileSync } from 'node:fs';
import { toHex } from 'viem';
import { cardId, message, pack } from '../src/core/card.ts';
import type { Claim } from '../src/core/claims.ts';
import { PRACTICE, SAMPLE } from '../src/core/practice.ts';
import { prove } from '../src/core/prove.ts';
import { close, verify } from '../src/core/verify.ts';
import { LISTS } from './store.ts';

const roots = JSON.parse(readFileSync(`${LISTS}/index.json`, 'utf8')).practice;
const points = new Uint8Array(readFileSync('public/zk/g1.dat'));
async function make(claim: Claim, note: string) {
  const [root] = roots[claim];
  const list = JSON.parse(readFileSync(`${LISTS}/${root}.json`, 'utf8'));
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const signature = await PRACTICE.signMessage({ message: message(root, cardId(note, nonce)) });
  const card = await prove(list.wallets, list, note, nonce, signature, points);
  if (card.root !== root || !(await verify(card))) throw new Error('The card does not check out.');
  return card;
}

writeFileSync('public/example.txt', pack(await make('graduate', '@example')));

const { claim, group } = SAMPLE;
const ben = await make(claim, `@ben for ${group}`);
const samples = [
  await make(claim, `@ana for ${group}`),
  ben,
  { ...ben, note: `@cleo for ${group}` }, // somebody wrote another name on ben's card
  await make(claim, '@dan for another chat'),
  await make('diamond', `@eve for ${group}`), // a good card, but not the one they asked for
  await make(claim, `@ana for ${group}`), // a second card with a name that is in already
];
writeFileSync('public/samples.txt', samples.map(pack).join('\n'));
console.log(`public/example.txt and ${samples.length} cards in public/samples.txt written, for the practice lists ${roots.graduate[0]} and ${roots.diamond[0]}`);
await close();
