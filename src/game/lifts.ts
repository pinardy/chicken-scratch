import { PrismaticJoint, PulleyJoint, Vec2 } from 'planck';
import type { Body, Joint, World } from 'planck';
import type { Fires } from './fire';
import { dist, nearestOnPath } from './geometry';
import { paceIn } from './moon';
import { HALF } from './stroke';
import type { PieceDef, Vec } from './types';

/**
 * Lifts: platforms that hang from a wheel. The engine calls `before` and `after` around every physics step; levels without one
 * never create a Lifts at all.
 *
 * The rules, so that a player can plan around them:
 *  - Two lifts share one rope, which never gets longer or shorter: as one goes down, the other goes up by as much. Whatever is on
 *    them decides which: the heavier side sinks, the faster the more it outweighs the other.
 *  - The wheels are a little stiff. A difference of less than STIFF metres of line moves nothing, so that two sides that look the
 *    same stay where they are, and a dot is just enough to tip the balance.
 *  - They stay level and go straight up and down. A platform stops at the floor, at its wheel and at anything solid that is in the way,
 *    and then so does the other one.
 *  - One that shares its rope with nobody is tied to its wheel, and stays where it is.
 *  - The rope is out of the way: lines, birds and everything else pass in front of it. Only scissors and fire can hurt it. Then
 *    both platforms come down, and are loose boards from there on.
 *
 * Each runs on a rail of planck's (a prismatic joint to the ground), with the stop at the wheel as its limit and the stiffness of the
 * wheel as its motor, and a pulley joint ties the two together. The other end of all those is the ground, never something drawn.
 */

export const WHEEL_R = 0.3;
/** How far the bracket stands up from the platform. The rope is tied to the top of it (metres). */
export const HANGER = 0.55;

/** What it takes to get the wheels to turn, in metres of drawn line... */
export const STIFF = 0.2;
/** ...and what a metre of line weighs (kg). */
const METRE = 2 * HALF;
/** How hard the wheels hold back once they turn: by so much for every m/s (N), and by so much for its square. A hen alone sinks at 2 m/s. */
const DRAG = 0.6;
const RUSH = 1;
/** And how hard with the brake on (N), which is more than anything weighs. */
const BRAKE = 1e5;
/** Rounds of solving per step. Two heavy loads on light boards at either end of a rope need more than the usual. */
export const LIFT_ROUNDS = [24, 8] as const;

/** Fire that comes this close to a rope (m) sets it alight, and this much later (s) it is through. */
const HEAT = 0.2;
export const SMOULDER = 0.8;
/** For every so many metres the rope has run it creaks. */
const CREAK_EVERY = 0.7;

export interface Lift {
  def: PieceDef;
  body: Body;
  w: number;
  h: number;
  /** How high its wheel is. */
  top: number;
  /** Where it started. */
  from: Vec;
}

/** One or two lifts on a rope. */
export interface Tackle {
  lifts: [Lift] | [Lift, Lift];
  /** Counts the pairs, for their colour and mark. Null for one that hangs by itself. */
  pair: number | null;
  /** The middles of the wheels, one for each lift. */
  hubs: Vec[];
  joints: Joint[];
  /** The rope has been cut or burnt through. */
  cut: boolean;
  /** Where the rope is alight, and since when. */
  lit: { at: Vec; since: number } | null;
  /** How far the rope has run in all, either way (m), for the creaks. */
  run: number;
  /** A lever holds it where it is (levers.ts). */
  braked?: boolean;
}

/** What Lifts needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body; prev: { a: number } }>;
  readonly fires: Fires | null;
  body(id: string): Body | undefined;
}

const sizeOf = ({ shape }: PieceDef): { w: number; h: number } => (shape.kind === 'box' ? shape : { w: 2, h: 0.25 });

/** The lowest a wheel can be over a platform: right on top of the bracket. */
export const lowestTop = (def: PieceDef): number => def.y + sizeOf(def).h / 2 + HANGER + WHEEL_R;

/** How high the wheel of a lift is. One that is said to be lower than its platform is as low as it can be. */
export const topOf = (def: PieceDef): number => Math.max(def.lift?.top ?? 0, lowestTop(def));

export class Lifts {
  readonly tackles: Tackle[] = [];
  /** How often each of these has happened, for the sounds: a creak of the wheels, and a rope that parted. */
  readonly count = { creaks: 0, parted: 0 };
  /** Seconds of simulation, which run on after the attempt is over. */
  time = 0;

  constructor(private readonly board: Board) {
    const { pieces } = board;
    const lifts = new Map<string, Lift>();
    for (const { def, body } of pieces) {
      if (def.lift) lifts.set(def.id, { def, body, ...sizeOf(def), top: topOf(def), from: [def.x, def.y] });
    }
    let pairs = 0;
    for (const lift of lifts.values()) {
      if (this.tackleOf(lift.body)) continue;
      const to = lift.def.lift!.to;
      const other = to === undefined || to === lift.def.id ? undefined : lifts.get(to);
      const pair = other && !this.tackleOf(other.body) ? other : undefined;
      this.hang(pair ? [lift, pair] : [lift], pair ? pairs++ : null);
    }
  }

