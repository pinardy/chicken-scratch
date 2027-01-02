import { AABB, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, World } from 'planck';
import { isGrain } from './grain';
import type { PieceDef, Vec } from './types';

/**
 * The golden egg that is hidden in one level of every chapter (goldenEggs.ts).
 *
 * It has no body and changes nothing about how the level plays. It is found when anything loose that belongs to the level touches it: a hen, a
 * bale, a plank on its pivot, a grain from a silo. What the player draws doesn't count, or a dot dropped from just above would do, and nor does
 * a scarecrow that the player has put there (its name begins with `~`). To keep
 * it, the attempt has to be won as well, which is up to whoever asks `Game.result`.
 */

/** How big it is, for finding it as well as for painting it (metres). */
export const EGG_R = 0.32;

export class Golden {
  /** The game's time when it was found, or null. */
  foundAt: number | null = null;
  private readonly circle = new CircleShape(new Vec2(0, 0), EGG_R);
  private readonly spot: Transform;
  private readonly box: AABB;

  constructor(
    private readonly world: World,
    private readonly pieces: ReadonlyArray<{ body: Body; def: PieceDef }>,
    readonly at: Vec,
    /** Not to be seen before it is found. */
    readonly secret: boolean,
  ) {
    const [x, y] = at;
    this.spot = new Transform(new Vec2(x, y), 0);
    this.box = new AABB(new Vec2(x - EGG_R, y - EGG_R), new Vec2(x + EGG_R, y + EGG_R));
  }

  /** After every step of a running attempt. */
  step(time: number): void {
    if (this.foundAt === null && this.touched()) this.foundAt = time;
  }

  private touched(): boolean {
    let hit = false;
    this.world.queryAABB(this.box, (f) => {
      const body = f.getBody();
      // Broken, burnt and eaten things are switched off, not taken away.
      if (f.isSensor() || !body.isDynamic() || !body.isActive() || !(isGrain(body) || this.pieces.some((p) => p.body === body && !p.def.id.startsWith('~')))) return true;
      const shape = f.getShape();
      for (let i = 0; i < shape.getChildCount() && !hit; i++) hit = testOverlap(shape, i, this.circle, 0, body.getTransform(), this.spot);
      return !hit;
    });
    return hit;
  }
}
