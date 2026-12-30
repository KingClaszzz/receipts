import { useState, type FormEvent } from 'react';
import type { Address } from 'viem';
import { laneAbi, practiceClient, withRules } from '../core/openfour.ts';
import { Go } from './App.tsx';
import { cut, number, percent, type Index } from './data.ts';
import { ask, live, regular, stranger, type Answer } from './door.ts';
import { guest, openGuest } from './guest.ts';
import { create, net } from './testnet.ts';
import { asks, connect, provider, trouble } from './wallet.ts';

/** Tokens for sale in the practice launch, as in a Four.meme launch: 80% of a billion. */
const SALE = 800_000_000;
const LIMITS = [0.1, 0.25, 0.5, 1, 2, 3, 4, 5, 10];
const CROWDS = [10, 25, 50, 100, 150, 200];
const plural = (n: number, one: string) => `${number(n)} ${one}${n === 1 ? '' : 's'}`;

function Step({ id, label, help, value, shown, max, onChange }: { id: string; label: string; help: string; value: number; shown: string; max: number; onChange: (n: number) => void }) {
  return (
    <div className="field step">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{shown}</output>
      <input id={id} type="range" min={0} max={max} step={1} value={value} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} />
      <p className="small">{help}</p>
    </div>
  );
}

/** The same rules as a real launch on BSC testnet, from the visitor's own wallet or a guest account. */
function Create({ rules, length, no }: { rules: { laneSeconds: number; maxPerPass: bigint; minCrowd: number }; length: string; no: boolean }) {
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [state, setState] = useState<{ step: 'idle' | 'busy' } | { step: 'done'; token: Address } | { step: 'failed'; why: string }>({ step: 'idle' });
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setState({ step: 'busy' });
    try {
      if (!provider() || guest()) await openGuest();
      setState({ step: 'done', token: await create(await connect(net), { ...rules, name: name.trim(), symbol: symbol.trim() }) });
    } catch (e) {
      setState({ step: 'failed', why: trouble(e) });
    }
  };
  return (
    <form className="create" onSubmit={send}>
      <h3>Create it on BSC testnet</h3>
      <div className="field">
        <label htmlFor="create-name">Name</label>
        <input id="create-name" className="input" required placeholder="Lane test" autoComplete="off" value={name} onChange={(e) => setName(cut(e.target.value, 24))} />
      </div>
      <div className="field">
        <label htmlFor="create-symbol">Ticker</label>
        <input id="create-symbol" className="input" required placeholder="LANE" autoComplete="off" value={symbol} onChange={(e) => setSymbol(cut(e.target.value, 10))} />
      </div>
      <button className="btn" disabled={no || state.step === 'busy' || !name.trim() || !symbol.trim()} aria-busy={state.step === 'busy'}>
        Create the launch
      </button>
      <p role="status" className={state.step === 'failed' ? 'bad' : undefined}>
        {state.step === 'busy' ? (
          `${asks('create it')} Then it takes a few seconds.`
        ) : state.step === 'failed' ? (
          state.why
        ) : state.step === 'done' ? (
          <>
            Created. The lane is shut to strangers for {length}, from now. <Go to={`/testnet?launch=${state.token}`}>Buy in it with a pass</Go> or <Go to={`/launch#${state.token}`}>see what it shows</Go>
          </>
        ) : (
          `A real launch in our copy of OpenFour, from ${provider() && !guest() ? 'your own wallet. It costs a little test BNB.' : 'a guest account in this browser. It costs you nothing.'}`
        )}
      </p>
    </form>
  );
}

type Run = { who: string; answer: Answer };

