import { stampLine } from '../stamps';
import type { InkChoice, PenId, StampId, Vec } from '../types';

/** One scripted shape: drawn when the simulation clock reaches `at` seconds. Or a pull on a slingshot. */
export interface ScriptedShape {
  at: number;
  points: Vec[];
  /** On levels with checkpoints: it goes in once this many flags are up, and `at` counts from then. */
  flag?: number;
  /** On levels with a choice of inks: the one to pick first. Left out, the pick stays as it was. */
  ink?: InkChoice;
  /** On pin levels: where to tap, right after the shape is drawn. */
  pins?: Vec[];
  /** On levels with an eraser: this shape is rubbed out again when the clock reaches so many seconds. */
  rub?: number;
  /**
   * On levels with a slingshot: no shape at all (leave `points` empty), but a pull back to this place, once something lies still in
   * the pouch. `sling` says which, where there is more than one, counting from 0 in the order the level has them.
   */
  pull?: { to: Vec; sling?: number };
  /** On levels where the board can be tipped: no shape either, but how far it is tipped from then on (see tilt.ts). 0 is level. */
  tip?: number;
  /** On levels with a knife: no shape either (leave `points` empty), but a cut from here to there. */
  cut?: { from: Vec; to: Vec };
  /** On levels with a whistle: no shape either, but a whistle at whatever is there by then. */
  whistle?: Vec;
  /** On levels where the player says where a piece starts: no shape either, but where it goes. Before everything else. */
  place?: Vec;
  /** On levels with hops: no shape either, but a hop of whoever is there by then. */
  hop?: Vec;
  /** On levels with swaps: no shape either, but what is at the one place by then and what is at the other change places. */
  swap?: { a: Vec; b: Vec };
  /** On levels with frost: no shape either, but the pond at this place freezes. */
  frost?: Vec;
  /** On levels with scarecrows to put down: no shape either, but one of them put here. */
  scare?: Vec;
  /** On levels with rewinds: no shape either, but what is there by then goes back to where it was. */
  rewind?: Vec;
  /** On levels with gusts: no shape either, but a swipe from here to there. */
  gust?: { at: Vec; to: Vec };
  /** On levels with clones: no shape either, but a second one of what is there by then. */
  clone?: Vec;
  /** On levels with levers: no shape either, but the lever at this place is flipped. */
  flip?: Vec;
  /** On levels with a choice of pens: the one to pick first. Left out, the pick stays as it was. */
  pen?: PenId;
}

/** Pull the slingshot back to here and let go. */
export const pull = (x: number, y: number, sling = 0): ScriptedShape => ({ at: 0, points: [], pull: { to: [x, y], sling } });

/** Tip the board this many degrees, right side down, or left if below 0. It stays like that until the next one. */
export const tip = (at: number, to: number): ScriptedShape => ({ at, points: [], tip: to });

/** Cut through what has been drawn, from here to there. */
export const cut = (at: number, from: Vec, to: Vec): ScriptedShape => ({ at, points: [], cut: { from, to } });

/** Whistle at what is there by then. */
export const whistle = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], whistle: [x, y] });

/** Have whoever is there by then hop. */
export const hop = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], hop: [x, y] });

/** Have what is at `a` by then and what is at `b` change places. */
export const swap = (at: number, a: Vec, b: Vec): ScriptedShape => ({ at, points: [], swap: { a, b } });

/** Freeze the pond at that place. */
export const frost = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], frost: [x, y] });

/** Put a scarecrow down there. */
export const scare = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], scare: [x, y] });

/** Send what is there by then back to where it was. */
export const rewind = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], rewind: [x, y] });

/** Have the wind blow from there, that way. */
export const gust = (at: number, from: Vec, to: Vec): ScriptedShape => ({ at, points: [], gust: { at: from, to } });

/** Make a second one of what is there by then. */
export const clone = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], clone: [x, y] });

/** Flip the lever at that place. */
export const flip = (at: number, x: number, y: number): ScriptedShape => ({ at, points: [], flip: [x, y] });

/** Put the piece that can be put somewhere there. */
export const place = (x: number, y: number): ScriptedShape => ({ at: 0, points: [], place: [x, y] });

/** Put a ready-made shape there, turned so many degrees counter-clockwise. */
export const stamp = (id: StampId, x: number, y: number, turn = 0, more: Partial<ScriptedShape> = {}): ScriptedShape => ({ at: 0, points: stampLine({ id, at: [x, y], turn }), ...more });

/** A zig-zag column: a compact way to draw a lot of ink (= a lot of weight). */
export function zigzag(x0: number, x1: number, y0: number, y1: number, rows: number): Vec[] {
  const pts: Vec[] = [];
  for (let i = 0; i <= rows; i++) {
    pts.push([i % 2 === 0 ? x0 : x1, y0 + ((y1 - y0) * i) / rows]);
  }
  return pts;
}

export function loop(cx: number, cy: number, r: number, n = 14): Vec[] {
  const pts: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}
