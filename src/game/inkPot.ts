import { dist, lerp, pathLength } from './geometry';
import type { Vec } from './types';

/** Closer to empty than this counts as empty (metres). It only absorbs rounding. */
const DREGS = 1e-6;

/**
 * The ink on a level with an `inkLimit`: one pot, shared by every shape in the attempt, whatever ink
 * each is drawn with. Only drops of ink on the board can fill it up again, and then beyond where it began.
 *
 * A line costs the length of the shape it turns into, so ink spent is weight gained and a shaky hand
 * pays nothing extra. That means measuring the smoothed line (`smooth`) as it grows, not the raw path of
 * the pointer: otherwise the gauge would show one price while drawing and another afterwards.
 */
export class InkPot {
  /** Spent on finished shapes, less what has been poured in. Never given back, even if the shape leaves the board. */
  private spent = 0;
  /** What the line in progress costs so far. Undo sets it when it draws a line again. */
  pending = 0;
  /** What a metre of the line in progress costs, and the least it does: other than 1 and a dot only with a thick or a thin pen (nibs.ts). */
  private rate = 1;
  private least: number;

  constructor(
    private readonly limit: number,
    /** The least any shape costs: what a dot weighs, in metres of line. */
    private readonly dot: number,
    private readonly smooth: (path: Vec[]) => Vec[],
  ) {
    this.least = dot;
  }

  /** Metres left, counting the line in progress. */
  get left(): number {
    return Math.max(0, this.limit - this.spent - this.pending);
  }

  /** Not enough left for even a dot. */
  get dry(): boolean {
    return this.left < this.dot - DREGS;
  }

  /** Not even for a dot that costs this much: the small one of a thin pen, say. */
  dryFor(dot: number): boolean {
    return this.left < dot - DREGS;
  }

  /** Begin a line. It costs a dot until it is longer than one is worth. With another pen a metre costs `rate` metres, and a dot `dot`. */
  begin(rate = 1, dot = this.dot): boolean {
    if (this.dryFor(dot)) return false;
    [this.rate, this.least] = [rate, dot];
    this.pending = dot;
    return true;
  }

  /** How much of the way from the end of the line to `q` there is ink for, from 0 to 1. */
  reach(line: Vec[], q: Vec): number {
    if (this.left <= DREGS) return 0;
    const budget = this.limit - this.spent;
    const from = line[line.length - 1];
    const cost = (t: number) => pathLength(this.smooth([...line, lerp(from, q, t)])) * this.rate;
    if (cost(1) <= budget) return 1;
    let lo = 0;
    let hi = 1;
    while ((hi - lo) * dist(from, q) > DREGS) {
      const mid = (lo + hi) / 2;
      if (cost(mid) <= budget) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** The line has grown. It never gets cheaper again, so the gauge only ever drains. */
  charge(line: Vec[]): void {
    const cost = Math.max(this.pending, pathLength(this.smooth(line)) * this.rate);
    this.pending = Math.min(cost, this.limit - this.spent);
    if (this.left <= DREGS) this.pending = this.limit - this.spent;
  }

  /** The line was cut shorter just as it was finished. Only what is left of it is paid for. */
  recharge(line: Vec[], rate = this.rate, dot = this.least): void {
    [this.rate, this.least] = [rate, dot];
    this.pending = this.least;
    this.charge(line);
  }

  /** The line has become a shape. */
  commit(): void {
    this.spent += this.pending;
    this.pending = 0;
    [this.rate, this.least] = [1, this.dot];
  }

  /** Some more ink is poured in, up to what the pot holds. No level does this, but the endless climb does. */
  refill(metres: number): void {
    this.spent = Math.max(0, this.spent - metres);
  }

  /** The same out of a drop on the board (see drops.ts). All of it goes in, however much there is by then. */
  pour(metres: number): void {
    this.spent -= metres;
  }

  /** The line was given up, so its ink goes back in the pot. */
  refund(): void {
    this.pending = 0;
    [this.rate, this.least] = [1, this.dot];
  }
}
