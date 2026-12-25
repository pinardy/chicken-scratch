import type { Body, World } from 'planck';
import type { DrawnShape, Pin } from './engine';
import { takeAway } from './fire';
import type { Honey } from './honey';
import { heldTo, undoJoint } from './joints';
import type { Pond } from './pond';
import type { Ropes } from './rope';
import { HALF, bodiesOf } from './stroke';
import type { InkChoice } from './types';

/**
 * Vanishing ink. The engine makes a Vanish only on levels that offer it.
 *
 * A line in this ink is plain ink for as long as it lasts, and that is the same for every one: LASTS seconds from when
 * it was put down, or from when the player let go if the board was held still then. After that it is off the board
 * there and then, like a shape that is rubbed out: what lay on it falls, and what was pinned, tied or stuck to it comes
 * loose. It stays used: it counts as a shape, and its ink doesn't go back in the pot.
 *
 *  - Its time only runs while the attempt does. When the board waits for the player, so does the ink, and once the
 *    attempt is won or lost what is still there stays.
 *  - Cut or burnt in two, all that is left of it goes at the same moment.
 */

/** How long a line lasts (s). */
export const LASTS = 4;
/** For this long before it goes (s) it says so. */
export const LAST_CALL = 1;
/** How long the puff hangs in the air (s). */
export const POOF_TIME = 0.7;

const LASTS_STEPS = Math.round(LASTS * 60);

/** What Vanish needs of the game. */
interface Board {
  readonly world: World;
  readonly drawn: DrawnShape[];
  readonly pins: Pin[];
  readonly pond: Pond | null;
  readonly ropes: Ropes | null;
  readonly honey: Honey | null;
}

export class Vanish {
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** What has gone lately, and when. */
  readonly poofs: Array<{ shape: DrawnShape; at: number }> = [];
  /** How many lines have gone, for the sound. */
  count = 0;
  /** Physics steps of the attempt. */
  private steps = 0;

  constructor(private readonly board: Board) {}

  /** When a shape that is put down now will go, by the clock in here. */
  dueFor(ink: InkChoice): number | undefined {
    return ink === 'vanish' ? this.steps + LASTS_STEPS : undefined;
  }

  /** Seconds that a shape has left. Infinite for what stays. */
  left({ goes }: DrawnShape): number {
    return goes === undefined ? Infinity : Math.max(0, goes - this.steps) / 60;
  }

  /** True while something is still to go, so the board has not settled yet, however quiet it is. */
  get pending(): boolean {
    return this.board.drawn.some((d) => d.goes !== undefined && !d.gone);
  }

  /** True while there is a puff in the air. */
  get puffing(): boolean {
    return this.poofs.some(({ at }) => this.time - at < POOF_TIME);
  }

  /** First thing in a step, so that all of the step goes by what is still there. */
  before(dt: number, running: boolean): void {
    this.time += dt;
    if (!running) return;
    for (const d of this.board.drawn) if (d.goes !== undefined && !d.gone && this.steps >= d.goes) this.go(d);
    this.steps++;
  }

  private go(shape: DrawnShape): void {
    const { board } = this;
    shape.gone = true;
    for (const body of bodiesOf(shape)) {
      board.honey?.free(body);
      for (const { joint } of heldTo(board, body)) undoJoint(board, joint, body);
      board.pond?.reshape(body, [], HALF);
      takeAway(body);
    }
    this.poofs.push({ shape, at: this.time });
    if (this.poofs.length > 12) this.poofs.shift();
    // The halves of a line go together, and make one sound.
    if (!shape.half) this.count++;
  }

  /** Free play goes on with another board, of which `twin` finds the bodies. What was put down keeps its hour. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Vanish;
    this.steps = old.steps;
    this.time = old.time;
    this.count = old.count;
    this.poofs.push(...old.poofs);
    for (const was of old.board.drawn) {
      const now = this.board.drawn.find((d) => d.body === twin(was.body));
      if (now) now.goes = was.goes;
    }
  }
}
