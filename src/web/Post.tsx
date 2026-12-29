import { useDeferredValue, useMemo, useState } from 'react';
import { CLAIMS } from '../core/claims.ts';
import { anyTrade, cardsFor, fits, names, read, wider, type Post as Read } from '../core/words.ts';
import { Go } from './App.tsx';
import { Pegs } from './Pegs.tsx';
import { day, getTrades, number, trim, useIndex } from './data.ts';

const load = () => getTrades().then((trades) => ({ trades, known: names(trades) }));
type Loaded = Awaited<ReturnType<typeof load>>;
const wallets = (n: number) => (n === 1 ? '1 wallet' : `${number(n)} wallets`);

/** What the reader understood, so that a wrong guess is noticed. */
function understood(post: Read): string[] {
  const about = post.about.flatMap(({ named, facts }) => [
    ...(named ? [!named.launches.length ? `${trim(named.says)}, which is not among the launches we have` : named.launches.length > 1 ? `${trim(named.says)}, a name that ${named.launches.length} launches share` : trim(named.says)] : []),
    ...facts.map((f) => f.says),
  ]);
  return [...new Set([...about, ...(post.habit ? [`held ${post.habit.held} of ${post.habit.of}`] : [])])];
}

/** Counts the wallets that a post about a trade could be. The post is read in this tab and goes nowhere. */
export default function Post() {
  const index = useIndex();
  const [text, setText] = useState('');
  const [sample, setSample] = useState('');
  const [state, setState] = useState<Loaded | 'loading' | 'failed'>();
  const loaded = typeof state === 'object' ? state : null;
  const words = useDeferredValue(text);
  const result = useMemo(() => {
    if (!loaded || !words.trim()) return null;
    const post = read(words, loaded.known);
    // Bots do not post, so the crowd is counted without them (unless only bots fit).
    const n = fits(post, loaded.trades, true);
    return { post, n, bots: (fits(post, loaded.trades) ?? 0) - (n ?? 0), ways: wider(post, loaded.trades, true), cards: cardsFor(post, loaded.trades) };
  }, [loaded, words]);

  async function start() {
    if (loaded) return loaded;
    setState('loading');
    try {
      const got = await load();
      setState(got);
      return got;
    } catch {
      setState('failed');
    }
  }
  const example = async () => {
    const got = await start();
    if (!got) return;
    const post = anyTrade(got.trades, got.known);
    setSample(post);
    setText(post);
  };

  const n = result?.n ?? null;
  const unread = result?.post.unread ?? [];
  const why = result?.post.why ?? [];
  const all = index && index !== 'failed' ? index : null;
  const upTo = all ? (all.season.closed ? `every trade of ${all.season.name}` : `the trades up to ${day(all.season.time)}`) : 'the month’s trades';
  return (
    <section className="section section--app">
      <div className="wrap desk">
        <div className="desk-main">
          <div className="desk-head">
            <h1>Before you post.</h1>
            <p className="lead">A post has no address in it, but the trades behind it are public. Write what you want to say, and see how many wallets it could be.</p>
          </div>
          <div className="field">
            <label htmlFor="post">Your post</label>
            <textarea id="post" className="input" rows={3} autoComplete="off" maxLength={600} placeholder="Made 2.31x on $CAT and held it for a day" value={text} onFocus={start} onChange={(e) => setText(e.target.value)} />
            <p className={state === 'failed' ? 'bad' : 'small'} role={state === 'failed' ? 'alert' : undefined}>
              {state === 'failed' ? 'The trades could not be loaded. Click in the field to try again.' : state === 'loading' ? 'Loading the trades, 0.4 MB.' : `In English or Chinese. We have ${upTo}. Your post is read in this tab and sent to nobody.`}
            </p>
          </div>
          <div className="actions">
            <button type="button" className={text ? 'btn btn--plain' : 'btn'} aria-busy={state === 'loading'} onClick={example}>
              Try a real December trade
            </button>
            {text ? (
              <button type="button" className="btn btn--plain" onClick={() => setText('')}>
                Clear
              </button>
            ) : null}
          </div>

          <div className="bench verdict-post">
            <div role="status">
              <h2 className={n !== null && n < 10 ? 'few' : undefined}>
                {!result ? 'Nobody to look up yet.' : n === null ? (unread.length ? 'Nothing we can count.' : 'Nothing in it to look up.') : n === 0 ? 'No exact match.' : unread.length && n > 1 ? `${wallets(n)} at most.` : `${wallets(n)} ${n === 1 ? 'fits' : 'fit'}.`}
              </h2>
            </div>
            <p>
              {!result
                ? 'Name a launch, a result or how long you held. Every detail takes wallets away.'
                : n === null
                  ? unread.length
                    ? 'That does not make it safe. Others can look up the part below, and it may lead to one wallet.'
                    : 'Name a launch with a $ in front, a result like 2.31x, or how long you held.'
                  : result.post.about.some((a) => a.named && !a.named.launches.length)
                    ? `We have ${upTo}, and know each launch by the name it has on the chain. A newer launch is not counted.`
                    : n === 0
                      ? 'That does not make it safe. The number may be written another way on the chain, or the trade was not a buy on the Four.meme curve in December.'
                      : n === 1
                        ? 'Anyone can find it in the public trades, and then read everything else that wallet did.'
                        : unread.length
                          ? 'The real crowd is smaller. This number leaves out the part of your post named below, and others can look it up.'
                          : n < 10
                            ? 'Too few to hide in. The time of the post or one more detail is enough to tell them apart.'
                            : n < 100
                              ? 'A small crowd. One more detail can bring it down to a few.'
                              : 'That is a crowd to hide in. Every detail you add makes it smaller.'}
            </p>
            {result && n !== null ? (
              <p>
                We read: <b>{understood(result.post).join(', ')}</b>.{result.bots > 0 ? ` Not counting ${result.bots === 1 ? 'one wallet that looks like a bot' : `${number(result.bots)} wallets that look like bots`}: new wallets, or copies of another wallet.` : ''}
                {text === sample ? ' This is somebody’s real trade. We show how many wallets it fits, and not which.' : ''}
              </p>
            ) : null}
            {unread.length ? (
              <p>
                <b className="stamp">Not counted</b> {unread.map((u) => `“${u}”`).join(', ')}. {why.length ? why.join(' ') : unread.some((u) => /^0x/i.test(u)) ? 'An address or a transaction names the wallet or the launch by itself.' : 'We cannot say how much these give away, so the number above is the most it can be.'}
              </p>
            ) : null}
            {result && n !== null && (result.ways.length || result.cards.length) ? (
              <table className="plain ways">
                <thead>
                  <tr>
                    <th scope="col">Other ways to say it</th>
                    <th scope="col">Could be</th>
                  </tr>
                </thead>
                <tbody>
                  {result.ways.map((w) => (
                    <tr key={w.say}>
                      <th scope="row">{w.say}</th>
                      <td>{wallets(w.fits)}</td>
                    </tr>
                  ))}
                  {result.cards.map((claim) =>
                    all?.all[claim] ? (
                      <tr key={claim}>
                        <th scope="row">
                          Show the {CLAIMS[claim].name} card, which proves it <Go to="/cards">See if you have it</Go>
                        </th>
                        <td>{wallets(all.all[claim][1])}</td>
                      </tr>
                    ) : null,
                  )}
                </tbody>
              </table>
            ) : null}
          </div>
        </div>

        <div className="desk-side">
          <div className="seal">
            <div className="seal-stand">
              <Pegs show={n} />
            </div>
            <h2 className="h3">{n === null ? 'Everybody who bought' : n > 0 ? 'Everybody it could be' : 'No exact match'}</h2>
            <p>
              {n === null ? (all ? `${number(all.wallets)} wallets made a real buy in ${all.season.name}. The board shows a part of them.` : '') : n > Pegs.MAX ? `More than the ${Pegs.MAX} blocks on the board.` : n === 0 ? 'Somebody who knows the trade may still find it.' : 'Each block is one wallet that your words fit.'}
            </p>
            <p className="small">Amounts of money, dates and screenshots are not counted here. Each of them makes the crowd smaller.</p>
            <p className="small">
              Your browser loads the whole month and counts by itself, so this site never learns what you wrote. <Go to="/data#method">How we count</Go>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
