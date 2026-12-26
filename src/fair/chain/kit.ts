import { DEG } from '../../game/geometry';
import type { InkId, LevelDef, PieceDef, Vec } from '../../game/types';

/**
 * Pieces for the boards of the chain reaction booth, sized so that a lot of them fit. `base` is the height of what a thing
 * stands on. Their names are only there to tell them apart, so they are numbered as they come.
 */

type Extra = Partial<PieceDef>;
/** A piece that has yet to get its name. */
export type Part = Omit<PieceDef, 'id'> & { id?: string };

const box = (w: number, h: number, x: number, y: number, more: Extra): Part => ({ shape: { kind: 'box', w, h }, x, y, ...more });
const ball = (r: number, x: number, base: number, more: Extra): Part => ({ shape: { kind: 'ball', r }, x, y: base + r, ...more });

const SHELF = 0.3;
/** `top` is where things stand on it. */
export const shelf = (x: number, top: number, w: number, more: Extra = {}): Part => box(w, SHELF, x, top - SHELF / 2, { fixed: true, skin: 'timber', ...more });
/** From one point to the other, along its top. */
export const slope = (from: Vec, to: Vec): Part => {
  if (from[0] > to[0]) return slope(to, from);
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  return box(Math.hypot(to[0] - from[0], to[1] - from[1]), SHELF, x + (Math.sin(a) * SHELF) / 2, y - (Math.cos(a) * SHELF) / 2, { fixed: true, skin: 'timber', angle: a / DEG });
};
/** Balls waiting on a slope behind a gate, the lowest one up against it. `x` is that side of the gate. */
export const queue = (from: Vec, to: Vec, x: number, balls: Part[]): Part[] => {
  const [l, r] = from[0] < to[0] ? [from, to] : [to, from];
  const a = Math.atan2(r[1] - l[1], r[0] - l[0]);
  const radius = (p: Part) => (p.shape.kind === 'ball' ? p.shape.r : 0);
  // Where each touches the slope. Two that touch each other are this far apart along it.
  let foot = 0;
  return balls.map((p, i) => {
    const size = radius(p);
    foot = i === 0 ? x + Math.sign(a) * size + Math.sin(a) * size : foot + Math.sign(a) * 2 * Math.sqrt(size * radius(balls[i - 1])) * Math.cos(a);
    return { ...p, x: foot - Math.sin(a) * size, y: l[1] + (foot - l[0]) * Math.tan(a) + Math.cos(a) * size };
  });
};
export const post = (x: number, base: number, h: number, w = 0.25): Part => box(w, h, x, base + h / 2, { fixed: true, skin: 'timber' });
export const domino = (x: number, base: number, h = 1.3): Part => box(0.22, h, x, base + h / 2, { skin: 'domino', density: 1 });
export const dominoes = (from: number, to: number, n: number, base: number, h = 1.3): Part[] =>
  Array.from({ length: n }, (_, i) => domino(from + ((to - from) * i) / Math.max(1, n - 1), base, h));
/** Straw on end: it falls over like the others, and burns like a fuse. */
export const straws = (from: number, to: number, n: number, base: number, h = 1.3): Part[] =>
  dominoes(from, to, n, base, h).map((p) => ({ ...p, shape: { kind: 'box', w: 0.34, h }, skin: 'hay', density: 0.5, burns: 2.5 }));
const plank = (x: number, base: number, w: number): Part => box(w, 0.2, x, base + 0.1, { skin: 'plank' });

export const hen = (x: number, base: number, r = 0.4): Part => ball(r, x, base, { skin: 'hen' });
/** One that runs after the hen. */
export const chick = (x: number, base: number, follows?: number): Part => ball(0.28, x, base, { skin: 'chick', density: 0.6, ...(follows ? { follows } : {}) });
export const egg = (x: number, base: number): Part => ball(0.3, x, base, { skin: 'egg', fragile: 4 });
export const corn = (x: number, y: number): Part => ({ shape: { kind: 'star', r: 0.4 }, x, y });

export const crate = (x: number, base: number, w = 1, breaks = 5): Part => box(w, w, x, base + w / 2, { density: 0.6, breaks });
export const hay = (x: number, base: number, w = 0.9): Part => box(w, w, x, base + w / 2, { skin: 'hay', density: 0.5, burns: 3 });
export const iron = (x: number, base: number, r = 0.32): Part => ball(r, x, base, { metal: true });
export const weight = (x: number, base: number, w = 0.7): Part => box(w, w, x, base + w / 2, { metal: true });
export const bucket = (x: number, base: number, w = 1.2, h = 0.9): Part => ({ shape: { kind: 'cup', w, h, t: 0.14 }, x, y: base + h / 2, metal: true });

