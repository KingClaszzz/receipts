// Reads a post about a trade the way a curious stranger would: which launch, which result, how long, how early. Then it
// counts the wallets those words fit in the month's public trades. All of it runs in the writer's own browser.
import { EARLY, HABIT, multiple, WINS, type Claim } from './claims.ts';
import { asPosted } from './posts.ts';
import { AT_GRADUATION, HOLDS, type Position } from './record.ts';

/**
 * The month's trades, with a number in place of each address. Every buy takes five numbers: wallet, how many bought
 * before it, result in thousandths, which of the four readings are known, and at which of them it still held.
 */
export type Trades = { launches: [symbol: string, graduated: 0 | 1][]; buys: number[][] };
type Buy = { wallet: number; rank: number; times: number; known: number; held: number };
type Test = (b: Buy) => boolean;

export function tradesOf(wallets: Map<string, Position[]>): Trades {
  const at = new Map<string, number>(), out: Trades = { launches: [], buys: [] };
  const bits = (p: Position, yes: (kept: number) => boolean) => [0, 1, 2, 3].reduce((n, k) => (p.kept[k] !== undefined && yes(p.kept[k]!) ? n | (1 << k) : n), 0);
  [...wallets.values()].forEach((ps, wallet) => {
    for (const p of ps) {
      const { token, symbol, graduated } = p.launch;
      if (!at.has(token)) at.set(token, out.launches.push([symbol, graduated ? 1 : 0]) - 1), out.buys.push([]);
      out.buys[at.get(token)!].push(wallet, p.rank, Math.round(multiple(p) * 1000), bits(p, () => true), bits(p, (kept) => kept >= HOLDS));
    }
  });
  return out;
}

/** One thing a post says about a trade. `wider` says it less exactly, and `card` is the card that says it with a proof. */
export type Fact = { kind: 'held' | 'result' | 'place'; says: string; test: Test; wider?: Fact; card?: Claim };
/** Launches with the name in the post. A name can belong to several. */
export type Named = { says: string; launches: number[] };
export type Post = {
  /** Each launch and what the post says about it. Without a launch the facts can be about any trade. */
  about: { named?: Named; facts: Fact[] }[];
  /** "Held 5 of 7". */
  habit?: { held: number; of: number };
};

const held = (step: number, says: string, card?: Claim): Fact => ({ kind: 'held', says, card, test: (b) => !!(b.held & (1 << step)) });
const atLeast = (n: number): Fact => ({ kind: 'result', says: `more than ${n}x`, card: n >= 2 ? 'x2' : undefined, test: (b) => b.times >= n * 1000 });
const UP: Fact = { kind: 'result', says: 'in profit', test: (b) => b.times > 1000 };
const FIRST: Fact = { kind: 'place', says: `among the first ${EARLY}`, card: 'early', test: (b) => b.rank < EARLY };

/** A result as posted. As many decimals as were written have to match. */
function result(times: number, decimals: number, says: string): Fact {
  const written = times.toFixed(decimals);
  return { kind: 'result', says, card: times >= 2 ? 'x2' : undefined, wider: times >= 2 ? atLeast(Math.floor(times)) : times > 1 ? UP : undefined, test: (b) => b.times > 0 && (b.times / 1000).toFixed(decimals) === written };
}

