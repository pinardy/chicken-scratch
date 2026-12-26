import { AABB, GearJoint, PolygonShape, RevoluteJoint, Transform, Vec2, testOverlap } from 'planck';
import type { Body, Fixture, Joint, World } from 'planck';
import type { DrawnShape } from './engine';
import { isFollower } from './followers';
import type { Gate, Gates } from './gates';
import { DEG, dist, lerp, nearestOnPath, pathLength, segmentHitsRect } from './geometry';
import type { Pond } from './pond';
import { HALF } from './stroke';
import type { LevelDef, PieceDef, Vec } from './types';

/**
 * Hubs, and the wheels that are drawn on them. The engine calls `before` and `after` around every physics step; levels
 * without a hub never create a Gears at all.
 *
 * The rules, so that a player can plan around them:
 *  - A line over the middle of a hub is put on it as it is: a bar, a paddle, a crank. A loop round a hub becomes a wheel, as
 *    large as it was drawn, but truly round, right in the middle, balanced and with teeth. Nobody draws one that well.
 *  - One shape to a hub, and one hub to a shape. The first one has it, and of several hubs it is the one nearest the
 *    middle of the shape. Dots are too small to hold on, and rope and elastic too limp.
 *  - Two wheels that all but touch are made to mesh. Then they turn in opposite directions, their rims equally fast. That
 *    also goes for a wheel that sits between two others.
 *  - A driven hub turns at a steady speed, so the rim of a big wheel is fast. But it is only so strong, so the rim of a
 *    big wheel is also weak. What it can't push it stalls against, and it goes on once that is out of the way.
 *  - Birds and balls hold on to a wheel, as they do on a belt, and are carried over the top until it gets too steep for them,
 *    some 35 degrees on. They roll off a bar like off any plank.
 *  - A free hub hardly resists. A gate that it winds up opens by WIND for every radian. Either way round will do, but turning
 *    back lets it down again, so a bar that only swings doesn't get it far. It sinks back slowly once the hub stops.
 *  - A wheel that is cut or burnt through comes off, and so does a bar without the bit that was on the hub.
 *  - Nothing bumps into the hub itself. It is on the wall behind everything.
 */

/** How far the teeth stick out of the line (m), and how far apart they are along it. */
export const TOOTH = 0.09;
export const PITCH = 0.3;
/** Wheels mesh when their lines are this far apart, from the middle of one to the middle of the other. */
const MESH = 2 * HALF + TOOTH;
/** A wheel is made this much larger or smaller (m) to mesh with one next to it, */
const SNAP = 0.4;
/** and meshes with others too if it is this close to a perfect fit (m). */
const LOOSE = 0.09;

/** A line goes round a hub if it sweeps this much of a full turn as seen from there. The gap need not be closed. */
const ROUND = 285 * DEG;
/** How lopsided it may be and still be meant as a wheel: least over most reach, and how far off the middle, as a share of its radius. */
const EVEN = 0.5;
const OFF_CENTRE = 0.5;
/** The least a wheel sticks out beyond its hub (m). */
const RIM = 0.12;
/** If there is no room for a wheel, it is made smaller by this share, and again, down to that. */
const SHRINK = 0.97;
const LEAST = 0.7;

/** A wheel keeps this far clear of what is there already (m), or it would grind against it for ever. */
const SPARE = 0.03;

/** What a driven hub can push at a metre from its middle, in metres of drawn line. As much as a mill (mills.ts). */
const STRENGTH = 16;
/** What a metre of line weighs (N). */
const METRE = 0.16 * 10;
/** What it takes to turn a free one (Nm), and how fast it comes to rest by itself. */
const DRAG = 0.06;
const COAST = 0.35;
/** Rubber on straw. Ice stays as slippery as it is. */
const GRIP = 0.9;

/** Below this share of its speed, for this long (s), a driven hub is stuck. */
const STUCK_SPEED = 0.15;
const STUCK_TIME = 0.4;
/** A hub goes round if it does so at least this fast (rad/s), or, if it is driven slowly, at this share of that, for this long (s). */
const SPIN = 5 * DEG;
const SPIN_SHARE = 0.4;
const SPIN_TIME = 0.2;

