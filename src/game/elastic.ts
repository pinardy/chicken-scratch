import { Joint, Vec2 } from 'planck';
import type { Body, TimeStep, World } from 'planck';
import type { Rope } from './rope';
import type { Vec } from './types';

/**
 * Elastic ink. It is made and kept by Ropes (rope.ts), link by link like a rope and tied on the same way, but between its links, and
 * between those and what it is tied to, there are springs instead of hinges. The rules, so that a player can learn them:
 *  - It is stretched as you draw it: left to itself it wants to be half as long. So whatever its ends hold is pulled together at once.
 *  - It pulls in step with its stretch, whatever its length: twice as far past the length it wants is twice the pull.
 *  - At about twice the length it was drawn it will give no further.
 *  - Its ends hold on to what they are drawn over. With nothing else within reach they hold on to each other, and it is a rubber band.
 *  - An end that holds nothing springs back. A dot is only a dot.
 */

/** How much longer than it wants to be it is when it is drawn, and at the very most. */
export const DRAWN = 2;
export const MOST = 4;
/** What it takes to make it twice as long as it wants to be (N). Fresh from the pen it pulls with this: 6.4 N lifts a hen. */
const PULL = 30;
/** Past the most, it takes this much more. */
const HARD = 25;
/** It gets warm: how long the drag lags behind the pull (s). This is what makes a bounce die down. */
const LAG = 0.006;
/** What hangs on it or lies on it loses this much of what a rope would take off its speed (see `calm`): elastic is for bouncing on. */
export const LIVELY = 0.4;
/** It weighs this much of what other ink does, or most of its pull would go into shifting itself. */
export const LIGHT = 0.5;
/** Each link is this much longer than its share of the line as drawn, so that there is no way through between them however far apart they get. */
const LAP = 1.12;

/** It lets go with a twang if it gets shorter by this much of its own length within a moment. */
const TWANG = 0.45;
/** How fast the memory of how long it has been fades (1/s). */
const FORGET = 0.5;

/** What makes a rope a piece of elastic. */
export interface Band {
  /** Its ends hold on to each other. */
  ring: boolean;
  /** The longest it has been of late, as a multiple of the length it wants. */
  peak: number;
}

/** A link's two ends, where its springs are fixed, and how far out its solid part goes. In its own frame, from its share p-q of the line, which is stretched this much. */
export function bandLink([px, py]: Vec, [qx, qy]: Vec, stretch: number, first: boolean, last: boolean): { a: Vec; b: Vec; from: Vec; to: Vec } {
  const at = (s: number): Vec => [((qx - px) / 2) * s, ((qy - py) / 2) * s];
  const [a, b] = [at(-1 / stretch), at(1 / stretch)];
  const lap = (LAP * DRAWN) / stretch;
  // Nothing sticks out past the ends of it.
  return { a, b, from: first ? a : at(-lap), to: last ? b : at(lap) };
}

/** Where a link reaches to, in its own frame: halfway across the gap to the next one, on either side. For whoever looks for a line there, and rope has no gaps. */
export function spanOf(rope: Rope, i: number): [Vec, Vec] {
  const { links, band } = rope;
  const { body, a, b } = links[i];
  if (!band) return [a, b];
  const n = links.length;
  const half = (end: Vec, next: Rope['links'][number] | undefined, there: 'a' | 'b'): Vec => {
    if (!next || n === 1) return end;
    const { x, y } = body.getLocalPoint(next.body.getWorldPoint(new Vec2(...next[there])));
    return [(end[0] + x) / 2, (end[1] + y) / 2];
  };
  return [half(a, links[i - 1] ?? (band.ring ? links[n - 1] : undefined), 'b'), half(b, links[i + 1] ?? (band.ring ? links[0] : undefined), 'a')];
}