const N = String.raw`(\d+(?:[.,]\d+)?)`, OVER = String.raw`(over|more than|at least|above|>=?|≥)?\s*`;
const num = (text: string) => Number(text.replace(',', '.'));
const decimals = (text: string) => text.split(/[.,]/)[1]?.length ?? 0;
type Look = [RegExp, (m: RegExpMatchArray) => Fact];
/** What the reader looks for. The first pattern that matches a piece of text keeps it. */
const HELD: Look[] = [
  [/\b(?:held|hold(?:ing)?|kept|keep(?:ing)?|hodl\w*)\b[^.!?\n]{0,60}?\b(?:until|till|when|at|through)\b[^.!?\n]{0,12}?\bgraduat\w+/gi, () => held(AT_GRADUATION, 'held until it graduated', 'graduate')],
  [/\b(?:held|hold(?:ing)?|kept|keep(?:ing)?|hodl\w*)\b[^.!?\n]{0,60}?\b(?:a (?:full |whole )?day|one day|\d+ ?d(?:ays?)?|\w+ days|2[4-9] ?h\w*)\b/gi, () => held(2, 'held for a day', 'diamond')],
  [/\b(?:held|hold(?:ing)?|kept|keep(?:ing)?|hodl\w*)\b[^.!?\n]{0,60}?\b(?:an hour|\d+ ?h(?:ours?|rs?)?|\w+ hours|60 ?min\w*)\b/gi, () => held(1, 'held for an hour')],
  [/\b(?:held|hold(?:ing)?|kept|keep(?:ing)?|hodl\w*)\b[^.!?\n]{0,60}?\b(?:ten|\d\d) ?min\w*/gi, () => held(0, 'held for ten minutes')],
];
const REST: Look[] = [
  [new RegExp(`${OVER}${N}\\s?x\\b(\\+)?|${OVER}\\bx${N}\\b(\\+)?`, 'gi'), (m) => {
    const text = m[2] ?? m[5], n = num(text);
    return m[1] || m[3] || m[4] || m[6] ? { ...atLeast(n), wider: n > 2 ? atLeast(2) : undefined } : result(n, decimals(text), `${text}x`);
  }],
  [new RegExp(`(?:\\b(up|down|gained|lost|made|profit of)\\s+|([+-]))(?:about |around |~)?${N}\\s?%`, 'gi'), (m) => result(1 + (/down|lost|-/i.test(m[1] ?? m[2]) ? -1 : 1) * (num(m[3]) / 100), 2, m[0].trim().toLowerCase())],
  [new RegExp(`\\b${N}\\s?%\\s+(?:profit|gain|up|return|in|on)\\b`, 'gi'), (m) => result(1 + num(m[1]) / 100, 2, `+${m[1]}%`)],
  [/\b(doubled|tripled)\b/gi, (m) => ({ ...atLeast(/d/i.test(m[1][0]) ? 2 : 3), says: m[1].toLowerCase() })],
  [/\b(?:among |in |one of )?(?:the )?(?:first|top) (\d+)\b/gi, (m) => ({ ...FIRST, says: `among the first ${m[1]}`, wider: Number(m[1]) < EARLY ? FIRST : undefined, card: Number(m[1]) <= EARLY ? 'early' : undefined, test: (b) => b.rank < Number(m[1]) })],
  [/\b(?:buyer|buy|wallet|number) ?#? ?(\d+)\b|#(\d+)\b|\b(\d+)(?:st|nd|rd|th) (?:buyer|buy|wallet|to buy)\b/gi, (m) => {
    const n = Number(m[1] ?? m[2] ?? m[3]);
    return { kind: 'place', says: `buyer #${n}`, card: n <= EARLY ? 'early' : undefined, wider: n <= EARLY ? FIRST : undefined, test: (b) => b.rank === n - 1 };
  }],
  [/\b(?:up|in profit|profit(?:ed)?|in the green|won|winner|took profits?)\b/gi, () => UP],
];

