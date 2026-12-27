// The public events every list is built from. Nothing here is ours: both contracts belong to Four.meme.
import { decodeEventLog, encodeEventTopics, parseAbi, type Hex, type Log } from 'viem';

/** Classic Four.meme (TokenManager2) and OpenFour Core on BNB Smart Chain mainnet. */
export const CLASSIC = '0x5c952063c7fc8610FFDB798152D69F0B9550762b';
export const OPENFOUR = '0xebe7b6C1089D9F72aD07f34E36d898e44E5e27f3';

const classicAbi = parseAbi([
  'event TokenCreate(address creator, address token, uint256 requestId, string name, string symbol, uint256 totalSupply, uint256 launchTime, uint256 launchFee)',
  'event TokenPurchase(address token, address account, uint256 price, uint256 amount, uint256 cost, uint256 fee, uint256 offers, uint256 funds)',
  'event TokenSale(address token, address account, uint256 price, uint256 amount, uint256 cost, uint256 fee, uint256 offers, uint256 funds)',
  'event LiquidityAdded(address base, uint256 offers, address quote, uint256 funds)',
]);
const openAbi = parseAbi([
  'event TokenCreated(uint256 requestId, uint256 indexed presetId, address indexed creator, address indexed token, string name, string symbol, uint256 maxSupply, uint256 saleAmount, uint256 raiseAmount, uint256 initialPrice, address quoteAsset, address vault, address curveModule, address tradeModule, address migrateModule, address customData, address tokenModule, string tokenMetaUri, uint256 flags, bytes encodedTags)',
  'event TradeExecuted(address indexed token, address indexed trader, uint256 indexed presetId, bool isBuy, address quoteAsset, address vault, uint256 requestedTokenAmount, uint256 tokenAmount, uint256 curveQuoteAmount, uint256 traderQuoteAmount, uint256 lastPrice, uint256 slippageLimit, uint256 protocolFee, uint256 taxFee, uint256 devFee, uint256 antiSniperFee, uint256 totalRaised, uint256 remainingForSale)',
  'event MigrateExecuted(uint256 indexed presetId, address indexed caller, address indexed token, address vault, address migrateModule, bytes8 migrateTagId, uint256 totalRaised, uint256 remainingForSale, bytes32 hookDataHash, uint8 migratedDataVersion, bytes encodedMigratedData)',
]);

const abi = [...classicAbi, ...openAbi] as const;

export const FILTERS = [
  { address: CLASSIC, topics: [classicAbi.map((e) => encodeEventTopics({ abi: [e] })[0])] },
  { address: OPENFOUR, topics: [openAbi.map((e) => encodeEventTopics({ abi: [e] })[0])] },
] as const;

/**
 * One stored event: [block, log index, kind, token, account, token amount, quote amount].
 * Kinds: b/s a buy or sell on the bonding curve, g the token left the curve (graduated), c it was created.
 * For a buy the quote amount is everything the buyer paid, fees included. For a sell it is what the seller received.
 * For c the account is the creator and the two amounts hold the name and the symbol.
 */
export type Row = [block: number, index: number, kind: 'b' | 's' | 'g' | 'c', token: string, account: string, amount: string, quote: string];

type RawLog = Pick<Log, 'address' | 'data' | 'topics'> & { blockNumber: Hex; logIndex: Hex };

export function toRow(log: RawLog): Row | null {
  let e;
  try {
    e = decodeEventLog({ abi, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
  } catch {
    return null; // an event we do not use
  }
  const at = [Number(log.blockNumber), Number(log.logIndex)] as const;
  const lower = (a: string) => a.toLowerCase();
  switch (e.eventName) {
    case 'TokenPurchase':
      return [...at, 'b', lower(e.args.token), lower(e.args.account), String(e.args.amount), String(e.args.cost + e.args.fee)];
    case 'TokenSale':
      return [...at, 's', lower(e.args.token), lower(e.args.account), String(e.args.amount), String(e.args.cost - e.args.fee)];
    case 'TradeExecuted':
      return [...at, e.args.isBuy ? 'b' : 's', lower(e.args.token), lower(e.args.trader), String(e.args.tokenAmount), String(e.args.traderQuoteAmount)];
    case 'LiquidityAdded':
      return [...at, 'g', lower(e.args.base), '', '0', '0'];
    case 'MigrateExecuted':
      return [...at, 'g', lower(e.args.token), '', '0', '0'];
    case 'TokenCreate':
    case 'TokenCreated':
      return [...at, 'c', lower(e.args.token), lower(e.args.creator), e.args.name.slice(0, 64), e.args.symbol.slice(0, 32)];
  }
}
