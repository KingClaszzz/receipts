import { useEffect, useState, type ReactNode } from 'react';
import { formatEther, isAddress, type Address, type Hex } from 'viem';
import { refusal } from '../core/openfour.ts';
import { Go, Slow } from './App.tsx';
import { PASSES } from '../core/practice.ts';
import { number, REPO, short, trim } from './data.ts';
import { bought, refused, Rounds, rounds } from './Rounds.tsx';
import { WHY } from './why.ts';
import { buy, client, getCrowd, holds, launchAt, net, onList, practicePass, readyAt, sell, show, signPass, takePass, type Crowd, type Launch } from './testnet.ts';
import { guest, leaveGuest, openGuest, switchGuest } from './guest.ts';
import { asks, connect, provider, trouble, useWallet } from './wallet.ts';

const SOURCES = 'https://repo.sourcify.dev/97';
const FAUCET = 'https://www.bnbchain.org/en/testnet-faucet';
const ONE = 10n ** 18n;
const E = 1_000_000n * ONE;
const tokens = (n: bigint) => number(Number(n / ONE));
const clock = (seconds: number) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(seconds * 1000);
const until = (seconds: number) => (seconds * 1000 - Date.now() > 86_400_000 ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(seconds * 1000) : clock(seconds));

type Which = 'none' | 'practice' | 'mine';
type Mine = { secret: string; ready: number | null };
type Sent = { hash: Hex; what: string; shows: string };
type Say = { text: ReactNode; bad?: boolean; refused?: boolean };

/** Which launch the address bar asks for. Anybody can make one and send the link. */
const wanted = (): Address => {
  const asked = new URLSearchParams(location.search).get('launch');
  return asked && isAddress(asked) ? asked : net.token;
};

