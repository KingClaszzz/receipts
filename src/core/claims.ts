// The rules. A list is every wallet for which one of these statements is true, worked out from public data only.
// Anyone who runs this file over the same blocks gets the same lists.
import { AT_GRADUATION, HOLDS, sum, type Position } from './record.ts';

/** Fewer wallets than this and no list is made: a card would point at too few people. */
export const FLOOR = 10;
/** Launches a wallet needs before its habits count, wins it needs for a hat trick, and buyers that count as early. */
export const HABIT = 3;
export const WINS = 3;
export const EARLY = 100;

/** Each claim: the name of its card, and how it reads after "One of N wallets that". `it` stands for the launch. */
export const CLAIMS = {
  steady: { name: 'Steady hands', line: () => `bought ${HABIT} or more launches and still held most of them an hour later` },
  diamond: { name: 'Diamond hands', line: (it = 'a launch') => `held ${it} for a full day` },
  graduate: { name: 'Graduate', line: (it = 'a launch') => `still held ${it} when it graduated` },
  early: { name: 'Early bird', line: (it = 'a launch that graduated') => `were among the first ${EARLY} to buy ${it}` },
  wins: { name: 'Hat trick', line: () => `took profit on ${WINS} or more launches` },
  x2: { name: 'Doubler', line: (it = 'a launch') => `at least doubled their money on ${it}` },
} as const;
export type Claim = keyof typeof CLAIMS;

/** A list is about every launch of a season, or about one launch that graduated. */
export const ALL = '*';
export const ONE_LAUNCH: Claim[] = ['early', 'graduate', 'diamond', 'x2'];

const holds = (p: Position, step: number) => (p.kept[step] ?? 0) >= HOLDS;
/** Old enough to tell: it let go within ten minutes, or the hour after the buy is over. */
export const judged = (p: Position) => p.kept[0] !== undefined && (p.kept[0] < HOLDS || p.kept[1] !== undefined);
/** Times the money, from sales the wallet made itself. Zero if it sold more than it bought: then its cost is unknown. */
export const multiple = (p: Position) => (p.spent > 0n && sum(p.sells) <= sum(p.buys) ? Number((p.got * 1000n) / p.spent) / 1000 : 0);

/** Whether each claim is true for one wallet, given everything it did in the season. */
export const TRUE: Record<Claim, (ps: Position[]) => boolean> = {
  steady: (ps) => {
    const known = ps.filter(judged);
    return known.length >= HABIT && known.filter((p) => holds(p, 1)).length * 2 > known.length;
  },
  diamond: (ps) => ps.some((p) => holds(p, 2)),
  graduate: (ps) => ps.some((p) => holds(p, AT_GRADUATION)),
  early: (ps) => ps.some((p) => p.launch.graduated && p.rank < EARLY),
  wins: (ps) => ps.filter((p) => multiple(p) > 1).length >= WINS,
  x2: (ps) => ps.some((p) => multiple(p) >= 2),
};

export const byWallet = (positions: Position[]): Map<string, Position[]> => Map.groupBy(positions, (p) => p.wallet);

/**
 * Transactions a wallet must have sent before its first buy of the season. A newer one was most likely made for these
 * buys: bots that make a launch look popular fill it with hundreds of fresh wallets that buy once and hold.
 */
export const SENT = 10;
/** Launches two wallets must have in common, unless they bought exactly the same ones, before they count as one. */
export const SHARED = 5;

/**
 * Wallets that bought exactly the same launches, two or more, or much the same: at least SHARED in common, and at least
 * half of all the launches either one bought. One person or one bot runs those, and a list that counted them all would
 * claim a bigger crowd than it has. Of each group the wallet that bought first stays, so that copying somebody's buys
 * later cannot push them off a list. Returns the others.
 */
export function copies(wallets: Map<string, Position[]>): Set<string> {
  const ids = [...wallets.keys()], n = ids.length;
  const sets = ids.map((w) => new Set(wallets.get(w)!.map((p) => p.launch.token)));
  const up = ids.map((_, i) => i);
  const top = (i: number): number => (up[i] === i ? i : (up[i] = top(up[i])));
  const join = (a: number, b: number) => void (up[top(a)] = top(b));
  const many = ids.map((_, i) => i).filter((i) => sets[i].size > 1);
  for (const same of Map.groupBy(many, (i) => [...sets[i]].sort().join()).values()) for (const i of same) join(i, same[0]);
  const buyers = new Map<string, number[]>();
  for (const i of many) if (sets[i].size >= SHARED) for (const token of sets[i]) buyers.get(token)?.push(i) ?? buyers.set(token, [i]);
  const both = new Map<number, number>(); // launches in common, for each pair i < j, at i * n + j
  for (const b of buyers.values()) for (let x = 0; x < b.length; x++) for (let y = x + 1; y < b.length; y++) both.set(b[x] * n + b[y], (both.get(b[x] * n + b[y]) ?? 0) + 1);
  for (const [pair, common] of both) {
    const i = Math.floor(pair / n), j = pair % n;
    if (common >= SHARED && 2 * common >= sets[i].size + sets[j].size - common) join(i, j);
  }
  const first = (i: number) => Math.min(...wallets.get(ids[i])!.map((p) => p.first));
  const out = new Set<string>();
  for (const group of Map.groupBy(many, top).values()) {
    if (group.length < 2) continue;
    const keep = group.reduce((a, b) => (first(b) < first(a) || (first(b) === first(a) && ids[b] < ids[a]) ? b : a));
    for (const i of group) if (i !== keep) out.add(ids[i]);
  }
  return out;
}

/** The wallets a claim is true for. `skip` drops addresses that cannot sign (contracts), new wallets and copies. */
export function listFor(wallets: Map<string, Position[]>, token: string, claim: Claim, skip: (wallet: string) => boolean = () => false): string[] {
  const out: string[] = [];
  for (const [wallet, all] of wallets) {
    const ps = token === ALL ? all : all.filter((p) => p.launch.token === token);
    if (ps.length && !skip(wallet) && TRUE[claim](ps)) out.push(wallet);
  }
  return out;
}
