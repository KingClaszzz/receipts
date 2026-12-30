import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isAddress, type Address } from 'viem';
import { SEATS } from '../core/practice.ts';
import { Go } from './App.tsx';
import { getStarts, launchUrl, number, percent, REPO, short, trim, type Index, type Start as Row } from './data.ts';
import { net, shownAt, type Shown } from './testnet.ts';

type Found = { row: Row } | { lane: Shown };

const share = (n: number) => `${Math.round(n * 10) / 10 || n}%`;
const ofSale = (part: bigint, { sale }: Shown) => share(percent(Number(part), Number(sale)));
const when = (seconds: number) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(seconds * 1000);
const Line = ({ n, children }: { n: string; children: ReactNode }) => (
  <div>
    <dt>{n}</dt>
    <dd>{children}</dd>
  </div>
);

/** A launch on Four.meme in the month of the lists: who was in from the first block. */
const Without = ({ row: [, , own, others, taken, later] }: { row: Row }) => (
  <dl>
    <Line n={number(others)}>
      other {others === 1 ? 'wallet' : 'wallets'} bought in the very block the coin was made in.{others ? ' They knew it was coming, or they watched transactions that were still waiting. The chain does not say which.' : ''}
    </Line>
    <Line n={share(others ? taken : own)}>of a billion tokens went to {others ? `them. The maker took ${own ? share(own) : 'none'} in the same block.` : 'the maker in that block.'}</Line>
    <Line n={number(later)}>{later === 1 ? 'wallet' : 'wallets'} came later. Anybody can look them up, with everything else they trade.</Line>
  </dl>
);

/** A launch with a lane: its rules are on the chain, and its buyers are not. */
const With = ({ lane }: { lane: Shown }) => (
  <dl>
    <Line n="0">
      wallets {lane.opensAt * 1000 > Date.now() ? 'can' : 'could'} buy without a pass before {when(lane.opensAt)}. The maker needs one too.
    </Line>
    {lane.listed ? (
      <Line n={number(lane.listed)}>
        wallets can take a pass: {number(lane.listed - SEATS)} had steady hands in December, and {SEATS} are practice seats. <Go to="/data">We publish the list</Go>, so anybody can make it again.
      </Line>
    ) : (
      <Line n="?">We do not know who can take a pass. The maker brought a list of their own, and it may hold nothing but their own wallets. Ask how it was made before you buy.</Line>
    )}
    <Line n={number(lane.buys)}>
      {lane.buys === 1 ? 'pass has' : 'passes have'} bought{lane.buys ? `, for ${ofSale(lane.sold, lane)} of the sale` : ''}. Each buys once, up to {ofSale(lane.maxPerPass, lane)}, and the maker cannot change that.
    </Line>
    <Line n={number(lane.passes)}>
      {lane.listed ? 'private ' : ''}
      {lane.passes === 1 ? 'pass is' : 'passes are'} taken.{lane.passes ? ' The chain does not say which of them bought.' : ''}
    </Line>
  </dl>
);

