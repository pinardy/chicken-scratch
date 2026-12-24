import type { DrawnShape } from './engine';
import { bodiesOf } from './stroke';

/**
 * The eraser. The engine makes one only on levels with `erasers`, which is how many of the drawn shapes may be rubbed
 * out again, one at a time.
 *
 * A shape that is rubbed out is off the board there and then: what lay on it falls, what was tied to it comes loose, and
 * no condition is true of it any more. It stays used, though. It counts as a shape, and its ink doesn't go back in the
 * pot. Chicken wire keeps the eraser out as it does the pen, so a shape can't be rubbed out from behind it.
 */

/** How long the crumbs take to fall (s). */
export const CRUMB_TIME = 0.6;

export class Eraser {
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** What has been rubbed out, and when. */
  readonly rubbed: Array<{ shape: DrawnShape; at: number }> = [];

  constructor(private readonly most: number) {}

  /** How many more shapes can go. */
  get left(): number {
    return this.most - this.rubbed.length;
  }

  /** True while there are crumbs in the air. */
  get crumbling(): boolean {
    return this.rubbed.some(({ at }) => this.time - at < CRUMB_TIME);
  }

  before(dt: number): void {
    this.time += dt;
  }

  /** Take a shape off the board. It keeps its place in the list of drawn shapes, which others count by. */
  rub(shape: DrawnShape): boolean {
    if (shape.gone || this.left <= 0) return false;
    shape.gone = shape.rubbed = true;
    this.rubbed.push({ shape, at: this.time });
    const bodies = bodiesOf(shape);
    for (const body of bodies) {
      for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
      // A joint to something that isn't there holds nothing, so whatever hung on it is free to go.
      for (let j = body.getJointList(); j; j = j.next ?? null) j.other?.setAwake(true);
    }
    for (const body of bodies) {
      body.setActive(false);
      body.setAwake(false);
    }
    return true;
  }
}
