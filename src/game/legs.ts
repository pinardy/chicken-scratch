import { AABB, BoxShape, PolygonShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, Contact, Vec2Value, World } from 'planck';
import type { DrawnShape } from './engine';
import { DEG } from './geometry';
import { isMudGrip } from './mud';
import type { Oneways } from './oneway';
import { STROKE_W } from './stroke';
import type { PieceDef, Vec } from './types';

/**
 * How animals on four legs get about: the pig (pig.ts), the dog and the sheep (herd.ts). Where they want to go is up to them. All of them
 *  - walk up slopes and step no higher than their knee, and over a line that lies flat;
 *  - are stopped by whatever stands higher and weighs more than a twig, and push along what doesn't;
 *  - always stay on their feet.
 *
 * As with the chicks (followers.ts), the legs are the friction under their feet, which works like a belt. Which way is up for them isn't left to
 * the engine: they turn to the slope that they stand on, and nothing can tip them over.
 */

/** Anything lighter than this many metres of line they push along. */
export const TWIG = 1.5;
const TWIG_MASS = TWIG * STROKE_W;
const MOST_TWIG = 1;
/** The steepest they walk, as a gradient. */
const STEEPEST = Math.tan(38 * DEG);
/** How fine their idea of the ground is (m), and how far short of things they stop. */
const GRAIN = 0.1;
const SHORT = 0.06;
/** What the engine keeps things apart by, and a bit. */
const SKIN = 0.03;

/** How fast they turn to a slope (rad/s), and the steepest they stand. */
const LEANS = 3;
const SPOTS = 4;
const MOST_TILT = 34 * DEG;
/** See LEAN in followers.ts. */
const LEAN = 2.2;
const STEEPEST_STEP = 62 * DEG;
const LEAST_TWIG = 35 * DEG;

/** Its weight goes by this share of the square around it. */
const FULLNESS = 0.36;

/** How one is built, in shares of its length. */
export interface Build {
  /** How high it lifts its feet, how high up it needs room, and how wide a gap it steps across. */
  knee: number;
  tall: number;
  stride: number;
  /** Where its front feet, the tips of them and its nose are, from its middle, and how far down its soles are. */
  foot: number;
  toe: number;
  nose: number;
  sole: number;
  /** Nimble ones step through drawn twigs instead of pushing them along, and nothing drawn ever comes to lie on their backs. */
  nimble?: true;
}

export interface Walker {
  body: Body;
  w: number;
  dir: 1 | -1;
  /** How fast it wants to go, in m/s. */
  pace: number;
  /** Its feet are on something. */
  stands: boolean;
}

/** What there is to one side of it. */
export interface Way {
  /** How far its nose can get, and what keeps it from going on. Null if nothing did, as far as it looked. */
  end: number;
  stop: 'wall' | 'drop' | 'slope' | null;
  /** What is in the way there, for a wall. */
  by?: Body;
}

/** (Re)build one out of these parts. */
export function shapeWalker(body: Body, def: PieceDef, w: number, parts: Vec[][]): void {
  for (let f = body.getFixtureList(); f; ) {
    const next = f.getNext();
    body.destroyFixture(f);
    f = next;
  }
  for (const pts of parts) {
    body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), friction: def.friction ?? 0.6, restitution: def.bounce ?? 0 });
  }
  body.setFixedRotation(true);
  const mass = (def.density ?? 1) * FULLNESS * w * w;
  body.setMassData({ mass, center: new Vec2(0, -0.08 * w), I: mass * w * w * 0.12 });
}

interface Board {
  readonly world: World;
  readonly drawn: DrawnShape[];
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly oneways: Oneways | null;
}

export class Legs {
  private readonly borrowed = new Map<Contact, { speed: number; friction: number }>();
  /** What the nimble ones are in the middle of slipping through. */
  private readonly through = new Map<Walker, Set<Body>>();
  /** How many things there were when somebody last looked round. */
  private there = -1;

