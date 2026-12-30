import type { ReactNode } from 'react';
import { CLAIMS, type Claim } from '../core/claims.ts';
import { Go } from './App.tsx';
import { Bars, Sees } from './Figures.tsx';
import { Ledger } from './Ledger.tsx';
import { Lookup } from './Lookup.tsx';
import { monthRows, PostTable } from './Posted.tsx';
import { Rack, Raw, Slab, type Face } from './Slab.tsx';
import { Strata } from './Strata.tsx';
import { capital, getPractice, number, percent, REPO, say, trim, useIndex, type Index } from './data.ts';

/** The season's real cards, unsigned, in the order they are shown everywhere. */
const set = (index: Index): Face[] => (Object.keys(CLAIMS) as Claim[]).filter((c) => index.all[c]).map((claim, i) => ({ claim, season: index.season.name, size: index.all[claim]![1], seed: i * 17 + 3 }));
const SHELF: Claim[] = ['diamond', 'early', 'wins', 'steady', 'x2', 'graduate'];

const Head = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="head">
    <h2>{title}</h2>
    {children ? <p className="lead">{children}</p> : null}
  </div>
);

export function Landing() {
  const state = useIndex();
  const index = state && state !== 'failed' ? state : null;
  const cards = index ? set(index) : [];
  const card = (claim: Claim) => cards.find((f) => f.claim === claim)!;
  return (
    <>
      <section className="mint hero">
        <div className="wrap">
          <h1>Show the card, not the wallet.</h1>
          <div className="hero-grid">
            <div className="hero-text">
              <p className="lead">Receipts turns a wallet’s Four.meme record into cards anyone can verify. Prove you held, came early or doubled your money, and keep the address to yourself.</p>
              <Lookup id="hero-wallet" />
              <div className="hero-post">
                <span>About to post a win?</span>
                <Go to="/post" className="btn btn--plain">
                  Count who it points at
                </Go>
                <span>Opening a launch?</span>
                <Go to="/launch" className="btn btn--plain">
                  Let holders in first
                </Go>
              </div>
              {state === 'failed' ? <p className="bad">The December numbers could not be loaded. Reload the page to try again.</p> : null}
            </div>
            <Rack faces={SHELF.flatMap((c) => cards.filter((f) => f.claim === c))} />
          </div>
        </div>
      </section>

      <section className="section" id="why">
        <div className="wrap">
          <Head title="To prove one trade, you show them all.">
            An address is a full history. Post it once and anyone can read every buy you made, what you still hold, and what you buy next. Copying a known wallet’s buys on Four.meme within seconds takes <a href="https://www.quicknode.com/guides/quicknode-products/streams/copytrading-bot">one tutorial</a>.
          </Head>
          <div className="versus">
            <div>
              <h3>What an address shows</h3>
              <div className="pile">
                <Ledger record={getPractice()} />
              </div>
              <p className="small">This is our practice wallet, a made-up trader.</p>
            </div>
            <div>
              <h3>What a card shows</h3>
              <div className="stand">{index ? <Slab face={card('graduate')} /> : null}</div>
              <p className="small">One sentence, and how many wallets it is true for.</p>
            </div>
          </div>
          {index ? (
            <>
              <div className="head head--sub">
                <h3>Leaving the address out does not help.</h3>
                <p>
                  Trades are public, so a launch and a result are enough to look up a wallet. Of December’s {number(index.posts.big.wins)} trades that at least doubled, {number(index.posts.big.alone)} are the only one of their launch with that result to two decimals.
                </p>
              </div>
              <PostTable rows={monthRows(index)} />
              <p className="small">For each card, the wallet in the middle of its list. The words are examples, the counts are December’s. Vaguer words would hide you as well as a card does, but nobody has to believe them. The card comes with a proof.</p>
              <div className="actions">
                <Go to="/post" className="btn">
                  Check a post before you send it
                </Go>
              </div>
            </>
          ) : null}
        </div>
      </section>

      <section className="section section--next" id="uses">
        <div className="wrap">
          <Head title="One record, three uses.">Memes are public, and should be. The wallet behind them does not have to be.</Head>
          <div className="uses">
            <Use title="Show a result" to="/cards" go="Look up a wallet" text="Seal one fact from your month and post the link or the picture. Whoever opens it checks the proof in their own browser. The rest of your trades stay yours.">
              {index ? (
                <div className="stage">
                  <figure className="stand">
                    <Slab face={{ ...card('x2'), note: '@kai' }} />
                    <figcaption>
                      <b className="stamp stamp--in">Real</b> Sealed for @kai
                    </figcaption>
                  </figure>
                  <figure className="stand">
                    <Slab face={{ ...card('x2'), note: '@somebody_else' }} />
                    <figcaption>
                      <b className="stamp">Fake</b> Name changed later
                    </figcaption>
                  </figure>
                </div>
              ) : null}
            </Use>
            <Use title="Let holders into a group" to="/groups" go="Ask for a card" text="Ask members for a card instead of a wallet connection. You learn that they held your launch. You do not learn their address, or what else they own. One wallet can answer under two names, so a card shows a holder and not a head count.">
              {index ? <Asked index={index} /> : null}
            </Use>
            <Use title="Give holders the first minutes" to="/launch" go="Try to get past it" text="OpenFour asked how to prove that you are on the allowlist without showing your address. This is our answer: the opening minutes of a launch, the lane, are for wallets that held what they bought. Each takes one pass, and uses it once from a new wallet. The launch never learns which regular that was.">
              <ul className="stage stage--door">
                {(
                  [
                    ['A bot with no pass', false],
                    ['A regular, from a new wallet', true],
                    ['A bot that copied the regular’s proof', false],
                    ['The same pass a second time', false],
                  ] as const
                ).map(([who, ok]) => (
                  <li key={who} className="raise">
                    {who} <b className={ok ? 'stamp stamp--in' : 'stamp'}>{ok ? 'Let in' : 'Refused'}</b>
                  </li>
                ))}
              </ul>
            </Use>
          </div>
          <p className="small">The names on these cards are examples.</p>
        </div>
      </section>

      <section className="section ink" id="private">
        <div className="wrap">
          <Head title="What leaves your browser, and what stays.">A card is made on your own device. Two parts of it are for everyone. Two never leave.</Head>
          <Strata size={index ? number(card('diamond').size) : ''} />
          <Sees />
          <p className="small sees-note">
            The lists are public. Somebody who already knows one of your wallets can look it up, and two cards under one name narrow the crowd to the wallets on both lists. The page warns you before that happens. <a href={`${REPO}#threat-model`}>Read the threat model</a>
          </p>
        </div>
      </section>

      <section className="section mint" id="set">
        <div className="wrap">
          <Head title="Six cards for December.">A small crowd says more about you. A big one hides you better. You decide which card to show.</Head>
          <ul className="set">
            {cards.map((f) => (
              <li key={f.claim}>
                <Raw face={f} />
                <h3>{say(f.claim).name}</h3>
                <p>{capital(say(f.claim).line)}.</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {index ? <December index={index} /> : null}

      <section className="section section--next" id="check">
        <div className="wrap">
          <Head title="Check it without trusting us.">Nothing here asks you to take our word for it. Each part can be checked on its own.</Head>
          <dl className="rows">
            <div>
              <dt>A card</dt>
              <dd>
                Opening one runs the proof check in your browser. No server is asked whether it is real. <Go to="/check">Check a card</Go>
              </dd>
            </div>
            <div>
              <dt>A list</dt>
              <dd>
                Every list is worked out from public trades by a short script. One command compares 25 random buys with the chain in about a minute, another rebuilds a whole list. <a href={`${REPO}#rebuild-a-list-yourself`}>Rebuild a list</a>
              </dd>
            </div>
            <div>
              <dt>The launch lane</dt>
              <dd>
                Two contracts that plug into OpenFour. They run in our own copy of OpenFour on BSC testnet, where you can <Go to="/testnet">buy with a pass</Go>, from your wallet or a guest account. OpenFour has not registered them on its own. You can still <Go to="/launch">ask its live contract</Go> what it would answer, without a wallet.
              </dd>
            </div>
            <div>
              <dt>This page</dt>
              <dd>Its security header lets it talk to this site and to two public BSC nodes, and to nobody else. Your browser enforces that, and any developer console shows it.</dd>
            </div>
            <div>
              <dt>The reasoning</dt>
              <dd>
                How we count, how the proofs work, who can see what, what we tested and what we have not solved, on one page. <Go to="/paper">Read the whitepaper</Go>
              </dd>
            </div>
            <div>
              <dt>The code</dt>
              <dd>
                Open source under the MIT license, with every test and the command that runs it. <a href={REPO}>Read the source</a>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="section ink" id="limits">
        <div className="wrap">
          <Head title="What a card does not prove." />
          <ul className="limits">
            <li>
              <h3>That you are one person</h3>
              <p>Somebody with two wallets can make two cards. Wallets that bought much the same launches count once, but a careful person gets past that.</p>
            </li>
            <li>
              <h3>That the wallet is only yours</h3>
              <p>Whoever holds the key can sign. A card says that a wallet did it and that somebody with its key made the card.</p>
            </li>
            <li>
              <h3>That it will happen again</h3>
              <p>A card is a record of one month. It is not advice, and not a reason to buy what somebody else is buying.</p>
            </li>
          </ul>
        </div>
      </section>

      <section className="section mint" id="close">
        <div className="wrap close">
          <h2>What did your December look like?</h2>
          <Lookup id="close-wallet" />
        </div>
      </section>
    </>
  );
}

function Use({ title, text, to, go, children }: { title: string; text: string; to: string; go: string; children: ReactNode }) {
  return (
    <article className="use">
      <div className="use-text">
        <h3>{title}</h3>
        <p>{text}</p>
        <Go to={to} className="btn btn--plain">
          {go}
        </Go>
      </div>
      {children}
    </article>
  );
}

/** A group's request and the card that answers it, about the launch most wallets held until it graduated. */
function Asked({ index }: { index: Index }) {
  const token = [...index.tokens].filter((t) => t.lists.graduate).sort((a, b) => b.lists.graduate![1] - a.lists.graduate![1])[0];
  const [, size] = token.lists.graduate!, symbol = trim(token.symbol);
  return (
    <div className="stage">
      <div className="slip raise">
        <p>The {symbol} chat asks for</p>
        <p className="display">Graduate, {symbol}</p>
        <p className="small">Still held {symbol} when it graduated. {number(size)} wallets can make this card.</p>
      </div>
      <figure className="stand">
        <Slab face={{ claim: 'graduate', symbol, season: index.season.name, size, seed: 41, note: `@kai for the ${symbol} chat` }} />
        <figcaption>
          <b className="stamp stamp--in">Real</b> And no address on it
        </figcaption>
      </figure>
    </div>
  );
}

/** How long December's buys were held, and who let go first. */
function December({ index }: { index: Index }) {
  const [ten, hour, full] = index.kept;
  const { everyone, steady, winners, days } = index.study;
  return (
    <section className="section" id="december">
      <div className="wrap">
        <Head title={`${Math.round(100 - percent(hour.held, hour.read))} of every 100 buys were gone within the hour.`}>
          Cards rest on what wallets did. We read the balance behind {number(index.buys)} December buys from the chain, so selling through a bot counts too. <Go to="/data#method">How we count</Go>
        </Head>
        <Bars says="still had the tokens" rows={[['Ten minutes after buying', ten.held, ten.read], ['An hour after buying', hour.held, hour.read], ['A day after buying', full.held, full.read]]} />
        <div className="head head--sub">
          <h3>The biggest winners were the first to leave.</h3>
          <p>We judged wallets on the first {days} days of December and then watched what they bought after that. This is why the launch lane opens for patience and not for profit.</p>
        </div>
        <Bars gone says="gone within ten minutes" rows={[['Wallets with three wins', winners.gone, winners.buys], ['Everyone', everyone.gone, everyone.buys], ['Wallets with steady hands', steady.gone, steady.buys]]} />
        <p className="bars-note">
          In the first two minutes of a launch the gap is smaller. There {Math.round(percent(steady.first.gone, steady.first.buys))}% of what steady hands bought was gone within ten minutes, against {Math.round(percent(everyone.first.gone, everyone.first.buys))}% for everyone. The {Math.round(percent(steady.first.gone, steady.first.buys))}% comes from only {number(steady.first.buys)} buys by {number(steady.first.wallets)} wallets.
        </p>
      </div>
    </section>
  );
}
