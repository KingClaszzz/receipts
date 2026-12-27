// Reads what the collector stored. Shared by the list builder, the audit and the balance reader.
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { AT_GRADUATION, HOLDS, leftByEvents, readAt, replay } from '../src/core/record.ts';
import type { Row } from '../src/core/sources.ts';

export const DATA = process.env.DATA_DIR ?? 'data';
export const LISTS = process.env.LISTS_DIR ?? 'public/lists';
export const HOLDING = `${DATA}/holding.ndjson`;

/** Which of these addresses are contracts. A contract has no key, so it could never make a card. */
export async function contracts(addresses: string[]): Promise<Set<string>> {
  const file = `${DATA}/code.ndjson`;
  const known = new Map(lines<[string, number]>(file));
  let ask = addresses.filter((a) => !known.has(a));
  for (let round = 0; ask.length; round++) {
    if (round === 6) throw new Error(`The node did not answer for ${ask.length} addresses. Run this again.`);
    if (round) await new Promise((r) => setTimeout(r, round * 2000));
    const parts = Array.from({ length: Math.ceil(ask.length / 50) }, (_, i) => ask.slice(i * 50, i * 50 + 50));
    const lane = async () => {
      for (let part; (part = parts.shift()); ) {
        const body = part.map((a, id) => ({ jsonrpc: '2.0', id, method: 'eth_getCode', params: [a, 'latest'] }));
        const res = await fetch('https://bsc-rpc.publicnode.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json(), () => []);
        const rows = (Array.isArray(res) ? (res as { id: number; result?: string }[]) : []).filter((r) => r.result).map(({ id, result }): [string, number] => [part[id], result === '0x' || result!.startsWith('0xef0100') ? 0 : 1]); // ef0100: a wallet that borrows code and still signs with its key
        append(file, rows);
        for (const [a, contract] of rows) known.set(a, contract);
      }
    };
    await Promise.all([lane(), lane(), lane()]);
    ask = ask.filter((a) => !known.has(a));
  }
  return new Set(addresses.filter((a) => known.get(a)));
}

/** One JSON value per line. */
export const lines = <T>(file: string): T[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const append = (file: string, rows: unknown[]) => appendFileSync(file, rows.map((r) => JSON.stringify(r) + '\n').join(''));

/** Stretches of blocks with nothing missing, oldest first. */
export const coverage = (): [number, number][] => JSON.parse(readFileSync(`${DATA}/coverage.json`, 'utf8'));

/** Every stored event of blocks from..to, in chain order. */
export function events(from: number, to: number): Row[] {
  const rows: Row[] = [];
  for (const f of readdirSync(`${DATA}/events`).sort((a, b) => parseInt(a) - parseInt(b))) {
    if (parseInt(f) + 100_000 <= from || parseInt(f) > to) continue;
    for (const line of readFileSync(`${DATA}/events/${f}`, 'utf8').split('\n')) if (line) rows.push(JSON.parse(line));
  }
  return rows;
}

/**
 * Every launch and position of blocks from..to, with what the balance readings say. `missing` counts the readings that
 * are due but not in the data yet.
 */
export function record(from: number, to: number) {
  const { launches, positions } = replay(events(from, to), from, to);
  const read = new Map(lines<[string, string, number, number]>(HOLDING).map(([token, wallet, step, kept]) => [token + wallet + step, kept]));
  let missing = 0;
  for (const p of positions)
    for (let step = 0; step < 4; step++) {
      const block = readAt(p, step);
      if (block === undefined || block > to) continue;
      const before = step > 0 && step < AT_GRADUATION ? p.kept[step - 1] : HOLDS;
      if (before === undefined) continue; // cannot be judged without the reading before
      if (before < HOLDS) p.kept[step] = 0; // had let go already; buying back later does not undo it
      else if (leftByEvents(p, block) < HOLDS) p.kept[step] = leftByEvents(p, block); // its own sales show it
      else {
        const kept = read.get(p.launch.token + p.wallet + step);
        if (kept === undefined) missing++;
        else if (kept >= 0) p.kept[step] = kept; // -1: the token does not answer
      }
    }
  return { launches, positions, missing };
}
