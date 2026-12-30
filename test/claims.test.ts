import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toHex } from 'viem';
import { ALL, byWallet, copies, listFor, type Claim } from '../src/core/claims.ts';
import { posts } from '../src/core/posts.ts';
import { AFTER, leftByEvents, readAt, replay, type Position } from '../src/core/record.ts';
import type { Row } from '../src/core/sources.ts';
import { cardsFor, fits, names, read, tradesOf, wider } from '../src/core/words.ts';
import { order, tree } from '../src/core/tree.ts';
import type { Records } from '../src/web/data.ts';
import { BUSY, starts } from '../scripts/study.ts';

// Made-up events. Amounts are in millions of tokens, so 1 is the smallest buy that counts.
const M = 10n ** 24n;
let i = 0;
const create = (block: number, token: string, creator = 'dev'): Row => [block, i++, 'c', token, creator, token.toUpperCase(), token.toUpperCase()];
const trade = (block: number, kind: 'b' | 's', token: string, wallet: string, millions: number, quote = 1): Row => [block, i++, kind, token, wallet, String(BigInt(Math.round(millions * 1000)) * (M / 1000n)), String(Math.round(quote * 1000))];
const graduate = (block: number, token: string): Row => [block, i++, 'g', token, '', '0', '0'];
const run = (rows: Row[], from = 0, to = 1_000_000) => replay(rows, from, to);
/** Positions of one wallet with the balance readings filled in: ten minutes, an hour, a day, graduation. */
const wallet = (name: string, kept: (number | undefined)[][], more: Partial<Position> = {}): Position[] =>
  kept.map((k, n) => ({ launch: { token: `${name}${n}`, name: '', symbol: '', created: 0, creator: 'dev' }, wallet: name, first: 1, rank: 0, buys: [[1, M]], sells: [], spent: 0n, got: 0n, kept: k, ...more }));
const on = (claim: Claim, ps: Position[], token = ALL) => listFor(byWallet(ps), token, claim);

test('a launch from before the season is ignored, and so are the creator and dust', () => {
  const { launches, positions } = run([trade(5, 'b', 'old', 'a', 10), create(10, 't'), trade(11, 'b', 't', 'dev', 10), trade(12, 'b', 't', 'a', 0.999), trade(13, 'b', 't', 'b', 1)], 10);
  assert.deepEqual([...launches.keys()], ['t']);
  assert.deepEqual(positions.map((p) => p.wallet), ['b']);
});

test('buys and sells add up, and events after the cut do not count', () => {
  const rows = [create(1, 't'), trade(2, 'b', 't', 'a', 4, 2), trade(3, 'b', 't', 'a', 4, 3), trade(9, 's', 't', 'a', 2, 7), trade(50, 's', 't', 'a', 6, 1)];
  const [p] = run(rows, 0, 20).positions;
  assert.equal(p.spent, 5000n);
  assert.equal(p.got, 7000n);
  assert.equal(leftByEvents(p, 2), 100);
  assert.equal(leftByEvents(p, 9), 75);
});

test('a wallet that sold tokens it did not buy gets no position from that', () => {
  assert.deepEqual(run([create(1, 't'), trade(2, 's', 't', 'gifted', 5, 9)]).positions, []);
});

test('the rank counts everyone who bought before, dust included', () => {
  const { positions } = run([create(1, 't'), trade(2, 'b', 't', 'dust', 0.1), trade(3, 'b', 't', 'a', 1), trade(4, 'b', 't', 'dust', 0.1), trade(5, 'b', 't', 'b', 1)]);
  assert.deepEqual(positions.map((p) => [p.wallet, p.rank]), [['a', 1], ['b', 2]]);
});

test('a buy of no tokens is not a buy: no first block from it, and no place in line', () => {
  const { positions } = run([create(1, 't'), trade(2, 'b', 't', 'a', 0), trade(3, 'b', 't', 'b', 1), trade(4, 'b', 't', 'a', 1)]);
  assert.deepEqual(positions.map((p) => [p.wallet, p.first, p.rank]), [['b', 3, 0], ['a', 4, 1]]);
});

