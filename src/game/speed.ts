import type { Attempt } from './undo';

/** How much faster things go while the player has them hurry. */
export const FAST = 3;
/** No more time than this (ms) goes into a frame's extra steps. A slow phone then speeds up less, instead of choking. */
const BUDGET = 8;
/** A press shorter than this (ms) is a tap, which keeps it on. A longer one is on for as long as it lasts. */
export const TAP = 300;

/** Whether there is anything to hurry along. Not under a line being drawn, which would have its landing place run away. */
export function canHurry(game: Attempt): boolean {
  if (game.playback) return game.status !== 'won';
  return game.status === 'running' && !game.waiting && !game.stroke;
}

/**
 * Like `game.advance(dt)`, but for several times as much. The physics steps are the very same ones, only more of
 * them per frame, so how an attempt turns out never depends on how fast it was watched.
 */
export function hurry(game: Attempt, dt: number, clock: () => number = () => performance.now()): void {
  const start = clock();
  game.advance(dt);
  for (let i = 1; i < FAST && canHurry(game) && clock() - start < BUDGET; i++) game.advance(dt);
}

/**
 * The fast-forward button and key: hold to hurry, tap to keep hurrying until the next tap. `change` is told when it
 * goes on or off.
 */
export class Throttle {
  /** When the press that turned it on began. Null once it stays on by itself, or is off. */
  private since: number | null = null;
  on = false;

  constructor(private readonly change: (on: boolean) => void) {}

  press(now: number): void {
    // The tap that ends it.
    if (this.on && this.since === null) return this.off();
    if (this.on) return;
    this.since = now;
    this.set(true);
  }

  release(now: number): void {
    if (this.since === null) return;
    if (now - this.since < TAP) this.since = null;
    else this.off();
  }

  /** On until turned off, or off: for a press with no telling how long it is, as from a screen reader. */
  toggle(): void {
    if (this.on) return this.off();
    this.since = null;
    this.set(true);
  }

  off(): void {
    this.since = null;
    if (this.on) this.set(false);
  }

  private set(on: boolean): void {
    this.on = on;
    this.change(on);
  }
}
