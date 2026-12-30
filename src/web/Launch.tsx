import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { laneAbi } from '../core/openfour.ts';
import { Go, Slow } from './App.tsx';
import { passesAbi } from '../core/pass.ts';
import { ask, client, live, regular, show, stranger, type Answer, type Try } from './door.ts';
import { number, percent, REPO, useIndex } from './data.ts';
import { onLight } from './gem.ts';
import { Planner } from './Planner.tsx';
import { Start } from './Start.tsx';

/** The launch is not on the chain: each call carries it to OpenFour's mainnet Core. */
const carried = !!live.state;
const AMOUNT = 1_000_000n * 10n ** 18n;
type Waiting = 'proving' | 'asking';

const TRIES: { name: string; says: string; make: () => Promise<Try> }[] = [
  { name: 'Send a bot', says: 'A new wallet that has no pass.', make: async () => ({ who: stranger(), proof: '0x' }) },
  { name: 'Send a regular', says: 'Also a new wallet, but with proof that it holds a pass.', make: regular },
  { name: 'Copy the regular', says: 'A bot takes that same proof from the waiting transaction and sends it as its own.', make: async () => ({ who: stranger(), proof: (await regular()).proof }) },
  { name: 'Use a pass twice', says: 'A regular that already bought comes back with another new wallet.', make: () => show(live.usedPass!) },
];

type Door = { crowd: number; buys: number };
/** How many passes are taken and how many have bought, from the contracts. */
function useDoor(): Door | undefined {
  const [state, setState] = useState<Door>();
  useEffect(() => {
    Promise.all([
      client.readContract({ address: live.passes, abi: passesAbi, functionName: 'crowdOf', args: [BigInt(live.list)] }),
      client.readContract({ address: live.data, abi: laneAbi, functionName: 'passBuys' }),
    ]).then(
      ([crowd, buys]) => setState({ crowd: Number(crowd), buys: Number(buys) }),
      () => {},
    );
  }, []);
  return state;
}

/** Every pass that was taken, in a ring: to the contract they are all the same. It turns a little with the pointer. */
function Passes({ crowd }: Door) {
  const ring = useRef<HTMLDivElement>(null);
  const shown = Math.min(crowd, 40);
  useEffect(() => {
    const { style } = ring.current!;
    return onLight((l) => void (style.transform = `rotateX(-17deg) rotateY(${(l.x * 26).toFixed(2)}deg)`));
  }, []);
  return (
    <figure className="passes">
      <div className="passes-scene" aria-hidden="true">
        <div className="passes-ring" ref={ring} style={{ '--n': shown } as CSSProperties}>
          {Array.from({ length: shown }, (_, i) => (
            <i key={i} style={{ '--i': i } as CSSProperties} />
          ))}
        </div>
      </div>
      <figcaption className="small">
        The {crowd} passes taken for this launch. A buyer proves that one of them is theirs, and the contract cannot tell which.
      </figcaption>
    </figure>
  );
}

