import { AABB, Rot, Transform, Vec2, testOverlap } from 'planck';
import type { Body, CircleShape, Fixture, PolygonShape, World } from 'planck';
import type { PieceDef, Vec } from './types';

/**
 * Burrows: in at one end and out at the other. The engine calls `before` ahead of every physics step; levels
 * without a burrow never create a Burrows at all.
 *
 * The rules, so that a player can plan around them:
 *  - What fits goes in: anything that could pass through the mouth whichever way round it is. Anything wider is
 *    stopped by the rim, and so is whatever is pinned, pivoted or tied to something.
 *  - It comes out as fast as it went in. Straight in is straight out, whichever way the other end faces. Drifting
 *    sideways it drifts on, but it always leaves within 45 degrees of straight out. It keeps its spin, and turns by
 *    as much as the two ends differ.
 *  - Something too slow to get clear of the hole is given just enough of a push to do so.
 *  - If something is in the way at the far end, it waits on top of the hole until there is room.
 *  - Falling straight back into the hole it has just come out of costs a third of its speed, and below SLOW it lands
 *    on the hole instead. So nothing goes up and down for ever, and a hen can come to rest on a burrow.
 *  - Nothing goes down the same hole more than MOST times. That ends a fall that would never end.
 * The passage itself is no knock: it can't crack an egg.
 */

/** Solid ground on either side of the hole (m), or this share of a small burrow. */
const RIM = 0.15;
const RIM_SHARE = 0.15;
/** Speed (m/s) at which something falls back into the hole it came out of. A drop of one metre. */
const SLOW = 4.5;
/** What is left of its speed when it does. */
const BACK = 2 / 3;
const MOST = 10;
/** Every exit is at least this fast (m/s), and fast enough to get this far (m) clear of the hole. */
const LEAST = 1;
const CLEAR = 0.2;
/** Deeper than this (m) and it is in the hole, not over it. */
const IN = 0.03;
/** A burrow has this much bottom to it (m). Things turn round before they get to it. */
const BOTTOM = 0.05;
/** How long a puff of dirt hangs in the air (s). */
export const PUFF_TIME = 0.5;

/**
 * What a burrow is to something that is over it, or in it: open, or on its way out of it, or shut. While it is
 * `full` that is only because there is no room at the other end.
 */
interface Visit {
  state: 'open' | 'out' | 'shut';
  full?: boolean;
}

export interface Burrow {
  def: PieceDef;
  body: Body;
  w: number;
  h: number;
  /** Half the width of the hole. */
  mouth: number;
  to: Burrow | null;
  /** The signs it carries, as numbers: where it leads to, and where what comes out of it has been. The two ends of a pair share one. */
  into: number | null;
  outOf: number | null;
  readonly visits: Map<Body, Visit>;
  /** How often each thing has gone in here. */
  readonly passes: Map<Body, number>;
}

/** Dirt thrown up where something went in or came out. */
export interface Puff {
  at: Vec;
  /** Unit vector out of the hole. */
  up: Vec;
  /** `Burrows.time` when it did. */
  time: number;
  /** 0..1, by how fast it was. */
  size: number;
}

/** Where something is as seen from a burrow: along its face, out from it, and how far out its nearest point is. */
interface Spot {
  s: number;
  d: number;
  low: number;
}

/** Any moving thing on the board. */
interface Thing {
  body: Body;
  links?: Body[];
}

export class Burrows {
  readonly burrows: Burrow[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How many times something has gone through, for the sound, and how fast it was the last time (0..1). */
  count = 0;
  size = 0;
  /** The latest puffs, for the painter. */
  readonly puffs: Puff[] = [];

  private readonly byBody = new Map<Body, Burrow>();
  /** How far each thing reaches from its middle. */
  private readonly radii = new Map<Body, number>();
  /** The burrow a thing came out of, until it touches something else. */
  private readonly cameOut = new Map<Body, Burrow>();

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
  ) {
    for (const { def, body } of pieces) {
      if (!def.burrow || def.shape.kind !== 'box') continue;
      const { w, h } = def.shape;
      const mouth = w / 2 - Math.min(RIM, w * RIM_SHARE);
      const b: Burrow = { def, body, w, h, mouth, to: null, into: null, outOf: null, visits: new Map(), passes: new Map() };
      this.burrows.push(b);
      this.byBody.set(body, b);
    }
    for (const b of this.burrows) b.to = this.burrows.find((o) => o !== b && o.def.id === b.def.burrow!.to) ?? null;
    this.giveSigns();
    world.on('pre-solve', (c) => {
      const [a, b] = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
      const visit = this.byBody.get(a)?.visits.get(b) ?? this.byBody.get(b)?.visits.get(a);
      if (visit && visit.state !== 'shut') c.setEnabled(false);
    });
    world.on('begin-contact', (c) => {
      if (c.getFixtureA().isSensor() || c.getFixtureB().isSensor()) return;
      const [a, b] = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
      if (this.cameOut.get(a)?.body !== b) this.cameOut.delete(a);
      if (this.cameOut.get(b)?.body !== a) this.cameOut.delete(b);
    });
  }

