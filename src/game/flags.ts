import type { Body } from 'planck';
import type { LevelDef, PieceDef, Rect } from './types';

/**
 * Checkpoints: flags on the way up or down a tall board. One goes up when a hen gets to it, and stays up. All it does for the
 * board is to be looked at. Going back to one is a kind of undo, so that is in undo.ts.
 */

/** How long a flag takes to go up its pole (s). */
export const RAISE_TIME = 0.45;

export interface Flag {
  /** The area to get to. The pole stands in the middle of it. */
  area: Rect;
  /** `Flags.time` when a hen got there. */
  raisedAt: number | null;
}

/** Whether this piece is a hen, for the camera and the flags. */
export const isHen = (def: PieceDef) => def.shape.kind === 'ball' && def.skin === 'hen' && !def.rival;

export class Flags {
  readonly flags: Flag[];
  /** Seconds of simulation. */
  time = 0;
  /** How many are up. */
  reached = 0;

  private readonly hens: Body[];

  constructor({ checkpoints = [] }: LevelDef, pieces: Array<{ def: PieceDef; body: Body }>) {
    this.flags = checkpoints.map((area) => ({ area, raisedAt: null }));
    this.hens = pieces.filter((p) => isHen(p.def)).map((p) => p.body);
  }

  /** The one that went up last. */
  get last(): Flag | undefined {
    return this.flags.filter((f) => f.raisedAt !== null).sort((a, b) => b.raisedAt! - a.raisedAt!)[0];
  }

  /** True while one is on its way up. */
  get rising(): boolean {
    return this.flags.some((f) => f.raisedAt !== null && this.time - f.raisedAt < RAISE_TIME);
  }

  /** After a physics step. */
  after(dt: number, running: boolean): void {
    this.time += dt;
    if (!running) return;
    for (const f of this.flags) {
      if (f.raisedAt !== null || !this.hens.some((hen) => inside(hen, f.area))) continue;
      f.raisedAt = this.time;
      this.reached++;
    }
  }
}

function inside(body: Body, { x, y, w, h }: Rect): boolean {
  const p = body.getPosition();
  return body.isActive() && p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}
