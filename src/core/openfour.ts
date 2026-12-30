// The parts of OpenFour the lane talks to. Signatures come from OpenFour's own developer kit.
import { createPublicClient, decodeErrorResult, encodeAbiParameters, encodePacked, http, keccak256, parseAbi, toHex, zeroAddress, zeroHash, type Address, type Hex, type PublicClient, type Transport } from 'viem';
import { bsc, bscTestnet } from 'viem/chains';
import { passesAbi } from './pass.ts';

export const coreAbi = parseAbi([
  'function createToken(bytes createArgs, bytes signature) payable returns (address)',
  'function buy(address token, uint256 amount, uint256 maxPayAmount, uint256 options, bytes proof) payable',
  'function buyByBudget(address token, uint256 maxPayAmount, uint256 minAmountOut, uint256 options, bytes proof) payable',
  'function sell(address token, uint256 amount, uint256 minReceiveAmount, uint256 options, bytes proof)',
  'function signer() view returns (address)',
  'function wrappedNative() view returns (address)',
  'function tokens(address) view returns (uint32 version, address creator, uint256 presetId, address token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address tokenModule, address customData, uint256 createBlock, bool exists, bool paused, bool antiSniperEnabled)',
  'event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)',
  'error CoreErrTradeMax()',
  'error CoreErrTradeMin()',
  'error CoreErrTradeRejected()',
  'error CoreErrSlippage()',
  'error CoreErrInsufficientNative()',
]);

export const toolsAbi = parseAbi([
  'struct Estimate { uint256 curveQuote; uint256 totalFee; uint256 userPays; uint256 userReceives; uint256 tokenAmount; uint256 executionPrice; }',
  'function estimateBuy(address token, address trader, uint256 amount, uint256 options, bytes proof) returns (Estimate)',
  'function estimateSell(address token, address trader, uint256 amount, uint256 options, bytes proof) returns (Estimate)',
]);

/** Our two modules, as another contract or a page sees them. */
export const laneAbi = parseAbi([
  'struct TradeContext { address token; address trader; uint256 amount; bool isBuy; uint256 timestamp; uint256 blockNumber; uint256 remainingForSale; uint256 totalRaised; uint256 curveQuote; bytes proof; }',
  'struct FeeTier { address recipient; uint16 bps; }',
  'struct TradeResult { bool allowed; uint256 minAmount; uint256 maxAmount; FeeTier[] fees; bytes revertData; }',
  'function evaluate(TradeContext ctx) view returns (TradeResult)',
  'function config() view returns (address passes, uint256 list, uint256 laneSeconds, uint256 maxPerPass, uint256 minCrowd)',
  'function opensAt() view returns (uint256)',
  'function used(uint256 nullifier) view returns (bool)',
  'function passBuys() view returns (uint256)',
  'function passTokens() view returns (uint256)',
  'event PassUsed(uint256 indexed nullifier, uint256 amount)',
  'error LaneNeedsPass(uint256 opensAt)',
  'error PassAlreadyUsed()',
]);

/** What src/web/lane.json holds: the practice launch, and where to find it. */
export type Practice = {
  rpc: string;
  explorer: string;
  core: Address;
  tools: Address;
  passes: Address;
  trade: Address;
  data: Address;
  token: Address;
  list: Hex;
  opensAt: number;
  maxPerPass: string;
  usedPass?: number;
  /** Transactions we sent, on testnet. `refused` is by the reason the lane gave. */
  txs: { passes?: Hex[]; buy?: Hex; refused?: Record<string, Hex> };
  /** Only for OpenFour's mainnet, where the launch does not exist: what every read-only call lays over the chain. */
  state?: Record<Address, { code?: Hex; stateDiff?: Record<Hex, Hex> }>;
};

/** What src/web/testnet.json holds: our copy of OpenFour on BSC testnet, the lane on it, and a launch that is really there. */
export type Testnet = Omit<Practice, 'state'> & {
  presetId: string;
  /** Root of the December list that is part of the list on testnet. The practice seats are the rest. */
  december: string;
  /** The contracts that every lane here uses. Each launch gets its own copy of the two modules, which points at these. */
  lane: { trade: Address; data: Address };
  /** A launch whose maker brought a list of their own. We made it, to show what the site says about one. */
  own?: Address;
};

/** A reading client for a practice launch, whether it is on a chain or carried along with each call. */
export function practiceClient({ rpc, state }: Practice): PublicClient {
  const node = http(rpc, { retryCount: 5 });
  if (!state) return createPublicClient({ chain: bscTestnet, transport: node });
  const over = ((options) => {
    const it = node(options);
    const request = ({ method, params }: { method: string; params?: any }) => it.request({ method, params: method === 'eth_call' ? [params[0], params[1] ?? 'latest', { ...state, ...params[2] }] : params } as never);
    return { ...it, request } as typeof it;
  }) as Transport;
  return createPublicClient({ chain: bsc, transport: over });
}

