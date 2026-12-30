import { useEffect, useState } from 'react';
import { pack, unpack } from '../core/card.ts';
import { ALL } from '../core/claims.ts';
import { Go, navigate } from './App.tsx';
import { Empty, Loupe, Slab } from './Slab.tsx';
import { day, launchUrl, listUrl, month, number, REPO, say, trim, useIndex } from './data.ts';
import { certOf, checkCard, seedOf, type Checked } from './share.ts';

type Result = { state: 'none' | 'busy' | 'missing' | 'unreadable' } | ({ state: 'done' } & Checked);

export default function Check() {
  const index = useIndex();
  const [text, setText] = useState('');
  const [result, setResult] = useState<Result>({ state: 'none' });

  async function check(input: string) {
    setResult({ state: 'busy' });
    const it = await checkCard(input);
    setResult(typeof it === 'string' ? { state: it } : { state: 'done', ...it });
  }
  const [example, setExample] = useState('');
  useEffect(() => {
    const on = () => {
      if (location.pathname.startsWith('/c/')) check(location.pathname);
      else if (location.hash.length > 100) check(location.href);
      else setResult({ state: 'none' });
    };
    on();
    addEventListener('popstate', on);
    fetch('/example.txt').then(async (r) => r.ok && setExample(await r.text()), () => {});
    return () => removeEventListener('popstate', on);
  }, []);

  const r = result;
  const real = r.state === 'done' && r.valid && r.list ? r.list : null;
  const verdict = r.state !== 'done' ? null : !r.valid ? 'This card is fake.' : !r.list ? 'Not one of our lists.' : r.list.practice ? 'A practice card.' : r.list.replaced ? 'A real card, on a list we replaced.' : 'This card is real.';

  if (r.state === 'busy')
    return (
      <section className="section mint">
        <div className="wrap verdict">
          <div className="stand">
            <Empty />
          </div>
          <div className="verdict-text">
            <h1>Checking the card.</h1>
            <p className="lead" role="status">
              Your browser is checking the proof itself. It takes a second or two.
            </p>
          </div>
        </div>
      </section>
    );
  if (r.state === 'done')
    return (
      <section className="section mint">
        <div className="wrap verdict">
          <div className="stand">
            {real ? (
              <Slab face={{ claim: real.claim, symbol: real.token === ALL ? undefined : real.symbol, season: month(real.time), size: real.wallets.length, note: r.card.note || undefined, practice: real.practice, seed: seedOf(r.card.nonce), cert: certOf(r.packed), link: `${location.origin}/c/${certOf(r.packed)}` }} />
            ) : (
              <Empty title={r.valid ? 'Unknown list' : 'No valid proof'} line={r.valid ? 'The proof is for a list we do not publish' : 'Nothing on this card can be trusted'} />
            )}
          </div>
          <div className="verdict-text">
            <h1>{verdict}</h1>
            <p className="lead">
              {!r.valid
                ? 'The proof on it does not check out. Treat it like a screenshot.'
                : !real
                  ? 'The proof is sound, but it is for a list this site does not publish. Somebody may have made that list up.'
                  : real.practice
                    ? 'The proof is sound. The list has our made-up practice wallet on it, so it says nothing about a real trader.'
                    : real.replaced
                      ? `Whoever sealed it controls one of ${number(real.wallets.length)} wallets on this list. On ${day(Date.parse(real.replaced) / 1000)} we replaced it, because it still counted new wallets and copies of other wallets, most likely bots. The wallet may be one of them.`
                      : `Whoever sealed it controls one of ${number(real.wallets.length)} wallets that ${say(real.claim, real.token === ALL ? undefined : real.symbol).line}.`}
            </p>
            {real ? (
              <dl className="rows">
                <div>
                  <dt>The proof</dt>
                  <dd>Checked in your browser just now, not on our server.</dd>
                </div>
                {real.token === ALL ? null : (
                  <div>
                    <dt>The launch</dt>
                    <dd>
                      {trim(real.symbol!)} at <a href={launchUrl(real.token)} className="address">{real.token}</a>. Anyone can reuse a name, so compare the address.
                    </dd>
                  </div>
                )}
                <div>
                  <dt>The list</dt>
                  <dd>
                    <a href={listUrl(r.card.root)}>{number(real.wallets.length)} wallets</a>, worked out from public trades up to {day(real.time)}. <a href={`${REPO}#rebuild-a-list-yourself`}>Rebuild it yourself</a> and compare.
                  </dd>
                </div>
                <div>
                  <dt>The label</dt>
                  <dd>{r.card.note ? `“${trim(r.card.note, 48)}” is what they typed before sealing. We do not check names.` : 'No name on it.'}</dd>
                </div>
              </dl>
            ) : null}
            <div className="actions">
              <Go to="/cards" className="btn">
                Make your own
              </Go>
              <button type="button" className="btn btn--plain" onClick={() => (setText(''), navigate('/check'))}>
                Check another
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  const cert = example && certOf(example);
  return (
    <section className="section section--app mint">
      <div className="wrap start">
        <div className="start-text">
          <h1>Check a card.</h1>
          <form
            className="start-form field"
            onSubmit={(e) => {
              e.preventDefault();
              check(text);
            }}
          >
            <label htmlFor="card">Link, or the number under the code</label>
            <div className="lookup-row">
              <input id="card" className="input" placeholder="7f3a91c20b44" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn" disabled={!text.trim()}>
                Check it
              </button>
            </div>
            <p className={r.state === 'none' ? 'small' : 'bad'} role={r.state === 'none' ? undefined : 'alert'}>
              {r.state === 'missing' ? 'No card with that number is stored here. Ask for the long link, which carries the whole proof.' : r.state === 'unreadable' ? 'That is not a Receipts card. Paste the whole link, or the 12 characters under the code.' : 'The check runs in your browser. You do not need a wallet.'}
            </p>
          </form>
          {example ? (
            <div className="start-form">
              <h2 className="h3">No card at hand? Try ours.</h2>
              <div className="actions">
                <button type="button" className="btn btn--plain" onClick={() => navigate(`/c/${cert}`)}>
                  Check the example
                </button>
                <button type="button" className="btn btn--plain" onClick={() => check(pack({ ...unpack(example), note: '@somebody_else' }))}>
                  Check a forged copy
                </button>
              </div>
              <p className="small">The example is a real proof, made with our practice wallet. The forged copy is the same card with another name written on it.</p>
            </div>
          ) : null}
        </div>
        <div className="start-show stand">
          {example && index && index !== 'failed' ? (
            <>
              <Slab face={{ claim: 'graduate', season: index.season.name, size: index.practice.graduate![1], note: '@example', practice: true, seed: seedOf(unpack(example).nonce), cert, link: `${location.origin}/c/${cert}` }} />
              <Loupe cert={cert} link={`${location.origin}/c/${cert}`} />
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
