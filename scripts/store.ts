// Reads what the collector stored. Shared by the list builder, the audit and the balance reader.
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { copies, SENT } from '../src/core/claims.ts';
import { AT_GRADUATION, HOLDS, leftByEvents, readAt, replay, type Position } from '../src/core/record.ts';
import type { Row } from '../src/core/sources.ts';

export const DATA = process.env.DATA_DIR ?? 'data';
export const LISTS = process.env.LISTS_DIR ?? 'public/lists';
export const HOLDING = `${DATA}/holding.ndjson`;

// Public nodes that keep old state, and how much each takes: questions in one request, requests at once, and the shortest
// time one request may take. Sentio allows 1,200 questions a minute.
export const ARCHIVE = process.env.ARCHIVE_RPC
  ? [{ url: process.env.ARCHIVE_RPC, batch: 20, lanes: 2, gap: 100 }]
  : [
      { url: 'https://bsc-mainnet.public.blastapi.io', batch: 20, lanes: 2, gap: 250 },
      { url: 'https://bsc.rpc.sentio.xyz', batch: 5, lanes: 1, gap: 330 },
    ];

/**
 * Wallets that had sent fewer than SENT transactions before their first buy of the season. The answers go to
 * data/sent.ndjson, so a second run asks only about wallets it has not seen.
 */
export async function fresh(wallets: Map<string, Position[]>): Promise<Set<string>> {
  const file = `${DATA}/sent.ndjson`;
  const known = new Map(lines<[string, number, number]>(file).map(([wallet, block, sent]) => [`${wallet} ${block}`, sent]));
  const asks = [...wallets].map(([wallet, ps]) => ({ wallet, block: Math.min(...ps.map((p) => p.first)) - 1 }));
  let todo = asks.filter((a) => !known.has(`${a.wallet} ${a.block}`));
  if (todo.length) console.log(`transactions sent before the first buy: ${todo.length} wallets to ask about`);
  for (let round = 0; todo.length; round++) {
    if (round === 6) throw new Error(`No node answered for ${todo.length} wallets. Run this again.`);
    if (round) await new Promise((r) => setTimeout(r, round * 2000));
    const queue = [...todo];
    await Promise.all(
      ARCHIVE.flatMap((n) => Array.from({ length: n.lanes }, () => n)).map(async ({ url, batch, gap }) => {
        for (let part; (part = queue.splice(0, batch)).length; ) {
          const pause = new Promise((r) => setTimeout(r, gap));
          const body = part.map((a, id) => ({ jsonrpc: '2.0', id, method: 'eth_getTransactionCount', params: [a.wallet, '0x' + a.block.toString(16)] }));
          const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) }).then((r) => r.json(), () => null).catch(() => null);
          const rows = (Array.isArray(res) ? (res as { id: number; result?: string }[]) : []).filter((r) => /^0x[0-9a-f]+$/i.test(r.result ?? '') && part[r.id]).map(({ id, result }): [string, number, number] => [part[id].wallet, part[id].block, Number(result)]);
          append(file, rows);
          for (const [wallet, block, sent] of rows) known.set(`${wallet} ${block}`, sent);
          await pause;
        }
      }),
    );
    todo = todo.filter((a) => !known.has(`${a.wallet} ${a.block}`));
  }
  return new Set(asks.filter((a) => known.get(`${a.wallet} ${a.block}`)! < SENT).map((a) => a.wallet));
}

/** Who stays off every list besides contracts: new wallets, and copies of an earlier wallet among the rest. */
export async function leftOut(wallets: Map<string, Position[]>) {
  const young = await fresh(wallets);
  const same = copies(new Map([...wallets].filter(([w]) => !young.has(w))));
  return { young, same, skip: (w: string) => young.has(w) || same.has(w) };
}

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