test('how a launch started: who else was in from the first block, and what they and the creator took', () => {
  const crowd = Array.from({ length: BUSY }, (_, n) => trade(6, 'b', 't', `late${n}`, 1));
  const { launches, positions } = run([create(5, 't'), trade(5, 'b', 't', 'dev', 20), trade(5, 'b', 't', 'a', 30), trade(5, 'b', 't', 'b', 10), trade(5, 'b', 't', 'dust', 0.1), ...crowd, trade(7, 'b', 't', 'a', 5), trade(7, 'b', 't', 'dev', 9), create(8, 'quiet'), trade(9, 'b', 'quiet', 'a', 1), create(9, 'unsold')]);
  const { rows, busy, early, taken } = starts(launches.values(), positions);
  assert.deepEqual(rows, [['t', 'T', 2, 2, 4, BUSY], ['quiet', 'QUIET', 0, 0, 0, 1]]);
  assert.deepEqual([busy, early, taken], [1, 1, 4]);
});

test('the last reading is the block before graduation, and only for who was in by then', () => {
  const [a, late] = run([create(1, 't'), trade(2, 'b', 't', 'a', 1), graduate(9, 't'), trade(9, 'b', 't', 'late', 1)]).positions;
  assert.equal(readAt(a, 0), 2 + AFTER[0]);
  assert.equal(readAt(a, 3), 8);
  assert.equal(readAt(late, 3), undefined);
});

test('steady hands: three launches, and most of them still held after an hour', () => {
  const held = [100, 97, 0], sold = [40, 0, 0], young = [100, undefined, undefined];
  assert.deepEqual(on('steady', wallet('a', [held, held, sold])), ['a']);
  assert.deepEqual(on('steady', wallet('a', [held, held, sold, sold])), []); // half is not most
  assert.deepEqual(on('steady', wallet('a', [held, held])), []); // two launches are too few
  assert.deepEqual(on('steady', wallet('a', [held, held, young])), []); // the third is too young to count
  assert.deepEqual(on('steady', wallet('a', [held, held, [100, 94, 0]])), ['a']); // 94% is not held, but two of three were
});

test('diamond hands and graduate look at the right reading', () => {
  assert.deepEqual(on('diamond', wallet('a', [[100, 100, 95]])), ['a']);
  assert.deepEqual(on('diamond', wallet('a', [[100, 100, 94, 100]])), []);
  assert.deepEqual(on('graduate', wallet('a', [[100, 100, 0, 95]])), ['a']);
  assert.deepEqual(on('graduate', wallet('a', [[100, 100, 100]])), []);
});

test('early bird needs a launch that graduated and one of the first hundred places', () => {
  const launch = { token: 't', name: '', symbol: '', created: 0, creator: 'dev', graduated: 9 };
  assert.deepEqual(on('early', wallet('a', [[]], { launch, rank: 99 })), ['a']);
  assert.deepEqual(on('early', wallet('a', [[]], { launch, rank: 100 })), []);
  assert.deepEqual(on('early', wallet('a', [[]], { launch: { ...launch, graduated: undefined }, rank: 0 })), []);
});

test('profit counts only when the wallet sold no more than it bought', () => {
  const won = { spent: 10n, got: 20n, sells: [[2, M]] as [number, bigint][] };
  assert.deepEqual(on('x2', wallet('a', [[]], won)), ['a']);
  assert.deepEqual(on('x2', wallet('a', [[]], { ...won, got: 19n })), []);
  assert.deepEqual(on('x2', wallet('a', [[]], { ...won, sells: [[2, 2n * M]] })), []); // part of what it sold came from elsewhere
  assert.deepEqual(on('wins', wallet('a', [[], [], []], won)), ['a']);
  assert.deepEqual(on('wins', wallet('a', [[], []], won)), []);
});

