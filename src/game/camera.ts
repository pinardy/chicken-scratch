import type { Game } from './engine';
import { isHen } from './flags';
import { BOARD_H, type Status, type Vec } from './types';

/** How high up the screen the hen is kept, in metres from its bottom edge. */
const EYE = 6;
/** She can go this far up or down from there before the view comes along, so that it doesn't wobble with every hop. */
const SLACK = 1.5;
/** How quickly the view catches up: the share of the way it has gone after a second is 1 - e^-PACE. */
const PACE = 4;
/** It hurries when she gets nearer to the edge of the screen than this (metres). */
const NEAR_EDGE = 1.5;
/** Closer than this (metres) is there. */
const THERE = 0.01;
/** After the player has had a look around, the view stays there for at least this long (s). */
const LINGER = 1;
/** Then it goes back to the hen as soon as she has gone this far (m) from where she lay. */
const STIRRED = 0.5;
/** If she was on the move all along it takes this much, or nobody could look ahead while she rolls to and fro. */
const FAR_OFF = 3.5;
/** Room left above and below something that is shown (m). There is more above it, for the note that goes with it. */
const ABOVE = 2.6;
const BELOW = 1;

/** Where the player is looking, if that isn't at the hen. */
interface Look {
  /** Where the view is going, as for `low`. */
  to: number;
  /** How long it has been there, or on the way (s). */
  time: number;
  /** Where the hen was, whether she lay still, and how many flags were up. */
  hen: Vec | null;
  still: boolean;
  flags: number;
  status: Status;
}

/**
 * Which part of a board that is taller than the screen is on it. It is only for looking: nothing on the board
 * knows about it. While a line is being drawn it holds still, or the line would run away from the finger.
 *
 * It goes along with the hen, until the player has a look around or is shown something. Then it stays with that until
 * something happens to her.
 */
export class Camera {
  /** How far up the bottom of the screen is, in metres. */
  low = 0;
  /** For people who prefer less motion: no gliding. It cuts to the hen when she is about to leave the screen. */
  calm = false;

  private look: Look | null = null;

  constructor(private readonly height: number) {}

  /** The furthest up it goes. Zero if the whole board is on screen anyway. */
  get most(): number {
    return Math.max(0, this.height - BOARD_H);
  }

  /** Where it wants to be for this moment of the game. */
  private aim(game: Game): number {
    const at = henAt(game);
    if (!at) return this.low;
    const y = at[1];
    const want = Math.min(this.low + EYE + SLACK, Math.max(this.low + EYE - SLACK, y));
    return this.keep(this.low + y - want);
  }

  private keep(low: number): number {
    return Math.min(this.most, Math.max(0, low));
  }

  /** Go straight there, as at the start of a level. */
  snap(game: Game): void {
    this.look = null;
    this.low = this.keep((henAt(game)?.[1] ?? 0) - EYE);
    const ys = game.status === 'ready' ? game.level.guide?.map((p) => p[1]) : undefined;
    if (!ys) return;
    this.show(game, Math.min(...ys), Math.max(...ys));
    this.low = this.look!.to;
  }

  /** Go back to following the hen. */
  release(): void {
    this.look = null;
  }

  /** Another attempt has taken over, as after an undo. The view stays where it is, or goes on to the hen from there. */
  meet(game: Game): void {
    if (this.look) this.look = this.lookAt(game, this.look.to);
  }

  private lookAt(game: Game, to: number): Look {
    return { to: this.keep(to), time: 0, hen: henAt(game), still: atRest(game), flags: game.flags?.reached ?? 0, status: game.status };
  }

  /** The player looks up by `by` metres, or down. With `now` the view is there at once, as under a finger. */
  move(game: Game, by: number, now = false): void {
    if (!this.most || game.stroke) return;
    this.look = this.lookAt(game, (now ? this.low : (this.look?.to ?? this.low)) + by);
    if (now || this.calm) this.low = this.look.to;
  }

  /** Get everything from `bottom` to `top` on screen, going no further than that takes. */
  show(game: Game, bottom: number, top: number): void {
    const from = top + ABOVE - BOARD_H;
    const upTo = bottom - BELOW;
    const to = from > upTo ? (from + upTo) / 2 : Math.min(upTo, Math.max(from, this.low));
    this.look = this.lookAt(game, to);
  }

  /** Whether something has happened that the player will want to see more than what they were looking at. */
  private missing(game: Game, { hen, still, flags, status, time }: Look): boolean {
    if ((game.status !== status && game.status !== 'running') || (game.flags?.reached ?? 0) > flags) return true;
    if (time < LINGER) return false;
    const now = henAt(game);
    if (!now || !hen) return false;
    const [dx, dy] = [Math.abs(now[0] - hen[0]), Math.abs(now[1] - hen[1])];
    return still ? Math.max(dx, dy) > STIRRED : dy > FAR_OFF;
  }

  /** Move along for `dt` seconds. Returns true if the view changed. */
  follow(game: Game, dt: number): boolean {
    if (!this.most || game.stroke || game.pull) return false;
    const { look } = this;
    if (look) {
      look.time += dt;
      // She has come to rest since. From here on a little is enough.
      if (!look.still && atRest(game)) Object.assign(look, { still: true, hen: henAt(game) });
      if (this.missing(game, look)) this.look = null;
    }
    const to = this.look?.to ?? this.aim(game);
    const gap = to - this.low;
    if (gap === 0 || dt <= 0) return false;
    if (this.calm) return this.cut(game);
    let pace = PACE;
    if (!this.look) {
      const y = henAt(game)?.[1] ?? this.low + EYE;
      pace += 4 * Math.max(0, this.low + NEAR_EDGE - y, y - (this.low + BOARD_H - NEAR_EDGE));
    }
    this.low = Math.abs(gap) < THERE ? to : this.low + gap * (1 - Math.exp(-pace * dt));
    return true;
  }

  private cut(game: Game): boolean {
    const was = this.low;
    if (this.look) this.low = this.look.to;
    else {
      const y = henAt(game)![1];
      // Low on the screen if she goes up and high if she goes down, so that the next cut is a long way off.
      if (y > this.low + BOARD_H - NEAR_EDGE) this.low = this.keep(y - NEAR_EDGE - SLACK);
      else if (y < this.low + NEAR_EDGE) this.low = this.keep(y - BOARD_H + NEAR_EDGE + 2 * SLACK);
    }
    return this.low !== was;
  }
}

const theHen = (game: Game) => game.pieces.find((p) => isHen(p.def) || p.def.id === 'hen')?.body;

function henAt(game: Game): Vec | null {
  const p = theHen(game)?.getPosition();
  return p ? [p.x, p.y] : null;
}

function atRest(game: Game): boolean {
  if (game.status === 'ready' || game.settledFor > 0) return true;
  const v = theHen(game)?.getLinearVelocity();
  return !v || Math.hypot(v.x, v.y) < 0.05;
}