/** Names that are also words of a post. They only count with a $ in front. */
const WORDS = new Set('BNB BSC BTC ETH USD USDT USDC ALL DEV CTO ATH PNL ROI The Max Fast Light Token Unknown Wow Moon Meme Four Held Made First Sold Buy Bought Still Took Doubled December'.split(' '));
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Names = { says: string; launches: number[]; at: RegExp[] }[];
/** The names of all launches, longest first, so that "4GACHA" is not read as "4". With a $ in any case, without one only as written. */
export function names({ launches }: Trades): Names {
  const by = Map.groupBy(launches.map(([symbol], i) => ({ name: symbol.trim().replace(/^\$/, ''), i })).filter((l) => l.name), (l) => l.name.toLowerCase());
  return [...by.values()]
    .sort(([a], [b]) => b.name.length - a.name.length)
    .map((ls) => {
      const plain = /^[\x20-\x7e]+$/.test(ls[0].name), end = plain ? '(?![A-Za-z0-9_])' : '';
      const money = /^[\d.,]+k?$/i.test(ls[0].name) ? '(?<=\\b(?:on|of|in|bought|held|sold) )' : ''; // "on $4" is a launch, "made $4" is not
      const spelled = [...new Set(ls.map((l) => l.name))];
      const bare = spelled.filter((name) => (plain ? name.length >= 3 && /[A-Z]/.test(name) && !WORDS.has(name) : [...name].length >= 2)).map(escape);
      const at = [new RegExp(`${money}\\$${escape(ls[0].name)}${end}`, 'gi')];
      if (bare.length) at.push(new RegExp(`${plain ? '(?<![A-Za-z0-9_$])' : ''}(?:${bare.join('|')})${end}`, 'g'));
      return { says: ls[0].name, launches: ls.map((l) => l.i), at };
    });
}

export function read(text: string, known: Names): Post {
  type Piece = { from: number; to: number; named?: Named; fact?: Fact };
  const pieces: Piece[] = [];
  let left = text;
  const take = (m: RegExpMatchArray) => (left = left.slice(0, m.index) + '\0'.repeat(m[0].length) + left.slice(m.index! + m[0].length));
  const post: Post = { about: [] };
  const name = (m: RegExpMatchArray, says: string, launches: number[]) => (take(m), pieces.push({ from: m.index!, to: m.index! + m[0].length, named: { says, launches } }));
  for (const { says, launches, at } of known) for (const look of at) for (const m of left.matchAll(look)) name(m, says, launches);
  for (const m of left.matchAll(/\$\p{L}[\p{L}\p{N}_]*/gu)) name(m, m[0], []); // no launch of this month
  for (const m of left.matchAll(/\b(\d+) (?:of|out of) (?:my |the )?(?:last )?(\d+)\b/gi)) if (/held|hold|kept/i.test(text)) take(m), (post.habit = { held: Number(m[1]), of: Number(m[2]) });
  for (const [look, make] of post.habit ? REST : [...HELD, ...REST]) for (const m of left.matchAll(look)) take(m), pieces.push({ from: m.index, to: m.index + m[0].length, fact: make(m) });
  pieces.sort((a, b) => a.from - b.from);

  const about = new Map<Named, Fact[]>(pieces.flatMap((p) => (p.named ? [[p.named, []]] : [])));
  const loose: Fact[] = [];
  /** The next launches on one side of a fact. "Up 2x on CAT" has another fact in between, and that is fine. */
  const run = (i: number, step: 1 | -1) => {
    const out: Piece[] = [];
    let j = i + step;
    while (pieces[j]?.fact) j += step;
    for (; pieces[j]?.named; j += step) out.push(pieces[j]);
    return out;
  };
  pieces.forEach((p, i) => {
    if (!p.fact) return;
    const inside = pieces.filter((q) => q.named && q.from > p.from && q.to < p.to);
    const [after, before] = [run(i, 1), run(i, -1)];
    const far = (gap: string) => gap.length + (/[,.;:\n]|\band\b/.test(gap) ? 20 : 0);
    const near = !after.length ? before : !before.length ? after : far(text.slice(p.to, after[0].from)) <= far(text.slice(before[0].to, p.from)) ? after : before;
    const to = inside.length ? inside : near;
    if (to.length) for (const q of to) about.get(q.named!)!.push(p.fact);
    else loose.push(p.fact);
  });
  const clean = (facts: Fact[]) => facts.filter((f) => f !== UP || !facts.some((g) => g !== UP && g.kind === 'result')); // "up 2.31x" is one fact
  post.about = [...about].map(([named, facts]) => ({ named, facts: clean(facts) }));
  if (loose.some((f) => f !== UP)) post.about.push({ facts: clean(loose) }); // "up" alone, with no launch, is an ordinary word
  return post;
}

