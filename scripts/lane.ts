// Puts the lane on a chain: deploys Passes and the modules, registers them on an OpenFour Registry you own, and creates
// launches with them. Used by scripts/deploy.ts and by the tests.
import { existsSync, readFileSync } from 'node:fs';
import { keccak256, parseAbi, parseEventLogs, toHex, type Abi, type Account, type Address, type Chain, type Hex, type PublicActions, type Transport, type WalletClient } from 'viem';
import { coreAbi, launchArgs, type LaunchOptions, type Signer } from '../src/core/openfour.ts';

export type Client = WalletClient<Transport, Chain, Account> & PublicActions<Transport, Chain, Account>;
/** The addresses OpenFour's fork script writes to out/fork-deployment.json. */
export type OpenFour = { registry: Address; core: Address; tools: Address; feeRouter: Address };
export type Lane = { verifier: Address; poseidon: Address; passes: Address; trade: Address; data: Address; validator: Address; presetId: string };

const id = (name: string) => keccak256(toHex(name));
const BONDING = 1778027615722n; // OpenFour's standard bonding launch
const registryAbi = parseAbi([
  'struct Metadata { bytes32 moduleId; string version; string name; string description; address author; uint16 feeShareBps; }',
  'struct Preset { uint256 id; string name; string description; string version; bool active; bool createEnabled; address validator; bytes32 tokenModuleId; bytes32 vaultModuleId; bytes32 curveModuleId; bytes32 tradeModuleId; bytes32 migrateModuleId; bytes32 tokenImplId; bytes32 customDataId; address author; }',
  'function getPreset(uint256 presetId) view returns (Preset)',
  'function upsertModule(bytes32 moduleKey, address implementation, uint8 kind, Metadata metadata, bool active)',
  'function upsertPreset(Preset preset)',
]);

/**
 * Send, wait, and stop at the first transaction that fails. A public address is many nodes, and some are a block or two
 * behind, so out there it waits for three blocks. A local chain makes no blocks by itself.
 */
export async function done(client: Client, hash: Hex) {
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: /^https/.test(client.transport.url ?? '') ? 3 : 1 });
  if (receipt.status !== 'success') throw new Error(`transaction ${hash} failed`);
  return receipt;
}

export async function deploy(client: Client, file: string, args: unknown[] = [], libraries: Record<string, Address> = {}): Promise<Address> {
  const path = ['contracts/artifacts/src/', 'contracts/artifacts/'].map((dir) => `${dir}${file}.sol/${file.split('/').pop()}.json`).find(existsSync);
  if (!path) throw new Error(`${file} is not compiled. Run npm run compile in contracts/.`);
  const art = JSON.parse(readFileSync(path, 'utf8')) as { abi: Abi; bytecode: string; linkReferences: Record<string, Record<string, { start: number }[]>> };
  let code = art.bytecode;
  for (const libs of Object.values(art.linkReferences))
    for (const [lib, places] of Object.entries(libs)) for (const { start } of places) code = code.slice(0, 2 + start * 2) + libraries[lib].slice(2) + code.slice(42 + start * 2);
  const receipt = await done(client, await client.deployContract({ abi: art.abi, bytecode: code as Hex, args }));
  return receipt.contractAddress!;
}

/** Passes stands alone: it needs nothing from OpenFour, and any contract can use it. */
export async function deployPasses(client: Client) {
  const verifier = await deploy(client, '@semaphore-protocol/contracts/base/SemaphoreVerifier');
  const poseidon = await deploy(client, 'poseidon-solidity/PoseidonT3');
  return { verifier, poseidon, passes: await deploy(client, 'Passes', [verifier], { PoseidonT3: poseidon }) };
}

/** The standard bonding launch with one module swapped and one added. A lane may last an hour, or longer for practice. */
export async function register(client: Client, openfour: OpenFour, passes: Address, longestLane = 3600) {
  const presetId = BigInt(Date.now());
  const [trade, data, validator] = [await deploy(client, 'LaneTradeModule'), await deploy(client, 'LaneDataModule'), await deploy(client, 'LanePresetValidator', [passes, longestLane])];
  const upsert = async (name: string, implementation: Address, kind: number, description: string) =>
    done(client, await client.writeContract({ address: openfour.registry, abi: registryAbi, functionName: 'upsertModule', args: [id(name), implementation, kind, { moduleId: id(name), version: '1.0.0', name, description, author: client.account.address, feeShareBps: 0 }, true] }));
  await upsert('module.trade.receipts_lane', trade, 3, 'Only passes can buy in the first seconds');
  await upsert('module.data.receipts_lane', data, 5, 'Remembers which passes were used');
  const bonding = await client.readContract({ address: openfour.registry, abi: registryAbi, functionName: 'getPreset', args: [BONDING] });
  const preset = { ...bonding, id: presetId, name: 'Receipts lane', description: 'Standard bonding launch whose first seconds are for wallets with a pass', validator, tradeModuleId: id('module.trade.receipts_lane'), customDataId: id('module.data.receipts_lane'), author: client.account.address };
  await done(client, await client.writeContract({ address: openfour.registry, abi: registryAbi, functionName: 'upsertPreset', args: [preset] }));
  return { trade, data, validator, presetId: String(presetId) };
}

/** Create a launch with a lane. `signer` has to be the one this OpenFour deployment knows, in its developer kit the deployer. */
export async function createLaunch(client: Client, openfour: OpenFour, lane: Pick<Lane, 'passes' | 'presetId'>, o: LaunchOptions, signer: Signer = client): Promise<Address> {
  const [quoteAsset, { timestamp }] = await Promise.all([client.readContract({ address: openfour.core, abi: coreAbi, functionName: 'wrappedNative' }), client.getBlock()]);
  const { request } = await client.simulateContract({ address: openfour.core, abi: coreAbi, functionName: 'createToken', args: await launchArgs(signer, client.chain.id, client.account.address, lane, o, quoteAsset, timestamp), value: o.firstBuy ?? 0n });
  const receipt = await done(client, await client.writeContract(request));
  return parseEventLogs({ abi: coreAbi, eventName: 'TokenCreated', logs: receipt.logs })[0].args.token;
}
