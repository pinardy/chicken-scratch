import type { LevelDef, Vec } from '../../game/types';
import { button, chick, corn, crate, dominoes, egg, fire, gate, hay, hen, iron, makeBoard, queue, shelf, slope, straws, trampoline, type Part } from './kit';
import { surpriseId } from './store';

/**
 * Surprise boards: the same number gives the same board on every device, so one can be named to a friend.
 *
 * Every board is a zigzag. A storey runs from one wall to a gap at the other, and what goes over its edge there lands at
 * the start of the next one down, which runs the other way. Each storey is one of a few kinds that are known to hand a
 * chain on, and to stand still until it comes.
 */

type Rnd = () => number;
/** Mulberry32: small, and the same everywhere. */
function dice(seed: number): Rnd {
  let s = Math.imul(seed, 0x9e3779b1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const oneOf = <T,>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

/** Where a storey ends and the gap begins, and where the ramp that things land on goes over into the flat. */
const EDGE = 8.1;
const RAMP = 1.9;

/**
 * Things that fall over one after the other, and somebody on a box at the edge for the last of them to push. (On the
 * floor they would only come to be leant on.) All as if it ran to the right.
 */
function row(rnd: Rnd, from: number, top: number, last = false): Part[] {
  const w = 0.7;
  const x = EDGE - w / 2 - 0.05;
  const end = [oneOf(rnd, [crate, crate, hay])(x, top, w), oneOf(rnd, last ? [hen, chick, egg] : [hen, hen, iron])(x + 0.1, top + w)];
  const to = x - w / 2 - 0.35;
  const h = 1.25 + 0.2 * rnd();
  const n = Math.round((to - from) / (0.55 * h)) + 1;
  const kind = rnd();
  if (kind < 0.25) return [...straws(from, to, n, top, h), ...end];
  if (kind < 0.6) return [...dominoes(from, to, n, top, h), ...end];
  // Each a little taller than the one before.
  return [...dominoes(from, to, n, top).flatMap(({ x }, i) => dominoes(x, x, 1, top, 1 + (0.45 * i) / (n - 1))), ...end];
}

const ramp = (top: number): Part => slope([0, top + 0.75], [RAMP, top]);
const flat = (from: number, top: number): Part => shelf((from + EDGE) / 2, top, EDGE - from);

/** A button to land on, and a queue on a slope behind the gate it opens. */
function sluice(rnd: Rnd, top: number, id: string): Part[] {
  const [from, to]: [Vec, Vec] = [[2.7, top + 0.95], [EDGE, top - 0.1]];
  const at = 5.2 + 0.8 * rnd();
  const y = from[1] + ((at - from[0]) * (to[1] - from[1])) / (to[0] - from[0]);
  const waiting = Array.from({ length: 2 + Math.floor(rnd() * 2) }, () => oneOf(rnd, [hen, iron, hen])(0, 0, 0.34));
  return [
    shelf(1.25, top + 1, 2.5), button(1.3, top + 1, id, 1, 1.9),
    slope(from, to), gate(id, at, y + 0.5, 0.22, 0.95, [at, y + 1.45]), ...queue(from, to, at - 0.11, waiting),
  ];
}

/** The ground: whatever is left over ends up here. */
function ground(rnd: Rnd): Part[] {
  const kind = rnd();
  const h = 1.1 + 0.2 * rnd();
  if (kind < 0.35) return [slope([0, 0.75], [RAMP, 0]), ...straws(2.5, 7, 7, 0, h), fire(8.6, 0, 1.2)];
  if (kind < 0.7) return [slope([0, 0.75], [RAMP, 0]), ...dominoes(2.5, 6.8, 7, 0, h), egg(7.5, 0), crate(8.7, 0, 1), chick(8.7, 1)];
  return [trampoline(1.2, 0, 2, 5, -12), ...[4, 5.6].flatMap((x) => [crate(x, 0, 0.9), oneOf(rnd, [chick, egg])(x, 0.9)]), ...dominoes(7, 9.2, 4, 0, h)];
}

const mirrored = (p: Part): Part => ({
  ...p,
  x: 10 - p.x,
  ...(p.angle ? { angle: -p.angle } : {}),
  ...(p.gate ? { gate: { ...p.gate, to: [10 - p.gate.to[0], p.gate.to[1]] as Vec } } : {}),
});

export function surpriseBoard(seed: number): LevelDef {
  const rnd = dice(seed);
  const flip = rnd() < 0.5;
  const parts: Part[] = [];
  const lay = (storey: Part[], i: number) => parts.push(...((i % 2 === 1) === flip ? storey : storey.map(mirrored)));

  const tops = [11, 7.4, 3.8];
  let sluices = 0;
  tops.forEach((top, i) => {
    if (i > 0 && rnd() < 0.45) lay(sluice(rnd, top, `gate-${++sluices}`), i);
    else if (i > 0) lay([ramp(top), flat(RAMP, top), ...row(rnd, RAMP + 0.5, top, i === 2)], i);
    else lay([flat(0.6, top), ...row(rnd, 1.1 + rnd(), top)], i);
    // In the gap, for whoever falls past.
    if (rnd() < 0.6) lay([corn(9 + 0.3 * rnd(), top - 0.9)], i);
  });
  lay(ground(rnd), tops.length);

  return makeBoard(surpriseId(seed), { title: `No. ${seed}`, metres: 2 + Math.floor(rnd() * 3) * 0.5, ink: oneOf(rnd, [undefined, undefined, undefined, 'bouncy', 'ice']) }, parts);
}
