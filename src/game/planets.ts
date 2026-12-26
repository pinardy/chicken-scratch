import { Vec2 } from 'planck';
import type { Body, CircleShape, PolygonShape, World } from 'planck';
import { areaOf } from './pond';
import { turned, zonesOf } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * Little planets. The engine calls `before` ahead of every physics step; levels without a planet never create a Planets at all.
 *
 * The rules, so that a player can plan around them:
 *  - Inside a planet's ring, down is towards the planet. Its pull takes the place of the ordinary one there, and is as strong at the
 *    edge of the ring as it is on the ground. Outside of every ring things fall as they do anywhere else.
 *  - Where rings overlap, the nearer ground wins. The dotted line between two planets is where that changes over.
 *  - That goes for every bit of a thing by itself: a long line can lie across two worlds, each end held by its own.
 *  - The air in a ring is thin, but it is air: whatever flies round comes down after a few rounds. On the ground things roll to a stop.
 *  - Balloon ink rises, away from the planet. Below one it hangs at the edge of the ring; from the top it flies off.
 *  - A chick that follows walks round to the hen, the short way. A fox on his round goes right round the planet that he stands on.
 *  - Water in a ring lifts nothing. Pigs, dogs and sheep, and what hangs on a wheel or is nailed down, takes no notice of a planet.
 *
 * To the rest of the engine, a thing in a ring has lost its ordinary weight: `turnOf` (turns.ts) is 0 for it. What the planet does
 * instead is in `pullOn` for a body, and in `fallAt` for a spot on the board.
 */

/** A ring is never narrower than this (m), whatever `reach` says, so that a hen has room to stand in it. */
const LEAST_RING = 0.8;
/** Over so many metres at its edge the pull comes up to its strength, and changes from one planet to the other in between two. */
const EDGE = 0.2;
/** Share of its speed that a thing loses each second in there. */
const AIR = 0.16;
/** On the ground it also loses this much (m/s^2), until it is slower than STOP_SPEED and comes to rest gently. */
const STICK = 0.6;
const STOP_SPEED = 0.05;
/** What is longer than this (m) is weighed bit by bit. */
const CHUNK = 0.5;

/** Coming into a ring slower than this (m/s) makes no sound, and nothing makes one twice within so many seconds. */
const HUM_SPEED = 1.5;
const HUM_GAP = 1.5;

export interface Planet {
  def: PieceDef;
  body: Body;
  at: Vec;
  r: number;
  /** How far its ring is from its middle. */
  reach: number;
  /** m/s^2, everywhere in the ring. */
  pull: number;
}

/** What planets do at a spot: the pull there, and how much of the ordinary one is gone. */
export interface Fall {
  x: number;
  y: number;
  share: number;
}

const planetsIn = new WeakMap<World, Planet[]>();
const pulls = new WeakMap<Body, Fall>();

export const isPlanet = (def: PieceDef): boolean => Boolean(def.planet) && def.shape.kind === 'ball';

/** How far the ring of this one goes. */
export function ringOf(def: PieceDef): number {
  const r = def.shape.kind === 'ball' ? def.shape.r : 0;
  return Math.max(def.planet?.reach ?? 0, r + LEAST_RING);
}

/** How hard planets pull this body as a whole, in m/s^2, or null if it is in no ring. */
export const pullOn = (body: Body): Fall | null => pulls.get(body) ?? null;

/** What planets do at this spot, or null outside of every ring. */
export const pullAt = (world: World, x: number, y: number): Fall | null => feltAt(planetsIn.get(world), x, y);

/** Which way and how fast things fall at this spot, whatever makes them. Without planets that is the gravity of the world. */
export function fallAt(world: World, x: number, y: number): { x: number; y: number } {
  const g = world.getGravity();
  const f = pullAt(world, x, y);
  return f ? { x: f.x + g.x * (1 - f.share), y: f.y + g.y * (1 - f.share) } : g;
}

