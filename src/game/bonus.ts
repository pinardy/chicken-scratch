import { INK_CHOICES } from './inks';
import { dist, nearestOnPath, pathLength } from './geometry';
import type { Bonus, Cond, InkChoice, Vec } from './types';

/** How far a line may stray and still count as straight: a little, plus a share of its length (metres). */
const WOBBLE = 0.12;
const WOBBLE_SHARE = 0.04;
/** A circle's ends must meet within this many metres, or a tenth of the way round if that is more. */
const GAP = 0.4;
/** How round is round: 1 is a perfect circle, 0.79 a square, and a flattened loop is close to 0. */
const ROUND = 0.65;
/** A line may stick out of an area this far. It only absorbs rounding: areas are drawn up with room to spare. */
const AREA_SLACK = 0.05;

/** What the tracker needs to see of the game. */
interface Watched {
  time: number;
  check(c: Cond): boolean;
}

/**
 * Judges a level's extra challenge over one attempt. The engine reports every shape, pin and step, so the
 * verdict follows from the player's inputs and when they came, like everything else about an attempt.
 */
export class BonusTracker {
  /** Metres of ink in finished shapes. */
  ink = 0;
  shapes = 0;
  /** Every pin put in, including those taken out again. */
  pins = 0;
  /** Out of reach for the rest of this attempt. */
  missed = false;
  /** Only for `also`: it has happened. */
  done = false;

  constructor(readonly def: Bonus) {}

  /** What a win right now would be worth. */
  get met(): boolean {
    return !this.missed && (this.def.type !== 'also' || this.done);
  }

  /** A shape was finished: its line as drawn, and what it cost. */
  drew(line: Vec[], cost: number, ink: InkChoice): void {
    const b = this.def;
    this.ink += cost;
    this.shapes++;
    const broken =
      (b.type === 'dots' && !isDot(line)) ||
      (b.type === 'ink' && this.ink > b.max + 1e-6) ||
      (b.type === 'shapes' && this.shapes > b.max) ||
      (b.type === 'without' && ink === b.ink) ||
      (b.type === 'straight' && !isStraight(line)) ||
      (b.type === 'circles' && !isCircle(line)) ||
      (b.type === 'area' &&
        line.some(
          ([x, y]) =>
            x < b.rect.x - AREA_SLACK ||
            y < b.rect.y - AREA_SLACK ||
            x > b.rect.x + b.rect.w + AREA_SLACK ||
            y > b.rect.y + b.rect.h + AREA_SLACK,
        ));
    if (broken) this.missed = true;
  }

  pinned(): void {
    this.pins++;
    if (this.def.type === 'pins' && this.pins > this.def.max) this.missed = true;
  }

  /** After every step of a running attempt, before the win is judged. */
  step(game: Watched): void {
    const b = this.def;
    if (b.type === 'time' && game.time > b.max) this.missed = true;
    else if (b.type === 'avoid' && !this.missed && [b.cond].flat().some((c) => game.check(c))) this.missed = true;
    else if (b.type === 'also' && !this.done && [b.cond].flat().every((c) => game.check(c))) this.done = true;
  }
}

/** A tap that slipped a little is still a dot; the engine draws the same line. */
const isDot = (line: Vec[]) => line.length < 2 || pathLength(line) < 0.1;

/** Dots pass: there is nothing crooked about them. */
export function isStraight(line: Vec[]): boolean {
  if (isDot(line)) return true;
  const ends = [line[0], line[line.length - 1]];
  const across = dist(ends[0], ends[1]);
  const stray = Math.max(...line.map((p) => dist(p, nearestOnPath(p, ends))));
  return stray <= WOBBLE + WOBBLE_SHARE * across && pathLength(line) < 1.1 * across + WOBBLE;
}

export function isCircle(line: Vec[]): boolean {
  const gap = dist(line[0], line[line.length - 1]);
  const around = pathLength(line) + gap;
  if (around < 3 * GAP || gap > Math.max(GAP, around / 10)) return false;
  let area = 0;
  line.forEach(([x, y], i) => {
    const [nx, ny] = line[(i + 1) % line.length];
    area += (x * ny - nx * y) / 2;
  });
  return (4 * Math.PI * Math.abs(area)) / around ** 2 >= ROUND;
}

const count = (n: number) => ['no', 'one', 'two', 'three', 'four'][n] ?? String(n);

/** The challenge as the player reads it. */
export function bonusText(b: Bonus): string {
  switch (b.type) {
    case 'dots':
      return 'Use nothing but dots.';
    case 'ink':
      return `Use at most ${b.max} m of ink.`;
    case 'time':
      return `Do it within ${b.max} seconds.`;
    case 'shapes':
      if (b.max === 0) return 'Do it without drawing a thing.';
      return b.max === 1 ? 'Do it with a single shape.' : `Use at most ${count(b.max)} shapes.`;
    case 'pins':
      return b.max === 0 ? 'Do it without any pins.' : `Use only ${count(b.max)} ${b.max === 1 ? 'pin' : 'pins'}.`;
    case 'without':
      return `Do it without ${INK_CHOICES[b.ink].label.toLowerCase()}.`;
    case 'straight':
      return 'Draw only straight lines.';
    case 'circles':
      return 'Draw nothing but circles.';
    default:
      return b.text;
  }
}
