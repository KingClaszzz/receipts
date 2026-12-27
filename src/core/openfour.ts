// The parts of OpenFour the lane talks to. Signatures come from OpenFour's own developer kit.
import { createPublicClient, decodeErrorResult, http, parseAbi, toHex, type Address, type Hex, type PublicClient, type Transport } from 'viem';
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
