import { Vec2 } from 'planck';
import type { Body, Contact, ContactImpulse, World } from 'planck';
import type { PieceDef, Vec } from './types';

/**
 * Breakable pieces. The engine calls `before` and `after` around every physics step; levels with
 * nothing `fragile` never create an Eggs at all.
 *
 * What counts as a knock, in m/s (the unit of `fragile`), so that a player can plan around it:
 *  - Landing on something that can't move counts the speed straight into it, however the egg bounces.
 *    A drop of h metres is a knock of sqrt(20 h). On a slope, only the part of the speed that goes
 *    into the slope counts, so rolling and glancing blows are gentle.
 *  - Something that gives way takes a share of the blow with it, and so does something light that hits
 *    the egg: a short line hurts less than a scribble, and nothing hurts more than its speed.
 *  - Springy things (bouncy ink, a trampoline) halve it, which is worth four times the height.
 *  - Being jolted by what it lies on counts as well: a kick from a seesaw, or a crash landing in a cradle.
 *  - Weight does not. An egg can carry, or be squeezed by, as much as you like.
 * Knocks don't add up: an egg that has taken a hundred small ones is as good as new.
 */

/** Springy things take this share off a knock... */
const SPRINGY_SOFTENS = 0.5;
/** ...and this much bounce makes a thing springy. */
const SPRINGY = 0.5;
/** Contacts slower than this don't bounce (planck's own threshold), so there is no bounce to discount. */
const BOUNCE_MIN = 1;
/** One blow can be spread over this many steps, e.g. down one side of a cradle and then the other. */
const BLOW_STEPS = 3;
/** Share of its limit at which an egg starts to show hairline cracks. They are a warning and nothing more. */
export const CRACK_AT = 0.6;
/** How long the mess takes to hit the ground and spread (s). */
export const SPILL_TIME = 0.45;

export interface Egg {
  def: PieceDef;
  body: Body;
  /** The knock it can just take, in m/s. */
  limit: number;
  mass: number;
  /** The hardest knock so far, as a share of the limit. */
  worst: number;
  /** Where on the shell that was: an angle in the egg's own frame. */
  scar: number;
}

/** What is left of an egg, and where. */
export interface Spill {
  egg: Egg;
  /** Where the egg was when it broke. */
  from: Vec;
  /** What the mess comes down on, with the spot and the way up in that body's own frame. */
  on: Body;
  spot: Vec;
  up: Vec;
  /** `Eggs.time` when it broke. */
  at: number;
}

/** The furthest an egg can fall onto something hard and survive, in metres. */
export function safeDrop(limit: number): number {
  return (limit * limit) / 20;
}

/** All the contacts between an egg and one other body, during one step. */
interface Blow {
  /** Momentum pushed into the egg, per kg of egg, with any bounce and springiness taken off. */
  push: Vec;
  /** Momentum passed to the egg, per kg of egg, just as it was, friction included. */
  net: Vec;
  /** How fast the two were closing. */
  speed: number;
}

export class Eggs {
  readonly eggs: Egg[] = [];
  /** The first egg to break ends the attempt, so there is only ever one. */
  spill: Spill | null = null;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;

