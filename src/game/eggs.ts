import { Vec2 } from 'planck';
import type { Body, Contact, ContactImpulse, World } from 'planck';
import { closingSpeed, isSpringy, readKnock } from './knocks';
import { EARTH } from './moon';
import { planetAt, pullOn } from './planets';
import { isSoft } from './softContact';
import { turnOf } from './turns';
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
 *  - Honey takes all of it, also from what the egg is stuck to with it.
 *  - So does jelly, whether the egg falls on it or it on the egg.
 *  - Weight does not. An egg can carry, or be squeezed by, as much as you like.
 * Knocks don't add up: an egg that has taken a hundred small ones is as good as new.
 */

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
export function safeDrop(limit: number, gravity = EARTH): number {
  return (limit * limit) / (2 * gravity);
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
  /** Free play goes on without the egg, so there what it left behind is put here, latest last, to make way for the next. */
  readonly mess: Spill[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;

  /** Tells what is honey, on levels that have it. */
  soft: ((other: Body) => boolean) | null = null;
  private readonly byBody = new Map<Body, Egg>();
  private readonly springs: Set<Body>;
  /** How fast each touching pair was closing just before the solver dealt with it. */
  private readonly closing = new Map<Contact, number>();
  private readonly blows = new Map<Egg, Map<Body, Blow>>();
  /** What everything together did to each egg over the last few steps. See Blow. */
  private readonly recent = new Map<Egg, Array<{ push: Vec; net: Vec }>>();
  /** What jelly did to each egg over as many steps, latest last: that doesn't hurt, but it is what something hard on the far side pushes back at. */
  private readonly given = new Map<Egg, Vec[]>();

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
    const latest = this.spill ?? this.mess.at(-1);
    return latest !== undefined && this.time - latest.at < SPILL_TIME;
  }

  isBroken(body: Body): boolean {
    return this.spill?.egg.body === body || this.mess.some((m) => m.egg.body === body);
  }

  /** It is an egg no longer (hatching.ts). */
  hatched(body: Body): void {
    const egg = this.byBody.get(body);
    if (egg) this.eggs.splice(this.eggs.indexOf(egg), 1);
    this.byBody.delete(body);
  }

  /** It has another size than it had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    const egg = this.byBody.get(body);
    if (egg) Object.assign(egg, { def, mass: massOf(body) });
  }

  /** Get over a broken egg, so that others can break as well. True if there was one. */
  carryOn(): boolean {
    if (!this.spill) return false;
    this.mess.push(this.spill);
    this.spill = null;
    return true;
  }

  before(dt: number): void {
    this.time += dt;
    this.closing.clear();
    this.blows.clear();
  }

  /** Something has given this body a new speed all at once (goat.ts). To an egg that is a knock like any other. */
  jolt(body: Body, by: Body, change: Vec): void {
    const egg = this.byBody.get(body);
    if (!egg) return;
    let blows = this.blows.get(egg);
    if (!blows) this.blows.set(egg, (blows = new Map()));
    blows.set(by, { push: change, net: change, speed: Math.hypot(...change) });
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
        const held = blows ? this.world.getGravity().y * dt * turnOf(egg.body) : 0;
        push[1] += held;
        net[1] += held;
        // On a board that is tipped, part of its weight is to the side.
        const aside = blows ? this.world.getGravity().x * dt * turnOf(egg.body) : 0;
        push[0] += aside;
        net[0] += aside;
        const planet = blows && pullOn(egg.body);
        if (planet) for (const sum of [push, net]) [sum[0], sum[1]] = [sum[0] + planet.x * dt, sum[1] + planet.y * dt];
        const recent = this.recent.get(egg)!;
        recent.push({ push, net });
        if (recent.length > BLOW_STEPS) recent.shift();
        const pushed = sum(recent.map((r) => r.push));
        const moved = sum(recent.map((r) => r.net));
        // `net` can only show that there was less of a jolt than it seems: an egg that is squeezed between
        // two things, or wedged at an angle and held by its grip, is pushed about without going anywhere.
        const given = this.given.get(egg);
        if (given && given.push([0, 0]) > BLOW_STEPS + 1) given.shift();
        const eased = given && sum(given);
        feel(Math.min(Math.hypot(...less(pushed, eased)), Math.hypot(...less(moved, eased))), pushed);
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
    const speed = closingSpeed(contact);
    if (speed !== null) this.closing.set(contact, speed);
  }

  private onSolved(contact: Contact, impulse: ContactImpulse): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    for (const [me, other, side] of [[a, b, -1], [b, a, 1]] as const) {
      const egg = this.byBody.get(me);
      if (!egg || this.soft?.(other)) continue;
      const k = readKnock(contact, impulse, this.closing.get(contact) ?? 0, isSpringy(contact, other, this.springs));
      if (!k) continue;
      if (isSoft(contact)) {
        if (!this.given.has(egg)) this.given.set(egg, [[0, 0]]);
        const now = this.given.get(egg)!.at(-1)!;
        now[0] += ((k.normal.x * k.push + k.normal.y * k.grip) * side) / egg.mass;
        now[1] += ((k.normal.y * k.push - k.normal.x * k.grip) * side) / egg.mass;
        continue;
      }
      const { push, grip } = k;
      const share = 1 / egg.mass / k.bounce;
      let blows = this.blows.get(egg);
      if (!blows) this.blows.set(egg, (blows = new Map()));
      let blow = blows.get(other);
      if (!blow) blows.set(other, (blow = { push: [0, 0], net: [0, 0], speed: 0 }));
      const { x, y } = k.normal;
      blow.push[0] += x * push * share * side;
      blow.push[1] += y * push * share * side;
      blow.net[0] += ((x * push + y * grip) * side) / egg.mass;
      blow.net[1] += ((y * push - x * grip) * side) / egg.mass;
      blow.speed = Math.max(blow.speed, k.speed);
    }
  }

  /** The egg leaves the board, and what was in it drops onto whatever is underneath. */
  private break(egg: Egg): void {
    const { body } = egg;
    const p = body.getPosition();
    const from: Vec = [p.x, p.y];
    let on = body;
    let spot = new Vec2(p.x, 0);
    let up = new Vec2(0, 1);
    const world = planetAt(this.world, p.x, p.y);
    this.world.rayCast(new Vec2(p.x, p.y), world ? new Vec2(...world.at) : new Vec2(p.x, turnOf(body) < 0 ? p.y + 20 : -0.5), (f, point, normal, fraction) => {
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

/** What is left of one push where another works against it. That can take it away, but not add to it. */
function less(push: Vec, other?: Vec): Vec {
  const size = other ? other[0] ** 2 + other[1] ** 2 : 0;
  if (!other || !size) return push;
  const share = Math.min(1, Math.max(0, -(push[0] * other[0] + push[1] * other[1]) / size));
  return [push[0] + share * other[0], push[1] + share * other[1]];
}

function sum(vs: Vec[]): Vec {
  return vs.reduce(([x, y], v) => [x + v[0], y + v[1]], [0, 0]);
}
