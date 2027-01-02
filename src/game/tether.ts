import { Joint, Vec2 } from 'planck';
import type { Body, TimeStep } from 'planck';
import type { Vec } from './types';

/**
 * The string between two yoked hens as the physics engine sees it: a joint that does nothing while there is slack, and keeps the way from the
 * one over every corner it lies on to the other from getting any longer once there is none. So a pull at one end is a pull at the other, just
 * as hard, and every corner on the way is pressed by both. Where the corners are is worked out in yokes.ts.
 */

/** A corner that it lies on: a spot on a body, in the frame of that. */
export interface Corner {
  body: Body;
  local: Vec;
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

/** How it pulls at one body: by so much along x and y, and round its middle. And the same for the rub at the corners. */
interface Pull {
  body: Body;
  x: number;
  y: number;
  a: number;
  rx: number;
  ry: number;
  ra: number;
}

/** It may be this much too long (m) before the solver has to do something about it, and that is how much of it it does at once. */
const SLOP = 0.005;
const MOST_AT_ONCE = 0.2;
/** How much the string rubs on what it lies on. Two hens over a post stay where they are, unless one of them is a dot and a bit heavier. */
const RUB = 0.02;

export class Tether extends Joint {
  static readonly TYPE = 'tether-joint';
  /** From the first body to the second. Whoever changes this wakes them. */
  corners: readonly Corner[] = [];

  /** What it has done in the latest step (N s): held, and rubbed. */
  private held = 0;
  private rubbed = 0;
  private dt = 1 / 60;
  // Worked out at the start of each step.
  private pulls: Pull[] = [];
  private mass = 0;
  private rubMass = 0;
  private over = 0;
  private turned = 0;

  constructor(a: Body, b: Body, public length: number) {
    super({ collideConnected: true }, a, b);
    (this as unknown as { m_type: string }).m_type = Tether.TYPE;
  }

  /** How hard it pulls at both ends (N). 0 while it is slack. */
  get tension(): number {
    return -this.held / this.dt;
  }

  /** How long the way over the corners is now. */
  span(): number {
    return this.measure(false);
  }

  override _reset(): void {}

  override getAnchorA(): Vec2 {
    return this.getBodyA().getWorldCenter();
  }

  override getAnchorB(): Vec2 {
    return this.getBodyB().getWorldCenter();
  }

  override getReactionForce(perSecond: number): Vec2 {
    const end = this.pulls.find((p) => p.body === this.getBodyB());
    return new Vec2((end?.x ?? 0) * this.held * perSecond, (end?.y ?? 0) * this.held * perSecond);
  }

  override getReactionTorque(): number {
    return 0;
  }

  override initVelocityConstraints({ dt, dtRatio }: TimeStep): void {
    this.over = this.measure(true) - this.length;
    this.held = this.over > -0.5 ? this.held * dtRatio : 0;
    this.rubbed *= dtRatio;
    this.dt = dt;
    this.push(this.held, this.rubbed);
  }

  override solveVelocityConstraints({ dt }: TimeStep): void {
    const most = RUB * this.turned * -this.held;
    const rubbed = Math.min(most, Math.max(-most, this.rubbed - this.rubMass * this.rate(true)));
    this.push(0, rubbed - this.rubbed);
    this.rubbed = rubbed;
    // With slack left it only has to be caught if it would run out within this step.
    const held = Math.min(0, this.held - this.mass * (this.rate(false) + Math.min(0, this.over) / dt));
    this.push(held - this.held, 0);
    this.held = held;
  }

  override solvePositionConstraints(): boolean {
    const over = this.measure(true) - this.length;
    if (over <= 0 || this.mass === 0) return true;
    const by = -this.mass * Math.min(MOST_AT_ONCE, over);
    for (const p of this.pulls) {
      if (!p.body.isDynamic()) continue;
      const m = moving(p.body);
      m.c_position.c.x += m.m_invMass * by * p.x;
      m.c_position.c.y += m.m_invMass * by * p.y;
      m.c_position.a += m.m_invI * by * p.a;
    }
    return over <= SLOP;
  }

  /** How fast the way gets longer, or, for the rub, how fast the string runs over the corners. */
  private rate(rub: boolean): number {
    let sum = 0;
    for (const p of this.pulls) {
      // What nothing can push isn't always among what the solver is working on.
      const own = p.body.isDynamic() ? moving(p.body).c_velocity : null;
      const v = own ? own.v : p.body.getLinearVelocity();
      const w = own ? own.w : p.body.getAngularVelocity();
      sum += rub ? p.rx * v.x + p.ry * v.y + p.ra * w : p.x * v.x + p.y * v.y + p.a * w;
    }
    return sum;
  }