/** How far a gate goes for every radian (m), and how fast it sinks back (m/s). */
export const WIND = 0.6;
const SINK = 0.35;
/** A gate that something holds up is not wound on any further than this (m). */
const AHEAD = 0.25;

export interface Wheel {
  /** From its middle to the middle of the line. */
  r: number;
  teeth: number;
  /** Where in its own frame the first of them is (radians). */
  phase: number;
}

export interface Hub {
  def: PieceDef;
  body: Body;
  at: Vec;
  r: number;
  /** How fast it wants to go (rad/s), counter-clockwise. 0 for one that turns freely. */
  speed: number;
  /** What it winds open, whose sign it carries. */
  gate: Gate | null;
  on: Mounted | null;
  /** How far it has turned, and before the latest step, for the painter. */
  angle: number;
  prev: number;
  /** For how long something has been holding it up, and for how long it has been going round (s). */
  held: number;
  spun: number;
  /** Which way round winds its gate up: the way it went when the gate was still shut (1 or -1). */
  way: number;
  /** It needs power, and has none (circuits.ts). Then it stands still, as firmly as it turns. */
  off?: boolean;
}

/** A shape on a hub. */
export interface Mounted {
  hub: Hub;
  body: Body;
  /** Its line. Once that is another one, it has been cut or burnt. */
  points: Vec[];
  /** Null for a bar, or whatever else is on it just as it was drawn. */
  wheel: Wheel | null;
  joint: RevoluteJoint;
  meshed: Array<{ with: Mounted; joint: GearJoint }>;
}

/** What would become of a line: the hub it goes on, the radius if it makes a wheel, and what that would mesh with. */
export interface Plan {
  hub: Hub;
  r: number | null;
  meshes: Mounted[];
}

interface Board {
  readonly level: LevelDef;
  readonly world: World;
  readonly drawn: DrawnShape[];
  readonly gates: Gates | null;
  readonly pond: Pond | null;
}

export const isHub = (def: PieceDef): boolean => Boolean(def.hub) && def.shape.kind === 'box';

export class Gears {
  readonly hubs: Hub[] = [];
  /** How often each of these has happened, for the sounds. */
  readonly count = { mounts: 0, meshes: 0, stalls: 0, ratchets: 0 };
  /** Metres that gates have been wound in all, which is what the ratchet clicks by. */
  private wound = 0;
  private running = false;
  /** Birds and balls, which ride on a wheel instead of rolling off. */
  private readonly round = new Set<Body>();

  constructor(
    private readonly board: Board,
    private readonly ground: Body,
    pieces: Array<{ def: PieceDef; body: Body }>,
    /** Whether a thing is in the way of a line. */
    private readonly solid: (f: Fixture) => boolean,
  ) {
    // Their grip is seen to by `carry`.
    board.world.on('pre-solve', (contact) => {
      const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
      if ((this.round.has(a) && this.mountedOn(b)?.wheel) || (this.round.has(b) && this.mountedOn(a)?.wheel)) contact.setFriction(0);
    });
    for (const { def, body } of pieces) {
      if (def.shape.kind === 'ball' && !isFollower(def)) this.round.add(body);
      if (!isHub(def) || def.shape.kind !== 'box') continue;
      const gate = board.gates?.gates.find((g) => g.def.id === def.hub!.opens) ?? null;
      if (gate) gate.wound ??= 0;
      const speed = def.hub!.turn * DEG;
      this.hubs.push({ def, body, at: [def.x, def.y], r: def.shape.w / 2, speed, gate, on: null, angle: 0, prev: 0, held: 0, spun: 0, way: 0, ...(def.wired && speed && { off: true }) });
    }
  }

  // --------------------------------------------------------------- asking

  mountedOn(body: Body): Mounted | undefined {
    return this.hubs.find((h) => h.on?.body === body)?.on ?? undefined;
  }

  /** On a hub, or a hub itself. */
  has(body: Body): boolean {
    return this.hubs.some((h) => h.body === body || h.on?.body === body);
  }

