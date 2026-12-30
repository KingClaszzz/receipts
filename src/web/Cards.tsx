import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toHex, type Hex } from 'viem';
import { cardId, message, NOTE_MAX, pack, type Card } from '../core/card.ts';
import { ALL, CLAIMS, FLOOR, WINS, type Claim } from '../core/claims.ts';
import { PRACTICE } from '../core/practice.ts';
import { Go, Slow } from './App.tsx';
import { Ledger } from './Ledger.tsx';
import { Lookup } from './Lookup.tsx';
import { heldHour, judged, PostTable, words } from './Posted.tsx';
import { Raw, Slab, type Face } from './Slab.tsx';
import { capital, cut as cutTo, getRecord, getRecords, handover, launchUrl, listUrl, membersOf, number, readRequest, say, short, trim, useIndex, type Index, type OnList, type Request, type WalletRecord } from './data.ts';
import { certOf, savePicture, seedOf, shareText, store } from './share.ts';
import { provider } from './wallet.ts';
import { checker, maker } from './zk.ts';

export default function Cards() {
  const state = useIndex();
  const index = state && state !== 'failed' ? state : null;
  const [record, setRecord] = useState<WalletRecord | 'loading' | 'failed' | null>(null);
  const [chosen, setChosen] = useState<OnList>();
  const [request] = useState(() => readRequest(location.hash, location.search));

  function open(address: string) {
    setRecord('loading');
    getRecord(address).then(
      (r) => (setRecord(r), setChosen(r.on.find((o) => request && o.claim === request.claim && o.token === request.token) ?? r.on[0])),
      () => setRecord('failed'),
    );
  }
  useEffect(() => void getRecords().catch(() => {}), []); // before an address is typed, so that its time says nothing either
  const choose = (o: OnList) => {
    setChosen(o);
    if (innerWidth < 900) document.getElementById('seal')?.scrollIntoView({ behavior: 'smooth' }); // on a phone it is below
  };
  // Another page may have handed an address over; /cards?practice opens the practice wallet.
  useEffect(() => {
    const on = () => {
      const address = handover.address ?? (new URLSearchParams(location.search).has('practice') ? PRACTICE.address : undefined);
      handover.address = undefined;
      if (address) open(address);
    };
    on();
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);

  if (!record || record === 'failed' || record === 'loading' || !index)
    return (
      <section className="section section--app mint">
        <div className="wrap start">
          <div className="start-text">
            {request && index ? (
              <Wanted request={request} index={index} />
            ) : (
              <div className="wanted">
                <h1>Look up your December.</h1>
                <p className="lead">Every wallet that bought on Four.meme has a record. See which of the six cards yours has earned.</p>
              </div>
            )}
            <div className="start-form">
              <Lookup id="cards-wallet" />
              {provider() ? (
                <button type="button" className="btn btn--plain" onClick={async () => open(((await provider()!.request({ method: 'eth_requestAccounts' })) as string[])[0])}>
                  Use my connected wallet
                </button>
              ) : null}
              <p role="status" className={record === 'failed' || state === 'failed' ? 'bad' : undefined}>
                {record === 'loading' ? 'Reading the record.' : record === 'failed' || state === 'failed' ? 'The record could not be loaded. Check your connection and try again.' : ''}
              </p>
            </div>
          </div>
          {index ? <div className="start-show">{request && index ? <Asked request={request} index={index} /> : <Board index={index} />}</div> : null}
        </div>
      </section>
    );

  const general = record.on.filter((o) => o.token === ALL);
  const single = record.on.filter((o) => o.token !== ALL);
  const lists = record.practice ? index.practice : index.all;
  const entryOf = (o: OnList) => (o.token === ALL ? lists[o.claim] : index.tokens.find((t) => t.token === o.token)?.lists[o.claim]);
  const entry = chosen && entryOf(chosen);
  const asked = request && record.on.some((o) => o.claim === request.claim && o.token === request.token);
  const known = record.trades.filter(judged);
  const graduated = record.trades.filter((t) => t.graduated);
  return (
    <section className="section section--app">
      <div className="wrap desk">
        <div className="desk-main">
          <div className="desk-head">
            <p>
              <b className="tag">{record.practice ? 'Practice wallet, a made-up trader' : short(record.address)}</b>{' '}
              <button type="button" className="link" onClick={() => setRecord(null)}>
                Look up another
              </button>
            </p>
            <h1>{general.length ? `${general.length} of ${Object.keys(CLAIMS).length} cards earned.` : 'No cards this month.'}</h1>
            {record.left ? (
              <p>
                {record.left === 'copy'
                  ? 'This wallet bought the same launches as one that started earlier, or much the same. That is most likely one person or one bot, so the lists count only the first of them.'
                  : 'This wallet had sent fewer than 10 transactions before its first buy of the month. Bots that make a launch look popular use hundreds of such wallets, so we leave them off every list.'}
              </p>
            ) : !record.trades.length ? (
              <p>We found no buy from this wallet in {index.season.name}. We count buys on the Four.meme curve of at least 0.1% of the supply, on launches somebody else made.</p>
            ) : (
              <dl className="figures">
                <div>
                  <dt>Launches bought</dt>
                  <dd>{record.trades.length}</dd>
                </div>
                <div>
                  <dt>Held for an hour</dt>
                  <dd>
                    {known.filter(heldHour).length} of {known.length}
                  </dd>
                </div>
                <div>
                  <dt>Graduated</dt>
                  <dd>{graduated.length}</dd>
                </div>
                <div>
                  <dt>Best result</dt>
                  <dd>{Math.max(...record.trades.map((t) => t.times)).toFixed(1)}x</dd>
                </div>
              </dl>
            )}
            {request ? (
              <p className="note">
                <b>{capital(request.group)}</b> asks for {named(request, index)}. {asked ? 'This wallet can make it, and it is picked for you.' : 'This wallet is not on that list. Try the wallet that did it.'}
              </p>
            ) : null}
          </div>

          <ul className="binder">
            {(Object.keys(CLAIMS) as Claim[]).map((claim) => {
              const on = general.find((o) => o.claim === claim);
              const size = lists[claim]?.[1] ?? index.all[claim]?.[1];
              return (
                <li key={claim}>
                  {on && size ? (
                    <button type="button" className="pocket" aria-pressed={chosen === on} onClick={() => choose(on)}>
                      <Raw face={{ claim, size, season: index.season.name, seed: 7 }} />
                      <b>{CLAIMS[claim].name}</b>
                    </button>
                  ) : (
                    <div className="pocket pocket--empty">
                      <span className="hole">
                        <span>{whyNot(claim, record)}</span>
                      </span>
                      <b>{CLAIMS[claim].name}</b>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {single.length ? (
            <div className="single">
              <h2 className="h3">From single launches</h2>
              <div className="actions">
                {single.map((o, i) => (
                  <button key={i} type="button" className="chip" aria-pressed={chosen === o} onClick={() => choose(o)}>
                    {say(o.claim).name}, {trim(o.symbol!)} <span>1 of {number(entryOf(o)?.[1] ?? 0)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {record.on.length > 1 ? <Together key={record.address} record={record} /> : null}
        </div>

        <div className="desk-side" id="seal">
          {chosen && entry ? <Seal key={entry[0] + record.address} index={index} record={record} on={chosen} root={entry[0]} size={entry[1]} group={request?.group} /> : <p className="small">Cards you can seal show up here.</p>}
        </div>

        {record.trades.length ? (
          <div className="desk-more">
            {record.said.length ? (
              <div className="single">
                <h2 className="h3">What the same facts give away in a post</h2>
                <p>
                  Leaving the address out is not enough: the trades are public, so anyone can look up which wallets the words fit.{' '}
                  {record.practice ? `The practice launches are made up, so the numbers are those of the middle wallet in ${index.season.name}.` : 'This is the most careful way to say each thing.'} <Go to="/post">Check your own words</Go>
                </p>
                <PostTable rows={record.said.map(({ claim, fits, about }) => ({ claim, says: words(claim, about, record.trades), fits: fits ?? index.posts.cards[claim]!.middle, size: lists[claim]![1] }))} />
              </div>
            ) : null}
            <div className="single">
              <h2 className="h3">What anyone can read about this wallet</h2>
              <Trades record={record} />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** The card a request is about, in words. */
const named = (r: Request, index: Index) => `${CLAIMS[r.claim].name}, ${r.token === ALL ? 'any launch' : trim(index.tokens.find((t) => t.token === r.token)?.symbol ?? short(r.token))}`;

/** First thing a member sees after opening a group's link. */
function Wanted({ request, index }: { request: Request; index: Index }) {
  const symbol = index.tokens.find((t) => t.token === request.token)?.symbol;
  return (
    <div className="wanted">
      <h1>{capital(trim(request.group, 26))} asks for a card.</h1>
      <p className="lead">
        {named(request, index)}: for wallets that {say(request.claim, symbol).line}. Look up the wallet that did. They get the card, and the wallet stays with you.
      </p>
      {request.token === ALL ? null : (
        <p>
          They mean the launch at <a href={launchUrl(request.token)} className="address">{request.token}</a>.
        </p>
      )}
    </div>
  );
}

/** The card a group asks for, with a place for the member's name. */
function Asked({ request, index }: { request: Request; index: Index }) {
  const launch = index.tokens.find((t) => t.token === request.token);
  const entry = (launch?.lists ?? index.all)[request.claim];
  return (
    <div className="stand">
      {entry ? <Slab face={{ claim: request.claim, symbol: launch?.symbol, season: index.season.name, size: entry[1], seed: 41, note: `your name for ${request.group}` }} /> : null}
    </div>
  );
}

/** The binder as it is before a wallet is looked up: one card over each pocket. */
function Board({ index }: { index: Index }) {
  return (
    <div className="board-scene" aria-hidden="true">
      <div className="board">
        {(Object.keys(CLAIMS) as Claim[]).map((claim, i) =>
          index.all[claim] ? (
            <div key={claim} className="board-pocket">
              <Raw face={{ claim, size: index.all[claim][1], season: index.season.name, seed: i * 17 + 3 }} />
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

/** Before showing several cards under one name: how many wallets are on every one of their lists. */
function Together({ record }: { record: WalletRecord }) {
  const [picked, setPicked] = useState(() => record.on.slice(0, 2));
  const [left, setLeft] = useState<number>();
  const toggle = (o: OnList) => setPicked((now) => (now.includes(o) ? now.filter((x) => x !== o) : [...now, o]));
  useEffect(() => {
    setLeft(undefined);
    if (!picked.length) return;
    let live = true;
    Promise.all(picked.map((o) => membersOf(o, record.practice))).then((lists) => live && setLeft(lists.map((l) => new Set(l)).reduce((a, b) => a.intersection(b)).size));
    return () => void (live = false);
  }, [picked]);
  const few = typeof left === 'number' && left < FLOOR;
  return (
    <div className="single together">
      <h2 className="h3">Showing more than one?</h2>
      <p>People can tie cards together when they carry the same name. Then you hide only among the wallets that are on every list. Pick the cards you want to show.</p>
      <div className="actions">
        {record.on.map((o, i) => (
          <button key={i} type="button" className="chip" aria-pressed={picked.includes(o)} onClick={() => toggle(o)}>
            {say(o.claim).name}
            {o.symbol ? `, ${trim(o.symbol)}` : ''}
          </button>
        ))}
      </div>
      <p role="status">
        {!picked.length ? (
          'No card picked.'
        ) : left === undefined ? (
          'Counting.'
        ) : (
          <>
            <b className="display">{number(left)}</b> {left === 1 ? 'wallet fits' : 'wallets fit'} {picked.length === 1 ? 'this card' : picked.length === 2 ? 'both cards' : `all ${picked.length} cards`}.{' '}
            {few ? <span className="bad">Too few to hide in. Show fewer cards, or put another name on one of them.</span> : null}
          </>
        )}
      </p>
    </div>
  );
}

function Trades({ record }: { record: WalletRecord }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <Ledger record={record} max={all ? Infinity : 8} />
      {!all && record.trades.length > 8 ? (
        <button type="button" className="link" onClick={() => setAll(true)}>
          Show all {record.trades.length}
        </button>
      ) : null}
    </>
  );
}

/** Why a card is missing, in the wallet's own numbers. */
function whyNot(claim: Claim, { trades, left }: WalletRecord): string {
  if (left) return left === 'copy' ? 'Left off: buys like an earlier wallet' : 'Left off: a new wallet';
  if (!trades.length) return 'No buys';
  const known = trades.filter(judged);
  const graduated = trades.filter((t) => t.graduated);
  switch (claim) {
    case 'steady':
      return `Held ${known.filter(heldHour).length} of ${known.length} for an hour`;
    case 'diamond':
      return 'Held none for a full day';
    case 'graduate':
      return graduated.length ? 'Sold before it graduated' : 'Bought none that graduated';
    case 'early':
      return graduated.length ? `Came in at #${Math.min(...graduated.map((t) => t.rank)) + 1}` : 'Bought none that graduated';
    case 'wins':
      return `${trades.filter((t) => t.times > 1).length} of ${WINS} wins`;
    case 'x2':
      return `Best was ${Math.max(...trades.map((t) => t.times)).toFixed(1)}x`;
  }
}

type Run = { step: 'idle' | 'sign' | 'prove' } | { step: 'done'; card: Card; seconds: number } | { step: 'failed'; why: string };

// Lists and names of cards sealed in this browser, so that a second card can be checked against the first. No wallet is
// stored, only what is on the cards anyway.
const MADE = 'receipts.made';
const made = (): { root: string; note: string; name?: string; claim?: Claim; token?: string }[] => JSON.parse(localStorage.getItem(MADE) ?? '[]');

/** Which list has this root. Cards sealed before 28 December were remembered by it alone. */
function nameOf(index: Index, root: string): Pick<OnList, 'claim' | 'token'> | undefined {
  for (const { token, lists } of [{ token: ALL, lists: index.all }, ...index.tokens]) for (const [claim, entry] of Object.entries(lists)) if (entry[0] === root) return { claim: claim as Claim, token };
}

/** Seal one card: sign, prove in this tab, then share. */
function Seal({ index, record, on, root, size, group }: { index: Index; record: WalletRecord; on: OnList; root: string; size: number; group?: string }) {
  const [name, setName] = useState('');
  const suffix = group ? ` for ${group}` : '';
  const note = name && name + suffix;
  const [list, setList] = useState<string[] | null | 'failed'>(null);
  const [overlap, setOverlap] = useState<number>();
  const [run, setRun] = useState<Run>({ step: 'idle' });
  const [cut, setCut] = useState(1);
  const [nonce] = useState(() => toHex(crypto.getRandomValues(new Uint8Array(16))));
  const box = useRef<HTMLDivElement>(null);
  const { name: title, line } = say(on.claim, on.symbol);
  const rule = { token: on.token, claim: on.claim, from: index.season.from };

  useEffect(() => {
    let live = true;
    membersOf(on, record.practice).then((l) => live && setList(l.length === size ? l : 'failed'), () => live && setList('failed'));
    return () => void (live = false);
  }, [root]);

  // Cards that a reader can tie together by their name narrow the crowd to the wallets on every one of the lists. A list
  // is worked out here, never loaded, or the host would learn which card was made before. One we cannot name counts as empty.
  useEffect(() => {
    setOverlap(undefined);
    // The bare name: "@kai for the CAT chat" and "@kai for the FROG chat" are both @kai.
    const earlier = record.practice ? [] : made().filter((m) => (m.name ?? m.note) === name && m.root !== root);
    if (!earlier.length || !list || list === 'failed') return;
    let live = true;
    Promise.all(earlier.map((m) => { const it = m.claim ? { claim: m.claim, token: m.token! } : nameOf(index, m.root); return it ? membersOf(it) : []; })).then((others) => live && setOverlap(others.map((l) => new Set(l)).reduce((a, b) => a.intersection(b), new Set(list)).size));
    return () => void (live = false);
  }, [list, name]);

  // The stone is cut while the proof is made. Nobody knows how long that takes on this device, so it slows down.
  useEffect(() => {
    if (run.step !== 'prove') return setCut(1);
    const from = performance.now();
    setCut(0);
    const timer = setInterval(() => setCut(0.96 * (1 - Math.exp(-(performance.now() - from) / 2500))), 300);
    return () => clearInterval(timer);
  }, [run.step]);

  const face: Face = { claim: on.claim, symbol: on.symbol, season: index.season.name, size, note: note || undefined, practice: record.practice, seed: seedOf(nonce) };
  const tooFew = overlap !== undefined && overlap < FLOOR;
  const busy = run.step === 'sign' || run.step === 'prove';

  async function seal() {
    if (!list || list === 'failed') return;
    try {
      // The published root. If the wallets on this list gave another one, `prove` would not find the signer among them.
      const text = message(root as Hex, cardId(note, nonce));
      let signature: Hex;
      if (record.practice) signature = await PRACTICE.signMessage({ message: text });
      else {
        const wallet = provider();
        if (!wallet) throw new Error('There is no wallet in this browser. Open this page where your wallet is, or try the practice wallet.');
        setRun({ step: 'sign' });
        const [account] = (await wallet.request({ method: 'eth_requestAccounts' })) as string[];
        if (account.toLowerCase() !== record.address) throw new Error(`Your wallet app is on ${short(account)}, but this record belongs to ${short(record.address)}. Switch accounts and try again.`);
        signature = (await wallet.request({ method: 'personal_sign', params: [toHex(text), account] })) as Hex;
      }
      setRun({ step: 'prove' });
      box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const started = performance.now();
      const prove = await maker();
      const card = await prove(list, rule, note, nonce, signature);
      if (!(await (await checker()).verify(card))) throw new Error('The proof was made but did not check out. Try again.');
      if (!record.practice) localStorage.setItem(MADE, JSON.stringify([...made(), { root, note, name, claim: on.claim, token: on.token }]));
      setRun({ step: 'done', card, seconds: Math.round((performance.now() - started) / 1000) });
    } catch (e) {
      const code = (e as { code?: number }).code;
      setRun({ step: 'failed', why: code === 4001 ? 'You declined in your wallet. Nothing was made.' : e instanceof Error ? e.message : 'Something went wrong while making the card.' });
    }
  }

  if (run.step === 'done') return <Sealed face={face} card={run.card} seconds={run.seconds} again={() => setRun({ step: 'idle' })} />;
  return (
    <div className="seal" ref={box}>
      <div className="seal-stand stand">
        <Slab face={face} state={busy ? 'open' : 'shut'} cut={busy ? cut : 1} />
      </div>
      <div className="seal-text">
        <h2 className="h3">{title}</h2>
        <p>
          {capital(line)}. You would be one of <a href={listUrl(root)}>{number(size)} wallets</a>.{' '}
          {on.token === ALL ? null : <a href={launchUrl(on.token)}>Launch {short(on.token)}</a>}
        </p>
      </div>
      <div className="field">
        <label htmlFor="note">{group ? `Your name in ${group}` : 'Name on the label, if you want one'}</label>
        <input id="note" className="input" placeholder="@yourhandle" autoComplete="off" disabled={busy} value={name} onChange={(e) => setName(cutTo(e.target.value, NOTE_MAX - new TextEncoder().encode(suffix).length))} />
        {overlap !== undefined ? (
          <p className={tooFew ? 'bad' : 'small'}>
            You already sealed another card {note ? 'with this name' : 'without a name'}. Someone who ties the two together knows you are on both lists: {number(overlap)} {overlap === 1 ? 'wallet' : 'wallets'}.{tooFew ? ' That is too few to hide in. Use another name or another card.' : ''}{' '}
            <button type="button" className="link" onClick={() => (localStorage.removeItem(MADE), setOverlap(undefined))}>
              Forget my earlier cards
            </button>
          </p>
        ) : null}
      </div>
      <button type="button" className="btn" disabled={!list || list === 'failed' || busy || tooFew || (!!group && !name)} aria-busy={busy} onClick={seal}>
        {record.practice ? 'Seal the practice card' : 'Sign and seal'}
      </button>
      <p className={run.step === 'failed' || list === 'failed' ? 'bad' : 'small'} role="status">
        {run.step === 'failed'
          ? run.why
          : list === 'failed'
            ? 'The list could not be loaded, or its wallets do not match its name. Reload to try again.'
            : run.step === 'sign'
              ? 'Waiting for your wallet. Read the text it shows you: it names this list and nothing else.'
              : run.step === 'prove'
                ? <>Making the proof in this tab. It takes a few seconds, longer on a phone.<Slow /></>
                : 'Signing is free. It sends no transaction, and the signature stays in this tab.'}
      </p>
    </div>
  );
}

/** The sealed card and the ways to show it. */
function Sealed({ face, card, seconds, again }: { face: Face; card: Card; seconds: number; again: () => void }) {
  const packed = useMemo(() => pack(card), [card]);
  const cert = certOf(packed);
  const short = `${location.origin}/c/${cert}`;
  const [said, setSaid] = useState<ReactNode>('');
  const sealed: Face = { ...face, cert, link: short };

  // The short link only works once the card is stored, so every way of sharing stores it first.
  const long = `${location.origin}/check#${packed}`;
  const share = (then: (link: string, ok: boolean) => unknown) => async () => {
    setSaid('Storing the card.');
    const ok = await store(packed);
    await then(ok ? short : long, ok);
  };
  // Safari and the browsers inside other apps can refuse to copy. Then the link is there to copy by hand.
  const copy = async (link: string, done: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid(done);
    } catch {
      setSaid(
        <>
          This browser did not let us copy the link. Take it from here: <input className="input" aria-label="Link to the card" readOnly value={link} onFocus={(e) => e.target.select()} />
        </>,
      );
    }
  };
  const post = (link: string) => {
    const url = `https://x.com/intent/post?text=${encodeURIComponent(shareText(face))}&url=${encodeURIComponent(link)}`;
    window.open(url, '_blank', 'noopener');
    setSaid(
      <>
        If X did not open, <a href={url}>open the post here</a>.
      </>,
    );
  };
  const save = async (_: string, ok: boolean) => {
    const saved = await savePicture(sealed).then(() => true, () => false);
    setSaid(!saved ? 'This browser could not make the picture. The link still works.' : ok ? 'Picture saved.' : 'Picture saved, but the card could not be stored, so its number leads nowhere. Send the long link with it.');
  };
  return (
    <div className="seal">
      <div className="seal-stand stand">
        <Slab face={sealed} state="closing" />
      </div>
      <p>{face.practice ? 'Sealed. This is a practice card, and the check page says so too.' : `Sealed in ${seconds} seconds. Your wallet is not in it.`}</p>
      <div className="actions">
        <button type="button" className="btn" onClick={share((link, ok) => copy(link, ok ? 'Link copied.' : 'The short link could not be made, so we copied the long one. It carries the whole proof.'))}>
          Copy the link
        </button>
        <button type="button" className="btn btn--plain" onClick={share(post)}>
          Post on X
        </button>
        <button type="button" className="btn btn--plain" onClick={share(save)}>
          Save the picture
        </button>
      </div>
      <p className="small" role="status">
        {said || 'These three store the sealed card on this site, so that the link can be short. The card has no wallet in it.'}
      </p>
      <p className="small">
        To store nothing here,{' '}
        <button type="button" className="link" onClick={() => copy(long, 'Long link copied. It carries the whole proof.')}>
          copy the long link
        </button>
        . You can also <a href={`/check#${packed}`}>check it yourself</a>, and that page loads the list of this card, or{' '}
        <button type="button" className="link" onClick={again}>
          seal another
        </button>
        .
      </p>
    </div>
  );
}

