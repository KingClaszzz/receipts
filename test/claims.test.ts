import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL, byWallet, listFor, twins, type Claim } from '../src/core/claims.ts';
import { posts } from '../src/core/posts.ts';
import { AFTER, leftByEvents, readAt, replay, type Position } from '../src/core/record.ts';
import type { Row } from '../src/core/sources.ts';
import { cardsFor, fits, names, read, tradesOf, wider } from '../src/core/words.ts';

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

test('wallets with exactly the same launches are twins, and skipped wallets stay off', () => {
  const buys = (name: string, tokens: string[]) => tokens.flatMap((token) => wallet(name, [[100, 100, 100]], { launch: { token, name: '', symbol: '', created: 0, creator: 'dev' } }));
  const all = byWallet([...buys('a', ['x', 'y']), ...buys('b', ['y', 'x']), ...buys('c', ['x', 'y', 'z']), ...buys('d', ['x']), ...buys('e', ['x'])]);
  const same = twins(all);
  assert.deepEqual([...same].sort(), ['a', 'b']); // one launch in common is not enough to call it one person
  assert.deepEqual(listFor(all, ALL, 'diamond', (w) => same.has(w)).sort(), ['c', 'd', 'e']);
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
  assert.deepEqual(read('Held 5 of 7 for an hour', called), { about: [], habit: { held: 5, of: 7 } });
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

test('it offers wider words and the card that says the same', () => {
  const post = read('2.31x on $CAT, held for an hour', called);
  assert.deepEqual(wider(post, month), [{ say: 'Say “more than 2x”', fits: 2 }, { say: 'Say “more than 2x”, without the launch', fits: 3 }]); // the launch alone hides nobody
  assert.deepEqual(cardsFor(post, month), ['x2']);
  assert.deepEqual(cardsFor(read('Up on CAT, FROG and 团结', called), month), ['wins']);
});
