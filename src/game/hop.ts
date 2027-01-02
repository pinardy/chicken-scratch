import { Vec2 } from 'planck';
import type { Body } from 'planck';
import type { Game, PieceInstance } from './engine';
import { isHen } from './followers';
import { EARTH } from './moon';
import type { Part } from './parts';
import { fallAt } from './planets';
import { turnOf } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * The hop. The engine makes one only on levels with `hops`, which is how many the player has for the attempt.
 *
 * The rules, so that a player can plan around them:
 *  - A tap on a hen, and she hops: HOP_HEIGHT metres high on the farm, whatever she weighs. She leaves the ground at the same speed
 *    everywhere, so on the moon it takes her four times as high.
 *  - She keeps the speed she had sideways. A hen who stands still comes down where she was, and one who rolls clears a gap. Up she
 *    goes at the same speed whether she was on her way down a slope or up one, so a hop is the same hop everywhere.
 *  - Up is away from whatever pulls her: down from the ceiling of an upside-down zone, away from a little planet, and along with a
 *    board that is tipped.
 *  - She needs something under her feet, or to have had it GRACE seconds ago: the ground, a line, a cart, another hen. There is no
 *    second hop in mid-air, and none from the water unless she stands on the bottom. Walls are nothing to push off from.
 *  - Before anything moves she can always hop. That sets everything going, as a first shape does. Only where the board is held for
 *    the player (pins, a piece to place) it waits for Let go.
 *  - Only hens hop, sleepwalkers among them, who walk on where they land. Not chicks, eggs or roosters, and no hen who is nailed
 *    down, stands still for the whistle, or sits in a bubble, a burrow, a cannon or a beak.
 *  - The hop is hers alone: what she stands on feels nothing of it, and whatever holds her, honey or mud or a rope, still does. Coming
 *    down she lands as hard as anything that falls that far, which breaks what breaks and wakes who sleeps. The hop itself is quiet.
 *  - A hop that can't be made costs nothing.
 */

/** How high she gets on the farm (m), measured at her middle, and how fast she leaves the ground for that (m/s). */
export const HOP_HEIGHT = 1.6;
export const HOP_SPEED = Math.sqrt(2 * EARTH * HOP_HEIGHT);
/** A tap this far beside a hen is still meant for her (m). */
export const NEAR = 0.6;
/** Her feet count as on the ground this long after they last were (s), or every bump on the way would cost her the hop. */
export const GRACE = 0.1;
/** After a hop she needs this long before the next (s). Nobody lands sooner, and people tap twice. */
export const REST = 0.4;
/** What touches her this far round from straight below, as a cosine, is under her feet. Anything further up is a wall. */
const UNDER = 0.5;
/** How long a puff of dust is to be seen (s). */
export const PUFF_TIME = 0.45;
/** Only the latest puffs are kept. */
const PUFFS = 6;

/** Where one took off, for the painter. */
export interface Puff {
  at: Vec;
  /** Which way was up for her. */
  up: Vec;
  /** `Hops.time` when she did. */
  time: number;
}

/** Who can be told to hop at all. Where she is and what has hold of her is another matter. */
export const isHopper = (def: PieceDef): boolean => isHen(def) && !def.fixed && !def.pivot && def.rival === undefined;

/** Which way is up for this body: away from whatever pulls it. */
export function upFor(body: Body): Vec {
  const { x, y } = body.getPosition();
  const f = fallAt(body.getWorld(), x, y);
  const size = Math.hypot(f.x, f.y) || 1;
  const turn = turnOf(body) < 0 ? 1 : -1;
  return [(f.x / size) * turn, (f.y / size) * turn];
}

export class Hops implements Part {
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How many hops have been made. */
  used = 0;
  /** What has happened so far that can be heard: numbers that only go up (see gameSounds.ts). */
  readonly count = { henHops: 0 };
  /** The latest take-offs, for the painter. */
  readonly puffs: Puff[] = [];

  /** By `time`: when each last had her feet on something, and when she last hopped. */
  private readonly footed = new WeakMap<Body, number>();
  private readonly hopped = new WeakMap<Body, number>();
  /** Who is in the air on account of a hop. */
  private readonly aloft = new WeakSet<Body>();

  constructor(
    private readonly game: Game,
    private readonly total: number,
  ) {}

  get left(): number {
    return this.total - this.used;
  }

  /** Every hen on the board who could be told to hop, in the air or not. */
  *hoppers(): Generator<PieceInstance> {
    for (const p of this.game.pieces) if (isHopper(p.def) && p.body.isActive()) yield p;
  }

