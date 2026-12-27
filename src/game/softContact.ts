import type { CircleShape, Contact, Fixture, PolygonShape, Vec2, Vec2Value } from 'planck';

/**
 * Contacts that give, for jelly.ts. Planck only knows hard ones, so here a contact is a spring that can only push. It is worked out inside of
 * planck's own solver, along with everything else, so that it is steady however heavy, light or wedged things are, and whoever reads the
 * impulses of contacts (buttons, belts, eggs) finds them where they always are.
 *
 * How hard it pushes goes by the area that two things share, and which way by the line where one goes into the other. Both change smoothly as
 * things turn and slide. Planck's own depth and normal jump from side to side when it is deep, and a pile of jelly would never lie still.
 */

/** What planck keeps to itself about a contact while it works one out (1.4.2). */
interface Insides {
  m_manifold: { pointCount: number; points: Array<{ normalImpulse: number; tangentImpulse: number }> };
  v_points: Array<{ rA: Vec2Value; rB: Vec2Value; normalImpulse: number; tangentImpulse: number; normalMass: number; tangentMass: number }>;
  v_normal: Vec2Value;
  v_pointCount: number;
  v_friction: number;
  v_tangentSpeed: number;
  v_invMassA: number;
  v_invMassB: number;
  v_invIA: number;
  v_invIB: number;
  p_radiusA: number;
  m_fixtureA: { m_body: Moving };
  m_fixtureB: { m_body: Moving };
  initConstraint(step: Step): void;
  initVelocityConstraint(step: Step): void;
  warmStartConstraint(step: Step): void;
  solveVelocityConstraint(step: Step): void;
  storeConstraintImpulses(step: Step): void;
}
interface Moving {
  c_velocity: { v: Vec2; w: number };
  c_position: { c: Vec2 };
}
interface Step {
  dt: number;
  warmStarting: boolean;
}

export interface Give {
  /** How hard it pushes back for each square metre pushed in (N/m²). */
  firm: number;
  /** Share of critical damping. The less, the more of a fall comes back. */
  damping: number;
  /** How far it gives (m). From there on it is as solid as anything. */
  most: number;
  /** For each m/s along it, metre of width, and share of `most` that it is in (N). */
  drag: number;
}

/** One of the two points where a contact pushes, to either side of the middle of what is shared. */
interface Point {
  mass: number;
  bias: number;
  gamma: number;
  /** They have to part at least this fast, or below 0 close in no faster, so as not to go in too far. */
  slowest: number;
  spring: number;
  hard: number;
  grip: number;
  drag: number;
}

interface Soft extends Give {
  /** It has had its push for this step. */
  done: boolean;
  readonly at: readonly [Point, Point];
}

/** Within this of as far as it gives, it was up against that in the last step already (m). */
const NEAR_FULL = 0.02;
/** Slower than this (m/s) it is sluggish, so that a pile comes to rest. */
const IDLE = 0.25;
const IDLE_DAMPING = 0.3;
/** Corners of what stands in for a ball. */
const ROUND = 20;

/** On the contact itself, as it is asked for all the time. */
interface Softened extends Contact {
  soft?: Soft;
}

/** From now on, and until it ends, this contact gives. */
export function soften(contact: Contact, give: Give): void {
  const point = (): Point => ({ mass: 0, bias: 0, gamma: 0, slowest: 0, spring: 0, hard: 0, grip: 0, drag: 0 });
  const soft: Soft = { ...give, done: false, at: [point(), point()] };
  Object.assign(contact, { soft, initConstraint, initVelocityConstraint, warmStartConstraint, solveVelocityConstraint, storeConstraintImpulses });
  // After a step the engine looks for fast things that are about to jump past each other. To it, whatever is in jelly always is, and it would go
  // over that again and again, and never let it sleep. This tells it that it has already done so often enough.
  Object.defineProperty(contact, 'm_toiCount', { configurable: true, get: tries, set: () => {} });
}

function tries(this: Contact): number {
  return (this as Softened).soft?.done ? Infinity : 0;
}

/** Planck uses contacts again for other things, so what has been changed about one has to be put back when it ends. */
export function harden(contact: Contact): void {
  if (!isSoft(contact)) return;
  const own = contact as unknown as Partial<Insides & Softened>;
  delete own.soft;
  delete own.initConstraint;
  delete own.initVelocityConstraint;
  delete own.warmStartConstraint;
  delete own.solveVelocityConstraint;
  delete own.storeConstraintImpulses;
  Object.defineProperty(contact, 'm_toiCount', { configurable: true, enumerable: true, writable: true, value: 0 });
}

