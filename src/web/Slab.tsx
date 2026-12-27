import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { encode } from 'uqr';
import type { Claim } from '../core/claims.ts';
import { number, say, trim } from './data.ts';
import { CUT, onLight, project, REST, shade } from './gem.ts';

export type Face = {
  claim: Claim;
  /** The launch the card is about, if it is about one. */
  symbol?: string;
  season: string;
  size: number;
  note?: string;
  /** Short id of the sealed card, and the link its code opens. */
  cert?: string;
  link?: string;
  practice?: boolean;
  /** Moves the foil. From the card's own random number, so it says nothing about the wallet. */
  seed?: number;
};

/** The stone. `cut` is how many facets are done, for the wait while a proof is made. */
export function Stone({ claim, seed = 0, x = 0, y = 0, r = 1, cut = 1 }: { claim: Claim; seed?: number; x?: number; y?: number; r?: number; cut?: number }) {
  const group = useRef<SVGGElement>(null);
  const facets = CUT[claim];
  useEffect(() => {
    const polygons = group.current!.children;
    let off: (() => void) | undefined;
    // Only stones that are on the screen follow the light.
    const seen = new IntersectionObserver(([e]) => {
      off?.();
      off = e.isIntersecting
        ? onLight((light) =>
            facets.forEach((f, i) => {
              polygons[i].setAttribute('fill', shade(f, light, seed));
              polygons[i].setAttribute('points', project(f, light, x, y, r));
            }),
          )
        : undefined;
    });
    seen.observe(group.current!.ownerSVGElement!);
    return () => (seen.disconnect(), off?.());
  }, [facets, seed, x, y, r]);
  return (
    // Another stone is another group: the light may still be moving the facets of the old one.
    <g key={claim} ref={group} stroke="#06281d" strokeWidth={0.7} strokeLinejoin="round">
      {facets.map((f, i) => (
        <polygon key={i} points={project(f, REST, x, y, r)} fill={shade(f, REST, seed)} fillOpacity={i < cut * facets.length ? 1 : 0.07} style={{ transition: 'fill-opacity 400ms' }} />
      ))}
    </g>
  );
}

/** Break a sentence into lines of at most `max` characters. */
function wrap(text: string, max: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) (lines.at(-1) + ' ' + word).trim().length > max ? lines.push(word) : (lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim());
  return lines;
}

/** The card inside: the stone and the size of the crowd. */
function Card({ claim, size, seed, cut, x, y, w }: Pick<Face, 'claim' | 'size' | 'seed'> & { cut?: number; x: number; y: number; w: number }) {
  const h = w * 1.46;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={w * 0.045} fill="#06281d" />
      <rect x={x + 8} y={y + 8} width={w - 16} height={h - 16} rx={w * 0.03} fill="none" stroke="#8ff0c6" strokeOpacity={0.35} />
      <Stone claim={claim} seed={seed} cut={cut} x={x + w / 2} y={y + w * 0.56} r={w * 0.38} />
      <text x={x + w / 2} y={y + h - w * 0.335} textAnchor="middle" fontSize={w * 0.06} fontWeight={600} fill="#8ff0c6" className="svg-body">
        One of
      </text>
      <text x={x + w / 2} y={y + h - w * 0.135} textAnchor="middle" fontSize={w * 0.22} fill="#ffffff" className="svg-display">
        {number(size)}
      </text>
      <text x={x + w / 2} y={y + h - w * 0.06} textAnchor="middle" fontSize={w * 0.05} fontWeight={600} fill="#8ff0c6" className="svg-body">
        wallets
      </text>
    </g>
  );
}

/** A card on its own, before it is sealed. */
export function Raw({ face, cut }: { face: Face; cut?: number }) {
  const { name, line } = say(face.claim, face.symbol);
  return (
    <svg viewBox="0 0 300 438" className="raw" role="img" aria-label={`${name}: one of ${number(face.size)} wallets that ${line}. Not sealed.`}>
      <Card {...face} cut={cut} x={0} y={0} w={300} />
    </svg>
  );
}

/** The clear box: a back, what is inside, the front and four walls. */
function Case({ label, state = 'shut', children }: { label: string; state?: 'shut' | 'open' | 'closing'; children?: ReactNode }) {
  return (
    <div className={`case case--${state}`} role="img" aria-label={label}>
      <div className="case-body">
        <i className="case-back" />
        <i className="wall wall-l" />
        <i className="wall wall-r" />
        <i className="wall wall-t" />
        <i className="wall wall-b" />
        <svg viewBox="0 0 400 654" className="case-in" aria-hidden="true">
          {children}
        </svg>
        <svg viewBox="0 0 400 654" className="case-front" aria-hidden="true">
          <rect x="1" y="1" width="398" height="652" rx="14" fill="#ffffff" fillOpacity="0.05" stroke="#ffffff" strokeWidth="2" />
          <rect x="10" y="10" width="380" height="634" rx="9" fill="none" stroke="#06281d" strokeOpacity="0.14" />
          <rect x="11.5" y="11.5" width="377" height="631" rx="8" fill="none" stroke="#ffffff" strokeOpacity="0.8" />
          <path d="M24 164.500H376" stroke="#06281d" strokeOpacity="0.14" />
          <path d="M24 166H376" stroke="#ffffff" />
          <path d="M1 210 230 1H330L1 300z" fill="#ffffff" fillOpacity="0.1" />
        </svg>
      </div>
    </div>
  );
}