  /** The hen nearest to p, if one is within reach of it, and how far beside her it is: 0 on her. */
  aim(p: Vec, reach = NEAR): { hen: PieceInstance; far: number } | null {
    let best: { hen: PieceInstance; far: number } | null = null;
    for (const hen of this.hoppers()) {
      const { x, y } = hen.body.getPosition();
      const far = Math.max(0, Math.hypot(p[0] - x, p[1] - y) - radiusOf(hen.def));
      if (far <= reach && (!best || far < best.far)) best = { hen, far };
    }
    return best;
  }

  /** Whether she could hop right now, if there is a hop left. */
  canHop({ body }: PieceInstance): boolean {
    const { game } = this;
    if (game.status === 'ready' && (game.level.pins !== undefined || game.placing)) return false;
    if (!body.isDynamic() || !body.isActive() || game.bubbles?.holds(body)) return false;
    if (this.time - (this.hopped.get(body) ?? -Infinity) < REST - 1e-9) return false;
    // Nothing has moved yet, and she stands where she was put.
    return this.time === 0 || this.time - (this.footed.get(body) ?? -Infinity) <= GRACE + 1e-9;
  }

  /** Have the hen at this place hop. False if there is none, she can't, or none are left. */
  hop(at: Vec): boolean {
    const hen = this.left > 0 ? this.aim(at)?.hen : undefined;
    if (!hen || !this.canHop(hen)) return false;
    const { body } = hen;
    const up = upFor(body);
    const v = body.getLinearVelocity();
    // It takes her up at HOP_SPEED, however fast she was going up or down. One who rises faster than that already has nothing to gain.
    const more = HOP_SPEED - (v.x * up[0] + v.y * up[1]);
    if (more <= 0) return false;
    this.game.talents?.release(body);
    body.setLinearVelocity(new Vec2(v.x + more * up[0], v.y + more * up[1]));
    body.setAwake(true);
    this.used++;
    this.count.henHops++;
    this.hopped.set(body, this.time);
    this.aloft.add(body);
    const { x, y } = body.getPosition();
    const r = radiusOf(hen.def);
    this.puffs.push({ at: [x - up[0] * r, y - up[1] * r], up, time: this.time });
    if (this.puffs.length > PUFFS) this.puffs.shift();
    return true;
  }

  /** True from a hop until she has landed, for the painter. */
  inHop(body: Body): boolean {
    return this.aloft.has(body);
  }

  /** Seconds since she last hopped. */
  sinceHop(body: Body): number {
    return this.time - (this.hopped.get(body) ?? -Infinity);
  }

  before(_dt: number, _running: boolean): void {}

  after(dt: number, _running: boolean): void {
    this.time += dt;
    for (const { body } of this.hoppers()) {
      if (!body.isAwake() && this.footed.has(body)) {
        // Asleep she lies on whatever she lay on.
        this.footed.set(body, this.time);
        continue;
      }
      if (!stands(body)) continue;
      this.footed.set(body, this.time);
      if (this.aloft.has(body) && this.time - (this.hopped.get(body) ?? 0) >= REST - 1e-9) this.aloft.delete(body);
    }
  }

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    const last = this.puffs.at(-1);
    return last !== undefined && this.time - last.time < PUFF_TIME;
  }

  get notch(): string | number {
    return this.used;
  }
}

const radiusOf = ({ shape }: PieceDef): number => (shape.kind === 'ball' ? shape.r : 0);

/** Is something under her feet? */
function stands(body: Body): boolean {
  let up: Vec | null = null;
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    const c = e.contact;
    if (!c.isTouching() || !c.isEnabled()) continue;
    const [a, b] = [c.getFixtureA(), c.getFixtureB()];
    if (a.isSensor() || b.isSensor()) continue;
    const normal = c.getWorldManifold(null)?.normal;
    if (!normal) continue;
    up ??= upFor(body);
    // Points from A to B, so for B that is from the other one to her.
    const side = b.getBody() === body ? 1 : -1;
    if ((normal.x * up[0] + normal.y * up[1]) * side >= UNDER) return true;
  }
  return false;
}

/** What a screen reader is told about it. */
export const describeHops = (times: number): string =>
  `You can make a hen hop, ${times === 1 ? 'once' : `${times} times`}: tap her, and she jumps ${HOP_HEIGHT} metres up and keeps going the way she was rolling. She needs something under her feet for it.`;