const lengthOf = ({ a, b }: { a: Vec; b: Vec }) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Put the springs in. `at` is a spot on a body. */
export function string(world: World, { links, ties, band }: Rope): void {
  const n = links.length;
  type Spot = { body: Body; local: Vec };
  const spring = (a: Spot, b: Spot, share: number) =>
    world.createJoint(new Stretch({ bodyA: a.body, bodyB: b.body, localAnchorA: new Vec2(...a.local), localAnchorB: new Vec2(...b.local), share }));
  const head = (i: number): Spot => ({ body: links[i].body, local: links[i].a });
  const tail = (i: number): Spot => ({ body: links[i].body, local: links[i].b });
  // Each spring stands for half of the link on either side, so that it makes no difference how the line was cut up.
  for (let i = 1; i < n; i++) spring(tail(i - 1), head(i), (lengthOf(links[i - 1]) + lengthOf(links[i])) / 2);
  if (band?.ring && n > 2) spring(tail(n - 1), head(0), (lengthOf(links[n - 1]) + lengthOf(links[0])) / 2);
  if (ties[0]) spring(ties[0], head(0), lengthOf(links[0]) / 2);
  if (ties[1]) spring(ties[1], tail(n - 1), lengthOf(links[n - 1]) / 2);
}

/** How long it is, as a multiple of the length it wants. */
export function stretchOf({ links, band }: Rope): number {
  let rest = 0;
  let gaps = 0;
  const p = new Vec2();
  const q = new Vec2();
  links.forEach((l, i) => {
    rest += lengthOf(l);
    const next = links[i + 1] ?? (band?.ring ? links[0] : undefined);
    if (!next || next === l) return;
    p.set(l.body.getWorldPoint(new Vec2(...l.b)));
    q.set(next.body.getWorldPoint(new Vec2(...next.a)));
    gaps += Math.hypot(q.x - p.x, q.y - p.y);
  });
  // The springs at its knots are left out, so what is measured is one link short.
  const inner = links.length - (band?.ring ? 0 : 1);
  return inner ? 1 + (gaps / rest) * (links.length / inner) : 1;
}

/** Once a step, for the sound of it. How much it has just let go of, if that is worth a twang, or else 0. */
export function twangOf(rope: Rope, dt: number): number {
  const band = rope.band!;
  const now = stretchOf(rope);
  band.peak = Math.max(now, band.peak - FORGET * dt);
  const lost = band.peak - now;
  if (lost < TWANG) return 0;
  band.peak = now;
  return lost;
}

// ------------------------------------------------------------------- spring

interface StretchDef {
  bodyA: Body;
  bodyB: Body;
  localAnchorA: Vec2;
  localAnchorB: Vec2;
  /** The length of elastic that it stands for (m), when that is left to itself. */
  share: number;
  impulse?: Vec2;
}

/** What the solver keeps on a body while it works. It isn't in planck's types. */
interface Moving {
  m_invMass: number;
  m_invI: number;
  m_sweep: { localCenter: Vec2 };
  c_position: { c: Vec2; a: number };
  c_velocity: { v: Vec2; w: number };
}
const moving = (b: Body) => b as unknown as Moving;

/**
 * Two spots that want to be in the same place, and pull harder the further they are apart. planck has springs of its own, but how stiff those are
 * depends on what they hold, and they don't get harder at the end. As with those, the pull is worked out for the end of the step
 * instead of the start, which keeps even a hard one from blowing up.
 */
export class Stretch extends Joint {
  static readonly TYPE = 'stretch-joint';
  private readonly localA: Vec2;
  private readonly localB: Vec2;
  private readonly share: number;
  /** What it has done in the latest step (N s), on body B. */
  private ix: number;
  private iy: number;
  // Worked out at the start of each step: the arms, the soft bias, and the inverse of the mass it feels.
  private rax = 0;
  private ray = 0;
  private rbx = 0;
  private rby = 0;
  private bx = 0;
  private by = 0;
  private gamma = 0;
  private m11 = 0;
  private m12 = 0;
  private m22 = 0;

  constructor(def: StretchDef) {
    super({ collideConnected: false }, def.bodyA, def.bodyB);
    (this as unknown as { m_type: string }).m_type = Stretch.TYPE;
    this.localA = Vec2.clone(def.localAnchorA);
    this.localB = Vec2.clone(def.localAnchorB);
    this.share = def.share;
    this.ix = def.impulse?.x ?? 0;
    this.iy = def.impulse?.y ?? 0;
  }

  /** What moveJoint (joints.ts) makes a new one from. */
  _serialize(): StretchDef {
    return { bodyA: this.getBodyA(), bodyB: this.getBodyB(), localAnchorA: this.localA, localAnchorB: this.localB, share: this.share };
  }