test('a list about one launch looks at that launch only', () => {
  const ps = wallet('a', [[100, 100, 100], [0, 0, 0]]);
  assert.deepEqual(on('diamond', ps, 'a0'), ['a']);
  assert.deepEqual(on('diamond', ps, 'a1'), []);
});

test('copies of a wallet count once, and the one that bought first stays', () => {
  const buys = (name: string, tokens: string[], first = 1) => tokens.flatMap((token) => wallet(name, [[100, 100, 100]], { first, launch: { token, name: '', symbol: '', created: 0, creator: 'dev' } }));
  const all = byWallet([...buys('a', ['x', 'y'], 5), ...buys('b', ['y', 'x'], 2), ...buys('c', ['x', 'y', 'z']), ...buys('d', ['x']), ...buys('e', ['x'])]);
  const same = copies(all);
  assert.deepEqual([...same], ['a']); // b bought first, so copying b later does not push b off; one launch in common is nothing
  assert.deepEqual(listFor(all, ALL, 'diamond', (w) => same.has(w)).sort(), ['b', 'c', 'd', 'e']);
  const t = (n: number, at = 0) => Array.from({ length: n }, (_, i) => `t${i + at}`);
  const fleet = byWallet([...buys('f', t(6), 3), ...buys('g', [...t(6), 'u', 'v'], 1), ...buys('h', [...t(4), 'w', 'x', 'y'], 2), ...buys('k', [...t(5), ...t(6, 10)], 2)]);
  assert.deepEqual([...copies(fleet)], ['f']); // f and g share six of eight; h shares only four; k shares five of eleven, less than half
});

test('a post fits every wallet with the same words, and only those', () => {
  const launch = (token: string) => ({ token, name: '', symbol: '', created: 0, creator: 'dev', graduated: 9 });
  const buy = (name: string, token: string, got: bigint, rank: number, kept = [100, 100, 100, 100]) => wallet(name, [kept], { launch: launch(token), rank, spent: 100n, got, sells: [[2, M]] });
  const all = byWallet([
    ...buy('a', 'x', 231n, 0), ...buy('a', 'y', 120n, 4), ...buy('a', 'z', 110n, 2),
    ...buy('b', 'x', 231n, 1), ...buy('b', 'y', 150n, 3), ...buy('b', 'z', 90n, 1, [100, 0, 0, 0]),
    ...buy('c', 'x', 232n, 2, [0, 0, 0, 0]),
  ]);
  const post = posts(all);
  assert.deepEqual(post('a', 'x2'), { fits: 2, tokens: ['x'] }); // b made the same 2.31x, c made 2.32x
  assert.equal(post('c', 'x2').fits, 1);
  assert.deepEqual(post('a', 'early'), { fits: 1, tokens: ['x'] });
  assert.equal(post('a', 'diamond').fits, 2);
  assert.equal(post('a', 'graduate').fits, 2);
  assert.equal(post('a', 'steady').fits, 1); // a held 3 of 3, b held 2 of 3
  assert.equal(post('a', 'wins').fits, 1); // b was up on two of the three only
});

const launched = (token: string, symbol: string) => ({ token, name: '', symbol, created: 0, creator: 'dev', graduated: 9 });
const bought = (name: string, token: string, symbol: string, got: bigint, rank: number, kept = [100, 100, 100, 100]) => wallet(name, [kept], { launch: launched(token, symbol), rank, spent: 100n, got, sells: [[2, M]] });
const month = tradesOf(
  byWallet([
    ...bought('a', '1', 'CAT', 231n, 0), ...bought('a', '2', 'FROG', 120n, 40), ...bought('a', '3', '团结', 110n, 2, [100, 0, 0, 0]),
    ...bought('b', '1', 'CAT', 234n, 1, [100, 100, 0, 0]), ...bought('b', '2', 'FROG', 90n, 3),
    ...bought('c', '4', 'CAT', 231n, 2, [0, 0, 0, 0]), ...bought('d', '5', '4', 300n, 0),
  ]),
);
const called = names(month);
const fit = (text: string) => fits(read(text, called), month);

