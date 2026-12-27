// Check a card. Everything this needs ships with the site, so checking one asks no other server for anything.
import { Barretenberg, UltraHonkVerifierBackend } from '@aztec-foundation/bb.js';
import { hexToBytes } from 'viem';
import { publicInputs, type Card } from './card.ts';
import key from './key.json' with { type: 'json' };

// The public setup of the proof system, from Aztec's Ignition ceremony. Checking needs these two points. Making a card
// needs the first 65,536 points of the first kind, which are in public/zk/g1.dat.
const G1 = hexToBytes('0x00000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000002');
const G2 = hexToBytes('0x0118c4d5b837bcc2bc89b5b398b5974e9f5944073b32078b7e231fec938883b0260e01b251f6f1c7e7ff4e580791dee8ea51d87a358e038b4efe30fac09383c122febda3c0c0632a56475b4214e5615e11e6dd3f96e6cea2854a87d4dacc5e5504fc6369f7110fe3d25156c1bb9a72859cf2a04641f99ba4ee413c80da6a5fe4');

async function start(pointsBuf: Uint8Array): Promise<Barretenberg> {
  const api = await Barretenberg.new({ skipSrsInit: true });
  await api.srsInitSrs({ pointsBuf, numPoints: pointsBuf.length / 64, g2Point: G2 });
  return api;
}

let started: Promise<Barretenberg> | undefined;
let full = false;
/** The proof library with its setup loaded. `points` is the content of g1.dat, for making cards. */
export async function library(points?: Uint8Array): Promise<Barretenberg> {
  if (points && !full) {
    await close(); // a running library cannot be given more points
    full = true;
    started = start(points);
  }
  return (started ??= start(G1));
}

/** True when the proof on the card is valid for the card's own root, note and nonce. Says nothing about the list. */
export async function verify(card: Card): Promise<boolean> {
  try {
    const proof = { proof: hexToBytes(card.proof), publicInputs: publicInputs(card), verificationKey: hexToBytes(key as `0x${string}`) };
    return await new UltraHonkVerifierBackend(await library()).verifyProof(proof, { verifierTarget: 'evm' });
  } catch {
    return false; // a malformed proof is just an invalid one
  }
}

/** Frees the library's threads. Node needs it to exit; the browser never calls it. */
export async function close() {
  if (started) await (await started).destroy().catch(() => {});
  started = undefined;
  full = false;
}
