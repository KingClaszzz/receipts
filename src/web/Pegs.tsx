// A board of blocks, one for each wallet that still fits. The blocks sink as a post gives more away.
const SIDE = 12, DX = 14, DY = 7.2, W = 9.4, H = 4.9, TALL = 25;
const MAX = SIDE * SIDE;
/** The order in which places are filled: the middle first, the rest scattered but always the same. */
const PLACES = Array.from({ length: MAX }, (_, k) => ({ i: k % SIDE, j: Math.floor(k / SIDE), at: (k * 89 + 41) % MAX }));
const middle = PLACES.find((p) => p.i === 6 && p.j === 6)!, first = PLACES.find((p) => p.at === 0)!;
[middle.at, first.at] = [0, middle.at];
const at = (i: number, j: number): [number, number] => [200 + (i - j) * DX, 46 + (i + j) * DY];
const points = (ps: [number, number][]) => ps.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ');
const EDGE = SIDE - 0.5;

/** `show` is how many wallets fit, or null for all of them. */
export function Pegs({ show }: { show: number | null }) {
  const up = show ?? MAX, few = show !== null && show < 10;
  const [top, right, bottom, left] = [at(-1, -1), at(EDGE + 0.5, -1), at(EDGE + 0.5, EDGE + 0.5), at(-1, EDGE + 0.5)];
  const low = ([x, y]: [number, number]): [number, number] => [x, y + 13];
  return (
    <svg viewBox="0 0 400 262" className={few ? 'pegs pegs--few' : 'pegs'} aria-hidden="true">
      <polygon className="pegs-side" points={points([left, bottom, right, low(right), low(bottom), low(left)])} />
      <polygon className="pegs-board" points={points([top, right, bottom, left])} />
      {PLACES.map(({ i, j }) => {
        const [x, y] = at(i, j);
        return <polygon key={`${i} ${j}`} className="pegs-hole" points={points([[x, y - H], [x + W, y], [x, y + H], [x - W, y]])} />;
      })}
      {PLACES.map(({ i, j, at: order }) => {
        const [x, y] = at(i, j), t = y - TALL;
        return (
          <g key={`${i} ${j}`} className="peg" data-up={order < up || undefined} style={{ transitionDelay: `${(i + j) * 6}ms` }}>
            <polygon className="peg-l" points={points([[x - W, t], [x, t + H], [x, y + H], [x - W, y]])} />
            <polygon className="peg-r" points={points([[x + W, t], [x, t + H], [x, y + H], [x + W, y]])} />
            <polygon className="peg-t" points={points([[x, t - H], [x + W, t], [x, t + H], [x - W, t]])} />
          </g>
        );
      })}
    </svg>
  );
}
Pegs.MAX = MAX;
