import { simplify } from '../geometry';
import { PEN_IDS } from '../nibs';
import type { InkChoice, StampId, Vec } from '../types';
import type { Input } from '../undo';

/*
 * A run as it is saved: one short list per input, with the lines as text. There are three ways to write a line down,
 * each bigger than the one before, and the smallest that still plays to the very same win is the one that is kept
 * (see keep.ts):
 *
 *  - `fine`: only the corners that the engine itself keeps of a line, to a tenth of a millimetre;
 *  - `true`: those corners in full;
 *  - `whole`: every point that was drawn, in full. This is what undo goes by, so it can't go wrong.
 */
export type Way = 'fine' | 'true' | 'whole';
export const WAYS: readonly Way[] = ['fine', 'true', 'whole'];

/** The engine's own tolerance for a drawn line (SIMPLIFY_EPS). Doing it twice changes nothing, so its corners are all it needs. */
const CORNERS = 0.035;
/** `fine` lines are in steps of this many to the metre. */
const GRID = 10_000;
/** No line has more points than this: at a tenth of a metre apart, the engine stops at 70 m of ink. */
const MOST_POINTS = 2000;

const STAMPS: readonly StampId[] = ['dot', 'stick', 'pole', 'vee', 'hook', 'bowl', 'ring', 'zigzag'];

/**
 * One input: its kind, the step it came at, the ink that was picked (by its place among the level's inks), and then
 *   s  a shape: its ink, its line, how long it is and what it cost, which ready-made shape it is (-1 for none, where a pen follows),
 *      and which pen it was drawn with, on levels with pens
 *   g  let go
 *   a  aim taken for a pin: where, and how far it reaches
 *   p  the pin: which input its aim is
 *   r  a shape rubbed out: which
 *   x  a slingshot let go: which, and where it was pulled to
 *   t  the board tipped: how far
 *   c  a cut: from where, and to where
 *   w  a whistle: where
 *   l  the piece that can be put somewhere: where it went
 *   h  a hop: where
 *   v  a swap: the one place, and the other
 *   f  a frost: where
 *   k  a scarecrow: where it was put
 *   b  a rewind: where
 *   u  a gust: from where, and to where the swipe went
 *   d  a doubling: where
 *   y  a lever flipped: where
 * A new kind takes a new letter, and none of these ever changes, so that the runs people have saved can still be read.
 */
export type Packed = [kind: string, step: number, pick: number, ...rest: Array<number | string>];

// ---------------------------------------------------------------- lines

function exact(points: readonly Vec[]): string {
  const bytes = new Uint8Array(new Float64Array(points.flat()).buffer);
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return `=${btoa(text)}`;
}

/** Each number as the difference from the one before, in base 36: a line goes on from where it is. */
function rounded(points: readonly Vec[]): string {
  const last = [0, 0];
  return points
    .flatMap((p) =>
      p.map((v, k) => {
        const n = Math.round(v * GRID);
        const d = n - last[k];
        last[k] = n;
        return d.toString(36);
      }),
    )
    .join(' ');
}

function readLine(text: string): Vec[] | null {
  let flat: number[];
  if (text.startsWith('=')) {
    let raw = '';
    try {
      raw = atob(text.slice(1));
    } catch {
      /* not a line at all */
    }
    if (raw.length % 16) return null;
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    flat = [...new Float64Array(bytes.buffer)];
  } else {
    const last = [0, 0];
    flat = text.split(' ').map((word, i) => (last[i % 2] += /^-?[0-9a-z]{1,8}$/.test(word) ? parseInt(word, 36) : NaN) / GRID);
  }
  if (!flat.length || flat.length % 2 || flat.length > 2 * MOST_POINTS || !flat.every(Number.isFinite)) return null;
  return Array.from({ length: flat.length / 2 }, (_, i): Vec => [flat[2 * i], flat[2 * i + 1]]);
}

// --------------------------------------------------------------- inputs

