import { Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import type { PieceDef, Vec } from './types';

/**
 * One-way platforms. The engine calls `after` following every physics step; levels without one never create a Oneways.
 *
 * The rules, so that a player can plan around them:
 *  - It is solid on top and at its ends. Only what comes up against its underside goes through.
 *  - That is settled when the two first touch, and stays so until they have parted. So a thing that gets only halfway comes
 *    back down the way it went, and one that has got all the way through can land on top from then on.
 *  - Speed, weight and shape make no difference. A hook that comes down over the edge hangs on it, and a balloon that rises
 *    goes on up. Every link of a rope and everything stuck on with honey is asked for itself.
 *  - Wind goes the same way: it blows through from below, and not from above.
 *  - Honey sticks to it from either side, as it does to anything. Lines can't be drawn through it.
 *  - Turned round, all of this turns with it: on its side it is a door, and upside down a trapdoor.
 */

/**
 * A thing is under it if it lies this far to that side of where they touch, as a sine. A bit past level, so that what rubs
 * along an end is not let in sideways.
 */
const UNDER = -0.1;

export function isOneway(def: PieceDef): boolean {
  return Boolean(def.oneway) && def.shape.kind === 'box';
}

export class Oneways {
  /** How often something has come out on top, for the sound. */
  readonly count = { passed: 0 };

  /** Which way each lets things through. */
  private readonly ways = new Map<Body, Vec>();
  /** What each is touching, and whether that is on its way through. */
  private readonly met = new Map<Body, Map<Body, boolean>>();

  constructor(world: World, pieces: Array<{ def: PieceDef; body: Body }>) {
    for (const { def, body } of pieces) {
      if (!isOneway(def)) continue;
      const up = body.getWorldVector(new Vec2(0, 1));
      this.ways.set(body, [up.x, up.y]);
      this.met.set(body, new Map());
    }
    world.on('pre-solve', (c) => {
      if (this.lets(c)) c.setEnabled(false);
    });
  }

  /** Go on from another board, where `twin` finds the body here for one from there: what is halfway through stays on its way. */
  adopt(old: Oneways, twin: (body: Body) => Body | undefined): void {
    for (const [platform, others] of old.met) {
      const here = this.met.get(twin(platform) as Body);
      for (const [other, through] of others) {
        const body = twin(other);
        if (here && body) here.set(body, through);
      }
    }
  }

  /** Is one of these two a platform that is letting the other through? */
  isPassing(a: Body, b: Body): boolean {
    return Boolean(this.met.get(a)?.get(b) || this.met.get(b)?.get(a));
  }

  /** Does the wind blow through this, going that way? */
  isOpenTo(body: Body, [x, y]: Vec): boolean {
    const way = this.ways.get(body);
    return way !== undefined && way[0] * x + way[1] * y > -UNDER;
  }

  /** After a physics step: forget about what has gone. */
  after(): void {
    for (const [platform, others] of this.met) {
      if (!others.size) continue;
      const near = new Set<Body>();
      for (let e = platform.getContactList(); e; e = e.next ?? null) if (e.other && e.contact.isTouching()) near.add(e.other);
      for (const [other, through] of others) {
        if (near.has(other)) continue;
        others.delete(other);
        if (through && other.isActive() && platform.getLocalPoint(other.getWorldCenter()).y > 0) this.count.passed++;
      }
    }
  }

  private lets(c: Contact): boolean {
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    const platform = this.ways.has(a) ? a : this.ways.has(b) ? b : null;
    if (!platform) return false;
    const other = platform === a ? b : a;
    const others = this.met.get(platform)!;
    let through = others.get(other);
    if (through === undefined) {
      const n = c.getWorldManifold(null)?.normal;
      if (!n) return false;
      const [x, y] = this.ways.get(platform)!;
      // It points from A to B, so here from the platform to the other.
      const side = platform === a ? 1 : -1;
      others.set(other, (through = (n.x * x + n.y * y) * side < UNDER));
    }
    return through;
  }
}

/** What a screen reader is told about them. */
export function describeOneways(pieces: readonly PieceDef[]): string {
  const all = pieces.filter(isOneway);
  const ways = new Set(all.map((p) => way(p.angle ?? 0)));
  const how = ways.size === 1 ? ` ${[...ways][0]}` : ' one way only';
  return `${all.length === 1 ? 'There is a platform that lets things through' : `There are ${all.length} platforms that let things through`}${how}. From the other side ${all.length === 1 ? 'it is' : 'they are'} solid.`;
}

const way = (angle: number): string => ['going up', 'going left', 'going down', 'going right'][((Math.round(angle / 90) % 4) + 4) % 4];
