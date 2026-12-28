// Build everything the site reads, from the collected data, into public/lists:
//   <root>.json  one list: its rule and its wallets, named after its Merkle root
//   index.json   which lists exist, how big they are, and the numbers of the season
//   trades.json  the month's trades with a number in place of each address, for counting whom a post fits
//   w/<xx>.json  what each wallet did, in 256 files by the first two characters of the address, so that looking a
//                wallet up tells the host two characters and not the wallet
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { toHex } from 'viem';
import { ALL, byWallet, CLAIMS, FLOOR, listFor, multiple, ONE_LAUNCH, twins, type Claim } from '../src/core/claims.ts';
import { listTree } from '../src/core/pass.ts';
import { asPosted, posts } from '../src/core/posts.ts';
import { PRACTICE, PRACTICE_ON } from '../src/core/practice.ts';
import { HOLDS, type Position } from '../src/core/record.ts';
import { SEASON } from '../src/core/season.ts';
import { order, tree } from '../src/core/tree.ts';
import { tradesOf } from '../src/core/words.ts';
import { contracts, coverage, LISTS, record } from './store.ts';
import { RECORD_DAYS, rush, study } from './study.ts';

const [first, head] = coverage().at(-1)!;
const from = SEASON.from;
if (first > from) throw new Error(`The data starts at block ${first}, after the season began (${from}).`);
const to = SEASON.to ?? Math.floor(head / 1000) * 1000; // while the season runs, cut on a round number

const { launches, positions, missing } = record(from, to);
if (missing) throw new Error(`${missing} balances are still missing. Run: npm run holding`);
const wallets = byWallet(positions);
const same = twins(wallets);
// Only listed addresses need the contract check, so work out the lists first and filter after.
const graduated = [...launches.values()].filter((l) => l.graduated);
const claims = Object.keys(CLAIMS) as Claim[];
const groups = [...claims.map((claim) => ({ token: ALL, claim })), ...graduated.flatMap((l) => ONE_LAUNCH.map((claim) => ({ token: l.token, claim })))].map((g) => ({ ...g, wallets: listFor(wallets, g.token, g.claim, (w) => same.has(w)) }));
const code = await contracts([...new Set(groups.flatMap((g) => g.wallets))]);

const time = async (block: number) => {
  const res = await fetch('https://bsc-rpc.publicnode.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBlockByNumber', params: ['0x' + block.toString(16), false] }) });
  return Number(((await res.json()) as { result: { timestamp: string } }).result.timestamp);
};

// Lists of an earlier cut stay where they are. Cards were made with them, and those have to check out later too.
rmSync(`${LISTS}/w`, { recursive: true, force: true });
mkdirSync(`${LISTS}/w`, { recursive: true });
const cut = { from, to, time: await time(to) };

type Entry = readonly [root: string, size: number];
const lists: Record<string, Partial<Record<Claim, Entry>>> = {};
const practice: Partial<Record<Claim, Entry>> = {};
function publish(token: string, claim: Claim, members: string[], isPractice = false): Entry {
  const rule = { token, claim, from };
  const root = toHex(tree(members, rule).root, { size: 32 });
  writeFileSync(`${LISTS}/${root}.json`, JSON.stringify({ ...rule, to, time: cut.time, name: launches.get(token)?.name, symbol: launches.get(token)?.symbol, practice: isPractice || undefined, wallets: members }));
  return [root, members.length];
}
for (const g of groups) {
  const members = order(g.wallets.filter((w) => !code.has(w)));
  if (members.length < FLOOR) continue;
  (lists[g.token] ??= {})[g.claim] = publish(g.token, g.claim, members);
  // The practice wallet is not on any real list. It gets copies of them with itself added, marked as practice.
  if (g.token === ALL && PRACTICE_ON.includes(g.claim)) practice[g.claim] = publish(ALL, g.claim, order([...members, PRACTICE.address]), true);
}

const steady = lists[ALL]?.steady && order(groups.find((g) => g.token === ALL && g.claim === 'steady')!.wallets.filter((w) => !code.has(w)));
// The same facts in a post instead of on a card: how many wallets the words fit.
const post = posts(wallets);
const middle = (ns: number[]) => ns.sort((a, b) => a - b)[ns.length >> 1];
const saying = Object.fromEntries(
  claims.filter((c) => lists[ALL]?.[c]).map((claim) => {
    const fits = groups.find((g) => g.token === ALL && g.claim === claim)!.wallets.filter((w) => !code.has(w)).map((w) => post(w, claim).fits);
    return [claim, { middle: middle(fits), alone: fits.filter((n) => n === 1).length }];
  }),
);
const wins = positions.filter((p) => multiple(p) > 1);
const results = Map.groupBy(wins, (p) => `${p.launch.token} ${asPosted(multiple(p))}`);
const alone = (ps: Position[]) => ps.filter((p) => results.get(`${p.launch.token} ${asPosted(multiple(p))}`)!.length === 1).length;
const big = wins.filter((p) => multiple(p) >= 2);