/** The planet whose ground is nearest to this spot, if it is in a ring. */
export function planetAt(world: World, x: number, y: number): Planet | null {
  let best: Planet | null = null;
  let least = Infinity;
  for (const p of planetsIn.get(world) ?? []) {
    const d = Math.hypot(x - p.at[0], y - p.at[1]);
    if (d < p.reach && d - p.r < least) [best, least] = [p, d - p.r];
  }
  return best;
}

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function feltAt(planets: readonly Planet[] | undefined, x: number, y: number): Fall | null {
  if (!planets) return null;
  let out: Fall | null = null;
  // How much each counts, and what is left of the ordinary pull.
  let [sum, rest, fx, fy] = [0, 1, 0, 0];
  for (const p of planets) {
    const [dx, dy] = [p.at[0] - x, p.at[1] - y];
    const d = Math.hypot(dx, dy);
    if (d >= p.reach) continue;
    const inside = smooth((p.reach - d) / EDGE);
    let weight = inside;
    for (const q of planets) {
      if (q === p) continue;
      const e = Math.hypot(q.at[0] - x, q.at[1] - y);
      if (e < q.reach) weight *= 1 - smooth((q.reach - e) / EDGE) * smooth(0.5 + (d - p.r - (e - q.r)) / (2 * EDGE));
    }
    out ??= { x: 0, y: 0, share: 0 };
    sum += weight;
    rest *= 1 - inside;
    // Right in the middle there is no way down. Nothing gets there, but numbers have to stay numbers.
    const k = (weight * p.pull) / (d || 1);
    fx += dx * k;
    fy += dy * k;
  }
  if (!out || sum <= 0) return null;
  out.share = 1 - rest;
  out.x = (fx * out.share) / sum;
  out.y = (fy * out.share) / sum;
  return out;
}

/** Which way is up for a body that is in a ring, or mostly: away from the planet. Null for the rest. */
export function upOn(body: Body): Vec | null {
  const f = pulls.get(body);
  const size = f && f.share >= 0.5 ? Math.hypot(f.x, f.y) : 0;
  return size > 0 ? [-f!.x / size, -f!.y / size] : null;
}

/** From one body to another, as seen by the first: how far to its right and how far up. On one planet that is the short way round. */
export function wayTo(from: Body, to: Body): Vec {
  const [p, q] = [from.getPosition(), to.getPosition()];
  const planet = upOn(from) && planetAt(from.getWorld(), p.x, p.y);
  if (!planet || planet !== planetAt(to.getWorld(), q.x, q.y)) return [q.x - p.x, q.y - p.y];
  const [a, b] = [p, q].map(({ x, y }): Vec => [x - planet.at[0], y - planet.at[1]]);
  const far = Math.hypot(...a);
  return [-Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * far, Math.hypot(...b) - far];
}

/** Closer than this to the ground (m), the feet of a fox are on it. */
const FOOT = 0.2;

/** A fox who goes round and round a planet instead of to and fro. */
export interface Round {
  planet: Planet;
  /** Where he is on it, in radians, and how far his middle is from its middle. */
  angle: number;
  far: number;
}

/** The same from the plan of a board, for the level editor: how far he is turned to stand on a planet, in degrees, and round what. */
export function walkRound(pieces: readonly PieceDef[], fox: PieceDef): { planet: PieceDef; angle: number } | null {
  if (fox.shape.kind !== 'fox') return null;
  for (const p of pieces) {
    if (!isPlanet(p) || p.shape.kind !== 'ball') continue;
    if (Math.abs(Math.hypot(fox.x - p.x, fox.y - p.y) - p.shape.r - 0.33 * fox.shape.w) <= FOOT) return { planet: p, angle: (Math.atan2(fox.y - p.y, fox.x - p.x) * 180) / Math.PI - 90 };
  }
  return null;
}

/** Is this fox standing on a planet? Then stand him up straight there. */
export function footingOf(world: World, def: PieceDef, body: Body): Round | null {
  if (def.shape.kind !== 'fox') return null;
  const { x, y } = body.getPosition();
  const planet = planetAt(world, x, y);
  if (!planet) return null;
  const far = Math.hypot(x - planet.at[0], y - planet.at[1]);
  if (Math.abs(far - planet.r - 0.33 * def.shape.w) > FOOT) return null;
  const angle = Math.atan2(y - planet.at[1], x - planet.at[0]);
  body.setTransform(body.getPosition(), angle - Math.PI / 2);
  return { planet, angle, far: planet.r + 0.33 * def.shape.w };
}

