// The published lists and records, and how they read in words.
import { useEffect, useState } from 'react';
import { toHex } from 'viem';
import type { Request } from '../core/answer.ts';
import { ALL, CLAIMS, type Claim } from '../core/claims.ts';
import { PRACTICE, PRACTICE_ON } from '../core/practice.ts';
import { order, tree } from '../core/tree.ts';
import type { Trades } from '../core/words.ts';

const BASE: string = import.meta.env.VITE_LISTS ?? '/lists';
export const REPO = 'https://github.com/KingClaszzz/receipts';

export type Entry = readonly [root: string, size: number];
/** How a launch started. `own` and `taken` are percent of a billion tokens, bought by the creator and by others in the block the coin was made in. */
export type Start = [token: string, symbol: string, own: number, others: number, taken: number, later: number];
export type Group = { wallets: number; buys: number; gone: number };
export type Lists = Partial<Record<Claim, Entry>>;
export type TokenRow = { token: string; name: string; symbol: string; graduated: number; buyers: number; lists: Lists };
export type Index = {
  season: { id: string; name: string; closed: boolean; from: number; to: number; time: number };
  launches: number;
  bought: number;
  graduated: number;
  buys: number;
  wallets: number;
  /** Of the buys old enough to judge, how many still had the tokens after ten minutes, an hour and a day. */
  kept: { read: number; held: number }[];
  /** Wallets judged on their first days of the month, and how many of their later buys were gone within ten minutes. */
  study: { days: number } & Record<'everyone' | 'steady' | 'winners', Group & { first: Group }>;
  /** Real buys in the first minutes of a launch, and how many of them were gone ten minutes later. */
  rush: { minutes: number; buys: number; gone: number }[];
  /** Of the launches that `others` wallets or more came to later, those with somebody besides the creator in the very first block, and the share of a billion tokens that these took in the middle one. */
  start: { others: number; busy: number; early: number; taken: number; example?: Start };
  /** Trades with a profit, and how many of them are the only one of their launch with that result to two decimals. For each
   * card: how many wallets fit the same fact in a post, for the wallet in the middle. */
  posts: { wins: number; alone: number; big: { wins: number; alone: number }; cards: Partial<Record<Claim, { middle: number; alone: number }>> };
  /** Wallets left out because they bought the same launches as an earlier one, or much the same. */
  copies: number;
  /** Wallets left out because they had sent fewer than 10 transactions before their first buy. */
  young: number;
  all: Lists;
  practice: Lists;
  pass: { list: string; size: number } | null;
  tokens: TokenRow[];
};
/** What a wallet would give away by posting a fact instead of sealing it. `about` holds the launches the post would name. */
export type Said = { claim: Claim; fits?: number; about: Trade[] };
/** `replaced` is the day a list was replaced by one made with stricter rules: the lists of 26 December that still counted bots. */
export type List = { token: string; claim: Claim; from: number; to: number; time: number; name?: string; symbol?: string; practice?: true; replaced?: string; wallets: string[] };

const json = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};
let index: Promise<Index> | undefined;
export const getIndex = () => (index ??= json(`${BASE}/index.json`));
let trades: Promise<Trades> | undefined;
/** Every trade of the month, for counting whom a post fits. Loaded whole, so that the host learns nothing about the post. */
export const getTrades = () => (trades ??= json(`${BASE}/trades.json`).catch((e) => ((trades = undefined), Promise.reject(e))));
let starts: Promise<Start[]> | undefined;
/** How every launch of the month started. */
export const getStarts = (): Promise<Start[]> => (starts ??= json(`${BASE}/starts.json`).catch((e) => ((starts = undefined), Promise.reject(e))));
export const listUrl = (root: string) => `${BASE}/${root}.json`;

export function useIndex(): Index | null | 'failed' {
  const [state, setState] = useState<Index | null | 'failed'>(null);
  useEffect(() => {
    getIndex().then(setState, () => setState('failed'));
  }, []);
  return state;
}

/** The list with this root, or null. A file is only believed if its wallets and rule really give that root. */
export function getList(root: string): Promise<List | null> {
  const known = loaded.get(root) ?? loadList(root);
  loaded.set(root, known);
  known.then((list) => list || loaded.delete(root));
  return known;
}
const loaded = new Map<string, Promise<List | null>>();
async function loadList(root: string): Promise<List | null> {
  try {
    const list: List = await json(listUrl(root));
    return toHex(tree(list.wallets, list).root, { size: 32 }) === root ? list : null;
  } catch {
    return null;
  }
}

/** One launch in a wallet's record. `kept` is the percent it still had after ten minutes, an hour, a day, and when the launch graduated. */
export type Trade = { symbol: string; name: string; token?: string; graduated: boolean; first?: number; rank: number; times: number; kept: (number | null)[] };
export type OnList = { claim: Claim; token: string; symbol?: string };
export type WalletRecord = { address: string; practice?: true; left?: 'copy' | 'new'; trades: Trade[]; on: OnList[]; said: Said[] };

/** Every wallet of the month in one file: its address, eight numbers for each trade, the lists it is on, what a post would give away. */
export type Records = { from: number; tokens: [token: string, symbol: string, name: string, graduated: 0 | 1][]; wallets: [address: string, trades: (number | null)[], on: [Claim, number?][], said: [Claim, fits: number, ...tokens: number[]][], left: 0 | 1 | 2][] };
let records: Promise<Records> | undefined;
/**
 * Everybody loads the same file, and nothing after it until a card is stored. Which file a visitor asks for would say
 * something about the wallet: 256 smaller ones, together with the lists, were enough to tell four in ten apart.
 */
export const getRecords = (): Promise<Records> => (records ??= json(`${BASE}/records.json`).catch((e) => ((records = undefined), Promise.reject(e))));

