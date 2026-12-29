// A copy of BNB Smart Chain on this machine (see "Test it on OpenFour" in the README), with OpenFour's own contracts as
// they are today. On the real chain only OpenFour can register a module. On a copy we can act as the owner of its
// Registry, and as any wallet.
import assert from 'node:assert/strict';
import { createTestClient, createWalletClient, getAddress, http, keccak256, parseEther, publicActions, toHex, walletActions, type Address } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { bsc } from 'viem/chains';
import { coreAbi, laneAbi } from '../src/core/openfour.ts';
import { passesAbi } from '../src/core/pass.ts';
import { deployPasses, done, register, type Client, type OpenFour } from './lane.ts';

const URL = process.env.FORK_URL ?? 'http://127.0.0.1:8546';
assert.match(URL, /^http:\/\/127\.0\.0\.1:/, 'This writes to the chain, so it only runs against this machine.');
const quick = { chain: bsc, transport: http(URL, { timeout: 120_000 }), cacheTime: 0, pollingInterval: 50 };

export const abi = [...coreAbi, ...laneAbi, ...passesAbi, { type: 'function', name: 'owner', inputs: [], outputs: [{ type: 'address' }], stateMutability: 'view' }, { type: 'function', name: 'setSigner', inputs: [{ type: 'address' }], outputs: [], stateMutability: 'nonpayable' }] as const;
export const openfour: OpenFour = {
  core: '0xebe7b6C1089D9F72aD07f34E36d898e44E5e27f3',
  registry: '0x912CEf0C3aE9Ab6eB3Ec87cab69371cFb317Ab94',
  tools: '0x97DA82f56FEF1A0B974587a48135fa9dA2A4E905',
  feeRouter: '0x7383B244B416Db16Aa9dd0AB7C296Aa60255B9A2',
};
export const copy = createTestClient({ mode: 'hardhat', ...quick }).extend(publicActions).extend(walletActions);
/** Hardhat's public test account. */
export const me = createWalletClient({ account: mnemonicToAccount('test test test test test test test test test test test junk'), ...quick }).extend(publicActions) as unknown as Client;

/** Act as this wallet. */
export async function as(address: Address) {
  await copy.impersonateAccount({ address });
  await copy.setBalance({ address, value: parseEther('100') });
  // A wallet that lent itself to a contract (EIP-7702) still signs for itself. This node does not know those yet.
  if (await copy.getCode({ address })) await copy.setCode({ address, bytecode: '0x' });
  return address;
}
/** A wallet nobody has seen before. */
export const nobody = (name: string) => as(getAddress(`0x${keccak256(toHex(name)).slice(26)}`));
export async function wait(seconds: number) {
  await copy.increaseTime({ seconds });
  await copy.mine({ blocks: 1 });
}

/** What OpenFour would do: add our two modules and the preset. And on this copy, let us sign our own create requests. */
export async function addLane(longestLane?: number) {
  assert.equal(await copy.getChainId(), bsc.id);
  const { passes } = await deployPasses(me);
  const boss = await as(await copy.readContract({ address: openfour.registry, abi, functionName: 'owner' }));
  const theirs = createWalletClient({ account: boss, ...quick }).extend(publicActions) as unknown as Client;
  const lane = { passes, ...(await register(theirs, openfour, passes, longestLane)) };
  await done(theirs, await theirs.writeContract({ address: openfour.core, abi, functionName: 'setSigner', args: [me.account.address] }));
  return lane;
}