  /** True while there is dirt in the air. */
  get puffing(): boolean {
    return this.puffs.some((p) => this.time - p.time < PUFF_TIME);
  }

  /** One sign per way out. Two that lead to each other share theirs. */
  private giveSigns(): void {
    const signs = new Map<Burrow, number>();
    const signOf = (end: Burrow): number => {
      const twin = end.to?.to === end ? end.to : end;
      const n = signs.get(end) ?? signs.get(twin) ?? new Set(signs.values()).size;
      signs.set(end, n);
      return n;
    };
    for (const b of this.burrows) {
      if (!b.to) continue;
      b.into = b.to.outOf = signOf(b.to);
    }
  }

  /**
   * Ahead of a physics step, and before the engine notes where things are: whatever is about to go under comes
   * out of the other end instead, as if it had never been anywhere in between.
   */
  before(dt: number, ...things: Array<readonly Thing[]>): void {
    this.time += dt;
    for (const list of things) {
      for (const { body, links } of list) {
        // Rope is tied to itself, so none of it goes in.
        if (links || !body.isDynamic()) continue;
        for (const b of this.burrows) this.visit(body, b, dt);
      }
    }
  }

  private visit(body: Body, b: Burrow, dt: number): void {
    const old = b.visits.get(body);
    // What sleeps stays as it is, unless it is waiting for the far end to clear.
    if (!body.isActive()) b.visits.delete(body);
    if (!body.isActive() || (!body.isAwake() && !old?.full)) return;
    if (!old && !b.to) return;
    const spot = this.see(body, b, dt);
    if (!spot) {
      b.visits.delete(body);
      return;
    }
    const { s, d, low } = spot;
    const v = b.body.getLocalVector(body.getLinearVelocity());
    const inside = low < -IN;
    let now = old;
    // Beside the hole, all of this is just a box. Unless it is already on its way in or out.
    if (Math.abs(s) > b.mouth && old?.state !== 'out' && !(old?.state === 'open' && inside)) {
      b.visits.delete(body);
      return;
    }
    if (!old || (old.full && this.exitOf(body, b, spot)) || (old.state === 'out' && v.y < 0)) {
      now = this.greet(body, b, spot, v.y);
      b.visits.set(body, now);
      if (old?.full && now.state === 'open') body.setAwake(true);
    }
    if (now?.state !== 'open') return;
    const down = v.y * dt;
    const under = v.y < 0 && (d + down <= 0 || low + down <= BOTTOM - b.h);
    // Rolling across, it would only run into the far side of the hole.
    const across = inside && Math.abs(s + v.x * dt) > b.mouth;
    if (under || across) this.pass(body, b, spot, v);
  }

  /** Where a thing is, or null if it is not near enough to the hole to matter during this step. */
  private see(body: Body, b: Burrow, dt: number): Spot | null {
    const r = this.radiusOf(body);
    if (r > b.mouth || body.getJointList()) return null;
    const { x: s, y: d } = b.body.getLocalPoint(body.getWorldCenter());
    const reach = CLEAR / 2 + 1.5 * dt * body.getLinearVelocity().length();
    const out = d - b.h / 2;
    if (Math.abs(s) > b.w / 2 + r || out > r + reach || out < -b.h) return null;
    const low = lowest(body, b);
    return low > reach ? null : { s, d: out, low };
  }

  /** Something has come to the hole. Does it go in? */
  private greet(body: Body, b: Burrow, spot: Spot, v: number): Visit {
    const back = this.cameOut.get(body) === b && v > -SLOW;
    if (!b.to || back || (b.passes.get(body) ?? 0) >= MOST) return { state: 'shut' };
    return this.exitOf(body, b, spot) ? { state: 'open' } : { state: 'shut', full: true };
  }

  /** Where it would come out if it went in now: its middle and its angle. Null if there is no room for it. */
  private exitOf(body: Body, a: Burrow, { s, d, low }: Spot): { at: Vec2; angle: number; low: number } | null {
    const b = a.to;
    const r = this.radiusOf(body);
    if (!b || r > b.mouth) return null;
    // From well above, go by where it will be when it turns round.
    const dip = Math.max(0, Math.min(d, low + a.h - BOTTOM));
    const lift = Math.max(0, BOTTOM - b.h - (low - dip));
    const side = Math.max(r - b.mouth, Math.min(b.mouth - r, s * driftOf(a, b)));
    // At the same distance from the hole as it is now, so that it comes out as high as it fell.
    const at = b.body.getWorldPoint(new Vec2(side, b.h / 2 + d + lift));
    const turning = b.body.getAngle() - a.body.getAngle();
    const check = b.body.getWorldPoint(new Vec2(side, b.h / 2 + d - dip + lift));
    const angle = body.getAngle() + turning;
    return this.hasRoom(body, b.body, check, angle) ? { at, angle, low: low + lift } : null;
  }