const FIVE = 5;
function* buys(trades: Trades, launches?: number[]): Generator<Buy> {
  for (const l of launches ?? trades.buys.keys()) {
    const b = trades.buys[l];
    for (let i = 0; i < b.length; i += FIVE) yield { wallet: b[i], rank: b[i + 1], times: b[i + 2], known: b[i + 3], held: b[i + 4] };
  }
}

/** How many wallets a post fits. `null` if there is nothing in it to look up. */
export function fits(post: Post, trades: Trades): number | null {
  const sets: Set<number>[] = post.about.map(({ named, facts }) => {
    const set = new Set<number>();
    for (const b of buys(trades, named?.launches)) if (facts.every((f) => f.test(b))) set.add(b.wallet);
    return set;
  });
  if (post.habit) {
    const all = new Map<number, [held: number, of: number]>();
    // The same rule as `judged`: gone within ten minutes, or the hour is over.
    for (const b of buys(trades)) if (b.known & 1 && (!(b.held & 1) || b.known & 2)) (([h, n] = all.get(b.wallet) ?? [0, 0]) => all.set(b.wallet, [h + (b.held & 2 ? 1 : 0), n + 1]))();
    sets.push(new Set([...all].filter(([, [h, n]]) => h === post.habit!.held && n === post.habit!.of).map(([w]) => w)));
  }
  return sets.length ? sets.reduce((a, b) => a.intersection(b)).size : null;
}

/** The same post with less in it, and how many wallets it would fit then. Only ways that help are returned. */
export function wider(post: Post, trades: Trades): { say: string; fits: number }[] {
  const now = fits(post, trades) ?? 0;
  const rounded: Post = { ...post, about: post.about.map((a) => ({ ...a, facts: a.facts.map((f) => f.wider ?? f) })) };
  const exact = post.about.flatMap((a) => a.facts).filter((f) => f.wider);
  const [only, second] = post.about.filter((a) => a.named);
  const unnamed = (p: Post): Post => ({ ...p, about: p.about.map(({ facts }) => ({ facts })) });
  const ways: { say: string; post: Post }[] = [];
  const round = `Say “${[...new Set(exact.map((f) => f.wider!.says))].join('” and “')}”`;
  if (exact.length) ways.push({ say: round, post: rounded });
  if (only && !second && only.facts.length) {
    ways.push({ say: 'Leave out the launch', post: unnamed(post) });
    if (exact.length) ways.push({ say: `${round}, without the launch`, post: unnamed(rounded) });
  }
  let most = now;
  return ways.map(({ say, post }) => ({ say, fits: fits(post, trades)! })).filter((w) => w.fits > most && (most = w.fits));
}

/** The cards that say what this post says. */
export function cardsFor(post: Post, trades: Trades): Claim[] {
  const out = new Set<Claim>();
  for (const { named, facts } of post.about) for (const { card } of facts) if (card && (card !== 'early' || !named || named.launches.some((l) => trades.launches[l][1]))) out.add(card);
  if (post.about.filter((a) => a.named && a.facts.includes(UP)).length >= WINS) out.add('wins');
  if (post.habit && post.habit.of >= HABIT && post.habit.held * 2 > post.habit.of) out.add('steady');
  return [...out];
}

/** One of the month's trades that at least doubled, the way people post it. */
export function anyTrade(trades: Trades, known: Names, random = Math.random): string {
  for (;;) {
    const l = Math.floor(random() * trades.launches.length), own = [...buys(trades, [l])].filter((b) => b.times >= 2000);
    const pick = own[Math.floor(random() * own.length)], symbol = trades.launches[l][0].trim().replace(/^\$/, '');
    const text = pick && `Made ${asPosted(pick.times / 1000)}x on $${symbol}`;
    if (text && read(text, known).about[0]?.named?.launches.includes(l)) return text;
  }
}