const buyersOf = Map.groupBy(positions, (p) => p.launch.token);
const share = (step: number) => {
  const due = positions.filter((p) => p.kept[step] !== undefined);
  return { read: due.length, held: due.filter((p) => p.kept[step]! >= HOLDS).length };
};
const later = study(positions, from);
const index = {
  season: { id: SEASON.id, name: SEASON.name, closed: SEASON.to !== undefined, ...cut },
  launches: launches.size,
  bought: buyersOf.size,
  graduated: graduated.length,
  buys: positions.length,
  wallets: wallets.size,
  kept: [share(0), share(1), share(2)],
  study: { days: RECORD_DAYS, ...later },
  rush: rush(positions),
  posts: { wins: wins.length, alone: alone(wins), big: { wins: big.length, alone: alone(big) }, cards: saying },
  twins: same.size,
  all: lists[ALL] ?? {},
  practice,
  pass: steady ? { list: String(listTree(steady).root), size: steady.length } : null,
  tokens: graduated
    .filter((l) => lists[l.token])
    .map((l) => ({ token: l.token, name: l.name, symbol: l.symbol, graduated: l.graduated, buyers: buyersOf.get(l.token)?.length ?? 0, lists: lists[l.token] }))
    .sort((a, b) => b.buyers - a.buyers),
};
writeFileSync(`${LISTS}/index.json`, JSON.stringify(index));
writeFileSync(`${LISTS}/trades.json`, JSON.stringify(tradesOf(wallets))); // for the page that reads a post

// What each wallet did, and which lists it is on. Launch names are repeated per file, so one file is all a look-up needs.
const on = new Map<string, [claim: Claim, token: string][]>();
for (const g of groups) if (lists[g.token]?.[g.claim]) for (const w of g.wallets) if (!code.has(w)) on.set(w, [...(on.get(w) ?? []), [g.claim, g.token]]);
const shards = Map.groupBy(wallets, ([wallet]) => wallet.slice(2, 4));
for (let i = 0; i < 256; i++) {
  const key = i.toString(16).padStart(2, '0');
  const at = new Map<string, number>();
  const tokens: [token: string, symbol: string, name: string, graduated: 0 | 1][] = [];
  const people: Record<string, unknown> = {};
  for (const [wallet, ps] of shards.get(key) ?? []) {
    const rows = ps.map((p) => {
      const l = p.launch;
      if (!at.has(l.token)) at.set(l.token, tokens.push([l.token, l.symbol, l.name, l.graduated ? 1 : 0]) - 1);
      return [at.get(l.token), p.first, p.rank, multiple(p), ...[0, 1, 2, 3].map((k) => p.kept[k] ?? null)];
    });
    const mine = on.get(wallet) ?? [];
    const said = mine.filter(([, token]) => token === ALL).map(([claim]) => { const { fits, tokens } = post(wallet, claim); return [claim, fits, ...tokens.map((t) => at.get(t))]; });
    people[wallet] = { rows, on: mine.map(([claim, token]) => (token === ALL ? [claim] : [claim, at.get(token)])), said: said.length ? said : undefined, twin: same.has(wallet) || undefined };
  }
  writeFileSync(`${LISTS}/w/${key}.json`, JSON.stringify({ tokens, wallets: people }));
}
console.log(`${SEASON.name}, cut at block ${to}: ${launches.size} launches, ${positions.length} real buys by ${wallets.size} wallets (${same.size} twins, ${code.size} contracts left out)`);
for (const [token, made] of Object.entries(lists)) console.log(token === ALL ? 'every launch' : launches.get(token)!.symbol, Object.entries(made).map(([c, [, n]]) => `${c} ${n}`).join(', '));

// The numbers that the README and the whitepaper quote.
const of = (n: number, all: number) => `${n} of ${all} (${((100 * n) / all).toFixed(1)}%)`;
const { kept, posts: said } = index;
console.log('still held after ten minutes, an hour, a day:', kept.map((k) => of(k.held, k.read)).join(', '));
for (const r of index.rush) console.log(`bought in the first ${r.minutes} min and gone ten minutes later:`, of(r.gone, r.buys));
for (const who of ['winners', 'everyone', 'steady'] as const) {
  const { wallets: n, buys, gone, first } = later[who];
  console.log(`judged on the first ${RECORD_DAYS} days, ${who} (${n} wallets), later buys gone in ten minutes:`, of(gone, buys), 'in the first two minutes:', of(first.gone, first.buys));
}
console.log('the only trade of its launch with that profit:', of(said.alone, said.wins), 'and at 2x or more:', of(said.big.alone, said.big.wins));
console.log('wallets that a post fits, in the middle:', Object.entries(said.cards).map(([c, { middle }]) => `${c} ${middle}`).join(', '));