  private hang(lifts: Tackle['lifts'], pair: number | null): void {
    const { board } = this;
    const ground = board.body('floor')!;
    const [a, b] = lifts;
    const joints: Joint[] = lifts.map((lift) => {
      const { body, h, top } = lift;
      this.turn(body, 0);
      body.setFixedRotation(true);
      return new PrismaticJoint(
        {
          enableLimit: true,
          // The floor stops it from below, and what is on the floor.
          lowerTranslation: b ? -100 : 0,
          upperTranslation: b ? top - WHEEL_R - HANGER - h / 2 - body.getPosition().y : 0,
          enableMotor: b !== undefined,
          motorSpeed: 0,
          maxMotorForce: 0,
          collideConnected: true,
        },
        ground,
        body,
        body.getPosition(),
        new Vec2(0, 1),
      );
    });
    // The wheels stand beside the ropes that come down from them, so that those hang from the middle of the platforms.
    const side = b && b.from[0] < a.from[0] ? -1 : 1;
    const hubs = lifts.map(({ from: [x], top }, i): Vec => [x + (b ? (i ? -side : side) * WHEEL_R : 0), top]);
    if (b) {
      // planck measures how far they are from their wheels, whichever way. With the wheels far overhead, there is no getting to the other side of them.
      const [over, overB] = [a, b].map((l) => new Vec2(l.from[0], l.from[1] + 100));
      joints.push(new PulleyJoint({}, a.body, b.body, over, overB, a.body.getPosition(), b.body.getPosition(), 1));
    }
    for (const j of joints) board.world.createJoint(j);
    this.tackles.push({ lifts, pair, hubs, joints, cut: false, lit: null, run: 0 });
  }

  private turn(body: Body, a: number): void {
    body.setTransform(body.getPosition(), a);
    this.board.pieces.find((p) => p.body === body)!.prev.a = a;
  }

  tackleOf(body: Body): Tackle | undefined {
    return this.tackles.find((t) => t.lifts.some((l) => l.body === body));
  }

  /** True while a rope is about to give. */
  get busy(): boolean {
    return this.tackles.some((t) => t.lit);
  }