  isStuck(hub: Hub): boolean {
    return hub.held >= STUCK_TIME;
  }

  /** Is what is on this hub going round? */
  isSpinning(body: Body): boolean {
    return this.hubs.some((h) => h.body === body && h.spun >= SPIN_TIME);
  }

  /** What is held together here without the engine finding that it touches, and where: a shape and its hub, and wheels that mesh. */
  get links(): Array<[Body, Body, Vec]> {
    return this.hubs.flatMap((h) => {
      if (!h.on) return [];
      const { body, wheel, meshed } = h.on;
      return [[h.body, body, h.at], ...meshed.map(({ with: o }) => [body, o.body, lerp(h.at, o.hub.at, (wheel!.r + MESH / 2) / dist(h.at, o.hub.at))] as [Body, Body, Vec])];
    });
  }

  /** True while a hub is turned by a motor, with or without something on it. */
  get driving(): boolean {
    return this.hubs.some(isDriven);
  }

  /** What never stops turning by itself, and so is no reason to wait: whatever a motor has a hold of. */
  isKeptGoing(body: Body): boolean {
    const m = this.mountedOn(body);
    if (!m) return false;
    const seen = new Set([m]);
    for (const x of seen) {
      if (isDriven(x.hub)) return true;
      for (const y of x.meshed) seen.add(y.with);
    }
    return false;
  }

  // ------------------------------------------------------------- mounting

  /** What would become of this line, given in world coordinates. Null if it isn't over a hub that is free. */
  plan(line: Vec[], own?: Body): Plan | null {
    if (line.length < 2 || pathLength(line) < 2 * HALF) return null;
    const ring = circleOf(line);
    const even = ring && reachesOf(line, ring.at);
    const middle = halfway(line);
    let best: { hub: Hub; loop: boolean; away: number } | null = null;
    for (const hub of this.hubs) {
      if (hub.on || !hub.body.isActive()) continue;
      const round = Math.abs(sweepOf(line, hub.at)) >= ROUND;
      const loop = round && ring !== null && even!.least >= EVEN * even!.most && dist(ring.at, hub.at) <= OFF_CENTRE * ring.r;
      if (!round && dist(hub.at, nearestOnPath(hub.at, line)) > hub.r) continue;
      const away = dist(hub.at, round && ring ? ring.at : middle);
      if (!best || away < best.away) best = { hub, loop, away };
    }
    if (!best) return null;
    const { hub, loop } = best;
    const fit = loop ? this.fit(hub, ring!.r, own) : null;
    return { hub, r: fit?.r ?? null, meshes: fit?.meshes ?? [] };
  }

  /** The best radius for a wheel that was drawn this large. Null if there is no room for it at all. */
  private fit(hub: Hub, drawn: number, own?: Body): { r: number; meshes: Mounted[] } | null {
    const wheels = this.hubs.flatMap((h) => (h.on?.wheel ? [h.on] : []));
    const least = hub.r + RIM;
    const r = Math.max(least, drawn);
    const spare = (m: Mounted, x: number) => dist(m.hub.at, hub.at) - m.wheel!.r - MESH - x;
    const snug = wheels.map((m) => r + spare(m, r)).filter((x) => Math.abs(x - r) <= SNAP && x >= least).sort((a, b) => Math.abs(a - r) - Math.abs(b - r));
    const tries = [...snug];
    for (let x = r; x >= Math.max(least, r * LEAST); x *= SHRINK) tries.push(x);
    for (const x of tries) {
      if (wheels.some((m) => spare(m, x) < -LOOSE) || !this.hasRoom(hub.at, x, own)) continue;
      return { r: x, meshes: wheels.filter((m) => spare(m, x) <= LOOSE) };
    }
    return null;
  }

