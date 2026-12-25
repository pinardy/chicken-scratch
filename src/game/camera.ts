import type { Game } from './engine';
import { BOARD_H } from './types';

/** How high up the screen the hen is kept, in metres from its bottom edge. */
const EYE = 6;
/** She can go this far up or down from there before the view comes along, so that it doesn't wobble with every hop. */
const SLACK = 1.5;
/** How quickly the view catches up: the share of the way it has gone after a second is 1 - e^-PACE. */
const PACE = 4;
/** Closer than this (metres) is there. */
const THERE = 0.01;

/**
 * Which part of a board that is taller than the screen is on it. It is only for looking: nothing on the board
 * knows about it. While a line is being drawn it holds still, or the line would run away from the finger.
 */
export class Camera {
  /** How far up the bottom of the screen is, in metres. */
  low = 0;

  constructor(private readonly height: number) {}

  /** The furthest up it goes. Zero if the whole board is on screen anyway. */
  get most(): number {
    return Math.max(0, this.height - BOARD_H);
  }

  /** Where it wants to be for this moment of the game. */
  private aim(game: Game): number {
    const hen = game.pieces.find((p) => p.def.skin === 'hen' || p.def.id === 'hen');
    if (!hen) return this.low;
    const { y } = hen.body.getPosition();
    const want = Math.min(this.low + EYE + SLACK, Math.max(this.low + EYE - SLACK, y));
    return this.keep(this.low + y - want);
  }

  private keep(low: number): number {
    return Math.min(this.most, Math.max(0, low));
  }

  /** Go straight there, as at the start of a level. */
  snap(game: Game): void {
    this.low = this.aim(game);
  }

  /** Move along for `dt` seconds. Returns true if the view changed. */
  follow(game: Game, dt: number): boolean {
    if (!this.most || game.stroke || game.pull) return false;
    const to = this.aim(game);
    const gap = to - this.low;
    if (gap === 0) return false;
    this.low = Math.abs(gap) < THERE ? to : this.low + gap * (1 - Math.exp(-PACE * dt));
    return dt > 0;
  }
}