  constructor(
    private readonly board: Board,
    private readonly walkers: readonly Walker[],
    private readonly buildOf: (walker: Walker) => Build,
  ) {
    const { world } = board;
    world.on('pre-solve', (c) => this.tread(c));
    world.on('post-solve', (c) => this.giveBack(c));
    world.on('end-contact', (c) => this.borrowed.delete(c));
  }

  /** Has anything moved, come or gone since the last time? If not, there is nothing new to think about. */
  stirs(busy: boolean): boolean {
    let there = 0;
    let awake = false;
    for (let b = this.board.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isActive()) continue;
      there++;
      awake ||= b.isAwake() && !b.isStatic();
    }
    const is = awake || there !== this.there || busy;
    this.there = there;
    return is;
  }

  // --------------------------------------------------------------- walking

  /** What it touches and where that is, near enough: something to go by in telling whether anything has changed. */
  around(p: Walker, mind: string): string {
    const spot = (b: Body) => `${Math.round(b.getPosition().x * 12)},${Math.round(b.getPosition().y * 12)},${Math.round(b.getAngle() * 6)}`;
    const all = [mind, spot(p.body)];
    for (let e = p.body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching() && e.other!.isDynamic()) all.push(spot(e.other!));
    return all.sort().join(' ');
  }

  /** Turn it to the ground that it stands on. */
  tilt(p: Walker, dt: number): void {
    const { body, w } = p;
    const { knee, toe, sole, nimble } = this.buildOf(p);
    const a = body.getAngle();
    const through = this.through.get(p);
    for (const b of through ?? []) if (!isTouching(body, b)) through!.delete(b);
    if (!body.isAwake() || !body.isDynamic() || (nimble && this.isGlued(body))) return;
    // How it would come to rest there: on the two highest spots with its middle in between.
    const spots: Vec[] = [];
    for (let i = -SPOTS; i <= SPOTS; i++) {
      const x = (i / SPOTS) * toe * w;
      const top = body.getWorldPoint(new Vec2(x, (knee - sole) * w));
      const y = (nimble ? this.ground(body, top.x, top.y, 2 * knee * w, false) : null) ?? this.ground(body, top.x, top.y, 2 * knee * w);
      if (y !== null) spots.push([top.x - body.getPosition().x, y]);
    }
    let wants = 0;
    let high = -Infinity;
    for (const l of spots) {
      for (const r of spots) {
        if (l[0] > 0 || r[0] <= 0) continue;
        const slope = (r[1] - l[1]) / (r[0] - l[0]);
        const mid = l[1] - slope * l[0];
        if (mid > high + 1e-4) [high, wants] = [mid, Math.atan(slope)];
      }
    }
    const off = Math.max(-MOST_TILT, Math.min(MOST_TILT, wants)) - a;
    const turn = Math.abs(off) < 0.01 ? 0 : Math.max(-LEANS, Math.min(LEANS, off / (4 * dt)));
    if (turn !== body.getAngularVelocity()) body.setAngularVelocity(turn);
  }

  /** How high the ground is there, looking down from y at the most so far. */
  private ground(me: Body, x: number, y: number, far: number, twigs = true): number | null {
    let found: number | null = null;
    this.board.world.rayCast(new Vec2(x, y), new Vec2(x, y - far), (f, point, _n, fraction) => {
      if (f.isSensor() || f.getBody() === me || (!twigs && this.isTwig(f.getBody())) || this.lets(f.getBody(), [0, -1])) return -1;
      found = point.y;
      return fraction;
    });
    return found;
  }

  /** The ground under its feet gets to work like a belt. As for the chicks. */
  private tread(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const pa = this.walkers.find((p) => p.body === a);
    const pb = this.walkers.find((p) => p.body === b);
    if (!pa && !pb) return;
    const manifold = contact.getWorldManifold(null);
    if (!manifold) return;
    const n = manifold.normal;
    if (this.slipsThrough(pa, b, n.y > 0, contact, manifold.points[0]) || this.slipsThrough(pb, a, n.y < 0, contact, manifold.points[0])) return contact.setEnabled(false);
    // Points from A to B, so up is towards whoever stands on the other.
    const p = n.y > 0 ? pb : pa;
    const slope = Math.atan2(Math.abs(n.x), Math.abs(n.y));
    if (!p || (!p.pace && slope < 0.1)) return;
    const { knee, sole } = this.buildOf(p);
    const twig = this.isTwig(p === pa ? b : a);
    // Nothing that light gets it off its feet by going under its chin.
    if (twig && p.body.getLocalPoint(manifold.points[0]).y > (knee - sole) * p.w) {
      contact.setEnabled(false);
      return;
    }
    // Up the side of a twig is no way to go. It walks into it instead.
    const slips = twig && slope > LEAST_TWIG;
    const was = this.borrowed.get(contact) ?? { speed: contact.getTangentSpeed(), friction: contact.getFriction() };
    this.borrowed.set(contact, was);
    if (slips) {
      contact.setFriction(0);
      return;
    }
    if (slope > STEEPEST_STEP) return;
    contact.setFriction(was.friction * (1 + LEAN * Math.tan(slope)));
    if (p.pace) contact.setTangentSpeed(was.speed + p.dir * p.pace);
  }

  /**
   * For the nimble ones: whether they and something drawn go past each other here. A twig they step through, from when they meet it with
   * their side. Of all else that comes down on their backs they are only stopped by what is under their feet.
   */
  private slipsThrough(p: Walker | undefined, b: Body, above: boolean, contact: Contact, { x, y }: Vec2Value): boolean {
    if (!p) return false;
    const { nimble, knee, sole } = this.buildOf(p);
    if (!nimble || !this.board.drawn.some((d) => d.body === b || d.links?.includes(b))) return false;
    const through = this.through.get(p) ?? new Set<Body>();
    this.through.set(p, through);
    const n = contact.getWorldManifold(null)!.normal;
    const twig = this.isTwig(b);
    const side = Math.atan2(Math.abs(n.x), Math.abs(n.y)) > LEAST_TWIG;
    if (above && (!side || twig)) through.add(b);
    else if (twig && side) through.add(b);
    return through.has(b) && (twig || p.body.getLocalPoint(new Vec2(x, y)).y > (knee - sole) * p.w);
  }

  private giveBack(contact: Contact): void {
    const was = this.borrowed.get(contact);
    if (!was) return;
    contact.setFriction(was.friction);
    contact.setTangentSpeed(was.speed);
    this.borrowed.delete(contact);
  }

  // --------------------------------------------------------------- looking

  /** Go along the ground in its mind, as far as it gets that way. `pass` hears of every bit of it: from where to where, and how high the ground is. */
  scout(p: Walker, dir: 1 | -1, far: number, pass?: (from: number, to: number, ground: number) => void): Way {
    const { w, body } = p;
    const build = this.buildOf(p);
    const load = this.through.get(p);
    const at = body.getPosition().x;
    const foot = body.getWorldPoint(new Vec2(dir * build.foot * w, -build.sole * w));
    const nose = at + dir * build.nose * w;
    const knee = build.knee * w;
    let end = nose;
    // From the top of a twig it gets down, however high it is.
    let y = this.ground(body, foot.x, foot.y + SKIN, MOST_TWIG, false) ?? foot.y;
    if (foot.y - y < knee) y = foot.y;
    const heights = [y];
    let gap = 0;
    pass?.(at, nose, y);
    for (let n = foot.x; Math.abs(n - at) < far; n += dir * GRAIN) {
      const next = n + dir * GRAIN;
      const ahead = (next - nose) * dir > 0;
      const by = ahead && this.blocker(body, n, next, y + knee + SKIN, y + build.tall * w, dir, load);
      if (by) return { end: dir === 1 ? Math.max(nose, n - SHORT) : Math.min(nose, n + SHORT), stop: 'wall', by };
      const mid = (n + next) / 2;
      // A twig is no step, but it may do for a bridge.
      const g = this.ground(body, mid, y + knee, 2 * knee + SKIN, false) ?? this.ground(body, mid, y + knee, 2 * knee + SKIN);
      if (g === null) {
        gap += GRAIN;
        if (gap > build.stride * w) {
          // Its front feet stay on the edge.
          const edge = n - dir * (gap - GRAIN) + dir * (build.nose - build.foot - 0.03) * w;
          return { end: (edge - nose) * dir > 0 ? edge : nose, stop: 'drop' };
        }
      } else {
        gap = 0;
        y = g;
      }
      heights.push(y);
      const back = heights[Math.max(0, heights.length - 6)];
      if (y - back > Math.max(knee, 5 * GRAIN * STEEPEST)) return { end: dir === 1 ? Math.max(nose, n - 5 * GRAIN) : Math.min(nose, n + 5 * GRAIN), stop: 'slope' };
      if (ahead) pass?.(n, next, y);
      end = next;
    }
    return { end, stop: null };
  }

  /** Something between those two that it won't walk into. */
  private blocker(me: Body, x0: number, x1: number, y0: number, y1: number, dir: 1 | -1, load?: Set<Body>): Body | undefined {
    const mid = new Vec2((x0 + x1) / 2, (y0 + y1) / 2);
    const shape = new BoxShape(Math.abs(x1 - x0) / 2, (y1 - y0) / 2, mid);
    const box = new AABB(new Vec2(Math.min(x0, x1), y0), new Vec2(Math.max(x0, x1), y1));
    let found: Body | undefined;
    this.board.world.queryAABB(box, (f) => {
      const b = f.getBody();
      if (b === me || f.isSensor() || !b.isActive() || !testOverlap(shape, 0, f.getShape(), 0, AT_ORIGIN, b.getTransform())) return true;
      if (load?.has(b) || this.isTwig(b) || this.lets(b, [dir, 0])) return true;
      found = b;
      return false;
    });
    return found;
  }

  /** A one-way platform that can be passed that way. */
  private lets(b: Body, way: Vec): boolean {
    return this.board.oneways?.isOpenTo(b, way) ?? false;
  }

  private isGlued(b: Body): boolean {
    const { honey } = this.board;
    return honey !== null && honey.clump(b)?.length !== 1;
  }

  /** Loose, and light enough to be pushed along. */
  private isTwig(b: Body): boolean {
    if (!b.isDynamic() || this.walkers.some((p) => p.body === b)) return false;
    const { honey, drawn } = this.board;
    const rope = drawn.find((d) => d.rope && d.links?.includes(b));
    if (rope) return !rope.links!.some(isHeld);
    const all = honey ? honey.clump(b) : [b];
    return all !== null && !all.some((x) => isHeld(x) || this.isPropped(x)) && all.reduce((sum, x) => sum + x.getMass(), 0) < TWIG_MASS;
  }

  /** Does it touch anything loose and heavy, which would be pushed along with it? */
  private isPropped(b: Body): boolean {
    for (let e = b.getContactList(); e; e = e.next ?? null) {
      if (e.contact.isTouching() && e.other!.isDynamic() && e.other!.getMass() >= TWIG_MASS && !this.walkers.some((p) => p.body === e.other)) return true;
    }
    return false;
  }
}

const AT_ORIGIN = Transform.identity();

/** Tied to something that can't move, other than by mud. */
function isHeld(body: Body): boolean {
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!)) return true;
  return false;
}

function isTouching(body: Body, other: Body): boolean {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other === other && e.contact.isTouching()) return true;
  return false;
}

/** Whether there is anything under it to push off from. */
export function isOnFeet({ body }: Walker): boolean {
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    // What lets it through, such as a one-way platform, holds nobody up.
    if (!e.contact.isTouching() || !e.contact.isEnabled()) continue;
    const n = e.contact.getWorldManifold(null)?.normal;
    // Points from A to B.
    if (n && n.y * (e.contact.getFixtureA().getBody() === body ? -1 : 1) > 0.45) return true;
  }
  return false;
}
