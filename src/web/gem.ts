// The stones on the cards. They are solids: every corner has a depth, so the facets shift against each other when the
// view moves. Every facet is a flat piece of foil: its colour depends only on which way it faces and where the light
// is. The cuts are real ones, worked out from the outline and the number of sides.
import type { Claim } from '../core/claims.ts';

type Point = [x: number, y: number, z: number];
export type Facet = { at: Point[]; angle: number; tilt: number };
/** How far the outline is from the centre in a direction. */
type Outline = (deg: number) => number;

const rad = (deg: number) => (deg * Math.PI) / 180;
const round: Outline = () => 1;
const polygon = (sides: number): Outline => (deg) => {
  const side = 360 / sides;
  return Math.cos(Math.PI / sides) / Math.cos(rad((((deg % side) + side) % side) - side / 2));
};
const sun = (rays: number): Outline => (deg) => 1 - 0.2 * Math.abs(Math.sin(rad((deg * rays) / 2)));

/** How far the flat top of a stone and its waist stand above the edge, and how far its tip reaches below. */
const TOP = 0.34, WAIST = 0.2, TIP = -0.62;

/** A brilliant cut seen from above. For each side: the table, a star facet, a kite and two facets at the edge. */
function brilliant(sides: number, outline: Outline, turn = 0, table = 0.52, waist = 0.76): Facet[] {
  const side = 360 / sides;
  const p = (r: number, i: number, z = 0): Point => {
    const deg = i * side;
    return [r * outline(deg) * Math.cos(rad(deg + turn)), r * outline(deg) * Math.sin(rad(deg + turn)), z];
  };
  const out: Facet[] = [];
  for (let i = 0; i < sides; i++) {
    const faces = (j: number) => j * side + turn;
    // Through the table you see down to the tip: facets on the back of the stone, which face the other way.
    out.push({ at: [[0, 0, TIP], p(table, i, TOP), p(table, i + 1, TOP)], angle: faces(i + 0.5) + 180, tilt: 0.22 });
    out.push({ at: [p(table, i, TOP), p(table, i + 1, TOP), p(waist, i + 0.5, WAIST)], angle: faces(i + 0.5), tilt: 0.35 });
    out.push({ at: [p(table, i, TOP), p(waist, i - 0.5, WAIST), p(1, i), p(waist, i + 0.5, WAIST)], angle: faces(i), tilt: 0.6 });
    out.push({ at: [p(waist, i + 0.5, WAIST), p(1, i), p(1, i + 0.5)], angle: faces(i + 0.25), tilt: 0.9 });
    out.push({ at: [p(waist, i + 0.5, WAIST), p(1, i + 0.5), p(1, i + 1)], angle: faces(i + 0.75), tilt: 0.9 });
  }
  return out;
}

/** A step cut: long flat facets in rows, like an emerald, up to the table. `behind` are the rows you see through it. */
function step(w: number, rows: number[], behind: number[]): Facet[] {
  const cut = 0.3;
  const corners = [[w - cut, -1], [w, cut - 1], [w, 1 - cut], [w - cut, 1], [cut - w, 1], [-w, 1 - cut], [-w, cut - 1], [cut - w, -1]];
  const ring = (r: number, z: number): Point[] => corners.map(([x, y]) => [x - Math.sign(x) * (1 - r), y - Math.sign(y) * (1 - r), z]);
  const top = rows.length - 1;
  const table = ring(rows[top], TOP);
  const rings = [...rows.map((r, k) => ring(r, (TOP * k) / top)), ...behind.map((s, k) => table.map(([x, y]): Point => [x * s, y * s, TOP + ((TIP - TOP) * (k + 1)) / behind.length]))];
  const out: Facet[] = [];
  for (let k = 1; k < rings.length; k++)
    corners.forEach((_, i) => {
      const j = (i + 1) % 8, a = rings[k - 1], b = rings[k];
      const angle = (Math.atan2(a[i][1] + a[j][1], a[i][0] + a[j][0]) * 180) / Math.PI;
      out.push({ at: [a[i], a[j], b[j], b[i]], angle: k > top ? angle + 180 : angle, tilt: k > top ? 0.3 + 0.2 * (k - top) : 1 - k / (top + 1.5) });
    });
  return [...out, { at: rings.at(-1)!, angle: 0, tilt: 0 }];
}