export default function Testnet() {
  const wallet = useWallet(client);
  const me = wallet.address;
  const [launch, setLaunch] = useState<Launch | null | 'failed'>();
  const [crowd, setCrowd] = useState<Crowd>();
  const [which, setWhich] = useState<Which>('practice');
  const [amount, setAmount] = useState(E);
  const [mine, setMine] = useState<Mine>();
  const [listed, setListed] = useState<boolean>();
  const [has, setHas] = useState(0n);
  const [sent, setSent] = useState<Sent[]>([]);
  const [busy, setBusy] = useState<'connect' | 'buy' | 'sell' | 'pass'>();
  const [said, setSaid] = useState<Record<string, Say | undefined>>({});
  const [now, setNow] = useState(() => Date.now() / 1000);

  const token = wanted();
  /** The secrets of the practice passes are public, so anybody can rule those out. */
  const hidden = crowd && Math.max(0, crowd.rested - PASSES);
  const resting = mine?.ready && mine.ready > now ? mine.ready : null;
  const look = async () => {
    const [l, c] = await Promise.all([launchAt(token), getCrowd()]);
    setLaunch(l);
    setCrowd(c);
    if (l && me) setHas(await holds(l, me));
  };
  useEffect(() => void look().catch(() => setLaunch((l) => l ?? 'failed')), [me]);
  useEffect(() => {
    setListed(undefined);
    if (me) onList(me).then(setListed, () => {});
  }, [me]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!resting) getCrowd().then(setCrowd, () => {}); // one more pass to hide among
  }, [resting]);

  /** Every button here works the same way: one at a time, says what it waits for, and says what went wrong next to it. */
  const run = (what: NonNullable<typeof busy>, work: (say: (text: ReactNode) => void) => Promise<Say | void>) => async () => {
    setBusy(what);
    const say = (s?: Say) => setSaid((all) => ({ ...all, buy: undefined, sell: undefined, [what]: s }));
    say();
    try {
      say((await work((text) => say({ text }))) ?? undefined);
      await Promise.all([look(), wallet.look()]).catch(() => {});
    } catch (e) {
      say({ text: trouble(e), bad: true });
    }
    setBusy(undefined);
  };
  const note = (hash: Hex, what: string, shows: string) => setSent((all) => [{ hash, what, shows }, ...all]);

  const it = launch && launch !== 'failed' ? launch : null;
  const open = it ? it.opensAt <= now : false;
  const status = (what: string, idle?: ReactNode) => (
    <p role="status" className={said[what]?.bad ? 'bad' : 'small'}>
      {said[what]?.refused ? <b className="stamp">Refused</b> : null} {said[what]?.text ?? idle}
    </p>
  );

  const asGuest = !!me && !!guest();
  const fillGuest = (then: () => Promise<void>) =>
    run('connect', async (say) => {
      say('Putting test BNB into the account. This takes a few seconds.');
      await then();
      return { text: '' };
    });

  const doBuy = run('buy', async (say) => {
    if (!me || !it) return;
    let proof: Hex = '0x', among = 0;
    if (which !== 'none' && !open) {
      say(<>Making the proof in this tab.<Slow /></>);
      const [secret, all] = await Promise.all([which === 'mine' ? mine!.secret : practicePass(it), getCrowd()]);
      proof = await show(secret, all, it, me);
      among = all.rested;
    }
    say('Asking the lane.');
    const no = await refusal(client, it.trade, it.token, me, amount, proof);
    if (no) return { text: `${WHY[no.errorName] ?? no.errorName}. The contract said so before anything was sent.`, refused: true };
    say(asks('buy'));
    const { hash, done } = await buy(me, it, amount, proof);
    say('Waiting for the chain.');
    await done(hash);
    note(hash, `${short(me)} bought ${tokens(amount)} ${trim(it.symbol)}`, !among ? 'an ordinary buy, because the lane was over' : which === 'mine' ? `one of ${among - PASSES} private passes bought, and not which one` : 'a practice pass bought. Its secret is public, so anyone can tell which one');
    return { text: `Bought ${tokens(amount)} ${trim(it.symbol)}.` };
  });

  const doSell = run('sell', async (say) => {
    if (!me || !it) return;
    const amount = has;
    const hash = await sell(me, it, say);
    note(hash, `${short(me)} sold ${tokens(amount)} ${trim(it.symbol)}`, 'a sale, which the lane never stops');
    return { text: 'Sold.' };
  });

  const findPass = async (secret: string) => {
    const all = await getCrowd();
    setCrowd(all);
    const ready = await readyAt(secret, all);
    setMine({ secret, ready });
    if (ready) setWhich('mine');
    return ready;
  };
  const doPass = run('pass', async (say) => {
    if (!me) return;
    say(`${asks('sign')} The signature is the secret half of your pass.`);
    const secret = mine?.secret ?? (await signPass(me));
    if (await findPass(secret)) return { text: 'You had taken this pass already.' };
    if (!guest()) {
      say(`${asks('sign the same text again')} This checks that your wallet can bring the pass back.`);
      if ((await signPass(me)) !== secret) return { text: 'This wallet signs the same text differently each time, so it could never find its pass again. Use another wallet, or a guest account.', bad: true };
    }
    const hash = await takePass(me, secret, (text) => say(text));
    note(hash, listed ? `${short(me)} took a pass` : 'A practice seat took a pass for you', listed ? 'this wallet has a pass' : `${short(me)} paid the fee of this seat`);
    await findPass(secret);
    return { text: `Taken. Now it has to rest for an hour. You can close this page: ${guest() ? 'your guest account stays in this browser' : 'the same wallet brings the pass back by signing again'}.` };
  });

  if (launch === null || launch === 'failed')
    return (
      <section className="section section--app mint">
        <div className="wrap start">
          <div className="wanted">
            <h1>{launch ? 'The testnet did not answer.' : 'No lane at this address.'}</h1>
            <p className="lead">{launch ? 'Public nodes are sometimes busy. Reload the page in a moment.' : 'No launch there on BSC testnet uses our lane, our passes and our list.'}</p>
            <p>{launch ? <Go to="/launch">Try the lane without a wallet</Go> : <a href="/testnet">Open the practice launch</a>}</p>
          </div>
        </div>
      </section>
    );

  const amounts = it ? [E, it.maxPerPass, it.maxPerPass + E].filter((n, i, all) => all.indexOf(n) === i) : [];
  const poor = wallet.balance !== undefined && wallet.balance < 2n * 10n ** 15n;
  return (
    <section className="section section--app">
      <div className="wrap desk">
        <div className="desk-main">
          <div className="desk-head">
            <h1>Use the lane on testnet.</h1>
            <p className="lead">Real transactions with test BNB, from your own wallet or a guest account. Buy in a launch that is still shut, then see what the chain knows about you.</p>
            <div className="account">
              {me ? (
                <p>
                  <b className="tag">{short(me)}</b> {asGuest ? 'Guest account. ' : ''}
                  {wallet.balance === undefined ? '' : `${Number(formatEther(wallet.balance)).toFixed(4)} test BNB`}
                </p>
              ) : (
                <>
                  {provider() ? (
                    <button type="button" className="btn" disabled={busy === 'connect'} onClick={run('connect', async () => void (await connect(net)))}>
                      Connect your wallet
                    </button>
                  ) : null}
                  <button type="button" className={provider() ? 'btn btn--plain' : 'btn'} disabled={busy === 'connect'} aria-busy={busy === 'connect'} onClick={fillGuest(openGuest)}>
                    Use a guest account
                  </button>
                </>
              )}
              {asGuest ? (
                <>
                  <button type="button" className="link" disabled={!!busy} aria-busy={busy === 'connect'} onClick={fillGuest(switchGuest)}>
                    Switch to your other guest account
                  </button>
                  <button type="button" className="link" disabled={!!busy} onClick={leaveGuest}>
                    Leave
                  </button>
                </>
              ) : me && !poor ? null : (
                <>
                  {me ? (
                    <button type="button" className="link" disabled={!!busy} aria-busy={busy === 'connect'} onClick={fillGuest(openGuest)}>
                      Use a guest account
                    </button>
                  ) : null}
                  <a href={FAUCET}>Get test BNB for free</a>
                </>
              )}
            </div>
            {me ? null : <p>{provider() ? 'No test BNB?' : 'There is no wallet in this browser.'} A guest account is made in this browser, and we fill it with a little test BNB.</p>}
            {said.connect?.text ? status('connect') : null}
          </div>

          <div className="bench">
            <div className="bench-head">
              <h2 className="h3">{it ? (it.token === net.token ? 'The practice launch' : trim(it.name, 32)) : 'Reading the launch.'}</h2>
              {it ? <a href={`${net.explorer}/address/${it.token}`}>See it on BscScan</a> : null}
            </div>
            <dl className="figures">
              <div>
                <dt>{open ? 'Opened' : 'Opens to all'}</dt>
                <dd className="figures-date">{it ? until(it.opensAt) : '…'}</dd>
              </div>
              <div>
                <dt>Limit for a pass</dt>
                <dd>{it ? `${Number(it.maxPerPass / ONE) / 1e6}M` : '…'}</dd>
              </div>
              <div>
                <dt>Private passes</dt>
                <dd>{hidden ?? '…'}</dd>
              </div>
              <div>
                <dt>Bought with one</dt>
                <dd>{it ? it.buys : '…'}</dd>
              </div>
            </dl>
            <fieldset>
              <legend>What do you show at the door?</legend>
              <div className="actions">
                {(
                  [
                    ['none', 'Nothing'],
                    ['practice', 'A practice pass'],
                    ['mine', 'My own pass'],
                  ] as const
                ).map(([id, name]) => (
                  <button key={id} type="button" className="chip" aria-pressed={which === id} disabled={!!busy || (id === 'mine' && !mine?.ready)} onClick={() => setWhich(id)}>
                    {name}
                  </button>
                ))}
              </div>
              <p className="small">A practice pass opens the door, but its secret is public, so it hides nobody. Your own pass is one of the private ones. {number(rounds[0].buys.length)} of those are ours, from the test rounds below, so they do not hide you from us.</p>
            </fieldset>
            <fieldset>
              <legend>How many tokens?</legend>
              <div className="actions">
                {amounts.map((n) => (
                  <button key={String(n)} type="button" className="chip" aria-pressed={amount === n} disabled={!!busy} onClick={() => setAmount(n)}>
                    {tokens(n)} {n === it!.maxPerPass ? <span>the limit</span> : n > it!.maxPerPass ? <span>too many</span> : null}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="actions">
              <button type="button" className="btn" disabled={!me || !it || !crowd || !!busy || (which === 'mine' && !!resting)} aria-busy={busy === 'buy'} onClick={doBuy}>
                Buy on testnet
              </button>
              {has ? (
                <button type="button" className="btn btn--plain" disabled={!!busy} aria-busy={busy === 'sell'} onClick={doSell}>
                  Sell my {tokens(has)}
                </button>
              ) : null}
            </div>
            {status(busy === 'sell' || said.sell ? 'sell' : 'buy', !me ? 'Connect a wallet or use a guest account to buy.' : open ? 'The lane is over, so anyone can buy.' : which === 'mine' && resting ? `Your pass is resting. It can buy from ${clock(resting)}.` : 'The contract is asked first. If it would refuse you, nothing is sent.')}
          </div>

          <div className="bench" id="pass">
            <h2 className="h3">Get a pass of your own.</h2>
            <p>
              {listed
                ? 'This wallet had steady hands in December, so it can take its pass itself.'
                : 'A pass belongs to a wallet that had steady hands in December. If yours did not, take one of the practice seats that we put on the list for this. The seat’s key is public, but the pass is made with your signature, so only you can use it.'}
            </p>
            <ol className="steps">
              <li>{asGuest ? 'Sign.' : 'Sign twice, so that we know your wallet can do it again.'} The signature is the secret half of the pass and stays in this tab.</li>
              <li>{listed ? 'Take the pass. Everyone can see that this wallet has one.' : 'Send the seat its network fee, less than 0.001 test BNB. It takes the pass for you.'}</li>
              <li>Wait an hour. {asGuest ? 'Then switch to your other guest account and buy.' : 'Then switch your wallet app to another account that has test BNB of its own, and buy.'} The chain shows that one of the private passes bought{hidden ? `, now ${hidden}` : ''}, and not which.</li>
            </ol>
            <div className="actions">
              <button type="button" className="btn" disabled={!me || !!busy || !!mine?.ready} aria-busy={busy === 'pass'} onClick={doPass}>
                {mine?.ready ? 'You have your pass' : 'Take my pass'}
              </button>
            </div>
            {status('pass', !me ? 'Connect a wallet or use a guest account to take one.' : 'Took one before? Press the same button. The page finds it.')}
          </div>

          <div className="bench" id="yours">
            <h2 className="h3">Open a launch of your own.</h2>
            <p>
              Set the length, the limit and the smallest crowd in the <Go to="/launch#plan">lane planner</Go>, and create the launch there. Every pass works once in each launch, so in a new one all of them are fresh.
            </p>
          </div>

          <div className="bench" id="rounds">
            <h2 className="h3">
              {number(bought)} buys let in, {number(refused)} refused.
            </h2>
            <p>
              We opened {rounds.length} launches with a lane of ten minutes. In each of them our private passes bought from wallets that had never sent a transaction, while a bot tried to get in. Traders and bot are all ours. The transactions are on the chain, and <a href={`${REPO}/blob/main/docs/rounds.json`}>every one is listed</a>, so <code>npm run rounds</code> can read them back.
            </p>
            <Rounds />
          </div>
        </div>

        <div className="desk-side">
          <div className="seal">
            <div className="seal-stand stand">
              <Pass name={which === 'mine' ? 'Your pass' : which === 'practice' ? 'Practice pass' : 'No pass'} crowd={which === 'mine' ? hidden : undefined} state={which === 'none' ? 'none' : resting && which === 'mine' ? 'resting' : 'ready'} foot={which === 'none' ? '' : which === 'mine' && resting ? `Rests until ${clock(resting)}` : 'Buys once in each launch'} />
            </div>
            <h2 className="h3">What you sent, and what it shows</h2>
            {sent.length ? (
              <ul className="sent">
                {sent.map(({ hash, what, shows }) => (
                  <li key={hash}>
                    <b>{what}</b>
                    <span>The chain shows: {shows}.</span>
                    <a href={`${net.explorer}/tx/${hash}`}>Transaction {short(hash)}</a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small">Nothing yet. Every transaction from this page is listed here, with a link to look it up.</p>
            )}
            {net.txs.buy ? (
              <p className="small">
                Two of ours to compare: <a href={`${net.explorer}/tx/${net.txs.buy}`}>a buy with a pass</a>
                {net.txs.refused?.LaneNeedsPass ? (
                  <>
                    {' '}
                    and <a href={`${net.explorer}/tx/${net.txs.refused.LaneNeedsPass}`}>one without, which failed</a>
                  </>
                ) : null}
                .
              </p>
            ) : null}
            <p className="small">The public node that this page asks can see both of your accounts. {asGuest ? 'On the chain, every guest account is filled from the same purse, so that link says nothing about which two are yours. When they were filled can be a hint.' : 'The chain does not tie them together, unless one of them paid the other.'}</p>
            <p className="small">
              The published code of <a href={`${SOURCES}/${net.passes}`}>Passes</a> and <a href={`${SOURCES}/${net.lane.trade}`}>the lane</a>, and <a href={`${net.explorer}/address/${net.core}`}>our copy of OpenFour</a>. OpenFour’s own site signs every launch. On this copy the signer’s key is public, so that anyone can create one.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The pass that is about to be shown, as a thing: a thick card with a hole for the string. */
function Pass({ name, crowd, state, foot }: { name: string; crowd?: number; state: 'none' | 'resting' | 'ready'; foot: string }) {
  return (
    <div className="keycard" data-state={state}>
      <div className="keycard-body">
        <div className="keycard-front">
          <b>{name}</b>
          {state === 'none' ? (
            <p>The lane refuses you</p>
          ) : (
            <p>{crowd === undefined ? 'Its secret is public' : <>One of <span className="display">{crowd}</span></>}</p>
          )}
          <i>{foot}</i>
        </div>
        <span className="keycard-side" />
        <span className="keycard-top" />
      </div>
    </div>
  );
}
