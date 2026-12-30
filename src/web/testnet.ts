// The lane on BSC testnet: a copy of OpenFour that we own, with our modules in it. Everything here is a real transaction.
import { createPublicClient, createWalletClient, erc20Abi, http, isAddressEqual, parseEventLogs, type Address, type Hex } from 'viem';
import { bscTestnet } from 'viem/chains';
import { coreAbi, laneAbi, launchArgs, toolsAbi, type LaunchOptions, type Testnet } from '../core/openfour.ts';
import { commitmentOf, crowd, listTree, nullifierOf, passesAbi, passText, usePass } from '../core/pass.ts';
import { passHolder, PASSES, SEATS, SIGNER, testnetList } from '../core/practice.ts';
import { getList } from './data.ts';
import saved from './testnet.json';
import { asks, sender } from './wallet.ts';

export const net = saved as unknown as Testnet;
export const client = createPublicClient({ chain: bscTestnet, transport: http(net.rpc, { retryCount: 5 }) });
const passes = { address: net.passes, abi: passesAbi } as const;
const core = { address: net.core, abi: coreAbi } as const;
const tools = { address: net.tools, abi: toolsAbi } as const;
const FILES = { wasm: '/zk/semaphore-16.wasm', zkey: '/zk/semaphore-16.zkey' };

/** Waits until the public nodes agree that it is there. */
async function sent(hash: Hex) {
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: 2 });
  if (receipt.status !== 'success') throw new Error('The transaction failed on the chain. Nothing changed.');
  return receipt;
}

export type Launch = { token: Address; name: string; symbol: string; creator: Address; sale: bigint; data: Address; trade: Address; list: bigint; maxPerPass: bigint; minCrowd: number; opensAt: number; buys: number };
/** A launch with our lane, whichever list opens it, or null if there is none at this address. */
async function laneAt(token: Address): Promise<Launch | null> {
  const t = await client.readContract({ ...core, functionName: 'tokens', args: [token] });
  if (!t[17] || String(t[2]) !== net.presetId) return null;
  const [trade, data] = [t[12], t[15]];
  const lane = { address: trade, abi: laneAbi } as const;
  const [config, opensAt, buys] = await Promise.all([client.readContract({ ...lane, functionName: 'config' }), client.readContract({ ...lane, functionName: 'opensAt' }), client.readContract({ address: data, abi: laneAbi, functionName: 'passBuys' })]);
  if (!isAddressEqual(config[0], net.passes)) return null; // a lane for other people's passes
  return { token, name: t[4], symbol: t[5], creator: t[1], sale: t[7], trade, data, list: config[1], maxPerPass: config[3], minCrowd: Number(config[4]), opensAt: Number(opensAt), buys: Number(buys) };
}
/** A launch that the passes on our list can buy in, or null. */
export const launchAt = async (token: Address) => ((lane) => (lane?.list === BigInt(net.list) ? lane : null))(await laneAt(token));

/** What a launch with a lane shows to everybody. `listed` is how many wallets are on its list, if that list is ours. */
export type Shown = Launch & { sold: bigint; passes: number; listed?: number };
export async function shownAt(token: Address): Promise<Shown | null> {
  const lane = await laneAt(token);
  if (!lane) return null;
  const [sold, taken, listed] = await Promise.all([
    client.readContract({ address: lane.data, abi: laneAbi, functionName: 'passTokens' }),
    client.readContract({ ...passes, functionName: 'crowdOf', args: [lane.list] }),
    lane.list === BigInt(net.list) ? wallets().then((all) => all.length) : undefined,
  ]);
  return { ...lane, sold, listed, passes: Number(taken) - (listed ? PASSES : 0) }; // the practice passes hide nobody
}

export type Crowd = Awaited<ReturnType<typeof crowd>>;
export const getCrowd = () => crowd(client, net.passes, net.list);

/** The secret half of somebody's own pass. The same wallet signs the same text again, and gets the same pass back. */
export const signPass = (me: Address) => sender(me).signMessage({ message: passText(net.list) });
/** When the pass with this secret can buy, in seconds. Null if nobody has taken it. */
export async function readyAt(secret: string, all: Crowd): Promise<number | null> {
  const at = all.all.indexOf(commitmentOf(secret));
  return at < 0 ? null : Number(await all.since(at)) + all.rest;
}

const wallets = async () => {
  const list = await getList(net.december);
  if (!list) throw new Error('The December list could not be loaded. Try again.');
  return testnetList(list.wallets);
};
const taken = (wallet: Address) => client.readContract({ ...passes, functionName: 'taken', args: [BigInt(net.list), wallet] });
const shuffled = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => [Math.random(), from + i]).sort(([a], [b]) => a - b).map(([, i]) => i);

/** Whether this wallet can take a pass in its own name. */
export const onList = async (me: Address) => (await wallets()).includes(me.toLowerCase()) && !(await taken(me));