export const isSoft = (contact: Contact): boolean => (contact as Softened).soft !== undefined;

/** How deep (m) things may be in each other at this contact without anything being wrong. */
export const giveAt = (contact: Contact): number => (contact as Softened).soft?.most ?? 0;

/** One of the two has another size than it had. */
export function giveMore(contact: Contact, most: number): void {
  const soft = (contact as Softened).soft;
  if (soft) soft.most = most;
}

const planck = (contact: Insides): Insides => Object.getPrototypeOf(contact);
const softOf = (contact: Insides): Soft => (contact as unknown as Softened).soft!;

/** Things are only pushed apart without any force from where they are further in than it gives. */
function initConstraint(this: Insides, step: Step): void {
  planck(this).initConstraint.call(this, step);
  this.p_radiusA -= softOf(this).most;
}

function initVelocityConstraint(this: Insides, step: Step): void {
  const contact = this as unknown as Contact;
  const soft = softOf(this);
  const { v_invMassA: mA, v_invMassB: mB, v_invIA: iA, v_invIB: iB } = this;
  this.p_radiusA += soft.most;
  planck(this).initVelocityConstraint.call(this, step);
  this.p_radiusA -= soft.most;
  this.v_pointCount = 2;
  const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
  const [a, b] = [fa.getBody(), fb.getBody()];
  const m = contact.getWorldManifold(null)!;
  const depth = -Math.min(...m.separations.slice(0, this.m_manifold.pointCount));
  overlap(fa, fb);
  if (shared.width > 1e-4) [this.v_normal.x, this.v_normal.y] = [shared.nx, shared.ny];
  else [shared.nx, shared.ny] = [this.v_normal.x, this.v_normal.y];
  if (shared.area < 1e-9) [shared.x, shared.y] = [m.points[0].x, m.points[0].y];
  const { nx, ny, area } = shared;
  // As good as no width and yet some area: something thin goes right through. Then it is as wide as it is deep.
  const width = Math.max(shared.width, Math.sqrt(area) / 2, 1e-3);
  const h = step.dt;
  const [ca, cb] = [this.m_fixtureA.m_body.c_position.c, this.m_fixtureB.m_body.c_position.c];
  for (let i = 0; i < 2; i++) {
    const at = soft.at[i];
    const point = this.v_points[i];
    const off = i ? shared.spread : -shared.spread;
    const [px, py] = [shared.x - ny * off, shared.y + nx * off];
    [point.rA.x, point.rA.y] = [px - ca.x, py - ca.y];
    [point.rB.x, point.rB.y] = [px - cb.x, py - cb.y];
    const [ra, rb] = [point.rA.x * ny - point.rA.y * nx, point.rB.x * ny - point.rB.y * nx];
    const [ta, tb] = [point.rA.x * nx + point.rA.y * ny, point.rB.x * nx + point.rB.y * ny];
    const give = mA + mB + iA * ra * ra + iB * rb * rb;
    point.normalMass = give > 0 ? 1 / give : 0;
    point.tangentMass = 1 / (mA + mB + iA * ta * ta + iB * tb * tb || 1);
    const k = (soft.firm * width) / 2;
    const [w1, w2] = [a.getAngularVelocity(), b.getAngularVelocity()];
    const [v1, v2] = [a.getLinearVelocity(), b.getLinearVelocity()];
    // As it was before gravity had its share of this step.
    const idle = Math.hypot(v2.x - w2 * point.rB.y - v1.x + w1 * point.rA.y, v2.y + w2 * point.rB.x - v1.y - w1 * point.rA.x) < IDLE;
    const c = 2 * (idle ? Math.max(IDLE_DAMPING, soft.damping) : soft.damping) * Math.sqrt(k * point.normalMass);
    // How far ahead it looks: not at all takes nothing off a bounce, and a whole step is steady whatever there is on it. What is light needs that.
    const ahead = Math.min(1, h * h * k * give) ** 2;
    const push = (h * soft.firm * area) / 2;
    at.gamma = 1 / (h * (c + ahead * h * k));
    at.bias = push * at.gamma;
    at.mass = 1 / (give + at.gamma);
    at.slowest = Math.min(0, (depth - soft.most) / h);
    at.drag = h * soft.drag * (width / 2) * Math.min(1, area / width / soft.most) ** 2;
    if (!step.warmStarting) {
      // Something about one of the two is being gone over. The spring pushes only once in a step.
      if (soft.done) at.mass = 0;
      at.spring = at.hard = at.grip = 0;
      continue;
    }
    at.spring = push;
    if (depth < soft.most - NEAR_FULL) at.hard = 0;
  }
  soft.done = true;
}

