import type { Vec } from './types';

/**
 * Fog. On a level with `fog` the player gets that many seconds to look at the board, and then draws from memory.
 *
 * It is only about what can be seen, in real seconds and not in those of the simulation, which knows nothing of it. So nothing here
 * is part of an attempt, and undo and replays have nothing to repeat. The rules, kept to what a player can guess:
 *  - It comes in when the time to look is up, or as soon as the player begins to draw, whichever is first.
 *  - It lifts for good once things start to move: with the first shape, or on pin levels with Let go.
 *  - What the player has drawn lies on top of it, and so do hints.
 *  - Light keeps it away, as far as it reaches (lights.ts), and a line that runs into something shows that bit for a moment.
 *  - Another look is to be had for the asking, as often as wanted. Starting again and undoing the first shape give one as well.
 *  - While a sheet lies over the game the time to look stands still, and the fog hides the board.
 */

/** How long it takes to come in and to lift (s). */
const COMES = 0.7;
const LIFTS = 0.7;
/** How far around it a bump clears the fog (m), and for how long (s). */
export const BUMP = 0.95;
const BUMP_LASTS = 1.3;
/** It drifts in steps, so many a second. It goes so slowly that nobody sees them. */
const DRIFT = 8;

/** What there is to paint. */
export interface FogLook {
  /** From 0, where there is none, to 1, where it covers the board. */
  thick: number;
  /** Where a line has just run into something, and how much of that is left to see, from 1 to 0. */
  bump: { at: Vec; left: number } | null;
}

/** What it goes by. Any Attempt will do, and so will a Game. */
interface Board {
  readonly level: { fog?: number };
  readonly status: string;
  readonly playback?: boolean;
  readonly stroke: Vec[] | null;
  readonly strokeBlocked: boolean;
  readonly inkOut: boolean;
  readonly pull: unknown;
  readonly drawn: ReadonlyArray<{ half?: boolean }>;
  readonly pins: readonly unknown[];
}

/** The fog over one attempt. */
export class FogWatch {
  /** Seconds left to look, and how long it is until they begin to count. */
  private left: number;
  private pause = 0;
  private thick = 0;
  private bump: FogLook['bump'] = null;
  private denied: Vec | null = null;
  /** What the player had done and had in hand when the look began. Anything more ends it. */
  private from: string;
  private covered = false;

  constructor(private readonly game: Board) {
    this.from = this.doings(false);
    // Lines that are there from the start are no beginning.
    const begun = game.drawn.some((d) => !d.half);
    this.left = begun ? 0 : game.level.fog!;
    if (this.waits && begun) this.thick = 1;
  }

  /** Whether nothing has moved yet. After that there is no fog any more. */
  private get waits(): boolean {
    return this.game.status === 'ready';
  }

  /** Whole seconds left to look, or null if that is over. */
  get seconds(): number | null {
    return this.waits && this.left > 0 ? Math.ceil(this.left) : null;
  }

  /** The player has to go by memory now. */
  get isIn(): boolean {
    return this.waits && this.left <= 0;
  }

  /** Look again, for as long as the first time. */
  again(): void {
    if (!this.isIn) return;
    this.left = this.game.level.fog!;
    this.from = this.doings(false);
  }

  /** Something is in the way of looking for this long (s): the sign that says it is a boss. */
  hold(seconds: number): void {
    this.pause = seconds;
  }

  /** Real time goes by. `denied` is where a line was refused last, and `held` whether something is in hand that is about to be put down. */
  step(dt: number, { denied, held = false, still = false }: { denied?: Vec; held?: boolean; still?: boolean } = {}): void {
    this.covered = false;
    if (this.waits && this.left > 0) {
      if (this.doings(held) !== this.from) this.left = 0;
      else if (this.pause > 0) this.pause -= dt;
      else this.left = Math.max(0, this.left - dt);
    }
    const by = still ? 1 : dt / (this.isIn ? COMES : LIFTS);
    this.thick = this.isIn ? Math.min(1, this.thick + by) : Math.max(0, this.thick - by);

    if (this.bump && (this.bump.left -= dt / BUMP_LASTS) <= 0) this.bump = null;
    const { stroke, strokeBlocked, inkOut } = this.game;
    if (denied && denied !== this.denied) this.bump = { at: denied, left: 1 };
    else if (stroke && strokeBlocked && !inkOut) this.bump = { at: stroke[stroke.length - 1], left: 1 };
    this.denied = denied ?? null;
    if (!this.isIn) this.bump = null;
  }

  /** A sheet lies over the game. True if the board has to be painted again for it. */
  cover(): boolean {
    if (this.covered || !this.waits) return false;
    return (this.covered = true);
  }

  /** What to paint, or undefined if there is no fog about. */
  get look(): FogLook | undefined {
    const thick = this.covered ? 1 : this.thick;
    return thick > 0 ? { thick, bump: this.covered ? null : this.bump } : undefined;
  }

  /** Changes whenever it looks different. `clock` is that of the overlay, which stands still for people who prefer less motion. */
  notch(clock: number): string {
    const { look } = this;
    return look ? `${look.thick} ${look.bump?.at ?? ''} ${look.bump ? Math.ceil(look.bump.left * 12) : ''} ${driftOf(clock)}` : '';
  }

  private doings(held: boolean): string {
    const { stroke, pull, drawn, pins } = this.game;
    return [Boolean(stroke), Boolean(pull), drawn.length, pins.length, held].join(' ');
  }
}

export const driftOf = (clock: number): number => Math.floor(clock * DRIFT) / DRIFT;

const watches = new WeakMap<Board, FogWatch>();

/** The fog over this attempt, or null on a level without any. A replay has none either. */
export function fogOf(game: Board): FogWatch | null {
  if (game.level.fog === undefined || game.playback) return null;
  let watch = watches.get(game);
  if (!watch) watches.set(game, (watch = new FogWatch(game)));
  return watch;
}

/** What a screen reader is told about it. */
export const describeFog = (seconds: number): string =>
  `Fog comes in after ${seconds} ${seconds === 1 ? 'second' : 'seconds'} and hides the board, until things start to move. Only what is near a light can still be seen, and what you draw.`;