test('a post is read the way a stranger would read it', () => {
  const said = (text: string) => read(text, called).about.map(({ named, facts }) => [named?.says, ...facts.map((f) => f.says)]);
  assert.deepEqual(said('Made 2.31x on $cat and held it for a day'), [['CAT', '2.31x', 'held for a day']]);
  assert.deepEqual(said('Held FROG until it graduated. Up 131% on CAT'), [['FROG', 'held until it graduated'], ['CAT', 'up 131%']]);
  assert.deepEqual(said('Up on CAT, FROG and 团结'), [['CAT', 'in profit'], ['FROG', 'in profit'], ['团结', 'in profit']]);
  assert.deepEqual(said('$CAT 2.31x, $FROG 1.2x'), [['CAT', '2.31x'], ['FROG', '1.2x']]);
  assert.deepEqual(said('buyer #41 of FROG'), [['FROG', 'buyer #41']]);
  assert.deepEqual(said('2x on $4, made $4 on it'), [['4', '2x']]); // $4 is a launch in the first place and money in the second
  assert.deepEqual(said('more than 2x on $DOG'), [['$DOG', 'more than 2x']]); // nobody launched it, and that has to show
  assert.deepEqual(said('good morning, my cat is up early at 100 meters'), []);
  assert.deepEqual(read('Held 5 of 7 for an hour', called), { about: [], habit: { held: 5, of: 7 }, unread: [], why: [] });
});

test('a post in Chinese is read the same way', () => {
  const same = (chinese: string, english: string) => assert.deepEqual([fit(chinese), cardsFor(read(chinese, called), month)], [fit(english), cardsFor(read(english, called), month)], chinese);
  const said = (text: string) => read(text, called).about.map(({ named, facts }) => [named?.says, ...facts.map((f) => f.says)]);
  assert.deepEqual(said('团结赚了1.1倍，拿到毕业'), [['团结', '1.1倍', '拿到毕业']]);
  assert.deepEqual(said('$NOPE翻倍了'), [['$NOPE', '翻倍']]); // the name ends where the Chinese begins
  same('$CAT 赚了2.31倍', 'Made 2.31x on $CAT');
  same('$CAT赚了2.31倍，拿了一小时', '2.31x on $CAT, held for an hour');
  same('在$CAT上翻倍，拿了两天', 'Doubled on $CAT, held for 2 days');
  same('$CAT 赚了两倍以上', 'more than 2x on $CAT');
  same('$CAT 涨了131%', 'up 131% on $CAT');
  same('第41个买的 $FROG', 'buyer #41 of $FROG');
  same('前100个买的 $FROG', 'first 100 on $FROG');
  same('$CAT、$FROG、团结都赚了', 'Up on CAT, FROG and 团结');
  same('3个里拿住了2个', 'Held 2 of 3');
  assert.deepEqual(wider(read('$CAT赚了2.31倍，拿了一小时', called), month).map((w) => w.say), ['Say “超过2倍”', 'Say “超过2倍”, without the launch']);
  assert.equal(fit('早上好，今天天气不错'), null);
});

test('it counts the wallets whose trades fit every word', () => {
  assert.equal(fit('2.31x on $CAT'), 2); // two launches share the name, and a reader cannot tell which was meant
  assert.equal(fit('2.3x on $CAT'), 3);
  assert.equal(fit('2.31x on $CAT, held for an hour'), 1);
  assert.equal(fit('Up on CAT and FROG'), 1); // b lost on FROG
  assert.equal(fit('buyer #41 of FROG'), 1);
  assert.equal(fit('Held 2 of 3'), 1);
  assert.equal(fit('2x on $DOG'), 0);
  assert.equal(fit('gm'), null);
});

