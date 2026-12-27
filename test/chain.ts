// A throwaway chain for the contract tests: Hardhat's, in this process.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createTestClient, custom, publicActions, walletActions, type Abi, type Address, type Hex } from 'viem';
import { hardhat } from 'viem/chains';

process.env.HARDHAT_CONFIG = resolve('contracts/hardhat.config.js');
const hre = createRequire(import.meta.url)('../contracts/node_modules/hardhat');

export const chain = createTestClient({ mode: 'hardhat', chain: hardhat, transport: custom(hre.network.provider), cacheTime: 0, pollingInterval: 20 })
  .extend(publicActions)
  .extend(walletActions);
export const accounts = (await chain.getAddresses()) as Address[];
export const files = { wasm: resolve('public/zk/semaphore-16.wasm'), zkey: resolve('public/zk/semaphore-16.zkey') };

const made = new Map<string, Address>();
/** Deploy a compiled contract, and the libraries it needs. */
export async function deploy(name: string, args: unknown[] = []): Promise<{ address: Address; abi: Abi }> {
  const art = await hre.artifacts.readArtifact(name);
  let code: string = art.bytecode;
  for (const [file, libs] of Object.entries(art.linkReferences as Record<string, Record<string, { start: number }[]>>))
    for (const [lib, places] of Object.entries(libs)) {
      if (!made.has(lib)) made.set(lib, (await deploy(`${file}:${lib}`)).address);
      for (const { start } of places) code = code.slice(0, 2 + start * 2) + made.get(lib)!.slice(2) + code.slice(2 + start * 2 + 40);
    }
  const hash = await chain.deployContract({ abi: art.abi, bytecode: code as Hex, args, account: accounts[0] });
  const { contractAddress } = await chain.waitForTransactionReceipt({ hash });
  return { address: contractAddress!, abi: art.abi };
}

/** An address that can send transactions here without a key. */
export async function actor(address: Address): Promise<Address> {
  await chain.impersonateAccount({ address });
  await chain.setBalance({ address, value: 10n ** 20n });
  return address;
}
