// Stores sealed cards, so that a link can be short. A sealed card is public and has no wallet in it. On Vercel the
// store is Vercel Blob; anywhere else it is this process's memory, which is enough to try the site.
import { createHash } from 'node:crypto';
import { head, put } from '@vercel/blob';

const memory = new Map();
/** Vercel sets the store's id when it is connected, and signs the function in by itself. No token is kept anywhere. */
const useBlob = () => Boolean(process.env.BLOB_STORE_ID);
/** On Vercel without a store there is nowhere to keep a card, and the site falls back to the long link. */
export const ready = () => useBlob() || !process.env.VERCEL;

export const idOf = (packed) => createHash('sha256').update(packed).digest('hex').slice(0, 12);

/** Keep a card under its number. A stored card is never replaced: true if this one is there now, false if another is. */
export async function save(id, packed) {
  if (!useBlob()) return (memory.get(id) ?? (memory.set(id, packed), packed)) === packed;
  try {
    await put(`cards/${id}`, packed, { access: 'public', addRandomSuffix: false, allowOverwrite: false, contentType: 'text/plain' });
    return true;
  } catch {
    const blob = await head(`cards/${id}`).catch(() => null);
    return Boolean(blob) && (await (await fetch(blob.url)).text()) === packed;
  }
}

/** The card with this number. The example card is part of the site, so its link works without a store. */
export async function load(id, origin) {
  if (!/^[0-9a-f]{12}$/.test(id ?? '')) return null;
  const example = await (await fetch(new URL('/example.txt', origin))).text();
  if (idOf(example) === id) return example;
  if (!useBlob()) return memory.get(id) ?? null;
  const blob = await head(`cards/${id}`).catch(() => null);
  return blob && (await fetch(blob.url)).text();
}

/** The list a packed card names, or null if this is not a card. Layout: src/core/card.ts. */
export function rootOf(packed) {
  if (typeof packed !== 'string' || packed.length > 24_000 || !/^[\w-]+$/.test(packed)) return null;
  const bytes = Buffer.from(packed, 'base64url');
  if (bytes[0] !== 1 || bytes.length < 4_000) return null;
  return '0x' + bytes.subarray(1, 33).toString('hex');
}

/** The published list with this root, or null. */
export async function listOf(root, origin) {
  const list = await fetch(new URL(`/lists/${root}.json`, origin)).then((res) => res.json()).catch(() => null);
  return list && { ...list, size: list.wallets.length, season: new Date(list.time * 1000).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) };
}
