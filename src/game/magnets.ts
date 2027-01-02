import { Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import type { PieceDef, Vec } from './types';

/**
 * Magnets, and the metal they move. The engine calls `before` ahead of every physics step; levels without a
 * magnet never create a Magnets at all.
 *
 * The rules, so that a player can plan around them:
 *  - Metal is drawn straight to the middle of the magnet, or pushed straight away from it, whatever is in
 *    between. Nothing shields it; things can only get in the way.
 *  - The pull is `pull` at the magnet, half that halfway out, and nothing at the edge of `reach`.
 *  - It works on each kilo of metal, like gravity. So big and small pieces move alike, and whatever a bucket
 *    is carrying is dead weight: load it enough and it drops.
 */

/** Metal weighs this many times what other pieces of its size do, unless the level says otherwise. */
export const METAL_DENSITY = 3;
/** Within this distance (m) of the very middle the pull eases off to nothing, so that it never flips about. */
const CORE = 0.4;
/**
 * Metal is slowed in a field, near the magnet by this share of its speed each second. Without it a ball
 * would swing to and fro over a magnet, and a bucket bob above one, for most of a minute.
 */
const DRAG = 1.6;
/**
 * On top of that comes a little plain friction (m/s^2), which is what brings the last of a swing, or a ball
 * creeping along the floor at the edge of a field, to a real stop. Slower than STOP_SPEED it lets go gently.
 */
const STICK = 0.3;
const STOP_SPEED = 0.03;

/** Things that touch a magnet slower than this (m/s) don't clank. */
const CLANK_MIN = 0.8;
/** At most one clank per piece in this time (s), so a rattle is one sound. */
const CLANK_GAP = 0.6;

export interface Magnet {
  def: PieceDef;
  body: Body;
  at: Vec;
  reach: number;
  /** Acceleration at the magnet, in m/s^2. Negative pushes. */
  pull: number;
  /** Closer than this it beats gravity: metal is lifted to it, or held up over it. 0 if it never does. */
  lifts: number;
  /** It needs power, and has none (circuits.ts). */
  off?: boolean;
  /** It goes on and off with a lever (levers.ts). */
  levered?: boolean;
}

/** 0..1: the share of a magnet's pull that is felt `d` metres from its middle. */
export function fieldAt(d: number, reach: number): number {
  if (d >= reach) return 0;
  const u = d / reach;
  const t = Math.min(1, d / CORE);
  return (1 - u * u * (3 - 2 * u)) * t * (2 - t);
}

/** Buckets, weights and cannonballs, which ignore `skin`, and keys. */
function isMetal(def: PieceDef): boolean {
  return Boolean(def.metal || def.key);
}

export class Magnets {
  readonly magnets: Magnet[] = [];
  /** How many times metal has clanked against a magnet, and how hard it did last (0..1), for the sound. */
  clankCount = 0;
  clankSize = 0;

  private readonly metal: Body[] = [];
  /** Seconds of simulation. */
  private time = 0;
  private readonly clanked = new Map<Body, number>();

  constructor(world: World, pieces: Array<{ def: PieceDef; body: Body }>) {
    const gravity = -world.getGravity().y;
    for (const { def, body } of pieces) {
      if (def.magnet && body.isStatic()) {
        const { x, y } = body.getPosition();
        const { reach, pull } = def.magnet;
        this.magnets.push({ def, body, at: [x, y], reach, pull, lifts: liftRadius(reach, Math.abs(pull), gravity), ...(def.wired && { off: true }) });
      } else if (isMetal(def) && body.isDynamic()) this.metal.push(body);
    }
    world.on('begin-contact', (c) => this.onContact(c));
  }

  /**
   * Ahead of a physics step: pull. The field never changes, so metal that has come to rest in it can sleep.
   * If whatever was holding it goes away, the engine wakes it, and it is pulled again.
   */
  before(dt: number): void {
    this.time += dt;
    for (const body of this.metal) {
      if (!body.isAwake() || !body.isActive()) continue;
      const c = body.getWorldCenter();
      let ax = 0;
      let ay = 0;
      let felt = 0;
      for (const { at, reach, pull, off } of this.magnets) {
        if (off) continue;
        const dx = at[0] - c.x;
        const dy = at[1] - c.y;
        const d = Math.hypot(dx, dy);
        const share = fieldAt(d, reach);
        if (share === 0) continue;
        ax += (dx / d) * pull * share;
        ay += (dy / d) * pull * share;
        felt += share;
      }
      if (felt === 0) continue;
      const v = body.getLinearVelocity();
      const drag = Math.sqrt(Math.min(1, felt)) * DRAG + STICK / Math.max(v.length(), STOP_SPEED);
      const m = body.getMass();
      // Through the middle, so that a bucket being lifted stays upright and keeps what is in it.
      body.applyForce(new Vec2(m * (ax - v.x * drag), m * (ay - v.y * drag)), c, false);
      body.applyTorque(-body.getAngularVelocity() * drag * body.getInertia(), false);
    }
  }

  /** There is a second one of this (clones.ts). */
  doubled(from: Body, body: Body): void {
    if (this.metal.includes(from)) this.metal.push(body);
  }

  /** A magnet has been switched on or off, and what lies still may feel that. */
  stir(): void {
    for (const body of this.metal) if (body.isActive()) body.setAwake(true);
  }

  private onContact(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const other = this.magnets.some((g) => g.body === a) ? b : this.magnets.some((g) => g.body === b) ? a : null;
    if (!other || !this.metal.includes(other) || this.magnets.find((g) => g.body === a || g.body === b)!.off) return;
    const speed = other.getLinearVelocity().length();
    if (speed < CLANK_MIN || this.time - (this.clanked.get(other) ?? -Infinity) < CLANK_GAP) return;
    this.clanked.set(other, this.time);
    this.clankCount++;
    this.clankSize = Math.min(1, speed / 7);
  }
}

/** Where the pull has faded to the strength of gravity. */
function liftRadius(reach: number, pull: number, gravity: number): number {
  if (pull <= gravity) return 0;
  let lo = Math.min(CORE, reach);
  let hi = reach;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (pull * fieldAt(mid, reach) > gravity) lo = mid;
    else hi = mid;
  }
  return lo;
}
