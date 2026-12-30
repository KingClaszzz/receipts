// Two ways to check our lists.
//   npm run audit                Is what we say about wallets true? Picks random buys from the published records and reads
//                                the balances behind them from the chain. Seconds, and needs nothing but a public node.
//                                SITE=https://... checks the records a site serves instead of the ones in this folder.
//   npm run audit -- <root>      Did we leave anyone out, or add anyone? Rebuilds one list from your own copy of the
//                                data (npm run collect, then npm run holding) and compares every wallet.
// Exits 1 if anything differs.
import { readFileSync } from 'node:fs';
import { pad, toEventSelector, toHex, type Hex } from 'viem';
import { byWallet, listFor, type Claim } from '../src/core/claims.ts';
import { AFTER, HOLDS } from '../src/core/record.ts';
import { order, tree } from '../src/core/tree.ts';
import type { Records } from '../src/web/data.ts';
import { contracts, coverage, leftOut, LISTS, record } from './store.ts';

const read = async (file: string) => (process.env.SITE ? (await fetch(`${process.env.SITE}/lists/${file}`)).json() : JSON.parse(readFileSync(`${LISTS}/${file}`, 'utf8')));

async function full(root: string) {
  const list = await read(`${root}.json`);
  if (!coverage().some(([a, b]) => a <= list.from && list.to <= b)) throw new Error(`Your data does not cover blocks ${list.from} to ${list.to}.`);
  const { positions, missing } = record(list.from, list.to);
  if (missing) throw new Error(`${missing} balances are missing. Run: npm run holding`);
  const wallets = byWallet(positions);
  const found = listFor(wallets, list.token, list.claim as Claim, (await leftOut(wallets)).skip);
  const code = await contracts(found);
  const mine = order(found.filter((w) => !code.has(w))), theirs = order(list.wallets);
  const rootOf = (members: string[]) => toHex(tree(members, list).root, { size: 32 });
  console.log(`${list.claim} on ${list.token}, blocks ${list.from} to ${list.to}\npublished ${theirs.length} wallets, root ${rootOf(theirs)}\nrebuilt   ${mine.length} wallets, root ${rootOf(mine)}`);
  for (const w of mine) if (!theirs.includes(w)) console.log(`left out of the published list: ${w}`);
  for (const w of theirs) if (!mine.includes(w)) console.log(`on the published list, but not earned: ${w}`);
  return rootOf(mine) === root;
}

// Public nodes that still know old balances. The next one is asked when one does not answer.
const NODES = process.env.ARCHIVE_RPC ? [process.env.ARCHIVE_RPC] : ['https://bsc-mainnet.public.blastapi.io', 'https://bsc.rpc.sentio.xyz', 'https://bsc.api.pocket.network'];
async function ask<T>(method: string, params: unknown[]): Promise<T> {
  for (let i = 0; i < 9; i++) {
    const res = await fetch(NODES[i % NODES.length], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) }).then((r) => r.json() as Promise<{ result?: T; error?: { message: string } }>).catch(() => null);
    if (res?.result !== undefined) return res.result;
    if (res?.error?.message.includes('revert')) return '0x' as T; // a token that will not say counts as nothing held
    await new Promise((r) => setTimeout(r, 300 * i));
  }
  throw new Error('No node answered. Set ARCHIVE_RPC to one that keeps old state.');
}
const balance = async (token: string, wallet: string, block: number) => BigInt((await ask<Hex>('eth_call', [{ to: token, data: '0x70a08231' + wallet.slice(2).padStart(64, '0') }, toHex(block)])).padEnd(3, '0'));

/** Tokens a wallet received from block `from` to `to`. Slow, and only needed for one that bought more than once. */
async function received(token: string, wallet: string, from: number, to: number): Promise<bigint> {
  const topics = [toEventSelector('Transfer(address,address,uint256)'), null, pad(wallet as Hex)];
  let sum = 0n;
  for (let a = from; a <= to; a += 100) for (const log of await ask<{ data: Hex }[]>('eth_getLogs', [{ address: token, topics, fromBlock: toHex(a), toBlock: toHex(Math.min(a + 99, to)) }])) sum += BigInt(log.data);
  return sum;
}

async function spot(wanted = 25) {
  const { season } = await read('index.json');
  const { from, tokens, wallets }: Records = await read('records.json');
  let picked = 0, same = 0;
  const lane = async () => {
    while (picked < wanted) {
      const [wallet, trades] = wallets[Math.floor(Math.random() * wallets.length)], pick = 8 * Math.floor((Math.random() * trades.length) / 8);
      const [at, since, , , ...kept] = trades.slice(pick, pick + 8) as number[], first = from + since;
      const step = [2, 1, 0].find((k) => kept[k] !== null && (k === 0 || kept[k - 1] >= HOLDS)); // the last reading that was really taken
      if (step === undefined || first + AFTER[step] > season.to || picked++ >= wanted) continue;
      const token = tokens[at][0], then = first + AFTER[step], said = kept[step] >= HOLDS;
      const [before, after, left] = await Promise.all([first - 1, first, then].map((block) => balance(token, wallet, block)));
      const has = (bought: bigint) => left * 100n >= bought * BigInt(HOLDS);
      // A buy that was sold in its own block is gone from the balance after it, so that one is read from its transfers.
      const bought = after > before ? after - before : await received(token, wallet, first, first);
      const held = has(bought) && (said || has(await received(token, wallet, first, then)));
      const ok = bought > 0n && held === said;
      if (ok) same++;
      console.log(`${ok ? 'same     ' : 'DIFFERENT'}  ${wallet} bought ${token} in block ${first}, ${held ? 'held' : 'gone'} after ${['ten minutes', 'an hour', 'a day'][step]}`);
    }
  };
  await Promise.all([lane(), lane(), lane()]);
  console.log(`${same} of ${wanted} random buys match the chain.`);
  return same === wanted;
}

process.exit((await (process.argv[2] ? full(process.argv[2]) : spot())) ? 0 : 1);