/** The practice launch as it would be with other rules. The numbers are where LaneTradeModule keeps its settings. */
export function withRules(practice: Practice, { maxPerPass, minCrowd, opensAt }: { maxPerPass: bigint; minCrowd: number; opensAt: number }): Practice {
  const trade = practice.trade.toLowerCase() as Address, slot = (n: number | bigint) => toHex(n, { size: 32 });
  const before = practice.state?.[trade];
  return { ...practice, state: { ...practice.state, [trade]: { ...before, stateDiff: { ...before?.stateDiff, [slot(5)]: slot(maxPerPass), [slot(6)]: slot(minCrowd), [slot(7)]: slot(opensAt) } } } };
}

/**
 * Why the lane refuses a buy, or null if it does not. OpenFour's mainnet Core passes a module's reason on, but the one
 * on BSC testnet (December 2026) answers every refusal with CoreErrTradeRejected. So this asks the module.
 */
export async function refusal(client: Pick<PublicClient, 'readContract' | 'getBlock'>, trade: Address, token: Address, trader: Address, amount: bigint, proof: Hex) {
  const { timestamp, number } = await client.getBlock();
  const ctx = { token, trader, amount, isBuy: true, timestamp, blockNumber: number, remainingForSale: 0n, totalRaised: 0n, curveQuote: 0n, proof };
  const result = await client.readContract({ address: trade, abi: laneAbi, functionName: 'evaluate', args: [ctx] });
  if (result.allowed) return amount > result.maxAmount ? { errorName: 'TooMuch' as const, args: [result.maxAmount] as const } : null;
  return decodeErrorResult({ abi: [...laneAbi, ...passesAbi], data: result.revertData });
}

const createType = [
  {
    type: 'tuple',
    components: [
      ...['requestId', 'presetId', 'validTimestamp', 'createFee', 'presaleQuote'].map((name) => ({ name, type: 'uint256' })),
      { name: 'antiSniperEnabled', type: 'bool' },
      { name: 'partner', type: 'address' },
      {
        name: 'init',
        type: 'tuple',
        components: [
          ...['name', 'symbol', 'tokenUri'].map((name) => ({ name, type: 'string' })),
          ...['maxSupply', 'saleAmount', 'raiseAmount'].map((name) => ({ name, type: 'uint256' })),
          { name: 'quoteAsset', type: 'address' },
          { name: 'tokenSalt', type: 'bytes32' },
          ...['token', 'vault', 'curve', 'trade', 'migrate', 'customData'].map((name) => ({ name, type: 'bytes' })),
        ],
      },
    ],
  },
] as const;

export type LaunchOptions = { list: Hex; laneSeconds: number; maxPerPass: bigint; minCrowd: number; name: string; symbol: string; firstBuy?: bigint; sale?: bigint; raise?: bigint };
export type Signer = { signMessage(message: { message: { raw: Hex } }): Promise<Hex> };

/** What Core's createToken takes: the launch with its lane, and the signature of this deployment's signer for one creator. */
export async function launchArgs(signer: Signer, chainId: number, creator: Address, lane: { passes: Address; presetId: string }, o: LaunchOptions, quoteAsset: Address, now: bigint): Promise<[Hex, Hex]> {
  const trade = encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }], [lane.passes, BigInt(o.list), BigInt(o.laneSeconds), o.maxPerPass, BigInt(o.minCrowd)]);
  const args = encodeAbiParameters(createType as never, [
    {
      requestId: BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000)),
      presetId: BigInt(lane.presetId),
      validTimestamp: now + 3600n,
      createFee: 0n,
      presaleQuote: o.firstBuy ?? 0n,
      antiSniperEnabled: false,
      partner: zeroAddress,
      init: { name: o.name, symbol: o.symbol, tokenUri: '', maxSupply: 10n ** 27n, saleAmount: o.sale ?? 8n * 10n ** 26n, raiseAmount: o.raise ?? 10n ** 17n, quoteAsset, tokenSalt: zeroHash, token: '0x', vault: '0x', curve: '0x', trade, migrate: '0x', customData: '0x' },
    },
  ] as never);
  const digest = keccak256(encodePacked(['string', 'uint256', 'address', 'bytes32'], ['createOpenFourToken', BigInt(chainId), creator, keccak256(args)]));
  return [args, await signer.signMessage({ message: { raw: digest } })];
}
