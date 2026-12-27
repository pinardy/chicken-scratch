import type { Body, Contact } from 'planck';
import type { Game } from './engine';
import { takeAway } from './fire';
import type { PieceDef, Vec } from './types';

/**
 * Drops of ink on the board, which fill the pot up again. The engine calls `after` following every physics step; levels with none of them never
 * create a Drops at all.
 *
 * The rules, so that a player can plan around them:
 *  - Whatever moves and touches a drop takes it: a hen, a chick, a ball, a loose plank, anything that has been drawn. It isn't slowed down by it.
 *  - What only goes to and fro on the board, such as a fox on his round or a gate, leaves it be, and so does wind, water and light.
 *  - The ink is in the pot at once, for the very next line and for the one being drawn. The pot may hold more than it began with.
 *  - Each drop is there once. It hangs where it is until then.
 *  - The pen stops at a drop as it does at a wall. So a line can't be drawn through one, but it can fall on one.
 *  - A drop is a circle to whatever touches it: the dashed one around it.
 */

/** How long a drop can still be seen on its way into the pot (s). */
export const GULP_TIME = 0.9;

export interface Drop {
  def: PieceDef;
  body: Body;
  at: Vec;
  /** How many metres of line are in it. */
  ink: number;
  /** `Drops.time` when it was taken. */
  takenAt: number | null;
}

export const isDrop = (def: PieceDef): boolean => Boolean(def.inkDrop) && def.shape.kind === 'ball';

/** How much there is in a drop, or in the pot, in as few digits as it takes. */
export const metresOf = (ink: number): string => `${+ink.toFixed(1)}`;

export class Drops {
  readonly drops: Drop[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often a drop has been taken, for the sounds. */
  readonly count = { dropsTaken: 0 };

  private readonly byBody = new Map<Body, Drop>();
  /** Those that something has just touched. */
  private readonly met = new Set<Drop>();

  constructor(
    game: Game,
    private readonly pour: (metres: number) => void,
  ) {
    for (const { def, body } of game.pieces) {
      if (!isDrop(def)) continue;
      const drop: Drop = { def, body, at: [def.x, def.y], ink: def.inkDrop!, takenAt: null };
      this.drops.push(drop);
      this.byBody.set(body, drop);
    }
    // One of the two always moves, or there would be no contact.
    game.world.on('begin-contact', (c) => this.onTouch(c));
  }

  /** Is this a drop that is still there? */
  has(body: Body): boolean {
    return this.byBody.get(body)?.takenAt === null;
  }

  /** Metres of ink that are still to be had, and all that there were. */
  get left(): number {
    return this.drops.reduce((sum, d) => sum + (d.takenAt === null ? d.ink : 0), 0);
  }

  get all(): number {
    return this.drops.reduce((sum, d) => sum + d.ink, 0);
  }

  /** Metres of ink that have come out of them so far. */
  get taken(): number {
    return this.all - this.left;
  }

  /** True while there is something to see of one that has been taken. */
  get stirring(): boolean {
    return this.drops.some((d) => d.takenAt !== null && this.time - d.takenAt < GULP_TIME);
  }

  private onTouch(contact: Contact): void {
    const drop = this.byBody.get(contact.getFixtureA().getBody()) ?? this.byBody.get(contact.getFixtureB().getBody());
    if (drop && drop.takenAt === null) this.met.add(drop);
  }

  /** After a physics step: what has been touched goes in the pot. */
  after(dt: number, running: boolean): void {
    this.time += dt;
    if (running) {
      for (const drop of this.met) {
        drop.takenAt = this.time;
        this.count.dropsTaken++;
        this.pour(drop.ink);
        takeAway(drop.body);
      }
    }
    this.met.clear();
  }
}

/** What a screen reader is told about them. */
export function describeDrops({ drops }: Drops): string {
  const where = ({ at: [x, y] }: Drop) => `${Math.round(x)} metres across and ${Math.round(y)} up`;
  const list = drops.map((d) => `${metresOf(d.ink)} metres ${where(d)}`);
  const all = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];
  return `There ${drops.length === 1 ? 'is a drop of ink' : `are ${drops.length} drops of ink`} on the board: ${all}. Whatever moves and touches one puts it in the pot.`;
}
