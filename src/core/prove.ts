// Make a card. Runs in the browser and in Node, and talks to no network.
import { Noir } from '@noir-lang/noir_js';
import { UltraHonkBackend } from '@aztec-foundation/bb.js';
import { hashMessage, hexToBytes, parseSignature, recoverPublicKey, serializeSignature, toHex, bytesToHex, type Hex } from 'viem';
import { publicKeyToAddress } from 'viem/accounts';
import circuit from './circuit.json' with { type: 'json' };
import { cardId, message, publicInputs, type Card } from './card.ts';
import { ruleId, tree, type Rule } from './tree.ts';
import { library } from './verify.ts';

const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n; // order of secp256k1

/** Which wallet signed. Only ever used locally, to find the wallet's place on the list. */
export async function signer(root: Hex, note: string, nonce: Hex, signature: Hex) {
  const key = await recoverPublicKey({ hash: hashMessage(message(root, cardId(note, nonce))), signature });
  return { key, address: publicKeyToAddress(key).toLowerCase() };
}

/**
 * Turn a signature into a card. `wallets` and `rule` are the public list; the signer has to be on it. `points` is the
 * content of public/zk/g1.dat. The signature and the address stay inside this function.
 */
export async function prove(wallets: string[], rule: Rule, note: string, nonce: Hex, signature: Hex, points: Uint8Array): Promise<Card> {
  const { root, size } = tree(wallets, rule);
  const rootHex = toHex(root, { size: 32 });
  const { key, address } = await signer(rootHex, note, nonce, signature);
  const { index, path } = tree(wallets, rule, address);
  if (index < 0) throw new NotOnList(size);

  // The circuit wants the low form of s. Both forms are valid for the same message and key.
  const sig = parseSignature(signature);
  const s = BigInt(sig.s) > N / 2n ? toHex(N - BigInt(sig.s), { size: 32 }) : sig.s;
  const rs = hexToBytes(serializeSignature({ ...sig, s })).slice(0, 64);
  const pub = hexToBytes(key); // 0x04 ‖ x ‖ y
  const [, hi, lo, id] = publicInputs({ root: rootHex, note, nonce });

  const { witness } = await new Noir(circuit as never).execute({
    key_x: [...pub.slice(1, 33)],
    key_y: [...pub.slice(33, 65)],
    signature: [...rs],
    index: String(index),
    path: path.map((p) => toHex(p, { size: 32 })),
    rule: toHex(ruleId(rule), { size: 32 }),
    root: rootHex,
    message_hi: hi,
    message_lo: lo,
    card: id,
  });
  const { proof } = await new UltraHonkBackend(circuit.bytecode, await library(points)).generateProof(witness, { verifierTarget: 'evm' });
  return { v: 1, root: rootHex, note, nonce, proof: bytesToHex(proof) };
}

export class NotOnList extends Error {
  size: number;
  constructor(size: number) {
    super('This wallet is not on the list.');
    this.size = size;
  }
}