let seat: ReturnType<typeof passHolder> | undefined; // kept, so that a second try does not pay for a second seat
/**
 * Takes a pass that only `secret` can use. A wallet on the list takes it itself. For anybody else a free practice seat
 * does, whose key is public: the visitor sends it the network fee, and this page signs for it.
 */
export async function takePass(me: Address, secret: string, say: (what: string) => void): Promise<Hex> {
  const all = await wallets();
  const args = (who: Address) => [BigInt(net.list), commitmentOf(secret), listTree(all, who.toLowerCase()).path!] as const;
  if (await onList(me)) {
    say(asks('take the pass'));
    const hash = await sender(me).writeContract({ ...passes, functionName: 'take', args: args(me) });
    say('Waiting for the chain.');
    return (await sent(hash)).transactionHash;
  }
  say('Looking for a free seat.');
  if (!seat || (await taken(seat.address))) {
    seat = undefined;
    for (const i of shuffled(PASSES, SEATS)) if (!(await taken(passHolder(i).address))) { seat = passHolder(i); break; }
    if (!seat) throw new Error('All practice seats are taken. Use a practice pass instead.');
  }
  const [estimate, price, has] = await Promise.all([client.estimateContractGas({ ...passes, functionName: 'take', args: args(seat.address), account: seat.address }), client.getGasPrice(), client.getBalance({ address: seat.address })]);
  const gas = (estimate * 12n) / 10n, fee = gas * price;
  if (has < fee) {
    say('First you send the seat its network fee.');
    const hash = await sender(me).sendTransaction({ to: seat.address, value: fee - has });
    say('Waiting for the chain.');
    await sent(hash);
  }
  say('The seat takes the pass.');
  const { transactionHash } = await sent(await createWalletClient({ account: seat, chain: bscTestnet, transport: http(net.rpc) }).writeContract({ ...passes, functionName: 'take', args: args(seat.address), gas, gasPrice: price }));
  seat = undefined;
  return transactionHash;
}

/** One of the practice passes that has not bought in this launch yet. */
export async function practicePass(launch: Launch): Promise<string> {
  for (const i of shuffled(0, PASSES)) {
    const secret = await passHolder(i).signMessage({ message: passText(net.list) });
    if (!(await client.readContract({ address: launch.data, abi: laneAbi, functionName: 'used', args: [nullifierOf(secret, launch.token)] }))) return secret;
  }
  throw new Error('All practice passes have bought here. Create a launch of your own, and they work again.');
}

export const show = (secret: string, { all, rested }: Crowd, launch: Launch, me: Address) => usePass(secret, all.slice(0, rested), launch.token, me, FILES);

export async function buy(me: Address, launch: Launch, amount: bigint, proof: Hex) {
  const { result } = await client.simulateContract({ ...tools, functionName: 'estimateBuy', args: [launch.token, me, amount, 0n, proof] });
  const value = (result.userPays * 105n) / 100n; // Core sends back what it does not need
  const { request } = await client.simulateContract({ ...core, functionName: 'buy', args: [launch.token, amount, value, 0n, proof], value, account: me });
  return { hash: await sender(me).writeContract(request), done: sent };
}

export const holds = (launch: Launch, me: Address) => client.readContract({ address: launch.token, abi: erc20Abi, functionName: 'balanceOf', args: [me] });

/** Sells everything `me` has of a launch. The lane never stops a sale. */
export async function sell(me: Address, launch: Launch, say: (what: string) => void): Promise<Hex> {
  const erc20 = { address: launch.token, abi: erc20Abi } as const;
  const [amount, allowed] = await Promise.all([holds(launch, me), client.readContract({ ...erc20, functionName: 'allowance', args: [me, net.core] })]);
  if (allowed < amount) {
    say(asks('let OpenFour take the tokens, and then to sell'));
    await sent(await sender(me).writeContract({ ...erc20, functionName: 'approve', args: [net.core, amount] }));
  }
  say('Now the sale.');
  const { result } = await client.simulateContract({ ...tools, functionName: 'estimateSell', args: [launch.token, me, amount, 0n, '0x'] });
  const { request } = await client.simulateContract({ ...core, functionName: 'sell', args: [launch.token, amount, (result.userReceives * 95n) / 100n, 0n, '0x'], account: me });
  return (await sent(await sender(me).writeContract(request))).transactionHash;
}

/** Creates a launch with a lane, paid and signed by the visitor. */
export async function create(me: Address, o: Omit<LaunchOptions, 'list'>): Promise<Address> {
  const [quote, { timestamp }] = await Promise.all([client.readContract({ ...core, functionName: 'wrappedNative' }), client.getBlock()]);
  const args = await launchArgs(SIGNER, bscTestnet.id, me, net, { ...o, list: net.list }, quote, timestamp);
  const { request } = await client.simulateContract({ ...core, functionName: 'createToken', args, account: me });
  const { logs } = await sent(await sender(me).writeContract(request));
  return parseEventLogs({ abi: coreAbi, eventName: 'TokenCreated', logs })[0].args.token;
}
