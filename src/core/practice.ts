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
export const keyOf = (i: number) => keccak256(toHex(`receipts practice pass ${i}`));
export const passHolder = (i: number) => privateKeyToAccount(keyOf(i));

/**
 * The list on testnet is the December list plus these seats, for people whose own wallet is not on it. The first PASSES
 * seats hold the practice passes. Somebody who takes one of the others puts a pass on it that only they can use.
 */
export const SEATS = 250;
export const testnetList = (december: string[]) => [...december, ...Array.from({ length: SEATS }, (_, i) => passHolder(i).address.toLowerCase())];
/** OpenFour's site signs every launch. The copy of OpenFour we made on testnet has a signer with a public key, so anyone can launch. */
export const SIGNER = privateKeyToAccount(keccak256(toHex('receipts testnet signer')));

/** Fills guest accounts on testnet, for visitors without a wallet. Anyone could empty it, and it only ever holds a little test BNB. */
export const PURSE = privateKeyToAccount(keccak256(toHex('receipts testnet purse')));

/** What the sample cards on the page for groups answer. */
export const SAMPLE = { claim: 'graduate', group: 'the practice chat' } as const satisfies { claim: Claim; group: string };