  private hasRoom(at: Vec, r: number, own?: Body): boolean {
    const xf = new Transform(new Vec2(...at), 0);
    const box = new AABB();
    for (const part of rimParts(r, SPARE)) {
      const shape = new PolygonShape(part.map(([x, y]) => new Vec2(x, y)));
      shape.computeAABB(box, xf, 0);
      let free = true;
      this.board.world.queryAABB(box, (f) => {
        const b = f.getBody();
        if (b === own || !b.isActive() || !this.solid(f) || this.mountedOn(b)?.wheel) return true;
        free = !testOverlap(shape, 0, f.getShape(), 0, xf, b.getTransform());
        return free;
      });
      if (!free) return false;
    }
    const ring = rimPoints(r).map(([x, y]): Vec => [x + at[0], y + at[1]]);
    return !(this.board.level.noDraw ?? []).some((rect) => ring.some((p, i) => i > 0 && segmentHitsRect(ring[i - 1], p, rect)));
  }

  /** A line has just landed. If it is over a hub, it goes on that, and what comes back is what is left of its shape. `points` are in the frame of the body. */
  take(body: Body, points: Vec[]): Vec[] {
    const line = points.map(([x, y]): Vec => {
      const w = body.getWorldPoint(new Vec2(x, y));
      return [w.x, w.y];
    });
    const plan = this.plan(line, body);
    if (!plan) return points;
    const { hub, r, meshes } = plan;
    const wheel = r === null ? null : { r, teeth: teethOf(r), phase: 0 };
    if (wheel) {
      body.setTransform(new Vec2(...hub.at), 0);
      points = shapeWheel(body, wheel.r);
    }
    const m = this.put(hub, body, points, wheel);
    if (wheel && meshes.length) {
      wheel.phase = this.phaseFor(m, meshes[0]);
      for (const other of meshes) this.mesh(m, other);
      this.count.meshes++;
    } else this.count.mounts++;
    return points;
  }

  private put(hub: Hub, body: Body, points: Vec[], wheel: Wheel | null): Mounted {
    const joint = new RevoluteJoint(
      // The other end is the floor, which it must still be able to bump into.
      { enableMotor: true, motorSpeed: 0, maxMotorTorque: hub.speed ? STRENGTH * METRE : DRAG, collideConnected: true },
      this.ground,
      body,
      new Vec2(...hub.at),
    );
    this.board.world.createJoint(joint);
    if (!hub.speed) body.setAngularDamping(COAST);
    hub.on = { hub, body, points, wheel, joint, meshed: [] };
    return hub.on;
  }

  /** How to turn the teeth of a new wheel so that they go between those of the other. */
  private phaseFor(m: Mounted, other: Mounted): number {
    const [a, b] = [other.wheel!, m.wheel!];
    const way = Math.atan2(m.hub.at[1] - other.hub.at[1], m.hub.at[0] - other.hub.at[0]);
    // How many teeth on from the first the other one has at the place where they meet. There, this one has to have a gap.
    const there = ((way - other.body.getAngle() - a.phase) * a.teeth) / (2 * Math.PI);
    return way + Math.PI - m.body.getAngle() - ((0.5 - there) * 2 * Math.PI) / b.teeth;
  }

  private mesh(a: Mounted, b: Mounted): void {
    const joint = new GearJoint({}, a.body, b.body, a.joint, b.joint, b.wheel!.teeth / a.wheel!.teeth);
    this.board.world.createJoint(joint);
    a.meshed.push({ with: b, joint });
    b.meshed.push({ with: a, joint });
  }

  /** A bit of what was on a hub, with the hub in it, has moved to another body (joints.ts). */
  moved(from: Joint, to: Joint): void {
    const m = this.hubs.find((h) => h.on?.joint === from)?.on;
    if (!m) return;
    m.joint = to as RevoluteJoint;
    m.body = to.getBodyB();
    m.points = this.board.drawn.find((d) => d.body === m.body)?.points ?? m.points;
  }

  /** Off its hub: rubbed out, burnt, cut or undone. */
  private drop(m: Mounted): void {
    const { world, drawn, pond } = this.board;
    m.hub.on = null;
    m.hub.held = 0;
    for (const { with: other, joint } of m.meshed) {
      other.meshed = other.meshed.filter((x) => x.with !== m);
      if (isThere(world, joint)) world.destroyJoint(joint);
    }
    if (isThere(world, m.joint)) world.destroyJoint(m.joint);
    m.body.setSleepingAllowed(true);
    const d = drawn.find((x) => x.body === m.body);
    if (d && !d.gone && m.body.isActive()) pond?.reshape(m.body, d.points, HALF, d.ink);
  }

