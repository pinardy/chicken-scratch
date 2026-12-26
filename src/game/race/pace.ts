import type { Attempt } from '../undo';
import type { Run } from './runs';
import { Shadow } from './shadow';

/** The shadow's own steps get this long (ms) in a frame. If that is not enough it falls behind for a while, and is not shown until it is back. */
export const BUDGET = 6;
/** Shown all the same if it is no more than this many steps behind, as it may be for a frame or two while time flies. */
const NEAR = 6;
/**
 * A second board doubles the work of a step, and what that does to the game is plain from how long its frames take.
 * One that takes longer than this (ms) is one the player sees: fewer than 40 to the second. When more than a quarter of
 * the frames are like that twice running, forty frames at a time while the shadow is running (a second and a half to
 * three seconds), the device can't afford both boards here, and the shadow is put away instead of the game being left
 * to stutter. A hiccup that passes does not count.
 */
export const LONG_FRAME = 25;
const TOO_MANY = 0.25;
const WINDOW = 40;
const WINDOWS = 2;

/** Keeps a shadow in step with the attempt on the board, frame by frame, through undo and restart. */
export class Pace {
  /** The second board, once the level's clock has started. */
  shadow: Shadow | null = null;
  /** This device has turned out too slow for it here. There is no shadow from then on. */
  slow = false;
  /** When the frame before this one was, if the shadow was running then. */
  private last: number | null = null;
  /** Frames in the window so far, how many of them were long, and how many windows on end have had too many. */
  private frames = 0;
  private long = 0;
  private bad = 0;

  constructor(readonly run: Run) {}

  /**
   * Once a frame: bring the shadow to where the clock of `game` is, as far as `budget` ms go. Returns it if it is
   * there, or as good as, and so can be shown; null if there is nothing to show right now. `now` is when the frame is (ms).
   */
  follow(game: Attempt, now = performance.now(), budget = BUDGET): Shadow | null {
    const before = this.last;
    this.last = null;
    // The level's clock has yet to start, and so has the shadow. A replay is not raced.
    if (this.slow || game.status === 'ready' || game.playback) {
      this.shadow = null;
      return null;
    }
    // After an undo the clock is behind the shadow, which can only go forwards: it starts over, and catches up.
    if (!this.shadow || this.shadow.steps > game.steps) this.shadow = new Shadow(game.level, this.run);
    const { shadow } = this;
    if (shadow.done) return shadow;
    const from = shadow.steps;
    const near = game.steps - from <= NEAR;
    // Also when it is there already: what the run did at this step may still be to do.
    shadow.chase(game.steps, performance.now() + budget);
    // Only frames in which both boards went a step or two say what the two of them cost. Catching up is extra.
    if (near && shadow.steps > from) {
      if (before !== null) this.note(now - before);
      this.last = now;
    }
    if (this.slow) return (this.shadow = null);
    return game.steps - shadow.steps <= NEAR ? shadow : null;
  }

  private note(frame: number): void {
    this.frames++;
    if (frame > LONG_FRAME) this.long++;
    if (this.frames < WINDOW) return;
    this.bad = this.long > TOO_MANY * WINDOW ? this.bad + 1 : 0;
    this.frames = this.long = 0;
    this.slow = this.bad >= WINDOWS;
  }
}