export const trampoline = (x: number, base: number, w: number, spring: number, angle?: number): Part => box(w, 0.45, x, base + 0.225, { fixed: true, spring, ...(angle ? { angle } : {}) });
export const button = (x: number, base: number, opens: string, load = 1, w = 1.1): Part => box(w, 0.4, x, base + 0.2, { fixed: true, button: { opens, load, stays: true } });
export const gate = (id: string, x: number, y: number, w: number, h: number, to: Vec): Part => ({ ...box(w, h, x, y, { fixed: true, gate: { to } }), id });
export const belt = (x: number, top: number, w: number, speed: number, id?: string): Part => ({ ...box(w, 0.4, x, top - 0.2, { fixed: true, belt: speed }), id });
export const burrow = (id: string, x: number, top: number, to?: string, angle?: number, w = 1.4): Part => {
  // `top` is the mouth, whichever way it is turned.
  const a = (angle ?? 0) * DEG;
  return { ...box(w, 0.6, x + Math.sin(a) * 0.3, top - Math.cos(a) * 0.3, { fixed: true, burrow: to ? { to } : {}, ...(angle ? { angle } : {}) }), id };
};
export const magnet = (x: number, y: number, reach: number, pull: number): Part => box(0.9, 0.9, x, y, { fixed: true, magnet: { reach, pull } });
export const mill = (x: number, y: number, r: number, turn: number, sails = 4): Part => ({ shape: { kind: 'mill', r, sails }, x, y, fixed: true, turn });
export const fire = (x: number, base: number, w = 1): Part => box(w, 0.4, x, base + 0.2, { fixed: true, fire: true });
export const fox = (x: number, base: number, more: Extra = { fixed: true }, w = 1.4): Part => ({ shape: { kind: 'fox', w }, x, y: base + 0.33 * w, ...more });

/** A perch just wide enough for one. */
export const peg = (x: number, top: number, who: 'hen' | 'egg'): Part[] => [shelf(x, top, 0.44), who === 'hen' ? hen(x, top, 0.34) : egg(x, top)];

/** A plank across two pegs, which anything from below can lift. */
export const plankOn = (x: number, y: number, w: number): Part[] => [plank(x, y, w), shelf(x - w / 2 + 0.2, y, 0.3), shelf(x + w / 2 - 0.2, y, 0.3)];

/** A slope with a queue of balls behind a gate, coming down from one wall. */
export function stairs(id: string, high: number, way: 1 | -1): Part[] {
  const x = (v: number) => (way > 0 ? v : 10 - v);
  const [a, b]: [Vec, Vec] = [[x(0), high], [x(5.4), high - 1.2]];
  return [slope(a, b), gate(id, x(4), high - 0.29, 0.25, 1, [x(4), high + 0.75]), ...queue(a, b, x(4 - 0.125), [hen(0, 0), iron(0, 0), hen(0, 0)])];
}

const GOAL = 'One line. Set off as much as you can.';

export interface About extends Partial<Pick<LevelDef, 'inks' | 'water' | 'noDraw' | 'intro'>> {
  title: string;
  /** Metres of line, and what it is drawn with if not plain ink. */
  metres: number;
  ink?: InkId;
}

const halfOf = ({ shape: s }: Part): Vec => (s.kind === 'ball' ? [s.r, s.r] : 'w' in s && 'h' in s ? [s.w / 2, s.h / 2] : [0, 0]);
/** How far apart (m) the engine likes to keep things that rest on each other. Any closer and it eases them apart, sideways too. */
const APART = 0.015;
const APART_BALL = 0.005;

/** Things set down just as they would come to rest, so that nothing on the board stirs by itself. */
function settle(parts: Part[]): Part[] {
  const set = new Map<Part, Part>();
  const loose = (p: Part) => !p.fixed && !p.pivot && p.shape.kind !== 'star' && !p.angle;
  for (const p of [...parts].sort((a, b) => a.y - b.y)) {
    const [w, h] = halfOf(p);
    let lift = 0;
    if (loose(p)) {
      for (const [q, now] of set) {
        const [qw, qh] = halfOf(q);
        if (q.angle || Math.abs(q.x - p.x) >= w + qw || Math.abs(q.y + qh - (p.y - h)) > 0.004) continue;
        lift = Math.max(lift, now.y - q.y + (p.shape.kind === 'ball' ? APART_BALL : APART));
      }
      if (Math.abs(p.y - h) < 0.004) lift = p.shape.kind === 'ball' ? APART_BALL : APART;
    }
    set.set(p, lift ? { ...p, y: p.y + lift } : p);
  }
  return parts.map((p) => set.get(p)!);
}

/** A board out of those, in the game's own terms. */
export function makeBoard(id: string, { metres, ...about }: About, ...parts: Array<Part | Part[]>): LevelDef {
  return {
    id,
    ...about,
    difficulty: 'easy',
    goal: GOAL,
    hint: '',
    pieces: settle(parts.flat()).map((p, i) => ({ ...p, id: p.id ?? `p${i}` })),
    inkLimit: metres,
    win: [],
    hold: 1,
    par: { time: 60, shapes: 1 },
    free: true,
  };
}