  override _reset(): void {}

  getLocalAnchorA(): Vec2 {
    return this.localA;
  }

  getLocalAnchorB(): Vec2 {
    return this.localB;
  }

  override getAnchorA(): Vec2 {
    return this.getBodyA().getWorldPoint(this.localA);
  }

  override getAnchorB(): Vec2 {
    return this.getBodyB().getWorldPoint(this.localB);
  }

  override getReactionForce(perSecond: number): Vec2 {
    return new Vec2(this.ix * perSecond, this.iy * perSecond);
  }

  override getReactionTorque(): number {
    return 0;
  }

  override initVelocityConstraints({ dt, dtRatio }: TimeStep): void {
    const a = moving(this.getBodyA());
    const b = moving(this.getBodyB());
    const [ca, sa] = [Math.cos(a.c_position.a), Math.sin(a.c_position.a)];
    const [cb, sb] = [Math.cos(b.c_position.a), Math.sin(b.c_position.a)];
    const [ax, ay] = [this.localA.x - a.m_sweep.localCenter.x, this.localA.y - a.m_sweep.localCenter.y];
    const [bx, by] = [this.localB.x - b.m_sweep.localCenter.x, this.localB.y - b.m_sweep.localCenter.y];
    this.rax = ca * ax - sa * ay;
    this.ray = sa * ax + ca * ay;
    this.rbx = cb * bx - sb * by;
    this.rby = sb * bx + cb * by;
    const gx = b.c_position.c.x + this.rbx - a.c_position.c.x - this.rax;
    const gy = b.c_position.c.y + this.rby - a.c_position.c.y - this.ray;
    const gap = Math.hypot(gx, gy);

    const strain = gap / this.share;
    const over = Math.max(0, strain - (MOST - 1));
    const force = PULL * (strain + HARD * over);
    const stiff = (PULL * (over ? 1 + HARD : 1)) / this.share;
    const drag = (PULL * LAG) / this.share;
    this.gamma = 1 / (dt * (drag + dt * stiff));
    const bias = gap > 1e-9 ? (dt * force * this.gamma) / gap : 0;
    this.bx = gx * bias;
    this.by = gy * bias;

    const mass = a.m_invMass + b.m_invMass + this.gamma;
    const k11 = mass + a.m_invI * this.ray * this.ray + b.m_invI * this.rby * this.rby;
    const k12 = -a.m_invI * this.rax * this.ray - b.m_invI * this.rbx * this.rby;
    const k22 = mass + a.m_invI * this.rax * this.rax + b.m_invI * this.rbx * this.rbx;
    const det = 1 / (k11 * k22 - k12 * k12);
    this.m11 = k22 * det;
    this.m12 = -k12 * det;
    this.m22 = k11 * det;

    // It starts from what it did last time, which is close.
    this.ix *= dtRatio;
    this.iy *= dtRatio;
    this.push(a, b, this.ix, this.iy);
  }

  override solveVelocityConstraints(): void {
    const a = moving(this.getBodyA());
    const b = moving(this.getBodyB());
    const [va, wa, vb, wb] = [a.c_velocity.v, a.c_velocity.w, b.c_velocity.v, b.c_velocity.w];
    const x = vb.x - wb * this.rby - va.x + wa * this.ray + this.bx + this.gamma * this.ix;
    const y = vb.y + wb * this.rbx - va.y - wa * this.rax + this.by + this.gamma * this.iy;
    const px = -(this.m11 * x + this.m12 * y);
    const py = -(this.m12 * x + this.m22 * y);
    this.ix += px;
    this.iy += py;
    this.push(a, b, px, py);
  }

  /** Being soft, it has no place that it must be in. */
  override solvePositionConstraints(): boolean {
    return true;
  }

  private push(a: Moving, b: Moving, x: number, y: number): void {
    a.c_velocity.v.x -= a.m_invMass * x;
    a.c_velocity.v.y -= a.m_invMass * y;
    a.c_velocity.w -= a.m_invI * (this.rax * y - this.ray * x);
    b.c_velocity.v.x += b.m_invMass * x;
    b.c_velocity.v.y += b.m_invMass * y;
    b.c_velocity.w += b.m_invI * (this.rbx * y - this.rby * x);
  }
}
