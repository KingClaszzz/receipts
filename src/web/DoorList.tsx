import { useState } from 'react';
import { nameFor, nameKey, refusal, type Request } from '../core/answer.ts';
import { CLAIMS } from '../core/claims.ts';
import { SAMPLE } from '../core/practice.ts';
import { number, say, trim } from './data.ts';
import { checkCard, type Checked } from './share.ts';

type Row = { name: string; shows: string; wallets?: number; no?: string };

/** Whether one card answers the group's request. `names` are the people who are in already. */
function judge(it: Checked | 'missing' | 'unreadable', asked: Request, names: Set<string>, sample: boolean): Row {
  if (it === 'missing') return { name: 'Unknown', shows: '', no: 'No card is stored under this link' };
  if (it === 'unreadable') return { name: 'Unknown', shows: '', no: 'This is not a card' };
  const { card, valid, list } = it;
  const name = trim(nameFor(card.note, asked.group) ?? (card.note || 'No name'), 40);
  const no = refusal(card, valid, list, asked, names, sample) ?? undefined;
  return valid && list ? { name, shows: `${CLAIMS[list.claim].name}${list.symbol ? `, ${trim(list.symbol)}` : ''}`, wallets: list.wallets.length, no } : { name, shows: '', no };
}

/** Checks everything members sent back in one go. All of it happens in this tab. */
export function DoorList({ asked, symbol }: { asked: Request; symbol?: string }) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [left, setLeft] = useState(0);
  const [by, setBy] = useState<Request>();
  const [copied, setCopied] = useState(false);

  async function check(cards: string[], request: Request, sample = false) {
    setRows([]);
    setCopied(false);
    setBy(request);
    const names = new Set<string>();
    for (const [i, card] of cards.entries()) {
      setLeft(cards.length - i);
      const it = await checkCard(card);
      const row = judge(it, request, names, sample);
      if (!row.no && typeof it === 'object') names.add(nameKey(nameFor(it.card.note, request.group)!));
      setRows((all) => [...all, row]);
    }
    setLeft(0);
  }
  const samples = async () => check((await (await fetch('/samples.txt')).text()).trim().split('\n'), { ...SAMPLE, token: '*' }, true);
  const cards = text.split(/[\s,]+/).filter(Boolean);
  const inside = rows.filter((r) => !r.no);
  const busy = left > 0;

  return (
    <section className="section" id="door">
      <div className="wrap">
        <div className="head">
          <h2>Check everyone at once.</h2>
          <p className="lead">Paste the links your members sent. Your browser checks every proof and tells you who answers the request, and why somebody does not.</p>
        </div>
        <div className="doorlist">
          <div className="ask-form">
            <div className="field">
              <label htmlFor="cards">Card links, one on each line</label>
              <textarea id="cards" className="input" rows={6} spellCheck={false} autoComplete="off" autoCapitalize="none" placeholder={`${location.origin}/c/7f3a91c20b44`} value={text} onChange={(e) => setText(e.target.value)} />
              <p className="small">{asked.group ? `They are checked against the request above: ${say(asked.claim).name}${symbol ? `, ${trim(symbol)}` : ''}, for ${asked.group}.` : 'Name your group above first, so that a card made for another group is noticed.'}</p>
            </div>
            <div className="actions">
              <button type="button" className="btn" disabled={busy || !cards.length || !asked.group} onClick={() => check(cards, asked)}>
                Check {cards.length > 1 ? `${number(cards.length)} cards` : 'the cards'}
              </button>
              <button type="button" className="btn btn--plain" disabled={busy} onClick={samples}>
                Try it with six sample cards
              </button>
            </div>
          </div>
          <div className="sheet slip" role="status">
            {by ? (
              <>
                <h3>
                  {busy ? `Checking, ${left} to go.` : `${inside.length} of ${rows.length} can come in.`}
                </h3>
                <p className="small">
                  Asked for {CLAIMS[by.claim].name}
                  {by === asked && symbol ? `, ${trim(symbol)}` : ''}, for {by.group}.{by.group === SAMPLE.group ? ' These are practice cards with real proofs.' : ''}
                </p>
                <ul className="tries">
                  {rows.map((r, i) => (
                    <li key={i}>
                      <span>
                        <b>{r.name}</b> {r.shows ? <span className="small">{r.shows}</span> : null}
                      </span>
                      <span>
                        <b className={r.no ? 'stamp' : 'stamp stamp--in'}>{r.no ? 'No' : 'Yes'}</b> {r.no ?? `One of ${number(r.wallets!)} wallets`}
                      </span>
                    </li>
                  ))}
                </ul>
                {!busy && inside.length ? (
                  <button type="button" className="link" onClick={() => navigator.clipboard.writeText(inside.map((r) => r.name).join('\n')).then(() => setCopied(true))}>
                    {copied ? 'Names copied' : 'Copy the names that can come in'}
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <h3>Nobody at the door yet.</h3>
                <p>The sample has two good cards and four that should stay outside: a changed name, a card for another group, the wrong card, and a name that is in already.</p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