/** Write a run's inputs down. `inks` are the level's (`Game.inks`). */
export function pack(inputs: readonly Input[], inks: readonly InkChoice[], way: Way): Packed[] {
  return inputs.map((input): Packed => {
    const head = [input.step, inks.indexOf(input.picked)] as const;
    switch (input.type) {
      case 'shape': {
        // A ready-made shape is told by its line, corner for corner.
        const line = way === 'whole' || input.stamp ? input.points : simplify(input.points, CORNERS);
        const text = way === 'fine' ? rounded(line) : exact(line);
        const pen = input.pen === undefined ? [] : [PEN_IDS.indexOf(input.pen)];
        return ['s', ...head, inks.indexOf(input.ink), text, input.length, input.cost, ...(input.stamp ? [STAMPS.indexOf(input.stamp)] : pen.length ? [-1] : []), ...pen];
      }
      case 'start':
        return ['g', ...head];
      case 'aim':
        return ['a', ...head, ...input.at, input.reach];
      case 'pin':
        return ['p', ...head, inputs.indexOf(input.aim)];
      case 'rub':
        return ['r', ...head, input.shape];
      case 'shot':
        return ['x', ...head, input.pull.sling, ...input.pull.to];
      case 'tip':
        return ['t', ...head, input.to];
      case 'cut':
        return ['c', ...head, ...input.from, ...input.to];
      case 'whistle':
        return ['w', ...head, ...input.at];
      case 'place':
        return ['l', ...head, ...input.at];
      case 'hop':
        return ['h', ...head, ...input.at];
      case 'swap':
        return ['v', ...head, ...input.a, ...input.b];
      case 'frost':
        return ['f', ...head, ...input.at];
      case 'scare':
        return ['k', ...head, ...input.at];
      case 'rewind':
        return ['b', ...head, ...input.at];
      case 'gust':
        return ['u', ...head, ...input.at, ...input.to];
      case 'clone':
        return ['d', ...head, ...input.at];
      case 'flip':
        return ['y', ...head, ...input.at];
    }
  });
}

const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Read them back. Null if that is no list of inputs: what is saved may have been cut short, or meddled with. */
export function unpack(packed: readonly unknown[], inks: readonly InkChoice[]): Input[] | null {
  const inputs: Input[] = [];
  let step = 0;
  for (const p of packed) {
    if (!Array.isArray(p)) return null;
    const [kind, at, pick, a, b, c, d, e, f] = p as unknown[];
    if (!whole(at) || at < step || !whole(pick) || pick >= inks.length) return null;
    step = at;
    const moment = { step, picked: inks[pick] };
    if (kind === 's') {
      const points = typeof b === 'string' ? readLine(b) : null;
      // No stamp is -1 where a pen comes after it, and nothing at all where none does.
      const stamped = e !== undefined && !(f !== undefined && e === -1);
      if (!whole(a) || a >= inks.length || !points || !real(c) || !real(d) || (stamped && !(whole(e) && e < STAMPS.length)) || (f !== undefined && !(whole(f) && f < PEN_IDS.length))) return null;
      inputs.push({ type: 'shape', ...moment, points, ink: inks[a], length: c, cost: d, ...(stamped && { stamp: STAMPS[e as number] }), ...(f !== undefined && { pen: PEN_IDS[f] }) });
    } else if (kind === 'g') inputs.push({ type: 'start', ...moment });
    else if (kind === 'a') {
      if (!real(a) || !real(b) || !real(c)) return null;
      inputs.push({ type: 'aim', ...moment, at: [a, b], reach: c });
    } else if (kind === 'p') {
      const aim = whole(a) ? inputs[a] : undefined;
      if (aim?.type !== 'aim') return null;
      inputs.push({ type: 'pin', ...moment, aim });
    } else if (kind === 'r') {
      if (!whole(a)) return null;
      inputs.push({ type: 'rub', ...moment, shape: a });
    } else if (kind === 'x') {
      if (!whole(a) || !real(b) || !real(c)) return null;
      inputs.push({ type: 'shot', ...moment, pull: { sling: a, to: [b, c] } });
    } else if (kind === 't') {
      if (!real(a)) return null;
      inputs.push({ type: 'tip', ...moment, to: a });
    } else if (kind === 'c') {
      if (!real(a) || !real(b) || !real(c) || !real(d)) return null;
      inputs.push({ type: 'cut', ...moment, from: [a, b], to: [c, d] });
    } else if (kind === 'w' || kind === 'l') {
      if (!real(a) || !real(b)) return null;
      inputs.push({ type: kind === 'w' ? 'whistle' : 'place', ...moment, at: [a, b] });
    } else if (kind === 'h' || kind === 'f' || kind === 'k') {
      if (!real(a) || !real(b)) return null;
      inputs.push({ type: kind === 'h' ? 'hop' : kind === 'f' ? 'frost' : 'scare', ...moment, at: [a, b] });
    } else if (kind === 'v') {
      if (!real(a) || !real(b) || !real(c) || !real(d)) return null;
      inputs.push({ type: 'swap', ...moment, a: [a, b], b: [c, d] });
    } else if (kind === 'b' || kind === 'd' || kind === 'y') {
      if (!real(a) || !real(b)) return null;
      inputs.push({ type: kind === 'b' ? 'rewind' : kind === 'd' ? 'clone' : 'flip', ...moment, at: [a, b] });
    } else if (kind === 'u') {
      if (!real(a) || !real(b) || !real(c) || !real(d)) return null;
      inputs.push({ type: 'gust', ...moment, at: [a, b], to: [c, d] });
    } else return null;
  }
  return inputs;
}
