// Checks a card from a terminal, without this site's pages:
//   npm run check -- <link>      a short link, a long link, or a file with the part after the #
// The proof is checked here and the list is read from this folder, so only a short link asks a server for anything:
// the card itself. Exits 1 if the card is not real.
import { existsSync, readFileSync } from 'node:fs';
import { toHex } from 'viem';
import { unpack } from '../src/core/card.ts';
import { ALL, CLAIMS, type Claim } from '../src/core/claims.ts';
import { tree } from '../src/core/tree.ts';
import { close, verify } from '../src/core/verify.ts';
import { LISTS } from './store.ts';

const input = process.argv[2] ?? '';
const short = /^(https?:\/\/[^/]+)\/c\/([0-9a-f]{12})$/.exec(input);
const packed = short ? await (await fetch(`${short[1]}/api/card?id=${short[2]}`)).text() : existsSync(input) ? readFileSync(input, 'utf8') : input.slice(input.indexOf('#') + 1);

const card = unpack(packed);
const valid = await verify(card);
await close();
console.log(`proof   ${valid ? 'valid' : 'NOT VALID: this card is fake'}`);

const file = `${LISTS}/${card.root}.json`;
const list = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
const known = list && toHex(tree(list.wallets, list).root, { size: 32 }) === card.root;
if (known) {
  const { name, line } = CLAIMS[list.claim as Claim];
  console.log(`card    ${name}: one of ${list.wallets.length} wallets that ${line(list.token === ALL ? undefined : `${list.symbol} (${list.token})`)}`);
  console.log(`list    ${card.root}, blocks ${list.from} to ${list.to}${list.practice ? '. PRACTICE: it has our made-up wallet on it' : ''}`);
} else console.log(`list    ${card.root} is NOT one of the published lists`);
console.log(`label   ${JSON.stringify(card.note)}, typed by whoever made the card`);
process.exitCode = valid && known && !list.practice ? 0 : 1;
