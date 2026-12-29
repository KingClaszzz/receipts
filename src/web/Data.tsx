import type { CSSProperties } from 'react';
import { CLAIMS, FLOOR, ONE_LAUNCH, type Claim } from '../core/claims.ts';
import { Go } from './App.tsx';
import { Raw } from './Slab.tsx';
import { capital, day, launchUrl, listUrl, number, percent, REPO, say, trim, useIndex, type Entry, type Index } from './data.ts';

const Size = ({ entry }: { entry?: Entry }) => (entry ? <a href={listUrl(entry[0])}>{number(entry[1])}</a> : <span className="small">Under {FLOOR}</span>);

/** One stack for each card, as high as the number of wallets it is true for. The table under it has the same numbers. */
function Stacks({ index }: { index: Index }) {
  const claims = (Object.keys(CLAIMS) as Claim[]).filter((c) => index.all[c]);
  const most = Math.max(...claims.map((c) => index.all[c]![1]));
  return (
    <ul className="stacks">
      {claims.map((claim, i) => {
        const [root, size] = index.all[claim]!;
        return (
          <li key={claim}>
            <a href={listUrl(root)} className="stack" style={{ '--part': size / most } as CSSProperties} aria-label={`${CLAIMS[claim].name}, the list of ${number(size)} wallets`}>
              <span className="stack-box">
                <i className="stack-front" />
                <span className="stack-top">
                  <Raw face={{ claim, size, season: index.season.name, seed: i * 17 + 3 }} />
                </span>
              </span>
            </a>
            <b className="display">{number(size)}</b>
            <span>{CLAIMS[claim].name}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function Data() {
  const state = useIndex();
  if (!state || state === 'failed')
    return (
      <section className="section section--app">
        <p className="wrap" role="status">
          {state ? 'The lists could not be loaded. Reload to try again.' : 'Loading the lists.'}
        </p>
      </section>
    );
  const { season } = state;
  const share = (k: { read: number; held: number }) => `${percent(k.held, k.read).toFixed(1)}%`;
  return (
    <>
      <section className="section section--app mint">
        <div className="wrap">
          <div className="head">
            <h1>How big each crowd is.</h1>
            <p className="lead">
              A card is true for this many wallets, and yours could be any of them. A bigger crowd hides you better, a smaller one says more. {season.closed ? `${season.name} is over, so these numbers are final.` : `${season.name} so far, up to ${day(season.time)}. The lists are fixed when the month ends.`}
            </p>
          </div>
          <Stacks index={state} />
          <table className="plain">
            <thead>
              <tr>
                <th scope="col">Card</th>
                <th scope="col" className="wide">
                  True for wallets that
                </th>
                <th scope="col">Wallets</th>
                <th scope="col">Of all buyers</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(CLAIMS) as Claim[]).map((c) => (
                <tr key={c}>
                  <th scope="row">{say(c).name}</th>
                  <td className="wide">{capital(say(c).line)}</td>
                  <td>
                    <Size entry={state.all[c]} />
                  </td>
                  <td>{state.all[c] ? `${percent(state.all[c]![1], state.wallets).toFixed(1)}%` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" id="launches">
        <div className="wrap">
          <div className="head">
            <h2>Cards for a single launch.</h2>
            <p className="lead">
              {number(state.graduated)} of {number(state.launches)} launches graduated, and {number(state.tokens.length)} of those had enough real buyers for cards of their own. With them a group can let in only people who held its token.
            </p>
          </div>
          <div className="scroll">
            <table className="plain">
              <thead>
                <tr>
                  <th scope="col">Launch</th>
                  <th scope="col">Real buyers</th>
                  {ONE_LAUNCH.map((c) => (
                    <th key={c} scope="col">
                      {CLAIMS[c].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.tokens.slice(0, 20).map((t) => (
                  <tr key={t.token}>
                    <th scope="row">
                      <a href={launchUrl(t.token)}>{trim(t.symbol)}</a>
                    </th>
                    <td>{number(t.buyers)}</td>
                    {ONE_LAUNCH.map((c) => (
                      <td key={c}>
                        <Size entry={t.lists[c]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {state.tokens.length > 20 ? <p className="small">The 20 with the most buyers, of {state.tokens.length} that have a list.</p> : null}
        </div>
      </section>

      <section className="section" id="method">
        <div className="wrap">
          <div className="head">
            <h2>How we count.</h2>
          </div>
          <dl className="rows">
            <div>
              <dt>A real buy</dt>
              <dd>At least 0.1% of the supply, on the curve, on a launch somebody else made. Smaller buys are mostly fleets of wallets leaving dust. That gives {number(state.buys)} buys by {number(state.wallets)} wallets.</dd>
            </div>
            <div>
              <dt>Held</dt>
              <dd>
                We ask the chain for the wallet’s balance ten minutes, an hour and a day after its first buy. If 95% of the tokens are still there, it held. After ten minutes {share(state.kept[0])} did, after an hour {share(state.kept[1])}, after a day {share(state.kept[2])}.
              </dd>
            </div>
            <div>
              <dt>Profit</dt>
              <dd>Sales on the curve in the wallet’s own name. A sale through a trading bot names the bot, so those wins are not counted.</dd>
            </div>
            <div>
              <dt>Left out</dt>
              <dd>Contracts, because they cannot sign. {number(state.young)} new wallets, which had sent fewer than 10 transactions before their first buy: bots that make a launch look popular use hundreds of them. And {number(state.copies)} wallets that bought the same launches as one that started earlier, or much the same: five or more in common, and at least half of all that either bought. Of each such group only the first counts.</dd>
            </div>
            <div>
              <dt>Check us</dt>
              <dd>
                <a href={`${REPO}#rebuild-a-list-yourself`}>Rebuild any list from the chain</a> and compare. The rules are <a href={`${REPO}/blob/main/src/core/claims.ts`}>one short file</a>.
              </dd>
            </div>
          </dl>
          <p>
            <Go to="/cards">Look up a wallet</Go>
          </p>
        </div>
      </section>
    </>
  );
}