/** What a wallet did this season. */
export async function getRecord(address: string): Promise<WalletRecord> {
  const at = address.toLowerCase();
  const { from, tokens, wallets } = await getRecords();
  if (at === PRACTICE.address.toLowerCase()) return practiceRecord;
  const [, rows, on, said, left] = wallets.find(([wallet]) => wallet === at) ?? [at, [], [], [], 0];
  const trades: Trade[] = [];
  for (let i = 0; i < rows.length; i += 8) {
    const [t, first, rank, times, ...kept] = rows.slice(i, i + 8) as [number, number, number, number, ...(number | null)[]];
    trades.push({ token: tokens[t][0], symbol: tokens[t][1], name: tokens[t][2], graduated: !!tokens[t][3], first: from + first, rank, times, kept });
  }
  return {
    address: at,
    left: left === 1 ? 'copy' : left === 2 ? 'new' : undefined,
    trades,
    said: said.map(([claim, fits, ...ts]) => ({ claim, fits, about: ts.map((t) => trades.find((trade) => trade.token === tokens[t][0])!) })),
    on: on.map(([claim, t]) => (t === undefined ? { claim, token: ALL } : { claim, token: tokens[t][0], symbol: tokens[t][1] })),
  };
}

/** The wallets on a list, from the same file, so that the host does not learn which list was needed. */
export async function membersOf({ claim, token }: Pick<OnList, 'claim' | 'token'>, practice?: boolean): Promise<string[]> {
  const { tokens, wallets } = await getRecords();
  const at = token === ALL ? undefined : tokens.findIndex((t) => t[0] === token);
  const on = wallets.filter(([, , lists]) => lists.some(([c, t]) => c === claim && t === at)).map(([wallet]) => wallet);
  return order(practice ? [...on, PRACTICE.address.toLowerCase()] : on);
}

export const getPractice = () => practiceRecord;
const practiceRecord: WalletRecord = {
  // Its launches are made up, so nobody can count which wallets a post would fit.
  get said() {
    return PRACTICE_ON.map((claim) => ({ claim, about: claim === 'steady' ? [] : this.trades.slice(0, 1) }));
  },
  address: PRACTICE.address.toLowerCase(),
  practice: true,
  on: PRACTICE_ON.map((claim) => ({ claim, token: ALL })),
  trades: [
    { symbol: 'CAT', name: 'Practice Cat', graduated: true, rank: 40, times: 2.31, kept: [100, 100, 100, 100] },
    { symbol: 'FROG', name: 'Practice Frog', graduated: false, rank: 6, times: 1.18, kept: [100, 100, 0, null] },
    { symbol: 'DOG', name: 'Practice Dog', graduated: false, rank: 22, times: 0.64, kept: [100, 100, 0, null] },
    { symbol: 'MOON', name: 'Practice Moon', graduated: false, rank: 3, times: 0.92, kept: [0, 0, 0, null] },
    { symbol: 'GOAT', name: 'Practice Goat', graduated: false, rank: 11, times: 0.41, kept: [100, 100, 100, null] },
    { symbol: 'DUCK', name: 'Practice Duck', graduated: false, rank: 58, times: 0.87, kept: [100, 0, 0, null] },
    { symbol: 'BEAN', name: 'Practice Bean', graduated: false, rank: 17, times: 0.55, kept: [100, 100, 0, null] },
  ],
};

/** What a group asks its members for travels in the link, after the #, so it never reaches the server, and is stored nowhere. */
export type { Request };
/** Longest group name, in bytes, so that a member's name still fits next to it on the label. */
export const GROUP_MAX = 26;
export const askLink = ({ claim, token, group }: Request) => `${location.origin}/cards#${new URLSearchParams({ card: claim, ...(token === ALL ? {} : { launch: token }), for: group })}`;
/** Reads a request from the part after the #, or from the query of a link made before 29 December 2026. */
export function readRequest(hash: string, search = ''): Request | null {
  const q = new URLSearchParams(hash.replace(/^#/, '') || search);
  const claim = q.get('card') ?? '', token = q.get('launch')?.toLowerCase() ?? ALL, group = cut(q.get('for') ?? '', GROUP_MAX).trim();
  return claim in CLAIMS && (token === ALL || /^0x[0-9a-f]{40}$/.test(token)) && group ? { claim: claim as Claim, token, group } : null;
}

/** Without characters nobody can see. Some of them turn the text around them back to front. */
const seen = (text: string) => text.replace(/(?!\u200d)[\p{Cc}\p{Cf}]/gu, '');
/** Cut a text to so many bytes, without leaving half a character. */
export const cut = (text: string, bytes: number) => new TextDecoder().decode(new TextEncoder().encode(seen(text)).slice(0, bytes)).replace(/\uFFFD$/, '');

/** An address typed on another page, handed over in memory so that it never appears in a link. */
export const handover: { address?: string } = {};

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const number = (n: number) => n.toLocaleString('en-US');
export const percent = (part: number, whole: number) => (100 * part) / whole;
export const day = (seconds: number) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(seconds * 1000);
export const short = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;
export const month = (seconds: number) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(seconds * 1000);
/** Names can be anything, so cut them to what fits. */
export const trim = (text: string, max = 14) => ([...seen(text)].length > max ? [...seen(text)].slice(0, max - 1).join('') + '…' : seen(text));
/** Two launches can have the same name. Only the address tells them apart. */
export const launchUrl = (token: string) => `https://four.meme/token/${token}`;

/** A list in words. */
export const say = (claim: Claim, symbol?: string) => ({ name: CLAIMS[claim].name, line: CLAIMS[claim].line(symbol ? trim(symbol) : undefined) });
