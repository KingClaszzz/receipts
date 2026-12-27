import { keccak256, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { Claim } from './claims.ts';

/**
 * The practice wallet: a made-up trader for people who want to see the whole thing without having traded. Its key is
 * public on purpose. It is on copies of the real lists, and every card made with it says that it is for practice.
 */
export const PRACTICE = privateKeyToAccount('0x7072616374696365000000000000000000000000000000000000000000000001'); // "practice"
/** The cards its made-up record earns. It is one win short of a hat trick. */
export const PRACTICE_ON: Claim[] = ['steady', 'diamond', 'graduate', 'early', 'x2'];

/** The wallets of the practice launch. Their keys are public too, so the page can play all of them. */
export const PASSES = 25;
export const passHolder = (i: number) => privateKeyToAccount(keccak256(toHex(`receipts practice pass ${i}`)));

/** What the sample cards on the page for groups answer. */
export const SAMPLE = { claim: 'graduate', group: 'the practice chat' } as const satisfies { claim: Claim; group: string };