  /** Is it still there, and in one piece as far as that matters? */
  private holds(m: Mounted): boolean {
    if (!m.body.isActive() || !m.hub.body.isActive() || !isThere(this.board.world, m.joint)) return false;
    if (!m.wheel) return true;
    const d = this.board.drawn.find((x) => x.body === m.body);
    return d !== undefined && d.points === m.points;
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step. Once the attempt is over (`running` is false) the motors stop. `round` is how long one round of solving is. */
  before(dt: number, round: number, running: boolean): void {
    this.running = running;
    for (const h of this.hubs) if (h.on && !this.holds(h.on)) this.drop(h.on);
    for (const h of this.hubs) {
      h.prev = h.angle;
      if (!h.on || !h.speed) continue;
      const wish = running && !h.off ? h.speed : 0;
      if (h.on.joint.getMotorSpeed() !== wish) h.on.joint.setMotorSpeed(wish);
      if (h.on.body.isSleepingAllowed() !== (wish === 0)) h.on.body.setSleepingAllowed(wish === 0);
    }
    for (const h of this.hubs) if (h.on?.wheel) this.carry(h.on, dt, round);
  }

  /** Take along the birds and balls on a wheel as if they had a flat bottom, and the wheel feels them pull. */
  private carry({ body, hub }: Mounted, dt: number, round: number): void {
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      const { contact, other } = e;
      if (!other || !this.round.has(other) || !contact.isTouching() || !other.isAwake() || !other.isDynamic()) continue;
      const m = contact.getWorldManifold(null);
      if (!m) continue;
      const { points, pointCount } = contact.getManifold();
      let push = 0;
      for (let i = 0; i < pointCount; i++) push += points[i].normalImpulse / round;
      const grip = Math.sqrt(contact.getFixtureA().getFriction() * contact.getFixtureB().getFriction()) * push;
      const mass = other.getMass();
      const [wx, wy] = [-m.normal.y, m.normal.x];
      const c = other.getWorldCenter();
      const spin = body.getAngularVelocity();
      const inertia = turnsAgainst(body, hub.at);
      // How fast it should go to stay where it is on the wheel, and how fast it would go by itself.
      const arm = (c.x - hub.at[0]) * wy - (c.y - hub.at[1]) * wx;
      const v = other.getLinearVelocity();
      const g = this.board.world.getGravity();
      const slip = spin * arm - (v.x * wx + v.y * wy) - (g.x * wx + g.y * wy) * other.getGravityScale() * dt;
      const pull = Math.max(-grip, Math.min(grip, slip / dt / (1 / mass + (arm * arm) / inertia)));
      other.applyForceToCenter(new Vec2(wx * pull, wy * pull), false);
      body.applyTorque(-pull * arm, false);
      const own = turnsAgainst(other, [c.x, c.y]);
      const roll = grip * Math.sqrt((2 * own) / mass);
      other.applyTorque(Math.max(-roll, Math.min(roll, ((spin - other.getAngularVelocity()) * own) / dt)), false);
    }
  }

