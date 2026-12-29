// Does a wallet's record say anything about what it does next? Judge wallets on the first days of the season only, then
// look at what the same wallets did afterwards. No buy counts on both sides.
import { byWallet, copies, judged, TRUE } from '../src/core/claims.ts';
import { AFTER, HOLDS, type Position } from '../src/core/record.ts';

const DAY = 192_000; // blocks
const SECONDS = 86_400 / DAY; // for each block
export const RECORD_DAYS = 13;
const TWO_MINUTES = 267;

export function study(positions: Position[], from: number, young: Set<string>) {
  const split = from + RECORD_DAYS * DAY;
  const before = byWallet(positions.filter((p) => p.first + AFTER[1] < split));
  const same = copies(new Map([...before].filter(([w]) => !young.has(w))));
  const counts = (w: string) => before.has(w) && !young.has(w) && !same.has(w);
  const after = positions.filter((p) => p.first >= split && judged(p));
  const groups = {
    everyone: () => true,
    steady: (w: string) => counts(w) && TRUE.steady(before.get(w)!),
    winners: (w: string) => counts(w) && TRUE.wins(before.get(w)!),
  };
  const measure = (buys: Position[]) => ({
    wallets: new Set(buys.map((p) => p.wallet)).size,
    buys: buys.length,
    gone: buys.filter((p) => p.kept[0]! < HOLDS).length, // within ten minutes
  });
  return Object.fromEntries(
    Object.entries(groups).map(([name, belongs]) => {
      const mine = after.filter((p) => belongs(p.wallet));
      return [name, { ...measure(mine), first: measure(mine.filter((p) => p.first - p.launch.created <= TWO_MINUTES)) }];
    }),
  );
}

/** Real buys in the first minutes of December's launches, and how many were gone ten minutes later. For the lane planner. */
export const rush = (positions: Position[]) =>
  [1, 2, 5, 10, 15, 30, 60].map((minutes) => {
    const early = positions.filter((p) => judged(p) && (p.first - p.launch.created) * SECONDS <= minutes * 60);
    return { minutes, buys: early.length, gone: early.filter((p) => p.kept[0]! < HOLDS).length };
  });
