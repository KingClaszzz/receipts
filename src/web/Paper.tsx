import { useEffect, useState, type ReactNode } from 'react';
import { cardId, message } from '../core/card.ts';
import { CLAIMS, EARLY, FLOOR, HABIT, WINS, type Claim } from '../core/claims.ts';
import { CLASSIC, OPENFOUR } from '../core/sources.ts';
import { Go } from './App.tsx';
import { Bars, Sees } from './Figures.tsx';
import { monthRows, PostTable } from './Posted.tsx';
import { Raw } from './Slab.tsx';
import { day, listUrl, number, percent, REPO, useIndex, type Index } from './data.ts';
import testnet from './testnet.json';

const PARTS = {
  summary: 'Summary',
  problem: 'What a trader gives away',
  record: 'What we count',
  lists: 'Lists and rules',
  card: 'How a card works',
  pass: 'How a pass works',
  openfour: 'The lane on OpenFour',
  sees: 'Who can see what',
  attacks: 'Ways to cheat',
  results: 'What we tested',
  limits: 'Limits and misuse',
  prior: 'Prior work',
  next: 'What comes next',
  sources: 'Sources',
} as const;
type Part = keyof typeof PARTS;
const ORDER = Object.keys(PARTS) as Part[];

const Section = ({ id, children }: { id: Part; children: ReactNode }) => (
  <section id={id}>
    <h2>{PARTS[id]}</h2>
    {children}
  </section>
);
const File = ({ at, children }: { at: string; children: ReactNode }) => <a href={`${REPO}/blob/main/${at}`}>{children}</a>;