  /** After a physics step. */
  after(dt: number): void {
    const wound = new Map<Gate, number>();
    for (const h of this.hubs) {
      const driven = this.running && isDriven(h);
      const spin = h.on ? h.on.body.getAngularVelocity() : driven ? h.speed : 0;
      h.angle += spin * dt;
      const was = this.isStuck(h);
      h.held = driven && h.on && spin / h.speed < STUCK_SPEED ? h.held + dt : 0;
      if (this.isStuck(h) && !was) this.count.stalls++;
      const least = h.speed ? Math.min(SPIN, SPIN_SHARE * Math.abs(h.speed)) : SPIN;
      const going = h.on !== null && Math.abs(spin) >= least;
      h.spun = going ? h.spun + dt : 0;
      if (!h.gate) continue;
      if (!h.gate.wound || !h.way) h.way = Math.sign(spin);
      const by = going ? spin * h.way * WIND * dt : 0;
      // Of several hubs that wind the same gate, the one that helps most.
      const other = wound.get(h.gate) ?? 0;
      wound.set(h.gate, by > 0 || other > 0 ? Math.max(by, other) : Math.min(by, other));
    }
    for (const [g, by] of wound) {
      const from = g.wound ?? 0;
      const to = by > 0 ? Math.min(from + by, g.length, g.out + AHEAD) : Math.max(0, from - Math.max(SINK * dt, -by), g.out - AHEAD);
      g.wound = Math.max(0, by > 0 ? Math.max(from, to) : to);
      const clicks = Math.floor(this.wound / PITCH);
      this.wound += Math.max(0, g.wound - from);
      if (Math.floor(this.wound / PITCH) !== clicks) this.count.ratchets++;
    }
  }

  /** Free play goes on with another board, where `heir` finds what a body of the old one has become. */
  adopt(old: Gears, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.wound = old.wound;
    Object.assign(this.count, old.count);
    const moved = new Map<Mounted, Mounted>();
    for (const was of old.hubs) {
      const hub = this.hubs.find((h) => h.body === heir(was.body));
      if (!hub) continue;
      Object.assign(hub, { angle: was.angle, prev: was.prev, held: was.held, spun: was.spun, way: was.way });
      if (hub.gate && was.gate?.def.id === hub.gate.def.id) hub.gate.wound = was.gate.wound;
      const body = was.on && heir(was.on.body);
      const shape = body && this.board.drawn.find((d) => d.body === body);
      // A hub that is taken away from under its wheel leaves that behind.
      if (!shape || dist(hub.at, was.at) > 1e-6) continue;
      this.board.pond?.reshape(body, [], HALF);
      moved.set(was.on!, this.put(hub, body, shape.points, was.on!.wheel && { ...was.on!.wheel }));
    }
    for (const [was, now] of moved) {
      for (const { with: other } of was.meshed) {
        const there = moved.get(other);
        if (there && !now.meshed.some((x) => x.with === there)) this.mesh(now, there);
      }
    }
  }
}

/** How hard a body is to turn round a spot. */
function turnsAgainst(body: Body, [x, y]: Vec): number {
  const mass = body.getMass();
  const c = body.getWorldCenter();
  return body.getInertia() - mass * body.getLocalCenter().lengthSquared() + mass * ((c.x - x) ** 2 + (c.y - y) ** 2);
}

const isDriven = (h: Hub): boolean => h.speed !== 0 && !h.off;

function isThere(world: World, joint: Joint): boolean {
  for (let j = world.getJointList(); j; j = j.getNext()) if (j === joint) return true;
  return false;
}

/** What a screen reader is told about them. */
export function describeGears({ hubs }: Gears): string {
  const driven = hubs.filter((h) => h.speed);
  const free = hubs.length - driven.length;
  const ways = driven.map((h) => (h.speed > 0 ? 'counter-clockwise' : 'clockwise'));
  const parts = [
    ...(driven.length === 1 ? [`a motor that turns ${ways[0]}`] : driven.length ? [`${driven.length} motors that turn ${[...new Set(ways)].join(' or ')}`] : []),
    ...(free ? [free === 1 ? 'a hub that turns freely' : `${free} hubs that turn freely`] : []),
  ];
  const winds = hubs.some((h) => h.gate) ? ' One with a sign opens the gate with the same sign for as long as it goes round.' : '';
  return `On the wall ${driven.length > 1 || (!driven.length && free > 1) ? 'are' : 'is'} ${parts.join(' and ')}. A shape drawn over one turns with it, and a loop round it becomes a wheel.${winds}`;
}

// ------------------------------------------------------------------- outline

const teethOf = (r: number): number => Math.max(6, Math.round((2 * Math.PI * (r + MESH / 2)) / PITCH));
const sidesOf = (r: number): number => Math.round(Math.min(30, Math.max(18, 12 + 8 * r)));