const inkText = { fill: '#06281d', className: 'svg-body' };

/** The square code that opens a link, `size` wide with its corner at x, y. */
function Code({ link, x, y, size }: { link: string; x: number; y: number; size: number }) {
  const path = useMemo(() => {
    const code = encode(link, { border: 0 }), dot = size / code.size;
    return code.data.flatMap((row, j) => row.map((on, i) => (on ? `M${(x + i * dot).toFixed(2)} ${(y + j * dot).toFixed(2)}h${dot.toFixed(2)}v${dot.toFixed(2)}h-${dot.toFixed(2)}z` : ''))).join('');
  }, [link, x, y, size]);
  return <path d={path} fill="#06281d" shapeRendering="crispEdges" />;
}

/**
 * A sealed card. The label says what the card is and never whose it is. While a card is made the case stands `open`,
 * and then it is `closing`.
 */
export function Slab({ face, state, cut }: { face: Face; state?: 'shut' | 'open' | 'closing'; cut?: number }) {
  const { name, line } = say(face.claim, face.symbol);
  return (
    <Case state={state} label={`${face.practice ? 'Practice card. ' : ''}${name}: one of ${number(face.size)} wallets that ${line}. ${face.season}.`}>
      <rect x="24" y="24" width="352" height="126" rx="4" fill={face.practice ? '#ffffff' : '#fff27a'} />
      {face.practice ? <path d="M24 28a4 4 0 0 1 4-4h344a4 4 0 0 1 4 4v3H24z" fill="#ff7a4d" /> : null}
      <text x="36" y="49" fontSize="13" fontWeight="600" {...inkText}>
        {face.practice ? 'Practice card, not a real record' : `Four.meme, ${face.season}`}
      </text>
      <text x="35" y="79" fontSize="31" fill="#06281d" className="svg-display">
        {name}
      </text>
      {wrap(line.charAt(0).toUpperCase() + line.slice(1), 38).map((l, i) => (
        <text key={i} x="36" y={98 + i * 15} fontSize="13" {...inkText}>
          {l}
        </text>
      ))}
      {face.note ? (
        <text x="36" y="142" fontSize="12" fontWeight="600" {...inkText}>
          Shown by {trim(face.note, 34)}
        </text>
      ) : null}
      {face.link ? <Code link={face.link} x={286} y={42} size={78} /> : <Stone claim={face.claim} seed={face.seed} x={332} y={84} r={30} />}
      {face.cert ? (
        <text x="325" y="140" textAnchor="middle" fontSize="12.5" fontWeight="600" {...inkText}>
          {face.cert}
        </text>
      ) : null}
      <Card claim={face.claim} size={face.size} seed={face.seed} cut={cut} x={50} y={184} w={300} />
    </Case>
  );
}

/** What is left of a card whose proof does not check out, or of one that is still being checked: a case with nothing in it. */
export function Empty({ title = '', line = '' }: { title?: string; line?: string }) {
  return (
    <Case label={title || 'An empty case'}>
      <rect x="24" y="24" width="352" height="126" rx="4" fill={title ? '#ff7a4d' : '#ffffff'} fillOpacity={title ? 1 : 0.6} />
      <text x="35" y="84" fontSize="31" fill="#06281d" className="svg-display">
        {title}
      </text>
      <text x="36" y="108" fontSize="14" fontWeight="600" {...inkText}>
        {line}
      </text>
      <rect x="50" y="184" width="300" height="438" rx="14" fill="#06281d" fillOpacity="0.1" stroke="#06281d" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="7 7" />
    </Case>
  );
}

/** A grader's loupe on the corner of a label, over the number people have to type. */
export function Loupe({ cert, link }: { cert: string; link: string }) {
  return (
    <svg viewBox="0 0 320 400" className="loupe" aria-hidden="true">
      <clipPath id="glass">
        <circle cx="150" cy="150" r="130" />
      </clipPath>
      <path d="M232 246 292 352" stroke="#011510" strokeWidth="34" strokeLinecap="round" />
      <path d="M229 243 288 347" stroke="#0e3a2b" strokeWidth="26" strokeLinecap="round" />
      <g clipPath="url(#glass)">
        <rect width="320" height="320" fill="#ffffff" />
        <Code link={link} x={30} y={-104} size={240} />
        <text x="150" y="190" textAnchor="middle" fontSize="34" fontWeight="700" {...inkText}>
          {cert}
        </text>
        <path d="M20 120C40 50 110 14 176 22 100 40 52 88 40 160z" fill="#ffffff" fillOpacity="0.5" />
      </g>
      <circle cx="150" cy="150" r="136" fill="none" stroke="#06281d" strokeWidth="15" />
      <circle cx="150" cy="150" r="141" fill="none" stroke="#8ff0c6" strokeOpacity="0.45" strokeWidth="2" />
    </svg>
  );
}

/** Slabs on a shelf, seen from the side. The point you look from moves a little with the light. */
export function Rack({ faces }: { faces: Face[] }) {
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { style } = shelf.current!;
    return onLight((l) => void (style.perspectiveOrigin = `${(12 + l.x * 14).toFixed(2)}% ${(30 + l.y * 18).toFixed(2)}%`));
  }, []);
  return (
    <div className="rack" ref={shelf}>
      {faces.map((f) => (
        <Slab key={f.claim} face={f} />
      ))}
    </div>
  );
}