test('a rounded result still fits the trade it came from', () => {
  assert.deepEqual(['up 131%', 'up 130%', 'up 150%', 'up 100%'].map((said) => fit(`${said} on $CAT`)), [2, 3, 0, 0]); // two at 2.31x, one at 2.34x
  assert.equal(fit('$FROG down 10%'), 1);
  assert.equal(fit('halved on $FROG'), 0);
});

test('what the reader leaves out, it names', () => {
  const unread = (text: string) => read(text, called).unread;
  assert.deepEqual(unread('bought 3 BNB of $CAT at 14:32 yesterday'), ['3 BNB', '14:32', 'yesterday']);
  assert.deepEqual(unread('Held CAT for a day'), []);
  assert.deepEqual(unread('Held CAT for 5 days'), ['Held CAT for 5 days']); // counted as a day, which is less than it says
  assert.deepEqual(unread(`0x${'ab'.repeat(20)} is mine`), ['0xabab…abab']);
  assert.deepEqual(unread('$CAT 归零, 开盘买的'), ['开盘', '归零']);
  for (const [text, says] of [["didn't hold CAT until it graduated", "didn't hold CAT until it graduated"], ['$CAT 没拿到毕业', '没拿到毕业']]) assert.deepEqual([unread(text), read(text, called).about[0].facts], [[says], []]);
});

test('numbers in Chinese, and launches that do not share a fact', () => {
  const said = (text: string) => read(text, called).about.map(({ named, facts }) => [named?.says, ...facts.map((f) => f.says)]);
  assert.deepEqual(['二十倍', '十五倍', '百倍'].map((n) => read(`$CAT ${n}`, called).about[0].facts[0].test({ wallet: 0, rank: 0, times: { 二: 20_000, 十: 15_000, 百: 100_000 }[n[0]]!, known: 0, held: 0 })), [true, true, true]);
  assert.equal(fit('$CAT 前十买的'), fit('first 10 on $CAT'));
  assert.deepEqual(said('2x on CAT. Still in FROG'), [['CAT', '2x'], ['FROG', 'held for a day']]); // still in, so a day at least
  assert.deepEqual(said('2x on CAT and FROG'), [['CAT', '2x'], ['FROG', '2x']]);
});

test('it offers wider words and the card that says the same', () => {
  const post = read('2.31x on $CAT, held for an hour', called);
  assert.deepEqual(wider(post, month), [{ say: 'Say “more than 2x”', fits: 2 }, { say: 'Say “more than 2x”, without the launch', fits: 3 }]); // the launch alone hides nobody
  assert.deepEqual(cardsFor(post, month), ['x2']);
  assert.deepEqual(cardsFor(read('Up on CAT, FROG and 团结', called), month), ['wins']);
});

test('the one file that everybody loads has every published list in it', () => {
  const open = (file: string) => JSON.parse(readFileSync(`public/lists/${file}.json`, 'utf8'));
  const index = open('index'), { from, tokens, wallets }: Records = open('records');
  assert.equal(from, index.season.from);
  assert.equal(wallets.length, index.wallets);
  const lists = [[ALL, index.all], ...index.tokens.map((t: { token: string; lists: object }) => [t.token, t.lists])] as [string, Record<Claim, [string, number]>][];
  for (const [token, claims] of lists)
    for (const [claim, [root, size]] of Object.entries(claims) as [Claim, [string, number]][]) {
      const at = token === ALL ? undefined : tokens.findIndex((t) => t[0] === token);
      const members = order(wallets.filter(([, , on]) => on.some(([c, t]) => c === claim && t === at)).map(([wallet]) => wallet));
      assert.equal(members.length, size);
      // Hashing all of them takes a minute, so only the general lists here. The page hashes the one it needs.
      if (token === ALL) assert.equal(toHex(tree(members, { token, claim, from }).root, { size: 32 }), root, claim);
      else assert.deepEqual(members, open(root).wallets);
    }
});

