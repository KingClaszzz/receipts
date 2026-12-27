// Fetch Four.meme's public trade events and keep them in data/events. Read only: it sends no transaction.
//   npm run collect              whatever is missing between DAYS ago (default 14) and now
//   npm run collect -- <root>    exactly the blocks one published list was made from, to rebuild it
// Newest blocks come first, and it picks up where an earlier run stopped. Set RPC to use your own node instead of the
// public ones.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FILTERS, toRow, type Row } from '../src/core/sources.ts';
import { DATA, LISTS } from './store.ts';

// Public nodes that serve old logs without a key. For each: the most blocks one call may cover, how many calls fit in
// one request, how many requests may be open at once, and the pause between them. A node that says "too many" is left
// alone for a while.
const NODES = process.env.RPC
  ? [{ url: process.env.RPC, span: Number(process.env.SPAN || 1000), calls: 1, lanes: 2, gap: 150 }]
  : [
      { url: 'https://bsc.rpc.sentio.xyz', span: 100, calls: 5, lanes: 4, gap: 100 },
      { url: 'https://bsc.api.pocket.network', span: 500, calls: 1, lanes: 1, gap: 1050 },
      { url: 'https://56.rpc.thirdweb.com', span: 1000, calls: 1, lanes: 1, gap: 1800 },
    ];
const DAYS = Number(process.env.DAYS || 14);
const PER_DAY = 192_000; // BSC makes a block every 0.45 s
const FILE = 100_000; // blocks per file
const SLICE = 20_000; // blocks fetched before saving
const hex = (n: number) => '0x' + n.toString(16);
const filter = { address: FILTERS.map((f) => f.address), topics: [FILTERS.flatMap((f) => f.topics[0])] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type RawLog = Parameters<typeof toRow>[0];
class Busy extends Error {}
class TooMuch extends Error {}

/** Ask one method with several sets of parameters in one request. Every call has to succeed. */
async function ask<T>(url: string, method: string, calls: unknown[][]): Promise<T[]> {
  const body = calls.map((params, id) => ({ jsonrpc: '2.0', id, method, params }));
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.length === 1 ? body[0] : body), signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  let answers: { result?: T; error?: unknown }[] = [];
  try {
    answers = [JSON.parse(text)].flat();
  } catch {}
  if (answers.length === calls.length && answers.every((a) => a.result !== undefined && a.result !== null)) return answers.map((a) => a.result as T);
  const why = JSON.stringify(answers.find((a) => a.error)?.error ?? text).slice(0, 200);
  if (/size exceeded|narrow the block|more than|too large|limit of/i.test(why)) throw new TooMuch(why);
  throw new Busy(`${res.status} ${why}`);
}

mkdirSync(`${DATA}/events`, { recursive: true });
const coverFile = `${DATA}/coverage.json`;
let cover: [number, number][] = existsSync(coverFile) ? JSON.parse(readFileSync(coverFile, 'utf8')) : [];

const list = process.argv[2] ? (JSON.parse(readFileSync(`${LISTS}/${process.argv[2]}.json`, 'utf8')) as { from: number; to: number }) : null;
const head = list?.to ?? Number((await ask<string>('https://bsc-rpc.publicnode.com', 'eth_blockNumber', [[]]))[0]) - 15; // behind the tip, where reorgs end
const first = list?.from ?? head - DAYS * PER_DAY;
// The slices still missing, newest first.
const todo: [number, number][] = [];
for (let end = head; end >= first; ) {
  const inside = cover.find(([a, b]) => a <= end && end <= b);
  if (inside) {
    end = inside[0] - 1;
    continue;
  }
  const floor = Math.max(first, ...cover.filter(([, b]) => b < end).map(([, b]) => b + 1));
  const start = Math.max(floor, Math.floor(end / SLICE) * SLICE);
  todo.push([start, end]);
  end = start - 1;
}
const missing = todo.reduce((n, [a, b]) => n + b - a + 1, 0);
console.log(`${missing.toLocaleString('en')} blocks to fetch, ${hex(first)} to ${hex(head)}`);

let done = 0;
for (const [from, to] of todo) {
  const rows: Row[] = [];
  let queue: [number, number][] = [[from, to]];
  let open = 0;
  let failures = 0;
  // Each node takes the next piece it can handle. A piece that fails goes back into the queue.
  await Promise.all(
    NODES.flatMap((n) => Array.from({ length: n.lanes }, () => n)).map(async ({ url, span, calls, gap }) => {
      while (queue.length || open) {
        const next = queue.shift();
        if (!next) {
          await sleep(200);
          continue;
        }
        const [a, end] = next;
        const b = Math.min(end, a + span * calls - 1);
        if (b < end) queue.unshift([b + 1, end]);
        const started = Date.now();
        open++;
        try {
          const parts: unknown[][] = [];
          for (let x = a; x <= b; x += span) parts.push([{ ...filter, fromBlock: hex(x), toBlock: hex(Math.min(b, x + span - 1)) }]);
          for (const l of (await ask<RawLog[]>(url, 'eth_getLogs', parts)).flat()) {
            const r = toRow(l);
            if (r) rows.push(r);
          }
        } catch (err) {
          if (err instanceof TooMuch && b > a) queue.push([a, (a + b) >> 1], [((a + b) >> 1) + 1, b]);
          else {
            queue.push([a, b]);
            if (++failures > 400) throw err;
            await sleep(err instanceof Busy ? 8_000 : 2_000);
          }
        } finally {
          open--;
        }
        await sleep(Math.max(0, gap - (Date.now() - started)));
      }
    }),
  );

  // Add them to the file of their 100,000 blocks. An event is identified by its block and log index.
  const name = `${DATA}/events/${Math.floor(from / FILE) * FILE}.ndjson`;
  const all = new Map<string, Row>();
  if (existsSync(name)) for (const line of readFileSync(name, 'utf8').split('\n')) if (line) ((r: Row) => all.set(`${r[0]}:${r[1]}`, r))(JSON.parse(line));
  for (const r of rows) all.set(`${r[0]}:${r[1]}`, r);
  writeFileSync(name, [...all.values()].sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((r) => JSON.stringify(r) + '\n').join(''));

  // Only now do these blocks count as covered.
  cover = [...cover, [from, to] as [number, number]].sort((x, y) => x[0] - y[0]).reduce<[number, number][]>((m, c) => {
    const l = m.at(-1);
    if (l && c[0] <= l[1] + 1) l[1] = Math.max(l[1], c[1]);
    else m.push([...c]);
    return m;
  }, []);
  writeFileSync(coverFile, JSON.stringify(cover));
  done += to - from + 1;
  console.log(`${((100 * done) / missing).toFixed(1)}%  blocks ${from} to ${to}: ${rows.length} events`);
}
console.log(`Covered: ${cover.map(([a, b]) => `${a}-${b}`).join(', ')}`);
