import saved from '../../docs/rounds.json';
import { number } from './data.ts';
import { net } from './testnet.ts';

type Round = { token: string; data: string; buys: string[]; refused: Record<string, string[]>; after?: string };
export const rounds = saved as unknown as Round[];
const all = (why: string) => rounds.flatMap((r) => r.refused[why] ?? []);

/** What was sent to the lane in our own launches, in the order a launch meets it. */
const SENT = [
  ['A new wallet with a private pass', rounds.flatMap((r) => r.buys), true],
  ['A bot with no pass', all('LaneNeedsPass'), false],
  ['The bot with a copied proof, or one for another launch', all('BadProof'), false],
  ['The bot asks for more than a pass may buy', all('TooMuch'), false],
  ['The bot with a pass that has bought already', all('PassAlreadyUsed'), false],
  ['The bot after the lane, like anyone else', rounds.flatMap((r) => r.after ?? []), true],
] as const;
export const bought = SENT[0][1].length;
export const refused = SENT.reduce((n, [, sent, ok]) => (ok ? n : n + sent.length), 0);

export const Rounds = () => (
  <table className="plain ways">
    <thead>
      <tr>
        <th scope="col">What was sent</th>
        <th scope="col">What the lane did</th>
      </tr>
    </thead>
    <tbody>
      {SENT.map(([who, sent, ok]) => (
        <tr key={who}>
          <th scope="row">
            {who} <a href={`${net.explorer}/tx/${sent[0]}`}>See one</a>
          </th>
          <td>
            {number(sent.length)} <b className={ok ? 'stamp stamp--in' : 'stamp'}>{ok ? 'Let in' : 'Refused'}</b>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);
