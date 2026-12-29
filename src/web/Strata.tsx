import { useEffect, useRef, useState } from 'react';
import { keccak256, toHex } from 'viem';

// A sealed card taken apart. The two upper plates are what everybody gets, the two lower ones never leave the browser.
const PLATES = ['label', 'proof', 'signature', 'wallet'] as const;
type Plate = (typeof PLATES)[number];

const SAYS: Record<Plate, [title: string, text: string]> = {
  label: ['The label', 'The card’s name, the month, the size of the crowd, and a name if you type one.'],
  proof: ['The proof', 'About nine kilobytes that show one of the listed wallets signed. They do not say which one.'],
  signature: ['Your signature', 'Used once, in this tab, to make the proof.'],
  wallet: ['Your wallet', 'Everyone loads the same file of records, so the site never learns the address.'],
};

/** What a proof looks like to somebody reading it: noise. */
const NOISE = Array.from({ length: 12 }, (_, i) => keccak256(toHex(i)).slice(2)).join('').slice(0, 16 * 24 * 2);

function Drawing({ plate, size }: { plate: Plate; size: string }) {
  if (plate === 'label')
    return (
      <svg viewBox="0 0 240 340" aria-hidden="true">
        <text x="20" y="40" fontSize="13" fontWeight="600" fill="#06281d" className="svg-body">Four.meme, December 2026</text>
        <text x="19" y="80" fontSize="38" fill="#06281d" className="svg-display">Diamond</text>
        <text x="19" y="114" fontSize="38" fill="#06281d" className="svg-display">hands</text>
        <text x="20" y="142" fontSize="14" fill="#06281d" className="svg-body">Held a launch for a full day</text>
        <text x="20" y="274" fontSize="14" fontWeight="600" fill="#06281d" className="svg-body">One of</text>
        <text x="19" y="314" fontSize="46" fill="#06281d" className="svg-display">{size}</text>
      </svg>
    );
  if (plate === 'proof')
    return (
      <svg viewBox="0 0 240 340" aria-hidden="true">
        {Array.from({ length: 16 * 22 }, (_, i) => (
          <rect key={i} x={18 + (i % 16) * 12.8} y={24 + Math.floor(i / 16) * 13.4} width="10" height="10.6" rx="1.5" fill="#06281d" fillOpacity={(parseInt(NOISE.slice(i * 2, i * 2 + 2), 16) / 255) * 0.85 + 0.05} />
        ))}
      </svg>
    );
  if (plate === 'signature')
    return (
      <svg viewBox="0 0 240 340" aria-hidden="true">
        <path d="M34 186c18-46 40-84 48-70 8 15-26 74-18 80 9 7 28-44 40-42 9 2-7 33 2 36 10 3 22-34 33-32 8 2-6 28 3 31 9 2 17-22 26-20 7 2 0 15 6 17 8 2 18-10 32-14" fill="none" stroke="#8ff0c6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M34 226H206" stroke="#8ff0c6" strokeOpacity="0.4" strokeWidth="2" />
      </svg>
    );
  return (
    <svg viewBox="0 0 240 340" aria-hidden="true">
      <text x="22" y="56" fontSize="26" fontWeight="700" fill="#8ff0c6" className="svg-body">0x</text>
      {[58, 104, 150].map((x) => <rect key={x} x={x} y="36" width="38" height="22" rx="3" fill="#8ff0c6" />)}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <g key={i} fill="#8ff0c6">
          <rect x="22" y={96 + i * 32} width={[96, 72, 110, 84, 62, 100, 78][i]} height="10" rx="2" fillOpacity="0.55" />
          <rect x={218 - [40, 52, 34, 46, 40, 30, 48][i]} y={96 + i * 32} width={[40, 52, 34, 46, 40, 30, 48][i]} height="10" rx="2" fillOpacity="0.3" />
        </g>
      ))}
    </svg>
  );
}

export function Strata({ size }: { size: string }) {
  const scene = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState<Plate>();
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && (setOpen(true), seen.disconnect()), { threshold: 0.45 });
    seen.observe(scene.current!);
    return () => seen.disconnect();
  }, []);
  const row = (plate: Plate) => (
    <div key={plate} data-up={up === plate || undefined} onPointerEnter={() => setUp(plate)} onPointerLeave={() => setUp(undefined)}>
      <dt>{SAYS[plate][0]}</dt>
      <dd>{SAYS[plate][1]}</dd>
    </div>
  );
  return (
    <div className="strata">
      <div className="strata-scene" ref={scene} data-open={open || undefined} aria-hidden="true">
        <div className="strata-body">
          {[...PLATES].reverse().map((plate, i) => (
            <div key={plate} className={`plate plate--${plate}`} style={{ '--k': i } as React.CSSProperties} data-up={up === plate || undefined} onPointerEnter={() => setUp(plate)} onPointerLeave={() => setUp(undefined)}>
              <Drawing plate={plate} size={size} />
            </div>
          ))}
          <div className="plate-line">
            <span>The edge of your browser</span>
          </div>
        </div>
      </div>
      <div className="strata-text">
        <h3>Everyone can see</h3>
        <dl>{(['label', 'proof'] as const).map(row)}</dl>
        <h3>Nobody else can see</h3>
        <dl>{(['signature', 'wallet'] as const).map(row)}</dl>
      </div>
    </div>
  );
}
