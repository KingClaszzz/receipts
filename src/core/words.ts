// Reads a post about a trade the way a curious stranger would: which launch, which result, how long, how early. Then it
// counts the wallets those words fit in the month's public trades. All of it runs in the writer's own browser.
import { EARLY, HABIT, multiple, WINS, type Claim } from './claims.ts';
import { asPosted } from './posts.ts';
import { AT_GRADUATION, HOLDS, type Position } from './record.ts';

/**
 * The month's trades, with a number in place of each address. Every buy takes five numbers: wallet, how many bought
 * before it, result in thousandths, which of the four readings are known, and at which of them it still held.
 */
export type Trades = { launches: [symbol: string, graduated: 0 | 1][]; buys: number[][]; /** Wallets the lists leave out: new ones and copies, most of them bots. */ bots?: number[] };
type Buy = { wallet: number; rank: number; times: number; known: number; held: number };
type Test = (b: Buy) => boolean;

export function tradesOf(wallets: Map<string, Position[]>, bot: (wallet: string) => boolean = () => false): Trades {
  const at = new Map<string, number>(), out: Trades = { launches: [], buys: [], bots: [] };
  const bits = (p: Position, yes: (kept: number) => boolean) => [0, 1, 2, 3].reduce((n, k) => (p.kept[k] !== undefined && yes(p.kept[k]!) ? n | (1 << k) : n), 0);
  [...wallets].forEach(([address, ps], wallet) => {
    if (bot(address)) out.bots!.push(wallet);
    for (const p of ps) {
      const { token, symbol, graduated } = p.launch;
      if (!at.has(token)) at.set(token, out.launches.push([symbol, graduated ? 1 : 0]) - 1), out.buys.push([]);
      out.buys[at.get(token)!].push(wallet, p.rank, Math.round(multiple(p) * 1000), bits(p, () => true), bits(p, (kept) => kept >= HOLDS));
    }
  });
  return out;
}

/** One thing a post says about a trade. `wider` says it less exactly, `card` is the card that says it with a proof, and `unread` means that the words say more than was counted. */
export type Fact = { kind: 'held' | 'result' | 'up' | 'place'; says: string; test: Test; wider?: Fact; card?: Claim; unread?: boolean };
/** Launches with the name in the post. A name can belong to several. */
export type Named = { says: string; launches: number[] };
export type Post = {
  /** Each launch and what the post says about it. Without a launch the facts can be about any trade. */
  about: { named?: Named; facts: Fact[] }[];
  /** "Held 5 of 7". */
  habit?: { held: number; of: number };
  /** Numbers, amounts, times and words in the post that were not counted. Whoever reads the post can use them all the same. */
  unread: string[];
  /** What some of them give away, when we know. */
  why: string[];
};

/** What the page says back, in the language of the post. */
const EN = { times: (n: string) => `${n}x`, over: (n: number) => `more than ${n}x`, up: 'in profit', first: (n: number) => `among the first ${n}`, place: (n: number) => `buyer #${n}`, held: ['held for ten minutes', 'held for an hour', 'held for a day', 'held until it graduated'] };
const ZH: typeof EN = { times: (n) => `${n}倍`, over: (n) => `超过${n}倍`, up: '赚了', first: (n) => `前${n}个买的`, place: (n) => `第${n}个买的`, held: ['拿了十分钟', '拿了一小时', '拿了一天', '拿到毕业'] };

