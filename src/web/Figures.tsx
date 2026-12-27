// Figures that the landing page and the whitepaper share.
import { number, percent } from './data.ts';

/** Everything that could give a holder away, and who gets to see it. */
const SEES = [
  ['Which wallet is yours', 'No', 'No, only which of 256 files you opened', 'No'],
  ['What the card says', 'Yes, that is what it is for', 'Yes, if you use the short link', 'No, a card is not a transaction'],
  ['Your internet address', 'No', 'Yes, like any site you open', 'No, but the node your wallet app uses does'],
  ['That you took a launch pass', 'Yes', 'Yes', 'Yes, taking one is a public transaction'],
  ['Which pass bought a launch', 'No', 'No', 'No, only that one of them did'],
] as const;
const WHO = ['People you show it to', 'This site', 'Anyone reading the chain'] as const;

/** For everything that could give a holder away: who sees it. */
export const Sees = () => (
  <table className="sees">
    <caption>Who can still see what</caption>
    <thead>
      <tr>
        <td />
        {WHO.map((who) => (
          <th key={who} scope="col">
            {who}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {SEES.map(([what, ...answers]) => (
        <tr key={what}>
          <th scope="row">{what}</th>
          {answers.map((a, i) => {
            const [yes, ...rest] = a.split(', ');
            return (
              <td key={i} data-who={WHO[i]}>
                <span>
                  <b className={yes === 'Yes' ? 'seen' : undefined}>{yes}</b>
                  {rest.length ? `, ${rest.join(', ')}` : ''}
                </span>
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  </table>
);

export const Bars = ({ gone, says, rows }: { gone?: boolean; says: string; rows: readonly (readonly [label: string, part: number, whole: number])[] }) => (
  <figure className={gone ? 'bars bars--gone' : 'bars'}>
    {rows.map(([label, part, whole]) => {
      const share = percent(part, whole);
      return (
        <div key={label} className="bar" title={`${number(part)} of ${number(whole)} buys`}>
          <span>{label}</span>
          <div className="bar-track">
            <i style={{ inlineSize: `${share}%` }} />
          </div>
          <b className="display">{share < 10 ? share.toFixed(1) : Math.round(share)}%</b>
          <span className="small">{says}</span>
        </div>
      );
    })}
  </figure>
);
