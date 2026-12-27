// Ways to show a sealed card: a short link, a picture, a post.
import anybody from '@fontsource-variable/anybody/files/anybody-latin-wdth-normal.woff2?url';
import sofia from '@fontsource-variable/sofia-sans/files/sofia-sans-latin-wght-normal.woff2?url';
import { sha256, type Hex } from 'viem';
import { unpack, type Card } from '../core/card.ts';
import { capital, getList, number, say, type List } from './data.ts';
import type { Face } from './Slab.tsx';
import { checker } from './zk.ts';

/** The number on the label: the first 12 characters of the hash of the packed card. The store uses the same one. */
export const certOf = (packed: string) => sha256(new TextEncoder().encode(packed)).slice(2, 14);

/** Where on the roll the foil is cut, from the card's random number. */
export const seedOf = (nonce: Hex) => parseInt(nonce.slice(-4), 16) / 656;

/** Store a sealed card so that its short link works. False if there is no store. */
export async function store(packed: string): Promise<boolean> {
  try {
    const res = await fetch('/api/card', { method: 'POST', body: packed });
    return res.ok && (await res.text()) === certOf(packed);
  } catch {
    return false;
  }
}

/** The stored card with this number, or null. The number is the card's hash, so a swapped card is noticed. */
export async function fetchCard(cert: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/card?id=${cert}`);
    const packed = await res.text();
    return res.ok && certOf(packed) === cert ? packed : null;
  } catch {
    return null;
  }
}

export type Checked = { packed: string; card: Card; valid: boolean; list: List | null };
/** Check a card, given as a short link, a long link, the number on its label or the packed card itself. */
export async function checkCard(input: string): Promise<Checked | 'missing' | 'unreadable'> {
  const cert = /(?:\/c\/|^)([0-9a-f]{12})\/?$/i.exec(input.trim())?.[1].toLowerCase();
  const packed = cert ? await fetchCard(cert) : input.slice(input.indexOf('#') + 1).trim();
  if (packed === null) return 'missing';
  let card: Card;
  try {
    card = unpack(packed);
  } catch {
    return 'unreadable';
  }
  const [valid, list] = await Promise.all([checker().then((c) => c.verify(card)), getList(card.root)]);
  return { packed, card, valid, list };
}

export function shareText(face: Face) {
  const { line } = say(face.claim, face.symbol);
  return `${face.practice ? 'Trying Receipts with a practice card. ' : ''}${capital(line)} on Four.meme in ${face.season}. I am one of ${number(face.size)} wallets that did, and I am not saying which.`;
}

const embed = async (url: string) => {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return `data:font/woff2;base64,${btoa(s)}`;
};

/** Draw the slab on the page as a picture and save it. */
export async function savePicture(face: Face) {
  const layers = [...document.querySelectorAll('.seal .case svg')].map((s) => s.innerHTML).join('');
  const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 654"><rect x="1" y="1" width="398" height="652" rx="14" fill="#cdf6e3"/>${layers}</svg>`, 'image/svg+xml').documentElement;
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `@font-face{font-family:D;font-weight:100 900;font-stretch:50% 150%;src:url(${await embed(anybody)})}@font-face{font-family:B;font-weight:100 900;src:url(${await embed(sofia)})}.svg-display{font-family:D;font-weight:900;font-stretch:75%;letter-spacing:-.01em}.svg-body{font-family:B}`;
  svg.prepend(style);
  svg.setAttribute('width', '800');
  svg.setAttribute('height', '1308');
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1500;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#8ff0c6';
  c.fillRect(0, 0, 1200, 1500);
  c.drawImage(image, 200, 96);
  const link = document.createElement('a');
  link.download = `receipts-${face.cert}.png`;
  link.href = URL.createObjectURL(await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!))));
  link.click();
}
