import { HOLDS } from '../core/record.ts';
import { CLAIMS, type Claim } from '../core/claims.ts';
import { asPosted } from '../core/posts.ts';
import { getPractice, number, trim, type Index, type Trade } from './data.ts';

/** Old enough to tell whether it was held for an hour. */
export const judged = (t: Trade) => t.kept[0] !== null && (t.kept[0] < HOLDS || t.kept[1] !== null);
export const heldHour = (t: Trade) => (t.kept[1] ?? 0) >= HOLDS;

/** How a trader says in a post what a card says. `about` are the launches it names, `all` is everything it bought. */
export function words(claim: Claim, about: Trade[], all: Trade[]): string {
  const [it] = about, name = it && trim(it.symbol);
  const known = all.filter(judged);
  switch (claim) {
    case 'steady':
      return `Held ${known.filter(heldHour).length} of ${known.length} for an hour`;
    case 'diamond':
      return `Held ${name} for a day`;
    case 'graduate':
      return `Held ${name} until it graduated`;
    case 'early':
      return `Buyer #${it.rank + 1} of ${name}`;
    case 'wins':
      return `Up on ${about.map((t) => trim(t.symbol, 10)).join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
    case 'x2':
      return `${asPosted(it.times)}x on ${name}`;
  }
}

export type PostRow = { claim: Claim; says: string; fits: number; size: number };
const wallets = (n: number) => (n === 1 ? '1 wallet' : `${number(n)} wallets`);

/** Two ways to say the same thing, and how many wallets each of them could be. */
export function PostTable({ rows }: { rows: PostRow[] }) {
  return (
    <table className="plain posts">
      <thead>
        <tr>
          <th scope="col">In a post</th>
          <th scope="col">Could be</th>
          <th scope="col">On a card</th>
          <th scope="col">Could be</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ claim, says, fits, size }) => (
          <tr key={claim}>
            <th scope="row">“{says}”</th>
            <td>
              <b className={fits < 10 ? 'few' : undefined}>{wallets(fits)}</b>
            </td>
            <td className="name">{CLAIMS[claim].name}</td>
            <td>
              <b>{wallets(size)}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The table for the whole month: for each card, the wallet in the middle. The words are examples. */
export function monthRows(index: Index): PostRow[] {
  const all = getPractice().trades;
  return (Object.keys(CLAIMS) as Claim[]).flatMap((claim) => {
    const said = index.posts.cards[claim], entry = index.all[claim];
    return said && entry ? [{ claim, says: words(claim, claim === 'wins' ? all.slice(0, 3) : all.slice(0, 1), all), fits: said.middle, size: entry[1] }] : [];
  });
}