const held = (step: number, say = EN): Fact => ({ kind: 'held', says: say.held[step], card: step === AT_GRADUATION ? 'graduate' : step === 2 ? 'diamond' : undefined, test: (b) => !!(b.held & (1 << step)) });
const up = (say = EN): Fact => ({ kind: 'up', says: say.up, test: (b) => b.times > 1000 });
/** "More than 2x", and the rounder way to say it if there is one. */
const over = (n: number, say = EN, wide = true): Fact => ({ kind: 'result', says: say.over(n), card: n >= 2 ? 'x2' : undefined, wider: wide && n > 2 ? over(2, say, false) : undefined, test: (b) => b.times >= n * 1000 });
/** A result as posted. As many decimals as were written have to match. */
function result(times: number, decimals: number, says: string, say = EN): Fact {
  const written = times.toFixed(decimals);
  return { kind: 'result', says, card: times >= 2 ? 'x2' : undefined, wider: times >= 2 ? over(Math.floor(times), say, false) : times > 1 ? up(say) : undefined, test: (b) => b.times > 0 && (b.times / 1000).toFixed(decimals) === written };
}
/** A result in percent. People round, so 180% also stands for 176% and 184%: the last digit that is not a zero has to match. */
function percent(sign: 1 | -1, text: string, says: string, say = EN): Fact {
  const n = num(text), step = decimals(text) ? 10 ** -decimals(text) : n && !(n % 10) ? 10 : n && !(n % 5) ? 5 : 1;
  return { ...result(1 + (sign * n) / 100, 2, says, say), test: (b) => b.times > 0 && Math.abs(b.times / 10 - 100 - sign * n) <= step / 2 + 0.05 };
}
const first = (n: number, say = EN): Fact => ({ kind: 'place', says: say.first(n), wider: n < EARLY ? first(EARLY, say) : undefined, card: n <= EARLY ? 'early' : undefined, test: (b) => b.rank < n });
const place = (n: number, say = EN): Fact => ({ kind: 'place', says: say.place(n), wider: n <= EARLY ? first(EARLY, say) : undefined, card: n <= EARLY ? 'early' : undefined, test: (b) => b.rank === n - 1 });

