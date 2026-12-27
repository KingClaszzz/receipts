// The list of wallets as a Merkle tree. Leaves are the addresses in ascending order; an empty leaf is 0.
import { keccak256, toHex } from 'viem';
import { permute } from '@zkpassport/poseidon2';

export const DEPTH = 16; // up to 65,536 wallets in one list
const TAG = 0x52454345495054n; // "RECEIPT", so a node here is not a valid hash in some other protocol

/** Same function as `node` in circuit/src/main.nr. */
export const node = (left: bigint, right: bigint): bigint => permute([left, right, 0n, TAG])[0];

// ZERO[d] is the root of an empty subtree of height d, so a short list does not cost 65,536 hashes.
const ZERO = [0n];
for (let d = 0; d < DEPTH; d++) ZERO.push(node(ZERO[d], ZERO[d]));

/** Lower-case, de-duplicated and sorted by value: the one order every builder and verifier must agree on. */
export function order(wallets: string[]): string[] {
  const set = [...new Set(wallets.map((w) => w.toLowerCase()))];
  if (set.length > 2 ** DEPTH) throw new Error(`A list holds at most ${2 ** DEPTH} wallets.`);
  return set.sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
}

/** What a list is about: which token ('*' for all of them), which claim, and the first block that counts. */
export type Rule = { token: string; claim: string; from: number };
export const ruleId = (r: Rule): bigint => BigInt(keccak256(toHex(`receipts/1:${r.token}:${r.claim}:${r.from}`))) >> 8n;

/**
 * Root of a list, and for one wallet its position and the sibling at each level. The root covers the wallets and
 * the rule, so the same wallets under another rule give another root.
 */
export function tree(wallets: string[], rule: Rule, member?: string) {
  const sorted = order(wallets);
  let at = member ? sorted.indexOf(member.toLowerCase()) : -1;
  const index = at;
  const path: bigint[] = [];
  let level = sorted.map((w) => BigInt(w));
  for (let d = 0; d < DEPTH; d++) {
    if (index >= 0) path.push(level[at ^ 1] ?? ZERO[d]);
    const next: bigint[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(node(level[i], level[i + 1] ?? ZERO[d]));
    level = next;
    at >>= 1;
  }
  return { root: node(level[0] ?? ZERO[DEPTH], ruleId(rule)), index, path, size: sorted.length };
}