  private push(held: number, rubbed: number): void {
    for (const p of this.pulls) {
      if (!p.body.isDynamic()) continue;
      const m = moving(p.body);
      m.c_velocity.v.x += m.m_invMass * (held * p.x + rubbed * p.rx);
      m.c_velocity.v.y += m.m_invMass * (held * p.y + rubbed * p.ry);
      m.c_velocity.w += m.m_invI * (held * p.a + rubbed * p.ra);
    }
  }

  /** The length of the way, and with `solving` also how it pulls at everything, for where the solver has it now. */
  private measure(solving: boolean): number {
    const stops: Corner[] = [{ body: this.getBodyA(), local: MIDDLE }, ...this.corners, { body: this.getBodyB(), local: MIDDLE }];
    const at = stops.map(({ body, local }) => place(body, local, solving));
    const way: Vec[] = [];
    let length = 0;
    for (let i = 1; i < at.length; i++) {
      const [dx, dy] = [at[i].x - at[i - 1].x, at[i].y - at[i - 1].y];
      const long = Math.hypot(dx, dy);
      length += long;
      way.push(long > 1e-6 ? [dx / long, dy / long] : (way.at(-1) ?? [0, 0]));
    }
    if (!solving) return length;
    this.pulls = [];
    this.turned = 0;
    const last = at.length - 1;
    at.forEach((p, i) => {
      const [inX, inY] = i ? way[i - 1] : [0, 0];
      const [outX, outY] = i < last ? way[i] : [0, 0];
      if (i && i < last) this.turned += Math.abs(Math.atan2(inX * outY - inY * outX, inX * outX + inY * outY));
      // The rub is between the first stretch and the last: as the one gets longer, the other gets shorter.
      const first = i === 0 ? -0.5 : i === 1 ? 0.5 : 0;
      const end = i === last ? -0.5 : i === last - 1 ? 0.5 : 0;
      const [x, y] = [inX - outX, inY - outY];
      const [rx, ry] = last > 1 ? [first * way[0][0] + end * way[last - 1][0], first * way[0][1] + end * way[last - 1][1]] : [0, 0];
      let pull = this.pulls.find((q) => q.body === p.body);
      if (!pull) this.pulls.push((pull = { body: p.body, x: 0, y: 0, a: 0, rx: 0, ry: 0, ra: 0 }));
      pull.x += x;
      pull.y += y;
      pull.a += p.armX * y - p.armY * x;
      pull.rx += rx;
      pull.ry += ry;
      pull.ra += p.armX * ry - p.armY * rx;
    });
    let [k, r] = [0, 0];
    for (const p of this.pulls) {
      if (!p.body.isDynamic()) continue;
      const { m_invMass, m_invI } = moving(p.body);
      k += m_invMass * (p.x * p.x + p.y * p.y) + m_invI * p.a * p.a;
      r += m_invMass * (p.rx * p.rx + p.ry * p.ry) + m_invI * p.ra * p.ra;
    }
    this.mass = k > 1e-9 ? 1 / k : 0;
    this.rubMass = r > 1e-9 ? 1 / r : 0;
    return length;
  }
}

const MIDDLE: Vec = [0, 0];

interface Spot {
  body: Body;
  x: number;
  y: number;
  /** From the middle of its weight to here. */
  armX: number;
  armY: number;
}

function place(body: Body, [x, y]: Vec, solving: boolean): Spot {
  const { m_sweep, c_position } = moving(body);
  const own = solving && body.isDynamic();
  const angle = own ? c_position.a : body.getAngle();
  const c = own ? c_position.c : body.getWorldCenter();
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [lx, ly] = [x - m_sweep.localCenter.x, y - m_sweep.localCenter.y];
  const [armX, armY] = [cos * lx - sin * ly, sin * lx + cos * ly];
  return { body, x: c.x + armX, y: c.y + armY, armX, armY };
}

/** Lets the solver know that a loose thing with the string over it belongs with the hens. It does nothing by itself. */
export class Lean extends Joint {
  static readonly TYPE = 'lean-joint';

  constructor(hen: Body, on: Body) {
    super({ collideConnected: true }, hen, on);
    (this as unknown as { m_type: string }).m_type = Lean.TYPE;
  }

  override _reset(): void {}

  override getAnchorA(): Vec2 {
    return this.getBodyA().getWorldCenter();
  }

  override getAnchorB(): Vec2 {
    return this.getBodyB().getWorldCenter();
  }

  override getReactionForce(): Vec2 {
    return new Vec2(0, 0);
  }

  override getReactionTorque(): number {
    return 0;
  }

  override initVelocityConstraints(): void {}

  override solveVelocityConstraints(): void {}

  override solvePositionConstraints(): boolean {
    return true;
  }
}

/** Is this joint only a string that lies over something? That holds it nowhere. */
export const isLean = (j: Joint): boolean => j.getType() === Lean.TYPE;
/** Is this the string between two hens? */
export const isTether = (j: Joint): boolean => j.getType() === Tether.TYPE;