const N = String.raw`(\d+(?:[.,]\d+)?)`, OVER = String.raw`(over|more than|at least|above|>=?|≥)?\s*`;
const num = (text: string) => Number(text.replace(',', '.'));
const decimals = (text: string) => text.split(/[.,]/)[1]?.length ?? 0;
const DIGITS = '一二三四五六七八九', CN = `[${DIGITS}两十百]+`;
/** A number in digits or in Chinese, up to the hundreds: 十五 is 15 and 二十 is 20. */
function spelled(text: string): number {
  if (/^\d/.test(text)) return num(text);
  let all = 0, digit = 0;
  for (const c of text) c === '百' || c === '十' ? ((all += (digit || 1) * (c === '百' ? 100 : 10)), (digit = 0)) : (digit = c === '两' ? 2 : DIGITS.indexOf(c) + 1);
  return all + digit;
}
const HOLD = String.raw`\b(?:held|hold(?:ing)?|kept|keep(?:ing)?|hodl\w*)\b[^.!?\n]{0,60}?\b`, KEEP = '(?:拿|持有|抱|守|捂|持仓)[^。！？!?\\n]{0,8}?';
const MONEY = String.raw`\d+(?:,\d{3})*(?:\.\d+)?[km]?`, UNIT = String.raw`\s?(?:个\s?)?(?:usd[tc1]?|u|bnb|dollars|bucks|刀|块|美元)`;
const money = (text: string) => parseFloat(text.replaceAll(',', '')) * (/k$/i.test(text) ? 1e3 : /m$/i.test(text) ? 1e6 : 1);
type Look = [RegExp, (m: RegExpMatchArray) => Fact | null];
/** "Held for five days" counts as a day, because the readings stop there. The rest of it can still be looked up. */
const kept = (step: number, exact: RegExp, say = EN) => (m: RegExpMatchArray): Fact => (exact.test(m[0]) ? held(step, say) : { ...held(step, say), unread: true });
/** What the reader looks for, in English and in Chinese. The first pattern that matches a piece of text keeps it. */
const HELD: Look[] = [
  [new RegExp(`${HOLD}(?:until|till|when|at|through)\\b[^.!?\\n]{0,12}?\\bgraduat\\w+`, 'gi'), () => held(AT_GRADUATION)],
  // "Still holding" is said days later, so it counts as a day, and it says more than that.
  [/\b(?:still (?:holding|hold|in|have it|got it)|(?:not|never|haven['’]?t|didn['’]?t|did not|have not) (?:selling|sold|sell)|diamond[- ]?hand(?:s|ed|ing)?|holding strong)\b/gi, () => ({ ...held(2), unread: true })],
  [new RegExp(`${HOLD}(?:overnight|all night|through the night)\\b`, 'gi'), () => ({ ...held(1), unread: true })],
  [/还(?:拿着|在拿|持有|没卖)|一直没卖|没有?卖|死拿|拿住了|钻石手/g, () => ({ ...held(2, ZH), unread: true })],
  [new RegExp(`${KEEP}(?:一晚上?|一夜|过夜)`, 'g'), () => ({ ...held(1, ZH), unread: true })],
  [new RegExp(`${HOLD}(?:a (?:full |whole )?day|one day|\\d+ ?d(?:ays?)?|\\w+ (?:days|weeks?)|2[4-9] ?h\\w*)\\b`, 'gi'), kept(2, /\b(?:a|one|full|whole|1) ?d|24 ?h/i)],
  [new RegExp(`${HOLD}(?:an hour|\\d+ ?h(?:ours?|rs?)?|\\w+ hours|60 ?min\\w*)\\b`, 'gi'), kept(1, /\b(?:an|one|1) ?h|60 ?min/i)],
  [new RegExp(`${HOLD}(?:ten|\\d\\d) ?min\\w*`, 'gi'), kept(0, /\b(?:ten|10) ?min/i)],
  [new RegExp(`${KEEP}(?:毕业|打满)`, 'g'), () => held(AT_GRADUATION, ZH)],
  [new RegExp(`${KEEP}(?:(?:\\d+|[${DIGITS}两十几整]+)\\s*(?:天|周|个?星期)|2[4-9]\\s*个?小时)`, 'g'), kept(2, /(?:^|[^\d十])[1一整]\s*天|24/, ZH)],
  [new RegExp(`${KEEP}(?:(?:\\d+|[${DIGITS}两十几]+)\\s*个?多?(?:小时|钟头)|60\\s*分钟)`, 'g'), kept(1, /(?:^|[^\d十])[1一]\s*个?(?:小时|钟头)|60/, ZH)],
  [new RegExp(`${KEEP}(?:\\d\\d|[二三四五]?十)\\s*多?分钟`, 'g'), kept(0, /(?:^|[^二三四五])(?:10|十)\s*分钟/, ZH)],
];
const REST: Look[] = [
  [new RegExp(`${OVER}${N}\\s?x\\b(\\+)?|${OVER}\\bx${N}\\b(\\+)?`, 'gi'), (m) => {
    const text = m[2] ?? m[5], n = num(text);
    return m[1] || m[3] || m[4] || m[6] ? over(n) : result(n, decimals(text), EN.times(text));
  }],
  // "Turned 0.1 BNB into 3 BNB" is 30x, and the amounts say more than that.
  [new RegExp(`(\\$)?(${MONEY})(${UNIT})?\\s*(?:into|to|->|→|变成?了?|做到|干到|冲到)\\s*(\\$)?(${MONEY})(${UNIT})?(?![\\d.,]*\\s?(?:x|%|倍))`, 'gi'), (m) => {
    const n = money(m[5]) / money(m[2]), at = n < 10 ? 1 : 0;
    return m[1] || m[3] || m[4] || m[6] ? { ...result(n, at, EN.times(String(Number(n.toFixed(at))))), unread: true } : null;
  }],
  [/翻了?一?倍|赚了?一倍/g, () => ({ ...over(2, ZH), says: '翻倍' })],
  [new RegExp(`(超过|至少|不止)?\\s*(\\d+(?:\\.\\d+)?|${CN})\\s*倍(多|以上)?`, 'g'), (m) => {
    const n = spelled(m[2]);
    return m[1] || m[3] ? over(n, ZH) : result(n, decimals(m[2]), ZH.times(m[2]), ZH);
  }],
  [new RegExp(`(赚|涨|盈利|浮盈|收益|亏|跌)了?\\s*${N}\\s?%`, 'g'), (m) => percent(/亏|跌/.test(m[1]) ? -1 : 1, m[2], m[0], ZH)],
  [new RegExp(`(?:\\b(up|down|gained|lost|made|profit of)\\s+|([+-]))(?:about |around |~)?${N}\\s?%`, 'gi'), (m) => percent(/down|lost|-/i.test(m[1] ?? m[2]) ? -1 : 1, m[3], m[0].trim().toLowerCase())],
  [new RegExp(`\\b${N}\\s?%\\s+(?:profit|gain|up|return|in|on)\\b`, 'gi'), (m) => percent(1, m[1], `+${m[1]}%`)],
  [/\b(doubled|tripled|quadrupled)\b/gi, (m) => ({ ...over({ d: 2, t: 3, q: 4 }[m[1][0].toLowerCase()]!), says: m[1].toLowerCase() })],
  [/\bhalved\b|腰斩/gi, (m) => percent(-1, '50', m[0].toLowerCase(), /h/i.test(m[0]) ? EN : ZH)],
  [/\b(?:among |in |one of )?(?:the )?(?:first|top) (\d+)\b/gi, (m) => first(Number(m[1]))],
  [new RegExp(`前\\s*(\\d+|${CN})\\s*(?:个|位|名|买)[买的家]*`, 'g'), (m) => first(spelled(m[1]), ZH)],
  [/\b(?:buyer|buy|wallet) ?#? ?(\d+)\b|#(\d+) (?:buyer|to buy|in)\b|\b(\d+)(?:st|nd|rd|th) (?:buyer|buy|wallet|to buy)\b/gi, (m) => place(Number(m[1] ?? m[2] ?? m[3]))],
  [/\bfirst (?:buyer|to buy|(?:wallet|one|person|guy) (?:in(?:to)?|to buy))\b/gi, () => place(1)],
  [new RegExp(`第\\s*(\\d+|${CN})\\s*(?:个|位|名|买)[买的家]*`, 'g'), (m) => place(spelled(m[1]), ZH)],
  // "Loading up" is buying more, not a profit.
  [/(?<!\b(?:load|loading|loaded|stack|stacking|stacked|scoop|scooping|scooped|pick|picking|picked|fill|filling|filled|buy|buying|bought|ape|aped|aping|back|backing|set|setting|line|lined|show|showed) )\bup\b|\b(?:in profit|profit(?:ed)?|in the green|won|winner|took profits?|printed|banked|cashed out)\b/gi, () => up()],
  [/赚了?|盈利|止盈|吃肉/g, () => up(ZH)],
];
/** "Held 5 of 7", and in Chinese "7个里拿住了5个". */
const HABITS: [RegExp, (m: RegExpMatchArray) => { held: number; of: number }][] = [
  [/\b(\d+) (?:of|out of) (?:my |the )?(?:last )?(\d+)\b/gi, (m) => ({ held: Number(m[1]), of: Number(m[2]) })],
  [/(\d+)\s*个币?[里中][^。！？!?\n]{0,6}?(\d+)\s*个/g, (m) => ({ held: Number(m[2]), of: Number(m[1]) })],
];

/** What is left of a post and still says something about the trade: any number, a day or an hour, an amount in words, who made the launch. */
const LEFT = [
  /\bday (?:\d+|one)\b|\b(?:at|on|since) (?:the )?(?:launch|open|start)\b|\bfirst (?:minute|second|block|hour)s?\b|\bsame block\b|开盘/gi,
  /\b\w+[- ]?bagger\b|\b(?:went|go(?:ing|ne)?|down) to zero\b|\brug(?:ged|s|pull(?:ed)?)?\b|归零/gi,
  /[$€£¥#]?[+-]?\d+(?:[.,:/-]\d+)*(?:\s?(?:[km%$]|bnb|usd\w?|u|dollars?|bucks|am|pm|sec\w*|min\w*|h(?:ou)?rs?|days?|weeks?|st|nd|rd|th)\b|[%$]|\s?(?:个\s?bnb|[个万千百块刀点号分秒天月日]))?/gi,
  /\b(?:yesterday|today|tonight|last (?:night|week|weekend)|this (?:morning|afternoon|evening|week|weekend)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|christmas(?: eve| day)?|an hour ago|just now|within (?:seconds|minutes)|midnight|noon)\b/gi,
  /\b(?:half(?: an?)?|one|two|three|four|five|six|seven|eight|nine|ten|a few|a couple(?: of)?) (?:bnb|usd\w*|dollars|bucks|grand|figures|hundred|thousand)\b|\b(?:hundreds?|thousands?|millions?)\b/gi,
  /昨[天晚]|今[天早晚]|前天|刚刚|上周|本周|周末|(?:星期|周)[一二三四五六日天]|凌晨|早上|中午|下午|晚上|圣诞/g,
  /[一二三四五六七八九十两几百千]+\s?(?:个\s?)?(?:bnb|u\b|usd\w*|刀|块|美元|万|千|百|分钟|小时|秒)/gi,
];

/** Things a post can say that we do not count, and what each of them gives away. They are looked for before the facts. */
const RISKY: [RegExp, string][] = [
  [/\b(?:dev|devs|developer|creator|deployer)\b|\b(?:i|we) (?:launched|created|deployed|made) (?:it|this|the (?:coin|token))\b|\b(?:i|we) (?:launched|created|deployed)\b|\bmy (?:own )?(?:token|coin|launch)\b|我发的|我的币|我是(?:dev|开发者|项目方)|开发者|项目方/gi,
    'A launch has one creator, and the chain names it. If you made the launch, this is your wallet.'],
  [/\b(?:biggest|largest|top|whale)\b[^.!?\n]{0,12}?\b(?:holders?|bags?|wallets?|positions?)\b|\bwhales?\b|\b\d+(?:[.,]\d+)?\s?%\s+of\s+(?:the\s+)?(?:\$?\w+\s+)?(?:supply|tokens)\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|half a|a)\s+percent\b(?:\s+of\s+(?:the\s+)?[^.!?\n]{0,12}?\b(?:supply|tokens)\b)?|大户|鲸鱼|前十大|持仓第|占比|筹码/gi,
    'Who holds how much can be read from the chain at any time. A rank or a share of the supply points at one wallet or a few.'],
  [/(?:\b\d+(?:[.,]\d+)?\s?%\s+)?\b(?:(?:win|hit|success) ?rate|accuracy)\b(?:\s*(?:of|is|was|at|around|about|~|:|=)?\s*\d+(?:[.,]\d+)?\s?%)?|胜率\s*\d*(?:\.\d+)?%?/gi,
    'A win rate can be worked out for every wallet from its public trades.'],
  [/\bonly (?:coin|token|launch|one|thing|play|buy|trade)\b|\ball[- ]in\b|\bmy (?:first|only) (?:coin|token|buy|trade|launch)\b|\bfirst (?:buy|trade|coin) (?:on|of|ever)\b|第一次买|唯一/gi,
    'Which launches a wallet bought, and in what order, is public too. Few wallets bought just one.'],
  [/\blast (?:one|buyer|buy|wallet|person|guy) (?:in|before|to buy)\b|\bsold (?:the |at the )?(?:exact |very )?(?:top|peak|high)\b|\bbought (?:the |at the )?(?:exact |very )?(?:bottom|dip|low)\b|卖在最高|卖在顶|抄底|最后一个/gi,
    'The top, the bottom and the last buy before a launch graduates are single moments. Few wallets traded at each.'],
  [/\b(?:sniped?|sniping|bundled?|bundling)\b|狙击/gi, 'Snipes and bundles land in the first blocks of a launch, where there are only a few wallets.'],
];
/** A name that leads to a wallet by itself. */
const DOMAIN = /\b[a-z0-9][a-z0-9-]*\.(?:bnb|eth|sol|arb)\b/gi;
/** The month the trades are from. Saying its name tells nothing new. A day in it does. */
const MONTH = /\bdec(?:ember)?(?:,? 2026)?\b|(?:2026年)?(?:12|十二)月(?!份?\s*[\d一二三四五六七八九十])/gi;
/** Words that tell nothing about a trade. Any other word that is left over gets named, because we cannot say what it gives away. */
const PLAIN = new Set(`a an the i i'm im i’m me my mine we our us you your yours it its it's it’s this that these those here there
  is am are was were be been being has have had do does did done so and or but also just still then too very really even
  on in at of for with from to into by about out off over again all some any no yes not
  made make making got get getting gotten bought buy buying sold sell selling aped ape aping entered entry caught took take
  taking hit went go going turned turn flip flipped trade trades traded trading closed close
  coin coins token tokens bag bags play plays position launch launches memecoin memecoins meme memes four fourmeme bsc bnb
  chain month money this lol lmao lfg gm gn wagmi ngmi ser fren frens bro bros guys fam nice easy ez insane crazy wild huge big
  good great best lucky thanks thank finally ok okay man wow damn yeah yep let's lets both held hold holding kept keep wallet
  wallets own`.split(/\s+/));
const PLAIN_HAN = ['家人们', '兄弟们', '这个月', '这一波', '上车', '下车', '这波', '一波', '这次', '大家', '兄弟', '哈哈', '本月', '我', '的', '了', '在', '是', '也', '就', '都', '和', '这', '那', '个', '币', '一', '波', '吧', '啊', '呢', '哈', '很', '太', '真', '好', '买', '卖', '冲', '又', '还', '有', '把', '给', '被', '让', '跟', '与', '吗', '呀', '哦', '嘛', '啦', '们', '次', '月'];

/** An address or a transaction, also when a wallet app has shortened it. */
const HEX = /0x[0-9a-f]{3,}(?:(?:…|\.{2,3})[0-9a-f]{3,})?/gi;
/** What comes before a fact that did not happen. "Didn't hold it for a day" is not somebody who held. */
const NOT = /(?:\b(?:not|never|without|cannot|can['’]?t|won['’]?t|(?:did|do|does|could|was|is|have|has)n['’]?t|will|gonna|going to|could|would|might|missed(?: the| out on)?|hoping for|aiming for|wish(?:ed)? (?:i|we) (?:had|held))|没有?|不|未|会|想|希望|错过了?|差点)\s*(?:even |really |actually |another |a )?$/i;

/** Names that are also words of a post. They only count with a $ in front. */
const WORDS = new Set('BNB BSC BTC ETH USD USDT USDC ALL DEV CTO ATH PNL ROI The Max Fast Light Token Unknown Wow Moon Meme Four Held Made First Sold Buy Bought Still Took Doubled December'.split(' '));
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Names = { says: string; launches: number[]; at: RegExp[] }[];
/** The names of all launches, longest first, so that "4GACHA" is not read as "4". With a $ in any case, without one only as written. */
export function names({ launches }: Trades): Names {
  const by = Map.groupBy(launches.map(([symbol], i) => ({ name: symbol.trim().replace(/^\$/, ''), i })).filter((l) => l.name), (l) => l.name.toLowerCase());
  return [...by.values()]
    .sort(([a], [b]) => b.name.length - a.name.length)
    .map((ls) => {
      const plain = /^[\x20-\x7e]+$/.test(ls[0].name), end = plain ? '(?![A-Za-z0-9_])' : '';
      const money = /^[\d.,]+k?$/i.test(ls[0].name) ? '(?<=\\b(?:on|of|in|bought|held|sold) )' : ''; // "on $4" is a launch, "made $4" is not
      const spelled = [...new Set(ls.map((l) => l.name))];
      const bare = spelled.filter((name) => (plain ? name.length >= 3 && /[A-Z]/.test(name) && !WORDS.has(name) : [...name].length >= 2)).map(escape);
      const at = [new RegExp(`${money}\\$${escape(ls[0].name)}${end}`, 'gi')];
      if (bare.length) at.push(new RegExp(`${plain ? '(?<![A-Za-z0-9_$])' : ''}(?:${bare.join('|')})${end}`, 'g'));
      return { says: ls[0].name, launches: ls.map((l) => l.i), at };
    });
}

export function read(text: string, known: Names): Post {
  type Piece = { from: number; to: number; named?: Named; fact?: Fact };
  const pieces: Piece[] = [];
  let left = text;
  const take = (m: RegExpMatchArray) => (left = left.slice(0, m.index) + '\0'.repeat(m[0].length) + left.slice(m.index! + m[0].length));
  const post: Post = { about: [], unread: [], why: [] };
  const rest: string[] = [], why = new Set<string>();
  for (const m of left.matchAll(HEX)) take(m), rest.push(m[0].length > 13 && !/[….]/.test(m[0]) ? `${m[0].slice(0, 6)}…${m[0].slice(-4)}` : m[0]);
  for (const m of left.matchAll(DOMAIN)) take(m), rest.push(m[0]), why.add('A name like this one leads to the wallet by itself.');
  const name = (m: RegExpMatchArray, says: string, launches: number[]) => (take(m), pieces.push({ from: m.index!, to: m.index! + m[0].length, named: { says, launches } }));
  for (const { says, launches, at } of known) for (const look of at) for (const m of left.matchAll(look)) name(m, says, launches);
  for (const m of left.matchAll(/\$(?:[a-z]\w*|\p{L}[\p{L}\p{N}_]*)/giu)) name(m, m[0], []); // no launch of this month
  const said = (m: RegExpMatchArray) => text.slice(m.index, m.index! + m[0].length).trim(); // with the names it ran over
  for (const [look, reason] of RISKY) for (const m of left.matchAll(look)) take(m), rest.push(said(m)), why.add(reason);
  if (/held|hold|kept|拿|守|持有/i.test(text)) for (const [look, make] of HABITS) for (const m of left.matchAll(look)) take(m), (post.habit = make(m));
  if (post.habit) for (const m of left.matchAll(/\b(?:for\s+)?(?:an|one|1)\s?(?:hour|hr|h)\b|一个?小时/gi)) take(m); // a habit is counted at an hour
  for (const [look, make] of post.habit ? REST : [...HELD, ...REST]) for (const m of left.matchAll(look)) {
    const fact = make(m), from = m.index, to = from + m[0].length, not = NOT.exec(text.slice(0, from));
    if (!fact) continue;
    take(m);
    if (not) left = left.slice(0, not.index) + '\0'.repeat(from! - not.index) + left.slice(from); // the words that undo it go with it
    if (not || fact.unread) rest.push(text.slice(not?.index ?? from, to).trim());
    if (!not) pieces.push({ from, to, fact });
  }
  for (const m of left.matchAll(MONTH)) take(m);
  for (const look of LEFT) for (const m of left.matchAll(look)) take(m), rest.push(said(m));
  for (const m of left.matchAll(/[\p{L}][\p{L}\p{M}'’-]*/gu)) {
    const word = m[0].replace(/['’-]+$/, '');
    if (/\p{Script=Han}/u.test(word)) {
      let other = word;
      for (const plain of PLAIN_HAN) other = other.replaceAll(plain, ' ');
      for (const piece of other.split(/[\s\p{Script=Latin}]+/u)) if (piece.trim() && !/^\p{Script=Latin}/u.test(piece)) rest.push(piece.trim());
      for (const latin of word.match(/[\p{Script=Latin}][\p{Script=Latin}'’-]*/gu) ?? []) if (!PLAIN.has(latin.toLowerCase())) rest.push(latin);
    } else if (!PLAIN.has(word.toLowerCase())) rest.push(word);
  }
  post.unread = [...new Set(rest)];
  post.why = [...why];
  pieces.sort((a, b) => a.from - b.from);

  const about = new Map<Named, Fact[]>(pieces.flatMap((p) => (p.named ? [[p.named, []]] : [])));
  const loose: Fact[] = [];
  /**
   * The next launches on one side of a fact. "Up 2x on CAT" has another fact in between, and that is fine. Several launches
   * share a fact when they are a list, as in "CAT, FROG and DOG". In "2x on CAT. Still in FROG" they are not.
   */
  const run = (i: number, step: 1 | -1) => {
    const out: Piece[] = [];
    let j = i + step;
    while (pieces[j]?.fact) j += step;
    for (; pieces[j]?.named; j += step) {
      const [a, b] = step > 0 ? [out.at(-1), pieces[j]] : [pieces[j], out.at(-1)];
      if (a && b && !/^[\s,、，&+/]*(?:and|also|plus|then|和|与|跟|还有)?[\s,]*(?:also |on )?$/i.test(text.slice(a.to, b.from))) break;
      out.push(pieces[j]);
    }
    return out;
  };
  pieces.forEach((p, i) => {
    if (!p.fact) return;
    const inside = pieces.filter((q) => q.named && q.from > p.from && q.to < p.to);
    const [after, before] = [run(i, 1), run(i, -1)];
    const far = (gap: string) => gap.length + (/[,.;:\n，。；：、]|\band\b/.test(gap) ? 20 : 0);
    const near = !after.length ? before : !before.length ? after : far(text.slice(p.to, after[0].from)) <= far(text.slice(before[0].to, p.from)) ? after : before;
    const to = inside.length ? inside : near;
    if (to.length) for (const q of to) about.get(q.named!)!.push(p.fact);
    else loose.push(p.fact);
  });
  const clean = (facts: Fact[]) => facts.filter((f) => f.kind !== 'up' || !facts.some((g) => g.kind === 'result')); // "up 2.31x" is one fact
  post.about = [...about].map(([named, facts]) => ({ named, facts: clean(facts) }));
  if (loose.some((f) => f.kind !== 'up')) post.about.push({ facts: clean(loose) }); // "up" alone, with no launch, is an ordinary word
  return post;
}

const FIVE = 5;
function* buys(trades: Trades, launches?: number[]): Generator<Buy> {
  for (const l of launches ?? trades.buys.keys()) {
    const b = trades.buys[l];
    for (let i = 0; i < b.length; i += FIVE) yield { wallet: b[i], rank: b[i + 1], times: b[i + 2], known: b[i + 3], held: b[i + 4] };
  }
}

/** How many wallets a post fits. `null` if there is nothing in it to look up. With `people`, not counting bots. */
export function fits(post: Post, trades: Trades, people = false): number | null {
  const sets: Set<number>[] = post.about.map(({ named, facts }) => {
    const set = new Set<number>();
    for (const b of buys(trades, named?.launches)) if (facts.every((f) => f.test(b))) set.add(b.wallet);
    return set;
  });
  if (post.habit) {
    const all = new Map<number, [held: number, of: number]>();
    // The same rule as `judged`: gone within ten minutes, or the hour is over.
    for (const b of buys(trades)) if (b.known & 1 && (!(b.held & 1) || b.known & 2)) (([h, n] = all.get(b.wallet) ?? [0, 0]) => all.set(b.wallet, [h + (b.held & 2 ? 1 : 0), n + 1]))();
    sets.push(new Set([...all].filter(([, [h, n]]) => h === post.habit!.held && n === post.habit!.of).map(([w]) => w)));
  }
  if (!sets.length) return null;
  const found = sets.reduce((a, b) => a.intersection(b));
  // Somebody looking for the writer can skip the bots, unless only bots fit: then the writer is one of them.
  return (people && trades.bots?.length && found.difference(new Set(trades.bots)).size) || found.size;
}

/** The same post with less in it, and how many wallets it would fit then. Only ways that help are returned. */
export function wider(post: Post, trades: Trades, people = false): { say: string; fits: number }[] {
  const now = fits(post, trades, people) ?? 0;
  const rounded: Post = { ...post, about: post.about.map((a) => ({ ...a, facts: a.facts.map((f) => f.wider ?? f) })) };
  const exact = post.about.flatMap((a) => a.facts).filter((f) => f.wider);
  const [only, second] = post.about.filter((a) => a.named);
  const unnamed = (p: Post): Post => ({ ...p, about: p.about.map(({ facts }) => ({ facts })) });
  const ways: { say: string; post: Post }[] = [];
  const round = `Say “${[...new Set(exact.map((f) => f.wider!.says))].join('” and “')}”`;
  if (exact.length) ways.push({ say: round, post: rounded });
  if (only && !second && only.facts.length) {
    ways.push({ say: 'Leave out the launch', post: unnamed(post) });
    if (exact.length) ways.push({ say: `${round}, without the launch`, post: unnamed(rounded) });
  }
  let most = now;
  return ways.map(({ say, post }) => ({ say, fits: fits(post, trades, people)! })).filter((w) => w.fits > most && (most = w.fits));
}

/** The cards that say what this post says. */
export function cardsFor(post: Post, trades: Trades): Claim[] {
  const out = new Set<Claim>();
  for (const { named, facts } of post.about) for (const { card } of facts) if (card && (card !== 'early' || !named || named.launches.some((l) => trades.launches[l][1]))) out.add(card);
  if (post.about.filter((a) => a.named && a.facts.some((f) => f.kind === 'up')).length >= WINS) out.add('wins');
  if (post.habit && post.habit.of >= HABIT && post.habit.held * 2 > post.habit.of) out.add('steady');
  return [...out];
}

/** One of the month's trades that at least doubled, the way people post it. */
export function anyTrade(trades: Trades, known: Names, random = Math.random): string {
  for (;;) {
    const l = Math.floor(random() * trades.launches.length), own = [...buys(trades, [l])].filter((b) => b.times >= 2000 && !trades.bots?.includes(b.wallet));
    const pick = own[Math.floor(random() * own.length)], symbol = trades.launches[l][0].trim().replace(/^\$/, '');
    const text = pick && `Made ${asPosted(pick.times / 1000)}x on $${symbol}`;
    if (text && read(text, known).about[0]?.named?.launches.includes(l)) return text;
  }
}
