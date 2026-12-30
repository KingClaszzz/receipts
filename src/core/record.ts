// What a wallet did on Four.meme, worked out from public data. A position is one wallet on one launch.
import type { Row } from './sources.ts';

/** 0.1% of the usual supply of a billion. Smaller buys are dust: whole fleets of wallets make them by the thousand. */
export const REAL_BUY = 1_000_000n * 10n ** 18n;
/** Blocks after the first buy at which the wallet's balance is read: 10 minutes, an hour, a day. */
export const AFTER = [1_333, 8_000, 192_000];
/** The fourth reading is the block before the launch graduated. */
export const AT_GRADUATION = 3;
/** Percent of its tokens a wallet must still have to count as holding. The gap leaves room for a token's own fees. */
export const HOLDS = 95;

type Trades = [block: number, tokens: bigint][];
/** `own` is what the creator bought in the very block the coin was made in. */
export type Launch = { token: string; name: string; symbol: string; created: number; creator: string; own?: bigint; graduated?: number };
export type Position = {
  launch: Launch;
  wallet: string;
  /** Block of the first buy, and how many wallets had bought this launch before. */
  first: number;
  rank: number;
  /** Buys and sells on the curve that name this wallet. */
  buys: Trades;
  sells: Trades;
  spent: bigint;
  got: bigint;
  /** Percent of its tokens the wallet still had at each reading. Missing if that moment is not in the data yet. */
  kept: (number | undefined)[];
};

/** Tokens in these trades, up to a block. */
export const sum = (trades: Trades, until = Infinity) => trades.reduce((n, [block, x]) => (block <= until ? n + x : n), 0n);

/** The block at which reading `step` of a position is taken, if there is one. */
export const readAt = (p: Position, step: number) => (step < AT_GRADUATION ? p.first + AFTER[step] : p.launch.graduated && p.launch.graduated > p.first ? p.launch.graduated - 1 : undefined);

/** Percent of its tokens a wallet has left according to its own sales on the curve. The balance can only be lower. */
export const leftByEvents = (p: Position, block: number) => {
  const bought = sum(p.buys, block);
  return Number(((bought - sum(p.sells, block)) * 100n) / bought);
};

/** Every launch of blocks from..to, and every real buy on them by somebody other than the creator. */
export function replay(rows: Iterable<Row>, from: number, to: number): { launches: Map<string, Launch>; positions: Position[] } {
  const launches = new Map<string, Launch>();
  const at = new Map<string, Position>();
  const buyers = new Map<string, number>();
  for (const [block, , kind, token, wallet, amount, quote] of rows) {
    if (block < from || block > to) continue;
    if (kind === 'c') {
      launches.set(token, { token, name: amount, symbol: quote, created: block, creator: wallet });
      continue;
    }
    const launch = launches.get(token);
    if (!launch) continue; // created before this range: its first buys are missing
    if (kind === 'g') {
      launch.graduated ??= block;
      continue;
    }
    if (wallet === launch.creator) {
      if (kind === 'b' && block === launch.created) launch.own = (launch.own ?? 0n) + BigInt(amount);
      continue;
    }
    if (amount === '0') continue; // now and then the contract logs a buy of no tokens at all
    let p = at.get(token + wallet);
    if (!p) {
      if (kind === 's') continue; // it sold tokens it did not buy here
      const rank = buyers.get(token) ?? 0;
      buyers.set(token, rank + 1);
      at.set(token + wallet, (p = { launch, wallet, first: block, rank, buys: [], sells: [], spent: 0n, got: 0n, kept: [] }));
    }
    if (kind === 'b') p.buys.push([block, BigInt(amount)]), (p.spent += BigInt(quote));
    else p.sells.push([block, BigInt(amount)]), (p.got += BigInt(quote));
  }
  return { launches, positions: [...at.values()].filter((p) => sum(p.buys) >= REAL_BUY) };
}