/** Look up how a launch started: who had a head start, and what its rules were if it had a lane. */
export function Start({ index: { start, season } }: { index: Index }) {
  const [found, setFound] = useState<Found | undefined>(start.example && { row: start.example });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [bad, setBad] = useState('');
  const [copied, setCopied] = useState(false);
  const section = useRef<HTMLElement>(null);
  const token = found && ('row' in found ? found.row[0] : found.lane.token);
  const until = new Date(season.time * 1000).getUTCDate();

  const latest = useRef('');
  const look = async (address: string) => {
    const at = (latest.current = address.toLowerCase());
    const say = (it?: Found, why = '') => {
      if (latest.current !== at) return; // the visitor asked for another one meanwhile
      if (it) setFound(it);
      setBad(why);
      setBusy('');
    };
    setBusy(at);
    setBad('');
    setCopied(false);
    try {
      const row = start.example?.[0] === at ? start.example : at === net.token.toLowerCase() || at === net.own?.toLowerCase() ? undefined : (await getStarts()).find(([known]) => known === at);
      if (row) return say({ row });
      const lane = await shownAt(address as Address);
      say(lane ? { lane } : undefined, lane ? '' : `We do not know this launch. This page has every Four.meme launch of 1 to ${until} December that somebody bought, and launches with a lane on BSC testnet.`);
    } catch {
      say(undefined, 'The launch could not be looked up. Try again in a moment.');
    }
  };

  // A link to a launch has its address after the #, so that it does not reach the server.
  useEffect(() => {
    const read = () => {
      const address = location.hash.slice(1);
      if (!isAddress(address, { strict: false })) return;
      void look(address);
      section.current!.scrollIntoView();
    };
    read();
    addEventListener('popstate', read);
    return () => removeEventListener('popstate', read);
  }, []);

  const examples = [
    [start.example?.[0], 'Without a lane'],
    [net.token, 'With a lane'],
    [net.own, 'With a list of the maker’s own'],
  ] as const;
  const ours = token === net.token ? 'We made this launch for practice.' : token === net.own ? 'We made this launch to show the warning.' : '';
  return (
    <section className="section mint" id="start" ref={section}>
      <div className="wrap">
        <div className="head">
          <h2>Somebody was in before you could be.</h2>
          <p className="lead">
            In {number(start.early)} of December’s {number(start.busy)} busiest launches, somebody besides the maker bought in the very block the coin was made in. The chain shows which wallets, and not how they knew. A lane shows how to get in, and not which wallets did.
          </p>
        </div>
        <div className="doorlist">
          <div className="ask-form">
            <div className="field">
              <b id="compare">Compare three launches</b>
              <div className="actions" role="group" aria-labelledby="compare">
                {examples.map(([address, name]) =>
                  address ? (
                    <button key={name} type="button" className="chip" aria-pressed={token === address} aria-busy={busy === address.toLowerCase()} onClick={() => look(address)}>
                      {name}
                    </button>
                  ) : null,
                )}
              </div>
            </div>
            <form
              className="lookup"
              onSubmit={(e) => {
                e.preventDefault();
                const address = text.trim();
                if (isAddress(address, { strict: false })) void look(address);
                else setBad('That is not an address. It starts with 0x and has 42 characters.');
              }}
            >
              <label htmlFor="launch-address">Or look one up</label>
              <div className="lookup-row">
                <input id="launch-address" className="input" placeholder="Address of the coin, 0x…" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} aria-invalid={!!bad} aria-describedby="launch-say" onChange={(e) => (setText(e.target.value), setBad(''))} />
                <button className="btn" aria-busy={!!busy}>
                  Look it up
                </button>
              </div>
              <p id="launch-say" className={bad ? 'bad' : 'small'} role="status">
                {bad || `Any Four.meme launch of 1 to ${until} December that somebody bought, or a launch with a lane on BSC testnet.`}
              </p>
            </form>
            <p className="small">
              The busiest launches are those that {start.others} wallets or more came to after their first block. The numbers are from 1 to {until} December.
            </p>
          </div>
          {found ? (
            <div className="slip sheet raise" aria-live="polite" aria-busy={!!busy}>
              <div className="bench-head">
                <h3>{trim('row' in found ? found.row[1] : found.lane.symbol, 20)}</h3>
                {'row' in found ? null : <b className={found.lane.listed ? 'stamp stamp--in' : 'stamp'}>{found.lane.listed ? 'A list we publish' : 'A list we do not know'}</b>}
              </div>
              {'row' in found ? <Without row={found.row} /> : <With lane={found.lane} />}
              <p className="small">
                {'row' in found ? (
                  <>
                    <a href={launchUrl(token!)}>{short(token!)}</a> on Four.meme. Counted are wallets that bought at least 0.1% of a billion tokens in December, from <a href={`${REPO}#rebuild-a-list-yourself`}>public events</a>.
                  </>
                ) : (
                  <>
                    <a href={`${net.explorer}/address/${token}`}>{short(token!)}</a>, read from BSC testnet just now. {ours}
                  </>
                )}
              </p>
              <button type="button" className="link" onClick={() => navigator.clipboard.writeText(`${location.origin}/launch#${token}`).then(() => setCopied(true))}>
                {copied ? 'Link copied' : 'Copy a link to this launch'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
