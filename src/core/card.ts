// What a card is, the text a wallet signs for it, and the public values its proof is checked against.
import { bytesToHex, concatBytes, hashMessage, hexToBytes, keccak256, toHex, type Hex } from 'viem';

export type Card = {
  v: 1;
  /** Root of the list the holder is on. The list file is named after it. */
  root: Hex;
  /** Free text shown on the card, for example a handle. It is part of what was signed. */
  note: string;
  /** Random, so one wallet can make many cards that cannot be told apart from another wallet's. */
  nonce: Hex;
  proof: Hex;
};

const field = (n: bigint): Hex => toHex(n, { size: 32 });

/** The card's id inside the proof: note and nonce hashed, cut to 31 bytes so it fits the proof system's field. */
export const cardId = (note: string, nonce: Hex): bigint => BigInt(keccak256(toHex(`${note}\n${nonce}`))) >> 8n;

/** The exact text the wallet signs. It names the list and the card, so the signature is no use for any other. */
export const message = (root: Hex, id: bigint): string =>
  [
    'Receipts: I am one of the wallets on a public list. I am not saying which one.',
    '',
    `List: ${root}`,
    `Card: ${field(id)}`,
    '',
    'This signature stays on this page. It is never sent or stored. Do not sign this text on any other site.',
  ].join('\n');

/** The four public values of the proof, in the circuit's order: root, message hash (two halves), card id. */
export function publicInputs(card: Pick<Card, 'root' | 'note' | 'nonce'>): Hex[] {
  const id = cardId(card.note, card.nonce);
  const digest = hashMessage(message(card.root, id));
  return [card.root, field(BigInt('0x' + digest.slice(2, 34))), field(BigInt('0x' + digest.slice(34))), field(id)];
}

/** A card as one short-as-possible string, for a link or a file: version, root, nonce, note, proof. */
export function pack(card: Card): string {
  const note = new TextEncoder().encode(card.note);
  const nonce = hexToBytes(card.nonce, { size: 16 });
  const bytes = concatBytes([new Uint8Array([card.v]), hexToBytes(card.root, { size: 32 }), nonce, new Uint8Array([note.length]), note, hexToBytes(card.proof)]);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** The reverse of pack. Throws on anything that is not a card. */
export function unpack(text: string): Card {
  const s = atob(text.trim().replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0));
  const noteEnd = 50 + bytes[49];
  if (bytes[0] !== 1 || bytes.length <= noteEnd) throw new Error('This is not a Receipts card.');
  return {
    v: 1,
    root: bytesToHex(bytes.slice(1, 33)),
    nonce: bytesToHex(bytes.slice(33, 49)),
    note: new TextDecoder().decode(bytes.slice(50, noteEnd)),
    proof: bytesToHex(bytes.slice(noteEnd)),
  };
}

/** Longest note a card can carry, in bytes. */
export const NOTE_MAX = 48;