/** Take him on by so many metres in one step, to the right as he sees it if more than 0. */
export function goRound(round: Round, body: Body, step: number, dt: number): void {
  round.angle -= step / round.far;
  const { x, y } = body.getPosition();
  const turn = round.angle - Math.PI / 2 - body.getAngle();
  body.setLinearVelocity(new Vec2((round.planet.at[0] + round.far * Math.cos(round.angle) - x) / dt, (round.planet.at[1] + round.far * Math.sin(round.angle) - y) / dt));
  body.setAngularVelocity(Math.atan2(Math.sin(turn), Math.cos(turn)) / dt);
}

/** The weight of a body, bit by bit, in its own frame. */
interface Bits {
  at: Vec[];
  mass: number[];
  total: number;
  /** How far the furthest is from the body's own middle. */
  reach: number;
  /** What it was worked out from: lines burn, and snowballs grow. */
  key: number;
}

export class Planets {
  readonly planets: Planet[] = [];
  /** How many times something has come flying into a ring, and how fast it was the last time (0..1), for the sound. */
  entries = 0;
  entrySize = 0;

  private readonly bits = new WeakMap<Body, Bits>();
  /** What takes no notice of planets. */
  private readonly immune = new Set<Body>();
  private readonly hummed = new Map<Body, number>();
  /** Seconds of simulation. */
  private time = 0;

  constructor(
    private readonly world: World,
    pieces: ReadonlyArray<{ def: PieceDef; body: Body }>,
    /** The level has upside-down zones as well. The two share `turned`, and the zones come first. */
    private readonly zoned = false,
  ) {
    for (const { def, body } of pieces) {
      if (isPlanet(def) && body.isStatic() && def.shape.kind === 'ball') {
        const { x, y } = body.getPosition();
        this.planets.push({ def, body, at: [x, y], r: def.shape.r, reach: ringOf(def), pull: def.planet!.pull });
      } else if (def.lift || ['pig', 'dog', 'sheep'].includes(def.shape.kind)) this.immune.add(body);
    }
    planetsIn.set(world, this.planets);
    const others = zonesOf.get(world);
    zonesOf.set(world, (body, at) => {
      const share = this.immune.has(body) ? 0 : (feltAt(this.planets, ...at)?.share ?? 0);
      return (1 - (1 - 2 * (others?.(body, at) ?? 0)) * (1 - share)) / 2;
    });
    // So that whoever asks knows before anything has moved.
    for (let b = world.getBodyList(); b; b = b.getNext()) if (b.isDynamic()) this.weigh(b);
  }

