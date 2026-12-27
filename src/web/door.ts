// Asks the lane of the practice launch whether it would let somebody in. Read-only calls: nothing is ever bought.
import { formatEther, type Address, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';
import { practiceClient, refusal, toolsAbi, type Practice } from '../core/openfour.ts';
import { passesAbi, passText, usePass } from '../core/pass.ts';
import { passHolder, PASSES } from '../core/practice.ts';
import lane from './lane.json';

export const live = lane as unknown as Practice;
export const client = practiceClient(live);

export type Try = { who: Address; proof: Hex };
/** `tx` is a buy of the same kind that we really sent. */
export type Answer = ({ in: true; pays: string } | { in: false; why: string }) & { tx?: Hex };
const WHY: Record<string, string> = {
  LaneNeedsPass: 'No pass, no buy',
  BadProof: 'This proof was made for another buyer',
  PassAlreadyUsed: 'This pass has already bought',
  StillResting: 'This pass was taken less than an hour ago',
  CrowdTooSmall: 'Too few passes to hide among',
  TooMuch: 'Over the limit for one pass',
};

export const stranger = () => privateKeyToAddress(generatePrivateKey());

/** Ask OpenFour's contracts and ours what would happen. */
export async function ask({ who, proof }: Try, amount: bigint, chain = client): Promise<Answer> {
  const no = await refusal(chain, live.trade, live.token, who, amount, proof);
  if (no) return { in: false, why: WHY[no.errorName] ?? no.errorName, tx: live.txs.refused?.[no.errorName] };
  const { result } = await chain.simulateContract({ address: live.tools, abi: toolsAbi, functionName: 'estimateBuy', args: [live.token, who, amount, 0n, proof] });
  return { in: true, pays: formatEther(result.userPays), tx: live.txs.buy };
}

/** A new wallet with a proof, made in this tab, that it holds one of the practice passes. */
export async function show(pass: number): Promise<Try> {
  const who = stranger();
  const secret = await passHolder(pass).signMessage({ message: passText(live.list) });
  const members = await client.readContract({ address: live.passes, abi: passesAbi, functionName: 'passesOf', args: [BigInt(live.list)] });
  return { who, proof: await usePass(secret, members, live.token, who, { wasm: '/zk/semaphore-16.wasm', zkey: '/zk/semaphore-16.zkey' }) };
}

let known: Promise<Try> | undefined;
/** The same regular for as long as the page is open, with a pass that has not bought yet. */
export function regular(): Promise<Try> {
  known ??= show(1 + Math.floor(Math.random() * (PASSES - 1)));
  known.catch(() => (known = undefined));
  return known;
}