/** The part that is being read, for the list of contents. */
function useReading(): Part {
  const [at, setAt] = useState<Part>('summary');
  useEffect(() => {
    const on = () => setAt([...ORDER].reverse().find((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.35) ?? 'summary');
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  return at;
}

type Step = [what: string, says: string, where: string, secret?: true];
/** A row of steps. The dark ones happen on the holder's own device. */
const Flow = ({ title, steps }: { title: string; steps: Step[] }) => (
  <div className="flow">
    <h3>{title}</h3>
    <ol>
      {steps.map(([what, says, where, secret]) => (
        <li key={what} data-secret={secret}>
          <b>{what}</b>
          <span>{says}</span>
          <span className="where">{where}</span>
        </li>
      ))}
    </ol>
  </div>
);

const Text = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <div className="scroll">
    <table className="plain text">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([first, ...rest], i) => (
          <tr key={i}>
            <th scope="row">{first}</th>
            {rest.map((cell, j) => (
              <td key={j} data-head={head[j + 1]}>
                <span>{cell}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** The paper itself, lying on the table with a card on top. */
const Book = ({ index }: { index: Index }) => (
  <div className="book-scene" aria-hidden="true">
    <div className="book">
      <div className="book-page">
        <b className="display">Receipts</b>
        <ul>
          {ORDER.slice(0, 12).map((id) => (
            <li key={id}>{PARTS[id]}</li>
          ))}
        </ul>
      </div>
      <div className="book-card">
        <Raw face={{ claim: 'steady', size: index.all.steady![1], season: index.season.name, seed: 20 }} />
      </div>
    </div>
  </div>
);

/** Each rule as the code applies it. */
const RULES: Record<Claim, string> = {
  steady: `At least ${HABIT} launches whose first hour is over, and more than half of them still held after that hour.`,
  diamond: 'At least one launch still held 24 hours after the first buy.',
  graduate: 'At least one launch still held at the block before it graduated.',
  early: `Among the first ${EARLY} wallets to buy a launch that graduated later.`,
  wins: `At least ${WINS} launches sold for more than was paid, fees included.`,
  x2: 'At least one launch sold for twice what was paid, or more.',
};

export default function Paper() {
  const state = useIndex();
  const at = useReading();
  const index = state && state !== 'failed' ? state : null;
  // The page is as long as its numbers allow, so a link to one part has to wait for them.
  useEffect(() => {
    if (index && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [index]);
  if (!index)
    return (
      <section className="section section--app">
        <p className="wrap" role="status">
          {state ? 'The numbers for this paper could not be loaded. Reload to try again.' : 'Loading the paper.'}
        </p>
      </section>
    );

  const { season, study, posts, kept, rush, start } = index;
  const share = (part: number, whole: number) => `${percent(part, whole).toFixed(1)}%`;
  const claims = (Object.keys(CLAIMS) as Claim[]).filter((c) => index.all[c]);
  return (
    <>
      <section className="mint masthead">
        <div className="wrap masthead-row">
          <div className="masthead-text">
            <h1>Prove the record, keep the wallet.</h1>
            <p className="lead">The Receipts whitepaper: how a trading record on Four.meme becomes something you can show, and what that costs in privacy.</p>
            <p className="small">
              Version of 1 January 2027. Numbers cover {season.name} from block {number(season.from)} to {number(season.to)} ({day(season.time)}).
            </p>
            <button type="button" className="btn btn--plain" onClick={() => print()}>
              Print or save as PDF
            </button>
          </div>
          <Book index={index} />
        </div>
      </section>

      <div className="wrap paper">
        <nav className="contents" aria-label="Contents">
          <ol>
            {ORDER.map((id) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={at === id ? 'true' : undefined}>
                  {PARTS[id]}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article>
          <Section id="summary">
            <p>
              Trades on Four.meme are public. That is why a trading record can be checked at all. It is also why nobody can show one good trade without showing the wallet behind it, and with the wallet every other trade.
            </p>
            <p>
              Receipts takes the two apart. It reads the public trades of a month, works out which wallets meet a fixed rule, and publishes those lists. A wallet on a list can then prove that it is one of them without saying which one. The proof is a card: a link or a picture that anybody can check in a browser. It needs no transaction and no sign-up.
            </p>
            <p>
              The same lists can open the first minutes of a launch on OpenFour. A listed wallet takes a pass in public. Later a new wallet proves that it holds one of the passes, and OpenFour’s Core lets it buy once, up to a limit. The launch learns that a patient trader is buying. It does not learn which one.
            </p>
            <Text
              head={['What the track asks for', 'What Receipts does', 'Try it']}
              rows={[
                ['Tools that leak less about a trader', 'Reads a post before it is sent, counts the wallets it could be, and offers words or a card that point at a crowd', <Go to="/post">Before you post</Go>],
                ['Groups that check who may join without linking a wallet to a person', 'A link that asks for one card, and a page that checks all answers at once', <Go to="/groups#door">Six sample cards</Go>],
                ['Fair launches with rules that anyone can audit', 'A lane for regulars whose rules are stored in the launch', <Go to="/launch#plan">Lane planner</Go>],
                ['Showing one part of a record and not the rest', 'Six separate cards, and a count of how far several of them narrow the crowd', <Go to="/cards?practice">Practice wallet</Go>],
              ]}
            />
          </Section>

          <Section id="problem">
            <p>
              Traders post results, and they know better than to post an address. So they write “2.31x on CAT” and leave the rest out. The trades are public, though, and anyone can look up which wallets made 2.31x on CAT.
            </p>
            <p>
              They have reason to hide it. A known wallet gets followed: <a href="https://arxiv.org/abs/2601.08641">a 2026 paper</a> calls copy trading the dominant strategy for buying into memecoins, and the node provider QuickNode has <a href="https://www.quicknode.com/guides/quicknode-products/streams/copytrading-bot">a guide to a bot that repeats one wallet’s buys on Four.meme</a> within seconds. Being copied costs money, a median of 63 basis points per trade on Hyperliquid in Avail’s study (see the sources). And big wins are looked up: in October 2025 Lookonchain traced a BNB Chain memecoin trade that turned about $3,000 into $2 million to its wallet, and <a href="https://cointelegraph.com/news/crypto-trader-turns-3k-2m-650x-return-cz-memecoin">Cointelegraph</a> printed the start of the address.
            </p>
            <p>
              We did that for the whole month. Of {number(posts.wins)} trades that ended with a profit, {number(posts.alone)} ({share(posts.alone, posts.wins)}) are the only one of their launch with that result to two decimals. Of the {number(posts.big.wins)} trades that at least doubled, it is {number(posts.big.alone)} ({share(posts.big.alone, posts.big.wins)}). Those posts name the wallet as surely as the address would.
            </p>
            <PostTable rows={monthRows(index)} />
            <p className="small">
              How many wallets fit a fact when it is posted, and when it is on a card. For each list we took every wallet on it, let it name the launch that most others share, and show the wallet in the middle. The words are examples. The place in the queue belongs to one wallet by definition.
            </p>
            <p>
              The page <Go to="/post">Before you post</Go> does this for anybody’s own words. It picks out the launch, the result, the time held and the place in the queue, counts the wallets with such a trade, and shows which words or which card would point at more of them. It loads the whole month at once and counts in the reader’s tab, so the site never learns what was written. It reads English and Chinese, because 45% of the month’s real buys were on launches with a Chinese name. It does not count amounts of money, dates, addresses or words it does not know. It names each of them and gives the number as the most the crowd can be. For some, such as being a launch’s dev, a holder’s rank or a win rate, it says what they give away. Wallets that the lists leave out as bots are not counted in the crowd, unless only such wallets fit: then the writer is one of them. It has {season.closed ? `every trade of ${season.name}` : `the trades up to ${day(season.time)}`}, so a trade from after that is not in it. It reads fixed patterns, so it can miss a detail that is put in another way.
            </p>
            <p>
              Launch creators have the opposite problem. They want to know who is buying, and an open sale tells them nothing. We read the balance behind each of the {number(index.buys)} real buys at three moments:
            </p>
            <Bars says="still had the tokens" rows={[['Ten minutes after buying', kept[0].held, kept[0].read], ['An hour after buying', kept[1].held, kept[1].read], ['A day after buying', kept[2].held, kept[2].read]]} />
            <p>
              Which wallets stay? We judged wallets on the first {study.days} days of the month and then looked only at what they bought afterwards, so that no buy counts on both sides.
            </p>
            <Text
              head={['Judged on the first days', 'Wallets', 'Later buys', 'Gone in ten minutes', 'Same, bought in the first two minutes']}
              rows={(
                [
                  [`Took profit on ${WINS} launches or more`, study.winners],
                  ['Everyone', study.everyone],
                  ['Held most of their launches for an hour', study.steady],
                ] as const
              ).map(([who, g]) => [who, number(g.wallets), number(g.buys), share(g.gone, g.buys), share(g.first.gone, g.first.buys)])}
            />
            <p>
              Past winners are the first to sell. Past holders are the ones who stay. This decides the design: a card may show a profit, but only patience opens a launch. The group of holders is small ({number(study.steady.wallets)} wallets), so we read the gap as a direction and not as a precise rate.
            </p>
            <p>
              Buyers cannot tell who had a head start. {number(start.busy)} launches of the month had {start.others} wallets or more come after their first block. In {number(start.early)} of them ({share(start.early, start.busy)}) somebody besides the creator had bought in the very block the coin was made in, and in the middle one of those they took {start.taken.toFixed(1)}% of a billion tokens. Nobody can see a coin before that block, so they knew it was coming, or they watched transactions that were still waiting. The chain does not say which. <a href="https://x.com/covachong/status/2132736596193718505">Cova</a>, who leads business development at Four.meme, asked for disclosures that anyone can verify and that keep the finances of the people in them private.
            </p>
          </Section>

          <Section id="record">
            <p>
              Everything starts from two contracts on BNB Smart Chain: Four.meme’s TokenManager2 (<span className="address">{CLASSIC}</span>) and OpenFour’s Core (<span className="address">{OPENFOUR}</span>). A collector reads the events for new launches, buys, sales and graduations. We do not ask Four.meme for anything, and no trader has to take part.
            </p>
            <dl className="rows">
              <div>
                <dt>A launch</dt>
                <dd>
                  Counts if it was created in the month. There were {number(index.launches)}. Only {number(index.bought)} had a real buy from somebody else than the creator, and {number(index.graduated)} graduated.
                </dd>
              </div>
              <div>
                <dt>A real buy</dt>
                <dd>At least 0.1% of the usual supply, on the curve, on somebody else’s launch. Most smaller buys come from fleets of wallets that leave dust. {number(index.wallets)} wallets made a real buy.</dd>
              </div>
              <div>
                <dt>Held</dt>
                <dd>
                  The wallet’s token balance is read from the chain ten minutes, an hour and a day after its first buy, and at the block before the launch graduates. 95% or more still there counts as held. Sale events alone would be wrong, because a sale through a trading bot’s contract names the bot. The gap to 100% leaves room for tokens that charge a fee.
                </dd>
              </div>
              <div>
                <dt>Profit</dt>
                <dd>What the wallet received for sales on the curve in its own name, against what it paid with fees. If it sold more than it bought, part of it came from elsewhere, and the result does not count. This leaves out some winners who sell through a bot.</dd>
              </div>
              <div>
                <dt>Left out</dt>
                <dd>
                  Contracts, because they cannot sign. {number(index.young)} new wallets, which had sent fewer than 10 transactions before their first buy: bots that make a launch look popular use hundreds of them. And {number(index.copies)} wallets that bought the same launches as one that started earlier, or much the same: five or more in common, and at least half of all that either bought. They are most likely one person or one bot, so of each such group only the first counts.
                </dd>
              </div>
            </dl>
          </Section>

          <Section id="lists">
            <p>
              A list is every wallet for which one sentence is true. The rules are <File at="src/core/claims.ts">one short file</File>, and there is no score and no weight in them.
            </p>
            <Text
              head={['Card', 'The rule', 'Wallets']}
              rows={claims.map((c) => [CLAIMS[c].name, RULES[c], <a href={listUrl(index.all[c]![0])}>{number(index.all[c]![1])}</a>])}
            />
            <p>
              Four of the rules also exist for single launches, so that a group can ask for holders of its own token. {number(index.tokens.length)} of the {number(index.graduated)} graduated launches had enough buyers. No list is made for fewer than {FLOOR} wallets.
            </p>
            <h3>The name of a list is its content</h3>
            <p>
              The wallets are sorted by address and put into a Merkle tree of 16 levels, with Poseidon2 as its hash. The top of the tree is then hashed once more with the rule: which launch, which card, and the first block that counts. The result, the root, is the name of the list.
            </p>
            <p>
              So a list cannot be changed without changing its name, and the same wallets cannot be passed off as the answer to another question. Anyone can <a href={`${REPO}#rebuild-a-list-yourself`}>rebuild a list from the chain</a> and compare. If somebody was added or left out, us included, the names differ and the script prints who it was.
            </p>
            <p>
              While the month runs, a list is a snapshot at a stated block. {season.closed ? 'The month is over, so these lists are final.' : 'When the month ends, the final lists follow.'} Published lists stay online, because cards were made with them.
            </p>
          </Section>

          <Section id="card">
            <figure>
              <Flow
                title="From public trades to a card"
                steps={[
                  ['Trades', 'Buys, sales and balances of a month', 'On the chain'],
                  ['A list', 'Every wallet the rule is true for', 'Published'],
                  ['A signature', 'The wallet signs a text that names the list and the card', 'On your device', true],
                  ['A proof', 'Made from the signature and the list', 'On your device', true],
                  ['A check', 'The reader’s browser checks the proof and the list', 'With the reader'],
                ]}
              />
              <figcaption className="small">The dark steps happen in the holder’s browser. Only the proof comes out of it.</figcaption>
            </figure>
            <p>The wallet signs plain text. This is what the wallet app shows, here for a Graduate card with “@kai” on its label:</p>
            <blockquote className="sheet slip">{message(index.all.graduate![0] as `0x${string}`, cardId('@kai', '0x9c1f47a3e05b8d2264fa7be01973cd58'))}</blockquote>
            <p>
              The number after “Card” is a hash of the name on the label and a random number. The proof is made by a <File at="circuit/src/main.nr">Noir circuit</File> with the UltraHonk proof system. It has 62,696 gates and proves four things at once:
            </p>
            <ol className="steps">
              <li>There is a valid Ethereum signature over exactly this text.</li>
              <li>The key that made it belongs to some address.</li>
              <li>That address is a leaf of the tree, under this rule and this root.</li>
              <li>The proof is for this card and no other.</li>
            </ol>
            <p>
              The signature, the key, the address and its place in the tree are private inputs. The reader gets the root, the hash of the text, the card’s number and the proof. The proof is 8,768 bytes and looks like noise. Making it takes 5 to 15 seconds on a laptop, the first one longest, and checking it about one.
            </p>
            <h3>What the reader checks</h3>
            <p>
              The check runs in the reader’s browser. It tests the proof, loads the list with that root, works out the root again from the wallets and the rule, and compares. If the proof is good but the list is not ours, the page says so, because anyone can make up a list. The size of the crowd is the largest thing on the card, because it is what the reader has to judge: “one of {number(index.all.graduate![1])}” says little about who it is, “one of 10” says a lot.
            </p>
            <h3>What a card cannot promise</h3>
            <p>
              A normal wallet signature contains a random number, so one wallet can sign the same text in many ways. Nothing in it can serve as a mark that says “used” and stays private. So a wallet can make several cards, under several names, and nobody can tell. For showing a result that is harmless. Where one wallet must mean one seat, a card is not enough, and that is what the pass is for.
            </p>
          </Section>

          <Section id="pass">
            <figure>
              <Flow
                title="From a list to a purchase"
                steps={[
                  ['A listed wallet', 'Takes one pass from the Passes contract', 'On the chain'],
                  ['An hour of rest', 'Others take theirs, and the crowd grows', 'On the chain'],
                  ['A new wallet', 'Funded from an exchange, not from the listed one', 'On the chain'],
                  ['A proof', '“I hold one of these passes”, for this buyer and this launch', 'On your device', true],
                  ['The purchase', 'OpenFour’s Core asks the lane, and the pass is marked as used', 'On the chain'],
                ]}
              />
              <figcaption className="small">Every public step is visible to all. What nobody can see is which pass belongs to the new wallet.</figcaption>
            </figure>
            <p>
              To take a pass, the listed wallet sends one transaction with a commitment: the public half of a secret that comes from a signature, so the wallet can bring it back at any time. The <File at="contracts/src/Passes.sol">contract</File> checks that the wallet is on the list and gives it one pass, once. The pass goes to the bottom of a tree of 16 levels, as deep as a proof can reach, so nothing can hide under it.
            </p>
            <p>
              Later any other wallet can prove that it knows the secret behind one of the passes. The proof is <a href="https://semaphore.pse.dev">Semaphore</a> v4, unchanged, with its own circuit and keys. Two values are fixed inside it:
            </p>
            <dl className="rows">
              <div>
                <dt>The buyer</dt>
                <dd>The proof is made for one address. A bot that copies it from a waiting transaction gets a proof that is good for somebody else.</dd>
              </div>
              <div>
                <dt>The launch</dt>
                <dd>A pass gives one number for each launch, whoever uses it. The lane remembers the number, so a pass buys once. For another launch the number is different, and the two cannot be matched.</dd>
              </div>
            </dl>
            <p>
              A proof is made about the crowd at some moment. The contract keeps the size and the time of every such moment and refuses one that is younger than an hour or smaller than the creator asked for. Without the hour, a pass taken at 12:00 and a purchase at 12:01 would tell everyone who bought.
            </p>
          </Section>

          <Section id="openfour">
            <p>
              OpenFour builds a launch from modules, and Core asks them on every trade. The lane is OpenFour’s standard bonding launch with one module swapped and one added. Core, the fee router, the curve and the move to PancakeSwap stay as they are.
            </p>
            <Text
              head={['Contract', 'What it does']}
              rows={[
                [<File at="contracts/src/LaneTradeModule.sol">LaneTradeModule</File>, 'While the lane is open, it reads a proof of 320 bytes from the last argument of the buy call. A good pass may buy up to the limit. Anything else is refused with a reason. Selling is never restricted.'],
                [<File at="contracts/src/LaneDataModule.sol">LaneDataModule</File>, 'Marks the pass as used, in the same transaction.'],
                [<File at="contracts/src/LanePresetValidator.sol">LanePresetValidator</File>, 'Refuses passes from any other contract, a lane longer than the most it was deployed with, and a limit at which the smallest allowed crowd could buy more than the whole sale.'],
                [<File at="contracts/src/Passes.sol">Passes</File>, 'Hands out passes and checks them. It has no owner and no settings, and any other contract can use it.'],
              ]}
            />
            <p>
              A creator sets how long the lane lasts, how much one pass can buy, and how many passes there must be before anyone can. The <Go to="/launch#plan">planner</Go> shows what these mean against December. {number(rush[1].buys)} real buys came in the first two minutes of a launch, and {Math.round(percent(rush[1].gone, rush[1].buys))}% of them were gone ten minutes later.
            </p>
            <p>
              The lane shuts strangers out instead of charging them more. OpenFour caps the fee a module can add at 10%, and a module cannot waive the anti-sniper surcharge, so a discount for regulars could not have been large enough to matter.
            </p>
            <h3>Trying it in the live Core</h3>
            <p>
              Only OpenFour can register a module on its mainnet Registry, and it has not registered ours. But a node lets a read-only call bring changes to code and storage with it, which last for that one call. We built a practice launch on a local copy of BNB Smart Chain, worked out every slot that a buy reads, and saved what differs from the real chain. The <Go to="/launch">launch page</Go> sends those differences with each question. Everything else that answers is OpenFour’s own code, as it is at that moment. No such launch exists, and nothing is bought.
            </p>
            <h3>What a launch shows</h3>
            <p>
              The rules of a lane are only worth something if buyers can read them. The <Go to="/launch#start">launch page</Go> looks a launch up and says when strangers can buy, which list opens it, how many passes have bought and for what share of the sale. If the list is not one we publish, it says that the list may hold nothing but the maker’s own wallets. For a Four.meme launch of the month it shows who else was in from the first block. Without a lane anyone can look up every buyer, and nobody can tell who was let in first. With a lane it is the other way round.
            </p>
            <h3>Using it on testnet</h3>
            <p>
              On BSC testnet the lane is real. OpenFour has not registered our modules there either, so we made a copy of its contracts with its developer kit, which points at the same deployed code. On the <Go to="/testnet">testnet page</Go> anyone can take a pass, buy with it from another account, sell, and create a launch with rules of their own. The sources of our contracts there are <a href={`https://repo.sourcify.dev/97/${testnet.passes}`}>published and match the code on the chain</a>.
            </p>
            <p>
              The list there is the December list plus 250 practice seats with public keys, because most visitors are not on the December list. Somebody who takes a seat signs with their own wallet, and that signature is the secret of the pass. So the seat is public, and the pass is not. Visitors without a wallet can use a guest account: the page makes it, keeps its key in the browser, and fills it with a little test BNB from a purse whose key is public.
            </p>
            <p>
              Going live takes three calls by OpenFour: register two modules and add one preset. The <File at="docs/OPENFOUR.md">page for its reviewers</File> lists them, every error a trade page can meet, and the points we would look at twice.
            </p>
          </Section>

          <Section id="sees">
            <p>Privacy here means one thing: a reader of a card or of the chain cannot tell which wallet of the list it was. This is who sees what.</p>
            <div className="ink panel">
              <Sees />
            </div>
            <p>What this does not protect you from:</p>
            <dl className="rows">
              <div>
                <dt>People who know your wallet</dt>
                <dd>The lists are public. Whoever has your address can see which lists it is on.</dd>
              </div>
              <div>
                <dt>Several cards, one name</dt>
                <dd>They narrow the crowd to the wallets on all of the lists. The cards page counts that before you sign, and refuses below {FLOOR}. It knows only about cards made in the same browser.</dd>
              </div>
              <div>
                <dt>Money trails</dt>
                <dd>Funding the new wallet from the listed one undoes the pass. So does using both in one wallet app whose node keeps logs.</dd>
              </div>
              <div>
                <dt>This site’s host</dt>
                <dd>It sees your internet address and which pages you open. It cannot tell which wallet you look up or which card you make, because everybody loads the same file. That ends when you share the card or open its check page. Until 28 December that was not so: the records were in 256 files and each card loaded its list. The files that one visit opened fitted a single wallet for 42% of the wallets on our lists. We found it by measuring our own site, and one file for everybody closes it. The short link and the picture store the card with us. The long link carries the whole proof and stores nothing.</dd>
              </div>
              <div>
                <dt>Phishing</dt>
                <dd>A page that gets you to sign the same text learns your wallet and can make that one card. For a pass, the signature is the secret itself. Both texts say so.</dd>
              </div>
            </dl>
            <p>The site’s security header allows it to talk to itself and to two public BSC nodes, one for mainnet and one for testnet. The browser enforces that.</p>
          </Section>

          <Section id="attacks">
            <Text
              head={['Someone tries to', 'What happens']}
              rows={[
                ['Make a card without being on the list', 'There is no valid proof to make. A forged or edited one fails the check.'],
                ['Write another name on a card', 'The name and a random number are inside the signed text. Change either, and the proof fails.'],
                ['Use a signature for another list', 'The signed text names the list, so it works for that one only.'],
                ['Pass off a list they made up', 'The check page says that it is not one of our lists.'],
                ['Publish a doctored list, us included', 'A rebuild from the chain gives another root and names the wallets.'],
                ['Copy a proof from a waiting purchase', 'It was made for one buyer’s address. For another it fails.'],
                ['Use a pass twice, or from two wallets', 'One pass gives one number for each launch, and the lane remembers it.'],
                ['Hide more passes behind the one a wallet takes', 'Every pass sits 16 levels deep, as deep as a proof can reach, so there is no room under it. Until 29 December there was: the tree grew only as deep as it needed to, and a wallet could have put a small tree of its own secrets in place of one, each of them able to buy. A review by an AI agent that had not written the code found it, and a test now shows the attack failing.'],
                ['Copy a waiting request for a pass', 'The copier has used up their own pass. The secret behind the copied one is still yours, and it works.'],
                ['Fill the lane with new wallets', 'A new wallet is not on the list, and the list was fixed before the launch.'],
                ['Farm the list of next month', 'A wallet gets on a list by what it did, so a month can be farmed: ten small transfers first, then three small buys held for an hour. A buy has to be 0.1% of the supply, which costs from about 0.007 BNB early in a launch, and most of it comes back on selling. Our rules leave out the bots that are already there, not somebody who sets out to farm. One pass buys once, up to a limit, so a farmer takes many small shares.'],
                ['Hold most of the passes, to learn who the rest are', 'Whoever holds many passes knows that the other buys came from the rest. The crowd of an honest buyer is the passes that are not theirs. Copies count once, so a fleet of look-alike wallets gets one pass.'],
                ['Copy somebody’s buys, to push them off a list', 'Copies count once, and the wallet that bought first stays. Somebody who starts earlier and then buys everything you bought can still take your place for that month.'],
                ['Open a lane for friends', 'The preset accepts one Passes contract and a longest lane, both fixed when it is deployed. We suggest an hour for mainnet, and our testnet copy has 150 days for the practice launch. A creator can still name a list of their own wallets. It is stored in the launch, so the launch page names the lists we publish and warns about any other.'],
                ['Change a lane after the launch', 'Its creator cannot: the rules are written once and no function changes them. OpenFour could, as for every launch it runs, because its Registry owns the beacons behind the modules. On our testnet copy the owner of the Registry is us.'],
                ['Name a launch like a known one', 'The check page shows the full address of the launch and says to compare it.'],
              ]}
            />
          </Section>

          <Section id="results">
            <p>Each line can be repeated with the command next to it. These are our own tests. Nobody outside the project has reviewed the contracts yet, but on 29 December an AI agent that had not written them went through them and found the flaw described under the threat model.</p>
            <Text
              head={['What', 'Result', 'Command']}
              rows={[
                ['Rules, tree, reading a post, proofs, cheating with cards, passes', '47 of 47 pass', 'npm test'],
                ['The lane against OpenFour’s contracts, on a local fork of BSC testnet', '6 of 6 pass', 'npm run test:openfour'],
                ['The lane inside OpenFour’s mainnet Core, on a local copy of BNB Smart Chain', 'All 199 wallets on the list of 26 December took a pass, 10 new wallets bought with one, 40 other tries were refused', 'npm run test:mainnet'],
                ['Getting past the lane in the live Core, in eight ways', 'All 120 tries refused, all 20 regulars let in', 'npm run attack'],
                ['The lane on BSC testnet, in three launches with real transactions. The traders and the bot are ours', '90 buys with a private pass from 90 new wallets went through, 105 other tries were refused', 'npm run rounds'],
                ['Published records against the chain', '25 of 25 random buys match', 'npm run audit'],
                ['The Steady hands list, rebuilt from the stored events', `The same ${number(index.all.steady![1])} wallets and the same root`, 'npm run audit -- <root>'],
              ]}
            />
            <p>
              A card costs no gas. On the mainnet copy a buy with a pass used about 801,800 gas, and the same buy after the lane about 517,000. At 0.05 gwei that is 0.00004 BNB against 0.00003. Taking a pass, once for a month, costs about 710,000 gas, also 0.00004 BNB.
            </p>
            <h3>Real and staged</h3>
            <p>
              Every trade, balance, list and number is read from BNB Smart Chain mainnet. The practice wallet is a made-up trader with a public key, so that anyone can try the site. Its lists are copies of the real ones with that wallet added, and its cards say “Practice card”. The practice launch, its 25 passes and its one purchase exist only inside the calls that the launch page makes. On testnet the transactions are real, and the copy of OpenFour, the practice seats, the practice launch, the launch with a list of its own and all traders in the three test launches are ours. No trader outside the project has made a card yet.
            </p>
          </Section>

          <Section id="limits">
            <ul className="steps">
              <li>Nobody outside has audited the contracts or the circuit. The lane runs on BSC testnet and not on mainnet, and nobody but us has opened a launch with it that we know of.{season.closed ? '' : ` The lists end on ${day(season.time)}, because the month was not over.`}</li>
              <li>A card shows which side of a line a wallet was on. It shows no amounts, and a small trade that doubled is a double.</li>
              <li>It proves control of a wallet, not a person. Somebody with two wallets can make two cards. We leave out new wallets and wallets that buy much like an earlier one. Somebody with old wallets that buy different launches still gets past that.</li>
              <li>It is about a past month. It does not say what the wallet holds today.</li>
              <li>Trades after graduation are not read. Contract wallets cannot sign for a card.</li>
              <li>A lane needs its crowd first. At least 10 listed wallets have to take a pass an hour before a launch, and nobody has done that on mainnet. One pass serves every launch that uses the list, but the list of a new month starts from zero.</li>
              <li>Passes can be lent or sold. One purchase for each launch, up to a limit, keeps the damage small.</li>
              <li>
                Both proof systems use the curve BN254, with setup points from public ceremonies by Aztec and by Semaphore. Proofs could be forged if all participants of a ceremony worked together, or if the curve is broken. On 6 December 2026 the Ethereum Foundation <a href="https://blog.ethereum.org/2026/12/06/bn254-security-warning">wrote</a> that BN254 should now be treated as insecure. No attack has been published. A forger could make a card for a list they are not on, or buy in the lane without a pass. They still could not tell which wallet made a card or which pass bought: the <a href="https://zkmopro.org/blog/bn254-post-quantum-migration/">Mopro team</a> notes that the private inputs stay hidden. Today a card holds no money and the lane runs on testnet. On mainnet a forger could buy as often as they like during the lane’s hour, so the lane would protect nobody, like a launch without one.
              </li>
            </ul>
            <h3>How it could be misused</h3>
            <p>
              A card can be used to sell a token: “I doubled on this” sounds like advice. That is why it names a past month, says nothing about what the holder owns now, and never opens a launch. Somebody can also make a card for a friend, so the name on a label means that a listed wallet vouched for this name, and no more. And the lists make it easier to see who did well. Block explorers show that already, and we publish no amounts in money.
            </p>
          </Section>

          <Section id="prior">
            <p>
              Proving that one is a member of a group without saying which member is well known. <a href="https://semaphore.pse.dev">Semaphore</a> does it for groups that people join, and we use it for passes. <a href="https://personaelabs.org">Personae Labs</a> showed with heyanon and spartan-ecdsa that a normal wallet signature can prove membership of a set, and our card follows that idea. <a href="https://zkverify.io/blog/revolutionizing-privacy-preserving-trading-verification-in-crypto">Callscan</a> makes zero-knowledge cards for the profit of single trades from a connected Solana wallet. <a href="https://x.com/OpenFour_dev/status/2136414592096260584">PrivacyNote</a>, live on OpenFour since 25 December, gives a buyer notes that can be redeemed to a fresh wallet with a proof. It hides where a purchase ends up, and does not decide who may buy first.
            </p>
            <p>The lane is not a new mechanism. Other entries in this hackathon also let a new wallet prove membership inside an OpenFour buy. What differs is who gets in, and who decides that.</p>
            <Text
              head={['Entry', 'Who can prove something', 'Who decides']}
              rows={[
                [<a href="https://github.com/DiamondzShadow/doggy-private-fair-minute">Private Fair Minute</a>, 'One verified person, one capped share', 'The admin of the group, who checks accounts'],
                [<a href="https://github.com/mumuAP/clean-lane-fourmeme">Clean Lane</a>, 'Early buyers who are not known bundlers', 'A curator who screens them'],
                [<a href="https://github.com/nguyenhuuthang1206-byte/holdfast">Holdfast</a>, 'Holders of one token who registered, then kept it', 'The rules of the contract, from the day they register'],
                [<a href="https://github.com/irham3/topeng">Topeng</a>, 'Creators whose earlier launches with it sold out', 'The registry it runs, from the first launch with it'],
                [<a href="https://github.com/123456ganz/juice">Juice</a>, 'Wallets on the list of a launch, with fee tiers', 'Whoever sets the root of the launch'],
                [<b>Receipts</b>, 'Wallets that held what they bought on Four.meme last month', 'A public rule over public trades'],
              ]}
            />
            <p>
              So nobody signs up, no admin admits anyone, and a wallet qualifies for what it did before the tool existed. We compared the descriptions of the 52 projects listed for this track on HackQuest on 27 December 2026, of the 57 listed on 29 December and of the 65 listed on 1 January 2027, and found no other that starts from past Four.meme trades. The closest idea is <a href="https://github.com/sontrh/encore">Encore</a>, on GitHub since 28 December: a maker whose coin lived enters a book on chain, and can later vouch for a new coin from a new wallet. It starts from past coins and is for makers. Receipts starts from past trades, is for traders, and nobody enters anything. Entries in other tracks check an address or a payment for leaks. We found none that reads what a trader is about to say. The cards are ours as well, and so are the two measurements in this paper: how many wallets a post points at, and that holders and not winners are the ones who stay.
            </p>
          </Section>

          <Section id="next">
            <ol className="steps">
              {!season.closed && <li>The final lists for December, after the month ends. Cards made with earlier lists stay valid.</li>}
              <li>Passes on mainnet, and one lane on a real OpenFour launch with a creator who wants it. Lists for single coins are published already, so a maker could open the next launch to whoever held their last one until it graduated.</li>
              <li>An outside review of Passes and the lane, and then the application for the preset on OpenFour’s mainnet Registry.</li>
              <li>Passes for groups. The same contract can give one seat for each wallet in a chat, with the group in place of the launch.</li>
              <li>Cards on the wallets’ own curve, secp256k1, with no setup and nothing from BN254. The public key of a listed wallet can be read from the buys it sent, so nobody has to register one.</li>
            </ol>
          </Section>

          <Section id="sources">
            <ul className="steps">
              <li>
                Trades, launches and balances: BNB Smart Chain, blocks {number(season.from)} to {number(season.to)}. <Go to="/data">The lists and their sizes</Go>, <a href={REPO}>the code that made them</a>.
              </li>
              <li>
                Avail’s study of copy trading on Hyperliquid, <a href="https://www.theblock.co/news/defi/2026-10-28-avail-launches-shieldtx-privacy-tool-targeting-copy-trading-bots-on-hyperliquid-431977">reported by The Block</a>, 28 October 2026. It puts the extra cost for a trader who is being copied at a median of 63 basis points per trade. Avail sells a tool against this, so read it as a vendor’s number.
              </li>
              <li>
                Yichen Luo, Yebo Feng, Jiahua Xu and Yang Liu, <a href="https://arxiv.org/abs/2601.08641">Resisting Manipulative Bots in Meme Coin Copy Trading</a>, arXiv 2601.08641, January 2026.
              </li>
              <li>
                QuickNode, <a href="https://www.quicknode.com/guides/quicknode-products/streams/copytrading-bot">Build a Memecoin Copytrading Bot on BNB Chain</a>. It watches the purchase events of Four.meme for one wallet and buys after it.
              </li>
              <li>
                Cointelegraph, <a href="https://cointelegraph.com/news/crypto-trader-turns-3k-2m-650x-return-cz-memecoin">a trader who turned $3,000 into $2 million</a>, 5 October 2025, from a wallet traced by Lookonchain.
              </li>
              <li>
                Bitquery’s study of large gains on pump.fun, <a href="https://www.kucoin.com/news/flash/bitquery-study-reveals-74-of-pump-fun-gains-cannot-be-replicated-by-copy-traders">reported by KuCoin</a>, 25 October 2026. 74% of the gains it sampled failed its checks for ordinary trading, most of them because the wallet sold tokens that somebody had sent to it. Receipts does not count such sales as profit.
              </li>
              <li>
                <a href="https://semaphore.pse.dev">Semaphore v4</a>, <a href="https://noir-lang.org">Noir</a> and <a href="https://github.com/AztecProtocol/barretenberg">Barretenberg</a>, the proof systems in use.
              </li>
              <li>
                <a href="https://openfour.dev">OpenFour’s developer guide and kit</a>, for the module interfaces.
              </li>
            </ul>
          </Section>
        </article>
      </div>
    </>
  );
}