  /** In free play, a changed board goes on where the old one was. */
  adopt(old: Lifts, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.time = old.time;
    Object.assign(this.count, old.count);
    for (const was of old.tackles) {
      for (const { body } of was.lifts) {
        const now = heir(body);
        const t = now && this.tackleOf(now);
        if (!t) continue;
        t.run = was.run;
        t.lit = was.lit;
        if (!was.cut) continue;
        if (!t.cut) this.letGo(t);
        this.turn(now, body.getAngle());
      }
    }
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step: the faster they go, the harder the wheels hold back. */
  before(): void {
    const weight = -this.board.world.getGravity().y * METRE;
    const drag = DRAG * paceIn(this.board.world);
    for (const t of this.tackles) {
      if (t.cut || !t.lifts[1] || !t.lifts.some((l) => l.body.isAwake())) continue;
      const v = Math.max(...t.lifts.map((l) => Math.abs(l.body.getLinearVelocity().y)));
      // Half of it at either wheel. In small steps, as a new value wakes them up.
      const force = t.braked ? BRAKE : Math.round(500 * (STIFF * weight + drag * v + RUSH * v * v)) / 1000;
      for (const j of t.joints) if (j instanceof PrismaticJoint) j.setMaxMotorForce(force);
    }
  }

  /** After a physics step. */
  after(dt: number): void {
    this.time += dt;
    for (const t of this.tackles) {
      if (t.cut) continue;
      if (t.lit && this.time - t.lit.since >= SMOULDER) {
        this.part(t);
        continue;
      }
      if (this.board.fires && !t.lit) this.scorch(t);
      this.rest(t);
      const was = Math.floor(t.run / CREAK_EVERY);
      t.run += Math.abs(t.lifts[0].body.getLinearVelocity().y) * dt;
      if (t.lifts[1] && Math.floor(t.run / CREAK_EVERY) > was) this.count.creaks++;
    }
  }

  /**
   * planck lets a joint go past its limit by a hair, and then keeps everything on it awake for being a hair of a hair further than that.
   * So the stop at the wheel moves up to where the platform has come to rest, and back once that has left.
   */
  private rest({ lifts, joints }: Tackle): void {
    if (!lifts[1]) return;
    const rails = joints.slice(0, 2) as PrismaticJoint[];
    // The rope may still be catching up with a sudden stop.
    const even = Math.abs(rails[0].getJointTranslation() + rails[1].getJointTranslation()) < 5e-4;
    lifts.forEach(({ body, h, top, from }, i) => {
      if (!body.isAwake()) return;
      const rail = rails[i];
      const stop = top - WHEEL_R - HANGER - h / 2 - from[1];
      const past = rail.getJointTranslation() - stop;
      const given = rail.getUpperLimit() > stop;
      if (past < -0.05) {
        if (given) rail.setLimits(-100, stop);
      } else if (!given && even && past > 0 && Math.abs(body.getLinearVelocity().y) < 1e-3) rail.setLimits(-100, stop + Math.min(past, 0.01));
    });
  }

  /** Anything alight sets fire to a rope that it touches. */
  private scorch(t: Tackle): void {
    const { kindling, fuses } = this.board.fires!;
    const rope = ropeOf(t);
    const near = (p: Vec, reach: number): boolean => {
      const at = nearestOnPath(p, rope);
      if (dist(at, p) > reach) return false;
      t.lit = { at, since: this.time };
      return true;
    };
    for (const { bits } of fuses) {
      for (const b of bits) if (b.litAt !== null && b.points.some((q) => near(onBoard(b.body, q), HEAT))) return;
    }
    for (const k of kindling) {
      if (k.litAt === null || !k.body.isActive()) continue;
      const { shape } = k.def;
      if (shape.kind === 'ball' ? near(onBoard(k.body, [0, 0]), shape.r + HEAT / 2) : within(k.body, rope, near)) return;
    }
  }

  /** The rope has been cut or burnt through. Both platforms are loose boards now. */
  part(t: Tackle): void {
    if (t.cut) return;
    this.count.parted++;
    this.letGo(t);
  }

  private letGo(t: Tackle): void {
    t.cut = true;
    t.lit = null;
    for (const j of t.joints) this.board.world.destroyJoint(j);
    t.joints = [];
    for (const { body } of t.lifts) {
      body.setFixedRotation(false);
      body.setAwake(true);
    }
  }

  /** The ropes that cross the line between two points, for scissors (snips.ts). */
  between(a: Vec, b: Vec): Array<{ tackle: Tackle; at: Vec }> {
    return this.tackles.flatMap((tackle) => {
      if (tackle.cut) return [];
      const rope = ropeOf(tackle);
      for (let i = 1; i < rope.length; i++) {
        const at = cross(rope[i - 1], rope[i], a, b);
        if (at) return [{ tackle, at }];
      }
      return [];
    });
  }
}

/** The way a rope runs right now: up from the one bracket, over the wheels and down to the other. `at` says where a platform is, if not where its body is. */
export function ropeOf({ lifts, hubs }: Tackle, at = (l: Lift): number => l.body.getPosition().y): Vec[] {
  const [a, b] = lifts;
  const ring = (l: Lift): Vec => [l.from[0], at(l) + l.h / 2 + HANGER];
  if (!b) return [ring(a), hubs[0]];
  const [p, q] = hubs;
  // Along the upper side of the two wheels, however much higher one of them is.
  const long = dist(p, q) || 1;
  const way = p[0] <= q[0] ? 1 : -1;
  const off: Vec = [(-way * (q[1] - p[1]) * WHEEL_R) / long, (way * (q[0] - p[0]) * WHEEL_R) / long];
  return [
    ring(a), [a.from[0], p[1]], [p[0] + off[0], p[1] + off[1]],
    [q[0] + off[0], q[1] + off[1]], [b.from[0], q[1]], ring(b),
  ];
}

function onBoard(body: Body, [x, y]: Vec): Vec {
  const p = body.getWorldPoint(new Vec2(x, y));
  return [p.x, p.y];
}

/** Whether a rope runs past anything solid of a body that is alight. It goes behind it, so it need not touch the edge. */
function within(body: Body, rope: Vec[], near: (p: Vec, reach: number) => boolean): boolean {
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
    const mid: Vec = [(lo.x + hi.x) / 2, (lo.y + hi.y) / 2];
    const at = nearestOnPath(mid, rope);
    if (Math.abs(at[0] - mid[0]) <= (hi.x - lo.x) / 2 + HEAT / 2 && Math.abs(at[1] - mid[1]) <= (hi.y - lo.y) / 2 + HEAT) return near(at, 0.01);
  }
  return false;
}

/** Where two stretches cross, if they do. */
function cross(p: Vec, q: Vec, a: Vec, b: Vec): Vec | null {
  const [rx, ry] = [q[0] - p[0], q[1] - p[1]];
  const [sx, sy] = [b[0] - a[0], b[1] - a[1]];
  const k = rx * sy - ry * sx;
  if (Math.abs(k) < 1e-9) return null;
  const t = ((a[0] - p[0]) * sy - (a[1] - p[1]) * sx) / k;
  const u = ((a[0] - p[0]) * ry - (a[1] - p[1]) * rx) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [p[0] + t * rx, p[1] + t * ry] : null;
}

/** What a screen reader is told about them. */
export function describeLifts({ tackles }: Lifts): string {
  const pairs = tackles.filter((t) => t.lifts[1]).length;
  if (!pairs) return '';
  const what = pairs === 1 ? 'Two platforms hang on one rope' : `${2 * pairs} platforms hang in ${pairs} pairs, each on one rope`;
  return `${what}, over wheels: when one goes down, the other goes up. The heavier side sinks.`;
}