test('a post says which of its numbers and times were not counted', () => {
  const known = names(month), unread = (text: string) => read(text, known).unread;
  assert.deepEqual(unread('Made 2.31x on $CAT and held it for a day'), []);
  assert.deepEqual(unread('I made 2.3 on $CAT'), ['2.3']);
  assert.deepEqual(unread('Bought $CAT yesterday at 14:05 with 0.5 BNB'), ['14:05', '0.5 BNB', 'yesterday']);
  assert.deepEqual(unread('昨天买了三个BNB的$CAT'), ['昨天', '三个BNB']);
  for (const text of ['Doubled my money on a coin in December', 'Doubled in Dec 2026', '12月翻倍了', '2026年十二月翻倍了']) assert.deepEqual(unread(text), [], text);
  for (const [text, says] of [['Doubled on December 14', ['14']], ['Doubled in early December', ['early']], ['12月14日翻倍了', ['12月', '14日']]] as const) assert.deepEqual(unread(text), says, text);
  const [{ facts }] = read('turned 0.1 BNB into 3 BNB on $CAT', known).about;
  assert.equal(facts[0].says, '30x');
  assert.deepEqual(unread('turned 0.1 BNB into 3 BNB on $CAT'), ['0.1 BNB into 3 BNB'], 'the result is counted, the amounts are not');
});

test('words we cannot count are named, and some say what they give away', () => {
  const post = (text: string) => read(text, called), has = (text: string, ...words: string[]) => words.forEach((w) => assert.ok(post(text).unread.includes(w), `${text}: ${w}`));
  has('$CAT dev here, not selling', 'dev', 'not selling');
  assert.match(post('dev of $CAT here').why.join(), /one creator/);
  has('biggest holder of $CAT', 'biggest holder');
  has('I own three percent of the $CAT supply', 'three percent of the $CAT supply');
  has('$CAT will 10x, loading up', 'will 10x', 'loading');
  has('only coin I bought this month was $CAT', 'only coin');
  has('sold the exact top of $CAT', 'sold the exact top');
  has('kai.bnb is in $CAT', 'kai.bnb');
  has('Made 2.31x on $CAT, cooked the rest', 'cooked', 'rest');
  assert.deepEqual(post('Made 2.31x on $CAT and held it for a day').unread, []);
  for (const text of ['GM frens, $CAT and $FROG both printed lol', '昨天买了三个BNB的$CAT']) assert.ok(!post(text).why.length, text);
});

test('what only looks like a fact is not counted as one', () => {
  const facts = (text: string) => read(text, called).about.flatMap((a) => a.facts.map((f) => f.says));
  assert.deepEqual(facts('$CAT #1 on trending'), []);
  assert.deepEqual(facts('top 10 holder of $CAT'), []);
  assert.deepEqual(facts('$CAT was my first buy on four.meme'), []);
  assert.equal(fit('win rate 80% on fourmeme this month'), null);
  assert.deepEqual(facts('$CAT will 10x from here'), []);
  assert.deepEqual(facts('loading up on $CAT'), []);
  assert.equal(fit('missed the 10x on $CAT, got 2.31x'), 2);
  assert.equal(fit('$CAT and $FROG both printed'), fit('Up on CAT and FROG'));
  assert.deepEqual(facts('still holding $CAT'), ['held for a day']);
  assert.deepEqual(facts('held $CAT overnight'), ['held for an hour']);
  assert.deepEqual(facts('我还拿着CAT'), ['拿了一天']);
  assert.deepEqual(facts('CAT 一直没卖'), ['拿了一天']);
});

test('a post can be counted without the wallets that the lists leave out', () => {
  const withBots = { ...month, bots: [0] }; // a, who made 2.31x on CAT
  assert.equal(fits(read('2.31x on $CAT', called), withBots), 2);
  assert.equal(fits(read('2.31x on $CAT', called), withBots, true), 1);
  assert.equal(fits(read('Up on CAT and FROG', called), withBots, true), 1); // only a fits: then the writer is a, bot or not
});