  /** Ahead of a physics step, and after the upside-down zones have had their say. */
  before(dt: number): void {
    this.time += dt;
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      // What has come to rest stays at rest: a pull never changes.
      if (!b.isDynamic() || !b.isActive() || this.immune.has(b) || (!b.isAwake() && turned.has(b))) continue;
      const was = pulls.get(b)?.share ?? 0;
      const { fall, torque } = this.weigh(b);
      if (!fall) continue;
      const mass = b.getMass();
      const v = b.getLinearVelocity();
      const speed = v.length();
      const spin = b.getAngularVelocity();
      const inertia = b.getInertia() - mass * b.getLocalCenter().lengthSquared();
      const grounded = touchesAny(b);
      const drag = fall.share * (AIR + (grounded ? STICK / Math.max(speed, STOP_SPEED) : 0));
      const still = fall.share * (AIR + (grounded ? STICK / Math.max(Math.abs(spin), STOP_SPEED) : 0));
      b.applyForceToCenter(new Vec2(mass * (fall.x - v.x * drag), mass * (fall.y - v.y * drag)), false);
      b.applyTorque(torque - spin * still * inertia, false);
      if (was < 0.5 && fall.share >= 0.5 && speed > HUM_SPEED && this.time - (this.hummed.get(b) ?? -Infinity) > HUM_GAP) {
        this.hummed.set(b, this.time);
        this.entries++;
        this.entrySize = Math.min(1, speed / 9);
      }
    }
  }

  /** Take its ordinary weight away as far as it is in a ring, and see what there is instead. */
  private weigh(body: Body): { fall: Fall | null; torque: number } {
    if (this.immune.has(body)) return { fall: null, torque: 0 };
    let t = turned.get(body);
    if (!t) turned.set(body, (t = { own: body.getGravityScale(), turn: 1 }));
    // The zones have just set it anew for whatever is awake.
    const turn = this.zoned ? t.turn : 1;
    const { x, y } = body.getPosition();
    const bits = this.bitsOf(body);
    const near = bits.total > 0 && this.planets.some((p) => Math.hypot(x - p.at[0], y - p.at[1]) < p.reach + bits.reach);
    if (!near) {
      t.turn = turn;
      body.setGravityScale(t.own * turn);
      pulls.delete(body);
      return { fall: null, torque: 0 };
    }
    const [c, s] = [Math.cos(body.getAngle()), Math.sin(body.getAngle())];
    const middle = body.getWorldCenter();
    const g = this.world.getGravity();
    const fall: Fall = { x: 0, y: 0, share: 0 };
    let torque = 0;
    bits.at.forEach(([px, py], i) => {
      const [wx, wy] = [x + px * c - py * s, y + px * s + py * c];
      const felt = feltAt(this.planets, wx, wy);
      if (!felt) return;
      const m = bits.mass[i];
      fall.x += felt.x * m;
      fall.y += felt.y * m;
      fall.share += felt.share * m;
      // Its gravityScale works on its middle. This bit no longer feels any of that.
      const [fx, fy] = [felt.x - g.x * turn * felt.share, felt.y - g.y * turn * felt.share];
      torque += m * ((wx - middle.x) * fy - (wy - middle.y) * fx);
    });
    if (fall.share <= 0) {
      t.turn = turn;
      body.setGravityScale(t.own * turn);
      pulls.delete(body);
      return { fall: null, torque: 0 };
    }
    fall.x *= t.own / bits.total;
    fall.y *= t.own / bits.total;
    fall.share = Math.min(1, fall.share / bits.total);
    t.turn = turn * (1 - fall.share) + 0;
    body.setGravityScale(t.own * t.turn);
    pulls.set(body, fall);
    // A ball is pulled by its middle and never set spinning.
    return { fall, torque: bits.at.length === 1 ? 0 : (torque * t.own * body.getMass()) / bits.total };
  }

  private bitsOf(body: Body): Bits {
    let count = 0;
    for (let f = body.getFixtureList(); f; f = f.getNext()) count++;
    const key = body.getMass() * 1000 + count;
    const known = this.bits.get(body);
    if (known?.key === key) return known;
    const out: Bits = { at: [], mass: [], total: 0, reach: 0, key };
    const add = (at: Vec, mass: number) => {
      out.at.push(at);
      out.mass.push(mass);
      out.total += mass;
      out.reach = Math.max(out.reach, Math.hypot(...at));
    };
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      // The bends of a line weigh nothing.
      if (f.isSensor() || f.getDensity() <= 0) continue;
      if (f.getType() === 'circle') {
        const shape = f.getShape() as CircleShape;
        const { x, y } = shape.getCenter();
        add([x, y], Math.PI * shape.getRadius() ** 2 * f.getDensity());
        continue;
      }
      if (f.getType() !== 'polygon') continue;
      const points = (f.getShape() as PolygonShape).m_vertices.map((p): Vec => [p.x, p.y]);
      const { area, at } = areaOf(points);
      const along: Vec[] = [0, 1].map((i) => [points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]]);
      const [side] = along.sort((a, b) => Math.hypot(...b) - Math.hypot(...a));
      const n = points.length === 4 ? Math.max(1, Math.ceil(Math.hypot(...side) / CHUNK)) : 1;
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n - 0.5;
        add([at[0] + side[0] * k, at[1] + side[1] * k], (area * f.getDensity()) / n);
      }
    }
    this.bits.set(body, out);
    return out;
  }
}

/** Does it touch anything that is solid? */
function touchesAny(body: Body): boolean {
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    if (e.contact.isTouching() && !e.contact.getFixtureA().isSensor() && !e.contact.getFixtureB().isSensor()) return true;
  }
  return false;
}

/** For whoever can't see the board. */
export function describePlanets({ planets }: Planets): string {
  const many = planets.length > 1;
  return `There ${many ? `are ${planets.length} little planets` : 'is a little planet'} on the board, with a ring around ${many ? 'each' : 'it'}. Inside a ring everything falls towards the planet.${many ? ' Where rings overlap, the nearer planet wins.' : ''}`;
}