  private readonly byBody = new Map<Body, Egg>();
  private readonly springs: Set<Body>;
  /** How fast each touching pair was closing just before the solver dealt with it. */
  private readonly closing = new Map<Contact, number>();
  private readonly blows = new Map<Egg, Map<Body, Blow>>();
  /** What everything together did to each egg over the last few steps. See Blow. */
  private readonly recent = new Map<Egg, Array<{ push: Vec; net: Vec }>>();

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
  ) {
    for (const { def, body } of pieces) {
      if (def.fragile === undefined) continue;
      const egg = { def, body, limit: def.fragile, mass: massOf(body), worst: 0, scar: -Math.PI / 2 };
      this.eggs.push(egg);
      this.byBody.set(body, egg);
      this.recent.set(egg, []);
    }
    this.springs = new Set(pieces.filter((p) => p.def.spring).map((p) => p.body));
    world.on('pre-solve', (c) => this.onTouch(c));
    world.on('post-solve', (c, impulse) => this.onSolved(c, impulse));
  }

  /** True while the mess is still spreading. */
  get spilling(): boolean {
    return this.spill !== null && this.time - this.spill.at < SPILL_TIME;
  }

  before(dt: number): void {
    this.time += dt;
    this.closing.clear();
    this.blows.clear();
  }

  /** After a physics step: add up what each egg was dealt. While `running`, too much breaks it. */
  after(dt: number, running: boolean): void {
    for (const egg of this.eggs) {
      const blows = this.blows.get(egg);
      const push: Vec = [0, 0];
      const net: Vec = [0, 0];
      let knock = 0;
      let hit: Vec = [0, 0];
      const feel = (size: number, from: Vec) => {
        if (size <= knock) return;
        knock = size;
        hit = from;
      };
      for (const b of blows?.values() ?? []) {
        push[0] += b.push[0];
        push[1] += b.push[1];
        net[0] += b.net[0];
        net[1] += b.net[1];
        // Closing speed is the ceiling: something resting on the egg presses, but it doesn't knock.
        feel(Math.min(Math.hypot(...b.push), b.speed), b.push);
      }
      if (egg.body.isDynamic()) {
        // Being held up is not a jolt either.
        const held = blows ? this.world.getGravity().y * dt : 0;
        push[1] += held;
        net[1] += held;
        const recent = this.recent.get(egg)!;
        recent.push({ push, net });
        if (recent.length > BLOW_STEPS) recent.shift();
        const pushed = sum(recent.map((r) => r.push));
        const moved = sum(recent.map((r) => r.net));
        // `net` can only show that there was less of a jolt than it seems: an egg that is squeezed between
        // two things, or wedged at an angle and held by its grip, is pushed about without going anywhere.
        feel(Math.min(Math.hypot(...pushed), Math.hypot(...moved)), pushed);
      }
      if (!running || this.spill || knock <= egg.worst * egg.limit) continue;
      egg.worst = knock / egg.limit;
      // The push came from the side of the shell that was hit.
      egg.scar = Math.atan2(-hit[1], -hit[0]) - egg.body.getAngle();
      if (egg.worst > 1) this.break(egg);
    }
  }

  private onTouch(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    if (!this.byBody.has(a) && !this.byBody.has(b)) return;
    const m = contact.getWorldManifold(null);
    if (!m) return;
    let speed = 0;
    for (let i = 0; i < contact.getManifold().pointCount; i++) {
      const va = a.getLinearVelocityFromWorldPoint(m.points[i]);
      const vb = b.getLinearVelocityFromWorldPoint(m.points[i]);
      speed = Math.max(speed, (va.x - vb.x) * m.normal.x + (va.y - vb.y) * m.normal.y);
    }
    this.closing.set(contact, speed);
  }

  private onSolved(contact: Contact, impulse: ContactImpulse): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    for (const [me, other, side] of [[a, b, -1], [b, a, 1]] as const) {
      const egg = this.byBody.get(me);
      if (!egg) continue;
      const m = contact.getWorldManifold(null);
      if (!m) continue;
      let push = 0;
      let grip = 0;
      const { normalImpulses, tangentImpulses } = impulse;
      for (let i = 0; i < contact.getManifold().pointCount; i++) {
        push += normalImpulses[i];
        grip += tangentImpulses[i];
      }
      let speed = this.closing.get(contact) ?? 0;
      // A bounce adds to the momentum exchanged, but the harder landing is not the livelier one.
      let share = 1 / egg.mass;
      if (speed > BOUNCE_MIN) share /= 1 + contact.getRestitution();
      if (this.isSpringy(contact, other)) {
        share *= SPRINGY_SOFTENS;
        speed *= SPRINGY_SOFTENS;
      }
      let blows = this.blows.get(egg);
      if (!blows) this.blows.set(egg, (blows = new Map()));
      let blow = blows.get(other);
      if (!blow) blows.set(other, (blow = { push: [0, 0], net: [0, 0], speed: 0 }));
      const { x, y } = m.normal;
      blow.push[0] += x * push * share * side;
      blow.push[1] += y * push * share * side;
      blow.net[0] += ((x * push + y * grip) * side) / egg.mass;
      blow.net[1] += ((y * push - x * grip) * side) / egg.mass;
      blow.speed = Math.max(blow.speed, speed);
    }
  }

  private isSpringy(contact: Contact, other: Body): boolean {
    const theirs = contact.getFixtureA().getBody() === other ? contact.getFixtureA() : contact.getFixtureB();
    return this.springs.has(other) || theirs.getRestitution() >= SPRINGY;
  }

  /** The egg leaves the board, and what was in it drops onto whatever is underneath. */
  private break(egg: Egg): void {
    const { body } = egg;
    const p = body.getPosition();
    const from: Vec = [p.x, p.y];
    let on = body;
    let spot = new Vec2(p.x, 0);
    let up = new Vec2(0, 1);
    this.world.rayCast(new Vec2(p.x, p.y), new Vec2(p.x, -0.5), (f, point, normal, fraction) => {
      if (f.isSensor() || f.getBody() === body) return -1;
      on = f.getBody();
      spot = point.clone();
      up = normal.clone();
      return fraction;
    });
    const at = on.getLocalPoint(spot);
    const way = on.getLocalVector(up);
    this.spill = { egg, from, on, spot: [at.x, at.y], up: [way.x, way.y], at: this.time };
    body.setActive(false);
    body.setAwake(false);
  }
}

/** A fixed body weighs nothing as far as the engine is concerned, but its fixtures know better. */
function massOf(body: Body): number {
  let mass = 0;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const data = { mass: 0, center: new Vec2(), I: 0 };
    f.getMassData(data);
    mass += data.mass;
  }
  return mass || 1;
}

function sum(vs: Vec[]): Vec {
  return vs.reduce(([x, y], v) => [x + v[0], y + v[1]], [0, 0]);
}
