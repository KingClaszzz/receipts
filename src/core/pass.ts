// A pass: taken in public by a wallet that is on a list, used later by any other wallet without showing which pass it
// is. The proof is Semaphore v4; contracts/src/Passes.sol checks it.
import { Group } from '@semaphore-protocol/group';
import { Identity } from '@semaphore-protocol/identity';
import { generateProof } from '@semaphore-protocol/proof';
import { poseidon2 } from 'poseidon-lite/poseidon2';
import { concat, encodeAbiParameters, keccak256, parseAbi, toHex, type Address, type Hex, type PublicClient } from 'viem';

export const passesAbi = parseAbi([
  'struct Proof { uint256 root; uint256 nullifier; uint256[8] points; }',
  'function take(uint256 list, uint256 commitment, bytes32[] path)',
  'function taken(uint256 list, address wallet) view returns (bool)',
  'function crowdOf(uint256 list) view returns (uint256)',
  'function passesOf(uint256 list) view returns (uint256[])',
  'function snapshots(uint256 list, uint256 root) view returns (uint64 crowd, uint64 since)',
  'function check(uint256 list, address holder, uint256 scope, uint256 minCrowd, Proof proof) view',
  'function REST() view returns (uint256)',
  'event PassTaken(uint256 indexed list, address indexed wallet, uint256 commitment, uint256 crowd, uint256 root)',
  'error NotOnList()',
  'error AlreadyTaken()',
  'error ListFull()',
  'error UnknownRoot()',
  'error CrowdTooSmall(uint256 crowd, uint256 needed)',
  'error StillResting(uint256 usableAt)',
  'error BadProof()',
]);

/** Tree depth of the circuit in public/zk. */
export const DEPTH = 16;

const leafOf = (wallet: string) => keccak256(keccak256(encodeAbiParameters([{ type: 'address' }], [wallet as Address])));
const pair = (a: Hex, b: Hex) => keccak256(concat(a < b ? [a, b] : [b, a]));

/** The list as a contract knows it: the tree OpenZeppelin's StandardMerkleTree makes of the same addresses. */
export function listTree(wallets: string[], member?: string): { root: Hex; path: Hex[] | null } {
  const leaves = wallets.map(leafOf).sort();
  const last = 2 * leaves.length - 2;
  const nodes = new Array<Hex>(last + 1);
  leaves.forEach((leaf, i) => (nodes[last - i] = leaf));
  for (let i = leaves.length - 2; i >= 0; i--) nodes[i] = pair(nodes[2 * i + 1], nodes[2 * i + 2]);
  const place = member ? leaves.indexOf(leafOf(member)) : -1;
  if (place < 0) return { root: nodes[0], path: null };
  const path: Hex[] = [];
  for (let i = last - place; i > 0; i = (i - 1) >> 1) path.push(nodes[i % 2 ? i + 1 : i - 1]);
  return { root: nodes[0], path };
}

/** What the wallet on the list signs. The signature is the secret half of its pass, so signing again brings it back. */
export const passText = (list: Hex) => `Make my Receipts pass.

This signature is the secret half of the pass. Sign it only on Receipts: whoever has it can use your pass.

List: ${list}`;

/** The public half, which goes on chain. */
export const commitmentOf = (secret: string) => new Identity(secret).commitment;

/** The number a pass leaves behind in one launch. The same pass always leaves the same one there. */
export const nullifierOf = (secret: string, token: Address) => poseidon2([BigInt(keccak256(toHex(BigInt(token), { size: 32 }))) >> 8n, new Identity(secret).secretScalar]);

/**
 * All passes of a list, and how many of them have rested. A proof about a crowd whose last pass is younger than an hour
 * is refused, so a buyer makes it about the first `rested` passes. `since(i)` is when the i-th pass was taken.
 */
export async function crowd(client: Pick<PublicClient, 'readContract' | 'getBlock'>, passes: Address, list: Hex) {
  const at = { address: passes, abi: passesAbi } as const, id = BigInt(list);
  const [all, rest, { timestamp }] = await Promise.all([client.readContract({ ...at, functionName: 'passesOf', args: [id] }), client.readContract({ ...at, functionName: 'REST' }), client.getBlock()]);
  const group = new Group();
  const roots = all.map((commitment) => (group.addMember(commitment), group.root));
  const since = async (i: number) => (await client.readContract({ ...at, functionName: 'snapshots', args: [id, roots[i]] }))[1];
  let rested = 0;
  for (let end = all.length; rested < end; ) {
    const middle = (rested + end) >> 1;
    if ((await since(middle)) + rest <= timestamp) rested = middle + 1;
    else end = middle;
  }
  return { all, rested, rest: Number(rest), since };
}

export class NotTaken extends Error {}

/**
 * Prove that `buyer` holds one of `passes`, for one use on `token`. Returns the bytes that go into the `proof`
 * argument of OpenFour's buy.
 */
export async function usePass(secret: string, passes: readonly bigint[], token: Address, buyer: Address, files: { wasm: string; zkey: string }): Promise<Hex> {
  const me = new Identity(secret);
  if (!passes.includes(me.commitment)) throw new NotTaken('This pass has not been taken yet.');
  const p = await generateProof(me, new Group([...passes]), BigInt(buyer), BigInt(token), DEPTH, files);
  return encodeAbiParameters(
    [{ type: 'tuple', components: [{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint256[8]' }] }],
    [[BigInt(p.merkleTreeRoot), BigInt(p.nullifier), p.points.map(BigInt) as unknown as readonly [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint]]] as never,
  );
}
