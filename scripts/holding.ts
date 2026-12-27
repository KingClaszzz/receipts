// Did a buyer still have the tokens 10 minutes, an hour and a day later, and when the launch graduated? Sale events
// cannot answer that: many people sell through a trading bot's contract, and the event then names the contract. So this
// asks a node that keeps old balances. Results go to data/holding.ndjson, and a second run asks only what is missing.
import { HOLDS, leftByEvents, readAt, sum } from '../src/core/record.ts';
import { append, coverage, HOLDING, record } from './store.ts';

// Public nodes that keep old balances, and how much each takes: questions in one request, requests at once, and the
// shortest time one request may take. Sentio allows 1,200 questions a minute.
const NODES = process.env.ARCHIVE_RPC
  ? [{ url: process.env.ARCHIVE_RPC, batch: 20, lanes: 2, gap: 100 }]
  : [
      { url: 'https://bsc-mainnet.public.blastapi.io', batch: 20, lanes: 2, gap: 250 },
      { url: 'https://bsc.rpc.sentio.xyz', batch: 5, lanes: 1, gap: 330 },
    ];

type Ask = { token: string; wallet: string; step: number; block: number; want: bigint };
/** The share of its tokens a wallet still had, in percent, or -1 if the token does not answer. */
async function ask(url: string, part: Ask[]): Promise<number[]> {
  const body = part.map((a, id) => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to: a.token, data: '0x70a08231' + a.wallet.slice(2).padStart(64, '0') }, '0x' + a.block.toString(16)] }));
  let text = '';
  for (const wait of [1, 2, 4, 8, 16, 30]) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
      text = await res.text();
      const answers = JSON.parse(text) as { id: number; result?: string }[];
      if (Array.isArray(answers) && answers.length === part.length && answers.every((a) => a.result && a.result !== '0x'))
        return answers.sort((a, b) => a.id - b.id).map((a, i) => Math.min(999, Number((BigInt(a.result!) * 100n) / part[i].want)));
      if (/revert|"0x"/.test(text)) break; // asking again will not help
    } catch (err) {
      text = String(err);
    }
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  if (part.length > 1) return (await Promise.all(part.map((a) => ask(url, [a])))).flat();
  if (/revert|"0x"/.test(text)) return [-1];
  throw new Error(`${text.slice(0, 200)} for ${JSON.stringify(body[0].params)}`);
}

// One step at a time: whoever let go within ten minutes does not need the later questions.
const [from, to] = coverage().at(-1)!;
for (const [step, name] of ['ten minutes', 'an hour', 'a day', 'graduation'].entries()) {
  const todo: Ask[] = [];
  for (const p of record(from, to).positions) {
    const block = readAt(p, step);
    if (block === undefined || block > to || p.kept[step] !== undefined) continue;
    if (leftByEvents(p, block) >= HOLDS) todo.push({ token: p.launch.token, wallet: p.wallet, step, block, want: sum(p.buys, block) });
  }
  console.log(`${name}: ${todo.length} balances to read`);
  let done = 0;
  const total = todo.length;
  await Promise.all(
    NODES.flatMap((n) => Array.from({ length: n.lanes }, () => n)).map(async ({ url, batch, gap }) => {
      for (let part; (part = todo.splice(0, batch)).length; ) {
        const pause = new Promise((r) => setTimeout(r, gap));
        const got = await ask(url, part);
        append(HOLDING, part.map((a, i) => [a.token, a.wallet, a.step, got[i]]));
        const before = Math.floor(done / 5000);
        done += part.length;
        if (Math.floor(done / 5000) > before) console.log(`  ${done} of ${total}`);
        await pause;
      }
    }),
  );
}
