import type { DrawnShape } from '../engine';
import type { LevelDef, Vec } from '../types';
import { Attempt, type Input } from '../undo';
import type { Run } from './runs';

/**
 * The player's best run of a level, played again beside the attempt that is on the board: a second board that nobody
 * sees, whose hens and shapes are painted faintly over the real one (render/shadow.ts).
 *
 * It keeps time with the level's clock. That starts when the first shape lands, or with Let go on levels with pins, so
 * the shadow's first shape lands then as well, and each thing after that as many steps later as it did in the run.
 * Whatever the real board does, the shadow is only ever told what step it is:
 *
 *  - held still after an undo, or with the settings open, the clock stands still and so does the shadow;
 *  - fast-forward runs more steps to the frame, and it follows;
 *  - an undo or a restart puts the clock back, and the shadow starts over and catches up (`chase` stops when its time
 *    is up, and goes on from there when asked again).
 *
 * Nothing of it gets into the real board. It is an attempt of its own, as the ones that undo plays ahead are.
 */
export class Shadow extends Attempt {
  /**
   * Each shape as it lay when it landed, as lines on the board. For players who prefer less movement that is all
   * there is to see of the shadow until it is home.
   */
  readonly landed = new Map<DrawnShape, Vec[][]>();

  constructor(
    level: LevelDef,
    readonly run: Run,
  ) {
    super(level);
  }

  protected override repeat(input: Input): void {
    const had = this.drawn.length;
    super.repeat(input);
    for (const shape of this.drawn.slice(had)) this.landed.set(shape, linesOf(shape));
  }

  /** It has got to the end of the run, one way or the other, and stays as it is. */
  get done(): boolean {
    return this.status === 'won' || this.status === 'lost';
  }

  /** Play on until the clock shows `step`, or the run is over. False if `until` (as performance.now() tells it) came first. */
  chase(step: number, until = Infinity): boolean {
    const { inputs } = this.run;
    for (;;) {
      const next = inputs[this.inputs.length];
      if (next?.step === this.steps) this.repeat(next);
      // A run that never gets going would never get anywhere either.
      else if (this.steps >= step || this.status !== 'running') break;
      else {
        this.step();
        if (performance.now() > until) return this.steps >= step;
      }
    }
    return true;
  }

  /** Whether the run came out as it says: won at that very step, with that many shapes. Ask once `chase(run.steps)` is through. */
  get faithful(): boolean {
    return this.status === 'won' && this.steps === this.run.steps && this.result().shapes === this.run.shapes;
  }
}

/** Where a drawn shape is right now: one line, or one for each piece of a rope that has come apart. */
export function linesOf(shape: DrawnShape): Vec[][] {
  const at = (body: DrawnShape['body'], [x, y]: Vec): Vec => {
    const p = body.getPosition();
    const [c, s] = [Math.cos(body.getAngle()), Math.sin(body.getAngle())];
    return [p.x + x * c - y * s, p.y + x * s + y * c];
  };
  const ropes = shape.ropes ?? (shape.rope ? [shape.rope] : null);
  if (!ropes) return [shape.points.map((p) => at(shape.body, p))];
  return ropes.map(({ links }) => [...links.map((l) => at(l.body, l.a)), at(links[links.length - 1].body, links[links.length - 1].b)]);
}

/**
 * Play a run through to see that it still wins as it did. The engine does the same thing every time, but it may not be
 * the engine the run was made with, or the lines may have been written down too coarsely. True or false once that is
 * known, null if `until` came first: then ask again with the same shadow.
 */
export function proves(shadow: Shadow, until = Infinity): boolean | null {
  try {
    return shadow.chase(shadow.run.steps, until) ? shadow.faithful : null;
  } catch {
    // What was saved may be anything at all.
    return false;
  }
}