/** The creator's side of the lane: pick the rules, see what they mean, and try them in OpenFour's Core. */
export function Planner({ index }: { index: Index }) {
  const [minutes, setMinutes] = useState(2);
  const [limit, setLimit] = useState(3);
  const [crowd, setCrowd] = useState(1);
  const [runs, setRuns] = useState<Run[] | 'busy' | 'failed'>();
  const [copied, setCopied] = useState(false);
  const change = (set: (n: number) => void) => (n: number) => (set(n), setRuns(undefined), setCopied(false));

  const lane = index.rush[minutes], share = LIMITS[limit], few = CROWDS[crowd];
  const tokens = Math.round((SALE * share) / 100);
  const maxPerPass = BigInt(tokens) * 10n ** 18n;
  const tooMuch = share * few > 100; // what LanePresetValidator refuses
  const regulars = index.pass?.size ?? 0;
  const rules = { list: index.pass?.list ?? '', laneSeconds: lane.minutes * 60, maxPerPass: String(maxPerPass), minCrowd: few };

  async function run() {
    setRuns('busy');
    try {
      const at = (opensAt: number) => practiceClient(withRules(live, { maxPerPass, minCrowd: few, opensAt }));
      const shut = at(live.opensAt), open = at(1);
      const config = await shut.readContract({ address: live.trade, abi: laneAbi, functionName: 'config' });
      if (config[3] !== maxPerPass || config[4] !== BigInt(few)) throw new Error('The rules did not arrive.');
      const it = await regular();
      const [a, b, c, d] = await Promise.all([
        ask(it, maxPerPass, shut),
        ask(it, maxPerPass + 10n ** 18n, shut),
        ask({ who: stranger(), proof: '0x' }, maxPerPass, shut),
        ask({ who: stranger(), proof: '0x' }, maxPerPass, open),
      ]);
      setRuns([
        { who: 'A regular buys up to the limit', answer: a },
        { who: 'The same regular wants one token more', answer: b },
        { who: 'A wallet without a pass', answer: c },
        { who: `The same wallet, after ${plural(lane.minutes, 'minute')}`, answer: d },
      ]);
    } catch {
      setRuns('failed');
    }
  }

  return (
    <section className="section mint" id="plan">
      <div className="wrap">
        <div className="head">
          <h2>Plan a lane for your launch.</h2>
          <p className="lead">Three numbers decide who gets in and how much. Set them, see what December says about them, and try them in OpenFour’s Core before you launch.</p>
        </div>
        <div className="plan">
          <div className="plan-form">
            <Step id="minutes" label="Only regulars can buy for" shown={plural(lane.minutes, 'minute')} help="Selling is never restricted. After that the launch is open to everyone." value={minutes} max={index.rush.length - 1} onChange={change(setMinutes)} />
            <Step id="limit" label="One pass can buy up to" shown={`${share}% of the sale`} help={`${number(tokens)} tokens when 800 million are for sale. Each pass buys once.`} value={limit} max={LIMITS.length - 1} onChange={change(setLimit)} />
            <Step id="crowd" label="Nobody buys before there are" shown={`${few} passes`} help="A buyer hides among them. The contract does not go below 10." value={crowd} max={CROWDS.length - 1} onChange={change(setCrowd)} />
          </div>
          <div className="slip sheet raise">
            <h3>What these rules mean</h3>
            <dl>
              <div>
                <dt>{number(lane.buys)}</dt>
                <dd>
                  real buys in December came in the first {plural(lane.minutes, 'minute')} of a launch. {Math.round(percent(lane.gone, lane.buys))}% of them were gone ten minutes later.
                </dd>
              </div>
              <div>
                <dt>{number(regulars)}</dt>
                <dd>wallets can take a pass for this month. {regulars < few ? 'That is fewer than you ask for, so the lane would let nobody in.' : regulars * share >= 100 ? 'Together they could buy the whole sale.' : `If all of them bought up to the limit, they would hold ${Math.round(regulars * share)}% of the sale.`}</dd>
              </div>
              <div>
                <dt>{number(Math.ceil(100 / share))}</dt>
                <dd>passes at the limit are the fewest that could buy everything before the launch opens to all.</dd>
              </div>
            </dl>
            <p className="small">The rules are stored in the launch, and its creator cannot change them later. The creator’s own first buy needs a pass too.</p>
          </div>
        </div>
        {tooMuch ? (
          <p className="bad" role="alert">
            Our contract refuses these rules: the first {few} passes could buy more than the whole sale. Lower the share to {LIMITS.filter((l) => l * few <= 100).at(-1)}% or less.
          </p>
        ) : null}
        <div className="actions">
          <button type="button" className="btn" disabled={tooMuch || runs === 'busy'} aria-busy={runs === 'busy'} onClick={run}>
            Try these rules in OpenFour’s Core
          </button>
          <button type="button" className="btn btn--plain" disabled={tooMuch} onClick={() => navigator.clipboard.writeText(JSON.stringify(rules, null, 2)).then(() => setCopied(true))}>
            Copy the settings
          </button>
        </div>
        <div role="status">
          {runs === 'busy' ? <p>Making a proof in this tab, then asking the contract four times.</p> : runs === 'failed' ? <p className="bad">The node did not answer. Try again.</p> : copied && !runs ? <p>Copied, with the names that the lane’s OpenFour module uses.</p> : null}
          {Array.isArray(runs) ? (
            <ul className="tries">
              {runs.map(({ who, answer }) => (
                <li key={who}>
                  <span>{who}</span>
                  <span>
                    <b className={answer.in ? 'stamp stamp--in' : 'stamp'}>{answer.in ? 'Let in' : 'Refused'}</b> {answer.in ? '' : answer.why}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <p className="small">
          The try uses our practice launch with your numbers in place of its own. It is a read-only call, so nothing is created or bought.{few > 25 ? ` Only 25 passes are taken there, so with ${few} it stays shut for everyone. That is the rule working.` : ''}
        </p>
        <Create key={`${minutes} ${limit} ${crowd}`} rules={{ laneSeconds: lane.minutes * 60, maxPerPass, minCrowd: few }} length={plural(lane.minutes, 'minute')} no={tooMuch} />
      </div>
    </section>
  );
}