/** A circle as a closed line. */
function rimPoints(r: number): Vec[] {
  const n = sidesOf(r);
  return Array.from({ length: n + 1 }, (_, i): Vec => (i === n ? [r, 0] : [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]));
}

/** The rim of a wheel, teeth included, in convex parts. */
function rimParts(r: number, spare = 0): Vec[][] {
  const line = rimPoints(r);
  const [lo, hi] = [(r - HALF) / r, (r + HALF + TOOTH + spare) / r];
  return line.slice(1).map((q, i) => {
    const p = line[i];
    return [[p[0] * lo, p[1] * lo], [p[0] * hi, p[1] * hi], [q[0] * hi, q[1] * hi], [q[0] * lo, q[1] * lo]];
  });
}

/** Make a drawn body into a wheel round its own middle, as heavy as a line of that length. Gives back the line. */
function shapeWheel(body: Body, r: number): Vec[] {
  const first = body.getFixtureList()!;
  const mat = { friction: first.getFriction() < 0.2 ? first.getFriction() : Math.max(GRIP, first.getFriction()), restitution: first.getRestitution() };
  for (let f = body.getFixtureList(); f; f = body.getFixtureList()) body.destroyFixture(f);
  const parts = rimParts(r).map((p) => body.createFixture({ shape: new PolygonShape(p.map(([x, y]) => new Vec2(x, y))), density: 0, ...mat }));
  for (const f of parts) f.setDensity((2 * HALF) / (2 * HALF + TOOTH));
  body.resetMassData();
  return rimPoints(r);
}

// --------------------------------------------------------- reading a loop

/** How far a line goes round a spot, in radians. */
function sweepOf(line: Vec[], [x, y]: Vec): number {
  let sum = 0;
  let last = Math.atan2(line[0][1] - y, line[0][0] - x);
  for (const p of line) {
    const a = Math.atan2(p[1] - y, p[0] - x);
    const d = a - last;
    sum += Math.atan2(Math.sin(d), Math.cos(d));
    last = a;
  }
  return sum;
}

/** Points all along a line, evenly, whatever its corners are. */
function evenly(line: Vec[]): Vec[] {
  return line.flatMap((p, i) => {
    if (!i) return [p];
    const q = line[i - 1];
    const n = Math.ceil(dist(p, q) / 0.1);
    return Array.from({ length: n }, (_, k): Vec => [q[0] + ((p[0] - q[0]) * (k + 1)) / n, q[1] + ((p[1] - q[1]) * (k + 1)) / n]);
  });
}

/** The circle that fits a line best, by least squares, so that a gap in it does no harm. Null for a straight one. */
function circleOf(line: Vec[]): { at: Vec; r: number } | null {
  const pts = evenly(line);
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  let [uu, vv, uv, uz, vz] = [0, 0, 0, 0, 0];
  for (const [x, y] of pts) {
    const [u, v] = [x - mx, y - my];
    const z = u * u + v * v;
    uu += u * u;
    vv += v * v;
    uv += u * v;
    uz += u * z;
    vz += v * z;
  }
  const det = uu * vv - uv * uv;
  if (det < 1e-9) return null;
  const a = (uz * vv - vz * uv) / (2 * det);
  const b = (vz * uu - uz * uv) / (2 * det);
  return { at: [mx + a, my + b], r: Math.sqrt(a * a + b * b + (uu + vv) / pts.length) };
}

function reachesOf(line: Vec[], at: Vec): { least: number; most: number } {
  const far = evenly(line).map((p) => dist(p, at));
  return { least: Math.min(...far), most: Math.max(...far) };
}

/** The spot halfway along a line. */
function halfway(line: Vec[]): Vec {
  let left = pathLength(line) / 2;
  for (let i = 1; i < line.length; i++) {
    const d = dist(line[i - 1], line[i]);
    if (d >= left && d > 0) return [line[i - 1][0] + ((line[i][0] - line[i - 1][0]) * left) / d, line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * left) / d];
    left -= d;
  }
  return line[line.length - 1];
}