  private hasRoom(body: Body, exit: Body, at: Vec2, angle: number): boolean {
    const place = placed(body, at, angle);
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const mine = f;
      const box = new AABB();
      mine.getShape().computeAABB(box, place, 0);
      let free = true;
      this.world.queryAABB(box, (other) => {
        const o = other.getBody();
        if (o === body || o === exit || other.isSensor() || !o.isActive()) return true;
        free = !testOverlap(mine.getShape(), 0, other.getShape(), 0, place, o.getTransform());
        return free;
      });
      if (!free) return false;
    }
    return true;
  }

  private pass(body: Body, a: Burrow, spot: Spot, v: { x: number; y: number }): void {
    const exit = this.exitOf(body, a, spot);
    if (!exit) {
      // Something got in the way at the last moment. The hole closes, which lifts it back out.
      a.visits.set(body, { state: 'shut', full: true });
      return;
    }
    const b = a.to!;
    const speed = Math.hypot(v.x, v.y) * (this.cameOut.get(body) === a ? BACK : 1);
    const share = Math.min(Math.SQRT1_2, Math.abs(v.x) / (Math.hypot(v.x, v.y) || 1));
    const along = Math.sign(v.x) * driftOf(a, b) * share * speed;
    const up = b.body.getWorldVector(new Vec2(0, 1));
    const against = -this.world.getGravity().y * body.getGravityScale() * up.y;
    const enough = Math.sqrt(2 * Math.max(0, against) * Math.max(0, CLEAR - exit.low));
    const out = Math.max(LEAST, enough, Math.sqrt(1 - share * share) * speed);

    this.puff(a, spot.s, speed);
    this.puff(b, b.body.getLocalPoint(exit.at).x, Math.max(speed, out));
    const place = placed(body, exit.at, exit.angle);
    body.setTransform(place.p, exit.angle);
    body.setLinearVelocity(b.body.getWorldVector(new Vec2(along, out)));
    this.cameOut.set(body, b);
    a.passes.set(body, (a.passes.get(body) ?? 0) + 1);
    a.visits.delete(body);
    b.visits.set(body, { state: 'out' });
    this.count++;
    this.size = this.puffs.at(-1)!.size;
  }

  private puff(b: Burrow, s: number, speed: number): void {
    const at = b.body.getWorldPoint(new Vec2(s, b.h / 2));
    const up = b.body.getWorldVector(new Vec2(0, 1));
    this.puffs.push({ at: [at.x, at.y], up: [up.x, up.y], time: this.time, size: Math.min(1, speed / 14) });
    if (this.puffs.length > 8) this.puffs.shift();
  }

  private radiusOf(body: Body): number {
    let r = this.radii.get(body);
    if (r === undefined) {
      const c = body.getLocalCenter();
      r = 0;
      for (const { at, r: round } of corners(body)) r = Math.max(r, Math.hypot(at.x - c.x, at.y - c.y) + round);
      // A thing exactly as wide as the hole fits.
      this.radii.set(body, (r -= 1e-6));
    }
    return r;
  }
}

/**
 * Along the face, does what drifts to one end's right leave to the right of the other? Whatever drifts right on the
 * board should go on doing so, and that is the other way round for a hole that is upside down.
 */
function driftOf(a: Burrow, b: Burrow): 1 | -1 {
  return Math.cos(b.body.getAngle() - a.body.getAngle()) > -0.01 ? 1 : -1;
}

/** The transform that puts the middle of a body's weight at this point. */
function placed(body: Body, at: Vec2, angle: number): Transform {
  const c = Rot.mulVec2(new Rot(angle), body.getLocalCenter());
  const place = new Transform();
  place.setNum(new Vec2(at.x - c.x, at.y - c.y), angle);
  return place;
}

/** The corners of everything a body is made of, in its own frame, and how far it is rounded beyond them. */
function* corners(body: Body): Generator<{ at: { x: number; y: number }; r: number }> {
  for (let f: Fixture | null = body.getFixtureList(); f; f = f.getNext()) {
    if (f.getType() === 'circle') {
      const c = f.getShape() as CircleShape;
      yield { at: c.getCenter(), r: c.getRadius() };
    } else if (f.getType() === 'polygon') {
      for (const at of (f.getShape() as PolygonShape).m_vertices) yield { at, r: 0 };
    }
  }
}

/** How far the nearest point of a body is out from the face of a burrow. Less than nothing if it is in the hole. */
function lowest(body: Body, b: Burrow): number {
  const up = body.getLocalVector(b.body.getWorldVector(new Vec2(0, 1)));
  const base = b.body.getLocalPoint(body.getPosition()).y - b.h / 2;
  let low = Infinity;
  for (const { at, r } of corners(body)) low = Math.min(low, at.x * up.x + at.y * up.y - r);
  return base + low;
}

/** What a screen reader is told about them. */
export function describeBurrows({ burrows }: Burrows): string {
  const ways = burrows.filter((b) => b.to);
  if (ways.length === 0) return '';
  const both = ways.every((b) => b.to!.to === b);
  return `Burrows with the same sign are joined${both ? ', and work both ways' : ''}: what goes in at one end comes out at the other, just as fast.`;
}