const place = (facets: Facet[], x: number, y: number, size: number, narrow = 1): Facet[] =>
  facets.map((f) => ({ ...f, at: f.at.map(([a, b, c]): Point => [x + a * size * narrow, y + b * size, c * size]) }));

/** The stone, or stones, of each card, inside a circle of radius 1. */
export const CUT: Record<Claim, Facet[]> = {
  steady: place(step(0.78, [1, 0.87, 0.74, 0.62], [0.66, 0.34]), 0, 0, 1),
  diamond: brilliant(8, round, 22.5),
  graduate: brilliant(4, polygon(4), 0, 0.46, 0.8),
  early: brilliant(12, sun(12), 0, 0.42, 0.62),
  wins: [place(brilliant(6, round, 30), 0, -0.5, 0.48), place(brilliant(6, round, 30), -0.52, 0.42, 0.48), place(brilliant(6, round, 30), 0.52, 0.42, 0.48)].flat(),
  x2: [place(brilliant(8, round, 0), -0.5, 0, 0.92, 0.5), place(brilliant(8, round, 0), 0.5, 0, 0.92, 0.5)].flat(),
};

export type Light = { x: number; y: number };
export const REST: Light = { x: -0.45, y: -0.6 };

/** Foil, from shadow to flash and back. */
const FOIL = ['#0b3b2b', '#0f7a55', '#27c98d', '#8ff0c6', '#f4fff9', '#fff27a', '#ffc81f', '#ff7a4d', '#ffc81f', '#fffbd1', '#a9e6ff', '#3fb8f0', '#0f5f5a', '#0b3b2b', '#17a673', '#c9ffe9', '#27c98d', '#0f7a55'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));

/** The colour of a facet under this light. `seed` moves the foil along, so no two cards look alike. */
export function shade(f: Facet, light: Light, seed = 0): string {
  const slope = Math.sin(f.tilt * 1.2);
  const toLight = slope * (Math.cos(rad(f.angle)) * light.x + Math.sin(rad(f.angle)) * light.y) + Math.cos(f.tilt * 1.2) * 0.4;
  const own = Math.abs(Math.sin((f.angle * 0.37 + f.tilt * 11 + seed) * 12.9898)) * 5; // each piece of foil is cut from another place on the roll
  const v = (((toLight + 1.4) * 4.2 + own) % FOIL.length + FOIL.length) % FOIL.length;
  const i = Math.floor(v), t = v - i;
  const [a, b] = [FOIL[i], FOIL[(i + 1) % FOIL.length]];
  return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * t)).join()})`;
}

/** Where a corner of a facet lands on the page. The nearer it is, the more it moves with the light. */
export const project = (f: Facet, light: Light, x: number, y: number, r: number) => f.at.map(([a, b, c]) => `${(x + (a + c * light.x * 0.3) * r).toFixed(1)},${(y + (b + c * light.y * 0.3) * r).toFixed(1)}`).join(' ');

/**
 * One light for the whole page. It goes where the pointer goes, or with the scroll on a touch screen, and every stone
 * and rack on the page answers it. It has some weight: it eases to its place and never jumps. On load it comes in from
 * the corner once. With reduced motion it stays where it is.
 */
const listeners = new Set<(light: Light) => void>();
let goal = REST, light = REST, ease = 520, last = 0, frame = 0;
function tick(now: number) {
  const k = 1 - Math.exp(-Math.min(50, now - last) / ease);
  last = now;
  light = { x: light.x + (goal.x - light.x) * k, y: light.y + (goal.y - light.y) * k };
  const there = Math.hypot(goal.x - light.x, goal.y - light.y) < 0.004;
  if (there) light = goal;
  listeners.forEach((f) => f(light));
  frame = there ? 0 : requestAnimationFrame(tick);
}
function aim(x: number, y: number, weight: number) {
  goal = { x, y };
  ease = weight;
  if (!frame) (last = performance.now()), (frame = requestAnimationFrame(tick));
}
export function onLight(f: (light: Light) => void): () => void {
  if (!started) start();
  listeners.add(f);
  f(light);
  return () => void listeners.delete(f);
}

let started = false;
function start() {
  started = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  light = { x: -1.6, y: -1.2 };
  aim(REST.x, REST.y, 520);
  if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => aim((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1, 160), { passive: true });
  else addEventListener('scroll', () => aim(REST.x + 0.9 * Math.sin(scrollY / 240), REST.y, 160), { passive: true });
}