function Turnstile({ state }: { state?: Door }) {
  const [answers, setAnswers] = useState<Record<number, Answer | Waiting | { failed: string }>>({});
  const run = async (i: number) => {
    const put = (a: Answer | Waiting | { failed: string }) => setAnswers((all) => ({ ...all, [i]: a }));
    put(i ? 'proving' : 'asking');
    try {
      const it = await TRIES[i].make();
      put('asking');
      put(await ask(it, AMOUNT));
    } catch (e) {
      put({ failed: e instanceof Error ? e.message.split('\n')[0] : 'No answer' });
    }
  };
  const days = Math.max(0, Math.round((live.opensAt - Date.now() / 1000) / 86_400));
  return (
    <div className="gate">
      <p>
        <b>Four ways to try the door.</b>{' '}
        {carried
          ? 'Each one asks the Core that OpenFour runs on BNB Smart Chain today. Our modules are not registered there yet, so the call carries them along, together with a practice launch.'
          : `This is a practice launch on BSC testnet that we made for this page. Its lane stays shut to strangers for another ${days} days, so you can try it.`}
      </p>
      <ul>
        {TRIES.map((t, i) => {
          const a = answers[i];
          const busy = a === 'proving' || a === 'asking';
          const verdict = a && !busy && !('failed' in a) ? a : null;
          return (
            <li key={t.name}>
              <button type="button" className="btn" disabled={busy || (i === 3 && live.usedPass === undefined)} aria-busy={busy} onClick={() => run(i)}>
                {t.name}
              </button>
              <p>{t.says}</p>
              <p className="answer" role="status">
                {busy ? (
                  a === 'proving' ? <>Making the proof in this tab.<Slow /></> : 'Asking the contract.'
                ) : a && 'failed' in a ? (
                  <span className="bad">The node did not answer. Try again.</span>
                ) : verdict?.in ? (
                  <>
                    <b className="stamp stamp--in">Let in</b> Would pay {Number(verdict.pays).toPrecision(2)} {carried ? 'BNB' : 'tBNB'} for 1,000,000 tokens
                  </>
                ) : verdict ? (
                  <>
                    <b className="stamp">Refused</b> {(verdict as { why: string }).why}
                  </>
                ) : null}
                {verdict?.tx ? <a href={`${live.explorer}/tx/${verdict.tx}`}>See one that was sent</a> : null}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="small">
        {carried ? (
          <>
            Read-only calls to <a href={`${live.explorer}/address/${live.core}`}>OpenFour’s Core</a>. Nothing is sent or bought, and you need no wallet. <a href={`${REPO}#the-door-on-launch`}>How the call carries our contracts</a>. To buy for real, <Go to="/testnet">use the lane on testnet</Go>.
          </>
        ) : (
          <>
            Each try is a read-only call to <a href={`${live.explorer}/address/${live.token}`}>the launch</a> through OpenFour’s own contracts. Nothing is bought and you need no wallet.
          </>
        )}
        {state ? ` In the practice launch ${state.crowd} passes are taken, and ${state.buys} ${state.buys === 1 ? 'has' : 'have'} bought.` : ''}
      </p>
    </div>
  );
}

export default function Launch() {
  const door = useDoor();
  const state = useIndex();
  const index = state && state !== 'failed' ? state : null;
  const study = index?.study, size = index?.pass?.size;
  return (
    <>
      <section className="section section--app ink">
        <div className="wrap door">
          <div className="door-text">
            <h1>Regulars first. One each.</h1>
            <p className="lead">Prove you are on the list without showing your wallet. In its first minutes an OpenFour launch can sell to wallets with steady hands only, once each, up to a limit. Then it opens to everyone.</p>
            {door ? <Passes {...door} /> : null}
          </div>
          <Turnstile state={door} />
        </div>
      </section>

      {index ? <Start index={index} /> : null}

      {study ? (
        <section className="section" id="why">
          <div className="wrap">
            <div className="head">
              <h2>What the first two minutes look like.</h2>
              <p className="lead">Share of buys that were gone ten minutes later, among buys made in the first two minutes of a launch.</p>
            </div>
            <table className="plain">
              <thead>
                <tr>
                  <th scope="col">Who bought</th>
                  <th scope="col" className="extra">
                    Wallets
                  </th>
                  <th scope="col">Buys</th>
                  <th scope="col">Gone in ten minutes</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Wallets with three wins', study.winners],
                    ['Everyone', study.everyone],
                    ['Wallets with steady hands', study.steady],
                  ] as const
                ).map(([who, g]) => (
                  <tr key={who}>
                    <th scope="row">{who}</th>
                    <td className="extra">{number(g.first.wallets)}</td>
                    <td>{number(g.first.buys)}</td>
                    <td>
                      <b className="display">{Math.round(percent(g.first.gone, g.first.buys))}%</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Steady hands are better, not saints: they are judged on their first {study.days} days of December, and in the rush of a new launch {Math.round(percent(study.steady.first.gone, study.steady.first.buys))}% of their later buys were gone fast too. That is why a pass also buys only once, and only up to a limit.
            </p>
          </div>
        </section>
      ) : null}

      {index ? <Planner index={index} /> : null}

      <section className="section" id="buyers">
        <div className="wrap">
          <div className="head">
            <h2>How a regular gets in.</h2>
            <p className="lead">The first step is public and the last one is public. What ties them together is not.</p>
          </div>
          <dl className="rows rows--chain">
            <div>
              <dt>Take a pass</dt>
              <dd>Once a month, from the wallet that is on the list. {size ? `${number(size)} wallets can take one for December.` : ''}</dd>
              <dd>
                <b>The chain shows</b> that this wallet took a pass
              </dd>
            </div>
            <div>
              <dt>Wait an hour</dt>
              <dd>A pass works only after it has rested, so nobody can match a pass that was just taken with the buy that follows it.</dd>
              <dd>
                <b>The chain shows</b> nothing
              </dd>
            </div>
            <div>
              <dt>Buy from a new wallet</dt>
              <dd>Fund it from an exchange, not from the wallet on the list. It proves that it holds one of the passes.</dd>
              <dd>
                <b>The chain shows</b> that a new wallet bought with one of the passes, and not which one
              </dd>
            </div>
          </dl>
          <p>
            The lane is two OpenFour modules, and the rest is OpenFour’s standard bonding launch. <a href={`${REPO}/tree/main/contracts/src`}>Read the contracts</a> or <a href={`${REPO}#test-it-on-openfour`}>run them against OpenFour yourself</a>.
          </p>
        </div>
      </section>

      <section className="section ink" id="limits">
        <div className="wrap">
          <div className="head">
            <h2>What the lane does not stop.</h2>
          </div>
          <ul className="limits">
            <li>
              <h3>Lent and sold passes</h3>
              <p>A pass is a secret, and secrets can be shared. One use for each launch and a limit keep the damage small.</p>
            </li>
            <li>
              <h3>Someone with many old wallets</h3>
              <p>They get a pass for each wallet that really held. They could not have made those wallets after the month was over.</p>
            </li>
            <li>
              <h3>What comes after</h3>
              <p>When the lane ends, bots can buy like everyone else. The lane shares out the first minutes, not the rest.</p>
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}
