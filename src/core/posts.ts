// What the same facts give away when somebody just posts them. A post has no address in it, but the record is public, so
// anyone can look up which wallets the words fit. This counts them, for the most careful way to say each thing.
import { judged, multiple, WINS, type Claim } from './claims.ts';
import { AT_GRADUATION, HOLDS, type Position } from './record.ts';

/** Times the money the way people post it: two decimals. */
export const asPosted = (times: number) => times.toFixed(2);

export type Post = {
  /** Wallets the words fit, the writer included. */
  fits: number;
  /** The launches they name. */
  tokens: string[];
};

/** Takes every wallet of a season. The answer tells what a wallet gives away by saying in words what a card says. */
export function posts(wallets: Map<string, Position[]>): (wallet: string, claim: Claim) => Post {
  const who = new Map<string, Set<string>>();
  const add = (words: string, wallet: string) => who.set(words, (who.get(words) ?? new Set()).add(wallet));
  const fit = (words: string) => who.get(words)!;
  const habit = (ps: Position[]) => {
    const known = ps.filter(judged);
    return `held ${known.filter((p) => (p.kept[1] ?? 0) >= HOLDS).length} of ${known.length}`;
  };
  /** What can be said about one buy, by card. */
  const says: Partial<Record<Claim, (p: Position) => string | false>> = {
    diamond: (p) => (p.kept[2] ?? 0) >= HOLDS && `a day ${p.launch.token}`,
    graduate: (p) => (p.kept[AT_GRADUATION] ?? 0) >= HOLDS && `graduated ${p.launch.token}`,
    x2: (p) => multiple(p) >= 2 && `${asPosted(multiple(p))}x ${p.launch.token}`,
    wins: (p) => multiple(p) > 1 && `up ${p.launch.token}`,
  };
  for (const [wallet, ps] of wallets) {
    add(habit(ps), wallet);
    for (const p of ps) for (const say of Object.values(says)) if (say(p)) add(say(p) as string, wallet);
  }
  return (wallet, claim) => {
    const ps = wallets.get(wallet)!;
    if (claim === 'steady') return { fits: fit(habit(ps)).size, tokens: [] };
    // A place in the queue belongs to one wallet.
    if (claim === 'early') return { fits: 1, tokens: [ps.filter((p) => p.launch.graduated).sort((a, b) => a.rank - b.rank)[0].launch.token] };
    const widest = ps.filter(says[claim]!).map((p) => ({ token: p.launch.token, set: fit(says[claim]!(p) as string) })).sort((a, b) => b.set.size - a.set.size);
    const named = widest.slice(0, claim === 'wins' ? WINS : 1);
    return { fits: named.map((n) => n.set).reduce((a, b) => a.intersection(b)).size, tokens: named.map((n) => n.token) };
  };
}
