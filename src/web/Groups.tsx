import { useState } from 'react';
import { ALL, CLAIMS, type Claim } from '../core/claims.ts';
import { DoorList } from './DoorList.tsx';
import { Slab } from './Slab.tsx';
import { askLink, capital, cut, GROUP_MAX, number, say, trim, useIndex } from './data.ts';

export default function Groups() {
  const state = useIndex();
  const index = state && state !== 'failed' ? state : null;
  const [group, setGroup] = useState('');
  const [token, setToken] = useState<string>(ALL);
  const [wanted, setWanted] = useState<Claim>('graduate');
  const [copied, setCopied] = useState(false);

  const launch = index?.tokens.find((t) => t.token === token);
  const lists = launch?.lists ?? index?.all ?? {};
  const choices = (Object.keys(CLAIMS) as Claim[]).filter((c) => lists[c]);
  const claim = choices.includes(wanted) ? wanted : choices[0];
  const size = claim ? lists[claim]![1] : 0;
  const called = group.trim() || 'your group';
  const link = group.trim() && claim ? askLink({ claim, token, group: group.trim() }) : '';
  const change = <T,>(set: (v: T) => void) => (v: T) => (set(v), setCopied(false));

  return (
    <>
      <section className="section mint section--app">
        <div className="wrap ask">
          <div className="ask-text">
            <h1>Ask for a card, not a wallet.</h1>
            <p className="lead">A bot that checks wallets learns which account owns what. A card answers the same question and leaves the wallet out.</p>
            <div className="ask-form">
              <div className="field">
                <label htmlFor="group">Your group</label>
                <input id="group" className="input" placeholder="the holders chat" autoComplete="off" value={group} onChange={(e) => change(setGroup)(cut(e.target.value, GROUP_MAX))} />
              </div>
              <div className="field">
                <label htmlFor="launch">Launch</label>
                <select id="launch" className="input" value={token} onChange={(e) => change(setToken)(e.target.value)}>
                  <option value={ALL}>Any launch in December</option>
                  {index?.tokens.map((t) => (
                    <option key={t.token} value={t.token}>
                      {trim(t.symbol)} ({t.token.slice(0, 10)}…)
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="claim">Card</label>
                <select id="claim" className="input" value={claim} onChange={(e) => change(setWanted)(e.target.value as Claim)}>
                  {choices.map((c) => (
                    <option key={c} value={c}>
                      {CLAIMS[c].name}, {number(lists[c]![1])} wallets
                    </option>
                  ))}
                </select>
              </div>
              <div className="actions">
                <button type="button" className="btn" disabled={!link} onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>
                  Copy the link for your members
                </button>
                {link ? (
                  <a href={link} className="btn btn--plain">
                    See what they see
                  </a>
                ) : null}
              </div>
              <p className="small" role="status">
                {copied ? 'Copied. Members open it, make the card and send you its link.' : state === 'failed' ? 'The lists could not be loaded. Reload the page to try again.' : link ? 'The request is in the link itself, after the #, so it never reaches our server. Nothing is stored here.' : 'Name your group to get the link.'}
              </p>
            </div>
          </div>
          <div className="stage stage--bare">
            <div className="slip raise">
              <p>{capital(called)} asks for</p>
              <p className="display">{claim ? `${CLAIMS[claim].name}${launch ? `, ${trim(launch.symbol)}` : ''}` : ''}</p>
              <p className="small">{claim ? `${capital(say(claim, launch?.symbol).line)}. ${number(size)} wallets can make this card.` : ''}</p>
            </div>
            <figure className="stand">
              {claim && index ? <Slab face={{ claim, symbol: launch?.symbol, season: index.season.name, size, seed: 41, note: `@member for ${called}` }} /> : null}
              <figcaption>What a member sends back</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {claim ? <DoorList asked={{ claim, token, group: group.trim() }} symbol={launch?.symbol} /> : null}

      <section className="section mint">
        <div className="wrap">
          <div className="head">
            <h2>What you learn, and what you do not.</h2>
            <p className="lead">A card is one fact with a proof. These are its edges.</p>
          </div>
          <dl className="rows">
            <div>
              <dt>You learn</dt>
              <dd>That a wallet on that list signed for this name and this group. A card made for another group, or for somebody else, says so on its label.</dd>
            </div>
            <div>
              <dt>You do not learn</dt>
              <dd>Which wallet it was, how much it holds, or what else it bought. Neither do we.</dd>
            </div>
            <div>
              <dt>One wallet, several names</dt>
              <dd>The owner of one wallet can make cards for several people. Let each name in once, and do not use a card where one wallet must mean one seat. The launch lane solves that with passes, at the price of a public step.</dd>
            </div>
            <div>
              <dt>It is about the past</dt>
              <dd>A card says a wallet held the launch at that moment. It does not say that it holds it today.</dd>
            </div>
          </dl>
        </div>
      </section>
    </>
  );
}