function warmStartConstraint(this: Insides): void {
  const { at } = softOf(this);
  for (let i = 0; i < 2; i++) nudge(this, i, at[i].spring + at[i].hard, at[i].grip);
}

/** A push along the normal, and one across it: to the right of it, as planck has it. */
function nudge(contact: Insides, i: number, along: number, across: number): void {
  const a = contact.m_fixtureA.m_body.c_velocity;
  const b = contact.m_fixtureB.m_body.c_velocity;
  const { rA, rB } = contact.v_points[i];
  const n = contact.v_normal;
  const x = n.x * along + n.y * across;
  const y = n.y * along - n.x * across;
  a.v.x -= contact.v_invMassA * x;
  a.v.y -= contact.v_invMassA * y;
  a.w -= contact.v_invIA * (rA.x * y - rA.y * x);
  b.v.x += contact.v_invMassB * x;
  b.v.y += contact.v_invMassB * y;
  b.w += contact.v_invIB * (rB.x * y - rB.y * x);
}

/** How fast the two part along (x, y). */
function parting(contact: Insides, i: number, x: number, y: number): number {
  const a = contact.m_fixtureA.m_body.c_velocity;
  const b = contact.m_fixtureB.m_body.c_velocity;
  const { rA, rB } = contact.v_points[i];
  return (b.v.x - b.w * rB.y - a.v.x + a.w * rA.y) * x + (b.v.y + b.w * rB.x - a.v.y - a.w * rA.x) * y;
}

function solveVelocityConstraint(this: Insides): void {
  const soft = softOf(this);
  const { x: nx, y: ny } = this.v_normal;
  for (let i = 0; i < 2; i++) {
    const at = soft.at[i];
    const point = this.v_points[i];
    const slip = parting(this, i, ny, -nx) - this.v_tangentSpeed;
    const most = this.v_friction * (at.spring + at.hard) + at.drag * Math.abs(slip);
    const grip = Math.max(-most, Math.min(most, at.grip - point.tangentMass * slip));
    if (grip !== at.grip) nudge(this, i, 0, grip - at.grip);
    at.grip = grip;

    const speed = parting(this, i, nx, ny);
    const spring = Math.max(0, at.spring - at.mass * (speed - at.bias + at.gamma * at.spring));
    // What the spring does to that speed, and then what it still takes not to go in too far.
    const hard = Math.max(0, at.hard - point.normalMass * (speed - at.slowest) - (spring - at.spring));
    nudge(this, i, spring - at.spring + hard - at.hard, 0);
    at.spring = spring;
    at.hard = hard;
  }
}

/** Where everybody else looks for them. Whoever knows of only one point finds all of it there. */
function storeConstraintImpulses(this: Insides): void {
  const { at } = softOf(this);
  const { points, pointCount } = this.m_manifold;
  const sums = at.map((p) => [p.spring + p.hard, p.grip]);
  if (pointCount === 1) [sums[0], sums[1]] = [[sums[0][0] + sums[1][0], sums[0][1] + sums[1][1]], [0, 0]];
  for (let i = 0; i < 2; i++) {
    [this.v_points[i].normalImpulse, this.v_points[i].tangentImpulse] = sums[i];
    if (i < pointCount) [points[i].normalImpulse, points[i].tangentImpulse] = sums[i];
  }
}

// ------------------------------------------------------------------ overlap

/** What two shapes share: how much, where its middle is, how wide the way in is and which way that faces (from the first to the second), and how far it spreads along that. */
const shared = { area: 0, x: 0, y: 0, nx: 0, ny: 0, width: 0, spread: 0 };

/** Corners of both, and of what is left of the first, with whose side it is that starts at each. */
let [xs, ys, own, xt, yt, ownt]: number[][] = [[], [], [], [], [], []];
const [ox, oy]: number[][] = [[], []];

