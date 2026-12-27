import { trim, type Trade, type WalletRecord } from './data.ts';
import { HOLDS } from '../core/record.ts';

/** How long a buy was held, in words. */
export function held(t: Trade): string {
  const [ten, hour, day] = t.kept;
  if (ten === null) return 'Too early to tell';
  if (ten < HOLDS) return 'Under ten minutes';
  if (hour === null) return 'Too early to tell';
  if (hour < HOLDS) return 'Under an hour';
  if (day === null) return 'Over an hour';
  return day < HOLDS ? 'Under a day' : 'Over a day';
}

/** What the chain says about a wallet: every launch it bought this season. */
export function Ledger({ record, max = Infinity }: { record: WalletRecord; max?: number }) {
  const rows = record.trades.slice(0, max);
  return (
    <div className="ledger">
      <table>
        <thead>
          <tr>
            <th scope="col">Launch</th>
            <th scope="col">Buyer</th>
            <th scope="col">Held</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={i}>
              <th scope="row">
                {trim(t.name || t.symbol, 22)}
                {t.graduated ? <small>Graduated</small> : null}
              </th>
              <td>#{t.rank + 1}</td>
              <td>{held(t)}</td>
              <td>{t.times ? `${t.times.toFixed(1)}x` : 'Not known'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {record.trades.length > rows.length ? <p className="small">And {record.trades.length - rows.length} more.</p> : null}
    </div>
  );
}