/** In world coordinates, counter-clockwise. A ball always has its corners the same way up, however it turns. */
function corners(f: Fixture, x: number[], y: number[]): void {
  const { p, q } = f.getBody().getTransform();
  x.length = y.length = 0;
  if (f.getType() === 'circle') {
    const shape = f.getShape() as CircleShape;
    const at = shape.getCenter();
    const [cx, cy] = [p.x + at.x * q.c - at.y * q.s, p.y + at.x * q.s + at.y * q.c];
    // So much outside of it that both have the same area.
    const r = shape.getRadius() * FAIR;
    for (let i = 0; i < ROUND; i++) {
      x.push(cx + r * COS[i]);
      y.push(cy + r * SIN[i]);
    }
    return;
  }
  for (const v of (f.getShape() as PolygonShape).m_vertices) {
    x.push(p.x + v.x * q.c - v.y * q.s);
    y.push(p.y + v.x * q.s + v.y * q.c);
  }
}

const COS = Array.from({ length: ROUND }, (_, i) => Math.cos(((i + 0.5) / ROUND) * 2 * Math.PI));
const SIN = Array.from({ length: ROUND }, (_, i) => Math.sin(((i + 0.5) / ROUND) * 2 * Math.PI));
const FAIR = Math.sqrt((2 * Math.PI) / ROUND / Math.sin((2 * Math.PI) / ROUND));

function overlap(a: Fixture, b: Fixture): void {
  corners(a, xs, ys);
  corners(b, ox, oy);
  own.length = 0;
  for (let i = 0; i < xs.length; i++) own.push(1);
  for (let k = 0; k < ox.length && xs.length; k++) {
    const l = (k + 1) % ox.length;
    const kx = ox[k];
    const ky = oy[k];
    const ex = ox[l] - kx;
    const ey = oy[l] - ky;
    xt.length = yt.length = ownt.length = 0;
    const n = xs.length;
    let px = xs[n - 1];
    let py = ys[n - 1];
    let ps = own[n - 1];
    let was = ex * (py - ky) - ey * (px - kx);
    for (let i = 0; i < n; i++) {
      const x = xs[i];
      const y = ys[i];
      const is = ex * (y - ky) - ey * (x - kx);
      if (was >= 0 !== is >= 0) {
        const t = was / (was - is);
        xt.push(px + (x - px) * t);
        yt.push(py + (y - py) * t);
        // On the way out the next side is one of the second, and on the way in the rest of this one.
        ownt.push(was >= 0 ? 0 : ps);
      }
      if (is >= 0) {
        xt.push(x);
        yt.push(y);
        ownt.push(own[i]);
      }
      px = x;
      py = y;
      ps = own[i];
      was = is;
    }
    [xs, xt, ys, yt, own, ownt] = [xt, xs, yt, ys, ownt, own];
  }
  const n = xs.length;
  shared.area = shared.width = shared.spread = 0;
  if (n < 3) return;
  let area = 0;
  let mx = 0;
  let my = 0;
  let nx = 0;
  let ny = 0;
  const [x0, y0] = [xs[0], ys[0]];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = xs[i] - x0;
    const ay = ys[i] - y0;
    const bx = xs[j] - x0;
    const by = ys[j] - y0;
    const part = (ax * by - ay * bx) / 2;
    area += part;
    mx += (part * (ax + bx)) / 3;
    my += (part * (ay + by)) / 3;
    if (!own[i]) continue;
    nx += by - ay;
    ny += ax - bx;
  }
  if (area < 1e-9) return;
  shared.area = area;
  shared.x = x0 + mx / area;
  shared.y = y0 + my / area;
  shared.width = Math.hypot(nx, ny);
  if (shared.width < 1e-4) return;
  [shared.nx, shared.ny] = [nx / shared.width, ny / shared.width];
  // How far from its middle it is, on the whole, along the way in.
  let second = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = xs[i] - shared.x;
    const ay = ys[i] - shared.y;
    const bx = xs[j] - shared.x;
    const by = ys[j] - shared.y;
    const s = ay * shared.nx - ax * shared.ny;
    const t = by * shared.nx - bx * shared.ny;
    second += ((ax * by - ay * bx) * (s * s + s * t + t * t)) / 12;
  }
  shared.spread = Math.sqrt(Math.max(0, second / area));
}
