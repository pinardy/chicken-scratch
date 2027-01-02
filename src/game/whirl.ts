import { AABB, Vec2 } from 'planck';
import type { Body, CircleShape, Fixture, PolygonShape, World } from 'planck';
import { isAnimal } from './animals';
import { isMudGrip } from './mud';
import type { DrawnShape } from './engine';
import { pullOn } from './planets';
import { STROKE_W } from './stroke';
import { ownScale } from './turns';
import { BOARD_W, type PieceDef, type Vec } from './types';

/**
 * Whirlwinds. The engine calls `before` as nearly the last thing ahead of a physics step; levels without one never create a Whirls at all.
 *
 * The rules, so that a player can plan around them:
 *  - It goes to and fro between two places, always as fast, from the moment that the attempt begins. It is a column, as wide and as high as its box.
 *  - Weight is all that counts, and its sign says how much: so many metres of plain line. Hens, eggs, crates and drawn lines are all the same to it.
 *    What is tied, stuck or hinged together counts as one.
 *  - Whatever is no heavier goes up as soon as its middle is in the column. It comes to the middle of the whirlwind and goes along with it, the way up that it
 *    was, until its top is at the top. What comes later hangs below what came before.
 *  - Whatever is loose and heavier stays where it is, and turns the whirlwind round as soon as that gets there. So does what it can't pick up because it is
 *    pinned, or tied to something that can't move.
 *  - Where it turns, at either end or on the way, it lets go of everything at once. That falls straight down from there, and isn't picked up again until the
 *    whirlwind has been away from it.
 *  - It blows past what is nailed down, and past foxes and everybody else on four legs. What it carries doesn't: a wall that something bumps into takes it out.
 *  - One that stays put never lets go. What it has picked up hangs at the top for good.
 *  - Water, fire and the moon make no difference to it. What burns goes on burning up there, and gives fire to what it meets.
 */

/** How fast things go up in it (m/s), and how fast they come to its middle. */
export const CLIMB = 2.5;
const INWARD = 1.6;
/** How much faster or slower it can make something in one step (m/s). That is what it presses with, so nothing gets squeezed. */
const GRAB = 0.6;
/** On the way up they swing to and fro in it, by this share of its half width. At the top they no longer do, so that they come down right below it. */
const SWING = 0.3;
const SWING_PACE = 0.16;
/** It takes a breath before it goes back (steps). */
export const BREATH = 30;
/** What weighs this much more than the sign says still goes up (m). A hen is 3.98. */
const SLACK = 0.05;
/** What only just touches the top or the bottom of the column is not in it, nor what only just sticks out ahead of its middle (m). */
const GRAZE = 0.05;
/** What has got this far out at the side is no longer in its hold (m). */
const LOST = 0.12;
/** Between things that hang below one another (m). */
const APART = 0.04;
/** After so many trips with something in the air, and with nobody drawing anything, it is all the same from there on. */
const SAME = 8;
/** Whether there is anything left for it to pick up is looked into this often (steps). */
const LOOK = 12;
/** What has hung still for this long (steps) is as good as at rest. */
const CALM = 30;
/** After turning so often without having got hold of anything, it won't. */
const EMPTY = 3;

/** Something in the air. */
export interface Load {
  parts: Body[];
  /** Steps since it was picked up, and for how many of the last ones it has kept still. */
  age: number;
  calm: number;
}

export interface Whirl {
  def: PieceDef;
  body: Body;
  half: number;
  low: number;
  high: number;
  /** Where its middle turns, from left to right. */
  from: number;
  to: number;
  dir: 1 | -1;
  /** Steps until it goes back, while it takes a breath. */
  breath: number;
  loads: Load[];
  /** What it has let go of, until they have parted. */
  spared: Set<Body>;
  /** Turns in a row with nothing in the air. */
  empty: number;
  /** Going by how things are, there is something for it to pick up yet. */
  ahead: boolean;
}

/** All that moves as one with something. */
interface Bundle {
  parts: Body[];
  /** In metres of plain line. */
  metres: number;
  /** Tied to something that can't move. */
  held: boolean;
  /** Somebody on four legs, or in a bubble. */
  immune: boolean;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly bubbles: { holds(body: Body): boolean } | null;
  /** Whoever wears a parachute is lighter to the wind (chutes.ts). */
  readonly chutes?: { lightens(body: Body): number } | null;
}

/** Does so much line turn this one round, instead of going up in it? */
export const tooHeavy = ({ whirl }: PieceDef, metres: number): boolean => metres > whirl!.lifts + SLACK;
/** Does it go anywhere? */
export const isRover = ({ x, whirl }: PieceDef): boolean => Boolean(whirl && whirl.speed > 0 && Math.abs(whirl.to - x) > 0.05);

export class Whirls {
  readonly whirls: Whirl[] = [];
  /** For the sounds: how often one has picked something up, let go of something, and been turned round on its way. */
  readonly count = { whirlUps: 0, whirlDowns: 0, whirlBumps: 0 };

  private steps = 0;
  private over = false;
  private shapes = 0;
  private rides = 0;
  private readonly fourLegged = new Set<Body>();

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (isAnimal(def.shape)) this.fourLegged.add(body);
      if (!def.whirl || def.shape.kind !== 'box') continue;
      const { to } = def.whirl;
      const { w, h } = def.shape;
      const goes = isRover(def);
      this.whirls.push({
        def, body, half: w / 2, low: def.y - h / 2, high: def.y + h / 2, from: goes ? Math.min(def.x, to) : def.x, to: goes ? Math.max(def.x, to) : def.x,
        dir: to < def.x ? -1 : 1, breath: 0, loads: [], spared: new Set(), empty: 0, ahead: true,
      });
    }
  }

  // --------------------------------------------------------------- asking

  /** Is one of them on its way, so that there is something to see? */
  get roving(): boolean {
    return this.whirls.some((w) => isRover(w.def));
  }

  /** True while there is something in the air that will come down, or something yet to be picked up. */
  get busy(): boolean {
    return !this.over && !this.stale && this.whirls.some((w) => isRover(w.def) && (w.loads.length > 0 || (w.ahead && w.empty < EMPTY)));
  }

  /** They have carried things about for so long that nothing new will come of it. */
  get stale(): boolean {
    return this.rides >= SAME;
  }

  /** Does this hang still in one that stays put? */
  hangs(body: Body): boolean {
    return this.whirls.some((w) => !isRover(w.def) && w.loads.some((l) => l.calm >= CALM && l.parts.includes(body)));
  }

  holds(body: Body): boolean {
    return this.whirls.some((w) => w.loads.some((l) => l.parts.includes(body)));
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step, when everybody else has had their say about how fast things go. After the attempt it dies down. */
  before(dt: number, running: boolean): void {
    this.steps++;
    this.over = !running;
    const shapes = this.board.drawn.length;
    if (shapes !== this.shapes) {
      this.shapes = shapes;
      this.rides = 0;
      for (const w of this.whirls) [w.empty, w.ahead] = [0, true];
    }
    for (const w of this.whirls) {
      if (!running) {
        this.letGo(w);
        w.body.setLinearVelocity(new Vec2(0, 0));
        continue;
      }
      const near = this.around(w, w.body.getPosition().x, w.body.getPosition().x);
      this.part(w);
      if (!w.breath) this.pickUp(w, near);
      this.go(w, near, dt);
      this.carry(w, dt);
      if (!w.loads.length && this.steps % LOOK === 0) w.ahead = this.lookAhead(w);
    }
  }

  /** Walk on, or turn round. */
  private go(w: Whirl, near: Bundle[], dt: number): void {
    let step = 0;
    if (w.breath > 0) {
      if (!--w.breath) w.dir = w.dir === 1 ? -1 : 1;
    } else if (isRover(w.def)) {
      const { x } = w.body.getPosition();
      const left = w.dir === 1 ? w.to - x : x - w.from;
      const blocked = near.some((b) => this.inTheWay(w, b));
      if (left < 1e-6 || blocked) {
        if (blocked && left >= 1e-6) this.count.whirlBumps++;
        w.empty = w.loads.length ? 0 : w.empty + 1;
        this.letGo(w);
        w.breath = BREATH;
      } else step = Math.min(w.def.whirl!.speed * dt, left);
    }
    w.body.setLinearVelocity(new Vec2((w.dir * step) / dt, 0));
  }

  /** Too heavy to be picked up, and more ahead of its middle than behind it. */
  private inTheWay(w: Whirl, b: Bundle): boolean {
    if (this.isLight(w, b) || b.immune) return false;
    const { x } = w.body.getPosition();
    const span = spanOf(b, x - w.half, x + w.half, w.low + GRAZE, w.high - GRAZE);
    return span !== null && ((span[0] + span[1]) / 2 - x) * w.dir > GRAZE / 2;
  }

  private isLight(w: Whirl, b: Bundle): boolean {
    return !b.held && !tooHeavy(w.def, b.metres);
  }

  private pickUp(w: Whirl, near: Bundle[]): void {
    const { x } = w.body.getPosition();
    for (const b of near) {
      if (b.immune || !this.isLight(w, b) || b.parts.some((p) => w.spared.has(p) || this.holds(p))) continue;
      const c = middleOf(b.parts);
      if (Math.abs(c[0] - x) > w.half || c[1] < w.low || c[1] > w.high) continue;
      w.loads.push({ parts: b.parts, age: 0, calm: 0 });
      this.count.whirlUps++;
      wake(b.parts);
    }
  }

  /** Forget about whatever it has let go of, once their middles are out of the column. */
  private part(w: Whirl): void {
    const { x } = w.body.getPosition();
    for (const body of w.spared) {
      const c = body.getWorldCenter();
      if (Math.abs(c.x - x) > w.half + LOST || c.y > w.high + LOST || c.y < w.low - LOST || !body.isActive()) w.spared.delete(body);
    }
  }

  private letGo(w: Whirl): void {
    if (!w.loads.length) return;
    for (const { parts } of w.loads) {
      for (const body of parts) {
        w.spared.add(body);
        if (!body.isActive() || !body.isDynamic()) continue;
        body.setLinearVelocity(new Vec2(0, 0));
        body.setAngularVelocity(0);
        body.setAwake(true);
      }
    }
    w.loads = [];
    this.count.whirlDowns++;
    this.rides++;
  }

  private carry(w: Whirl, dt: number): void {
    if (!w.loads.length) return;
    const g = this.board.world.getGravity();
    const { x } = w.body.getPosition();
    const along = w.body.getLinearVelocity().x;
    // Lines get cut and burnt, and eggs hatch, also up here.
    const there = new Set<Body>();
    for (let b = this.board.world.getBodyList(); b; b = b.getNext()) there.add(b);
    let top = w.high;
    for (const load of [...w.loads]) {
      const seed = load.parts.find((b) => there.has(b) && b.isActive() && b.isDynamic());
      const bundle = seed && this.bundleOf(seed);
      const c = bundle && middleOf(bundle.parts);
      // Gone, caught by somebody else, tied down or made heavier in the meantime, or pushed out of it.
      if (!bundle || !c || bundle.immune || !this.isLight(w, bundle) || Math.abs(c[0] - x) > w.half + LOST || c[1] > w.high + LOST) {
        w.loads.splice(w.loads.indexOf(load), 1);
        continue;
      }
      load.parts = bundle.parts;
      load.age++;
      const { up, down } = heightOf(bundle.parts, c[1]);
      const aim = Math.max(w.low + Math.min(down, 0.5), top - up);
      top = aim - down - APART;
      const v = speedOf(bundle.parts);
      const below = aim - c[1];
      const swing = SWING * w.half * Math.min(1, Math.max(0, below - 0.2)) * Math.sin(load.age * SWING_PACE);
      const want: Vec = [along + within((x + swing - c[0]) * 5, INWARD), within(below * 5, CLIMB)];
      const by: Vec = [within(want[0] - v[0], GRAB), within(want[1] - v[1], GRAB)];
      load.calm = Math.hypot(v[0], v[1]) < 0.05 && Math.abs(below) < 0.1 ? load.calm + 1 : 0;
      for (const b of bundle.parts) {
        // Together with what is about to pull it down, so that it comes out right after the step.
        const pull = pullOn(b);
        const weight = b.getGravityScale();
        const own = b.getLinearVelocity();
        // What swings on something else in the same bundle comes to rest up here.
        const calmer = bundle.parts.length > 1 ? 0.04 : 0;
        b.setAwake(true);
        b.setLinearVelocity(new Vec2(
          own.x + (v[0] - own.x) * calmer + by[0] - (g.x * weight + (pull?.x ?? 0)) * dt,
          own.y + (v[1] - own.y) * calmer + by[1] - (g.y * weight + (pull?.y ?? 0)) * dt,
        ));
        b.setAngularVelocity(b.getAngularVelocity() * 0.9);
      }
    }
  }

  // -------------------------------------------------------------- looking

  /** What is at least partly in the column, wherever it stands between these two places. */
  private around(w: Whirl, from: number, to: number): Bundle[] {
    const found = new Set<Body>();
    this.board.world.queryAABB(new AABB(new Vec2(from - w.half, w.low), new Vec2(to + w.half, w.high)), (f) => {
      const body = f.getBody();
      if (!f.isSensor() && body.isDynamic() && body.isActive()) found.add(body);
      return true;
    });
    const out: Bundle[] = [];
    const seen = new Set<Body>();
    for (const body of found) {
      if (seen.has(body)) continue;
      const b = this.bundleOf(body);
      for (const p of b.parts) seen.add(p);
      out.push(b);
    }
    return out;
  }

  private bundleOf(body: Body): Bundle {
    const parts = [body];
    const known = new Set(parts);
    let held = false;
    for (let i = 0; i < parts.length; i++) {
      for (let j = parts[i].getJointList(); j; j = j.next ?? null) {
        if (!j.other || isMudGrip(j.joint!)) continue;
        if (!j.other.isDynamic()) held = true;
        else if (!known.has(j.other)) {
          known.add(j.other);
          parts.push(j.other);
        }
      }
    }
    return {
      parts, held,
      metres: parts.reduce((sum, b) => sum + b.getMass() * ownScale(b) * (this.board.chutes?.lightens(b) ?? 1), 0) / STROKE_W,
      immune: parts.some((b) => this.fourLegged.has(b) || this.board.bubbles?.holds(b)),
    };
  }

  /** With everything as it is now: is there anything that it will come by and can pick up, before something turns it round? */
  private lookAhead(w: Whirl): boolean {
    const { x } = w.body.getPosition();
    const all = this.around(w, w.from, w.to).filter((b) => !b.immune);
    let [left, right] = [w.from - w.half, w.to + w.half];
    for (const b of all) {
      if (this.isLight(w, b)) continue;
      const span = spanOf(b, w.from - w.half, w.to + w.half, w.low + GRAZE, w.high - GRAZE);
      if (!span) continue;
      if (span[0] > x) right = Math.min(right, span[0]);
      if (span[1] < x) left = Math.max(left, span[1]);
    }
    return all.some((b) => {
      const c = middleOf(b.parts);
      return this.isLight(w, b) && c[0] > left && c[0] < right && c[1] > w.low && c[1] < w.high;
    });
  }

  /** For free play: go on from another board on which the same whirlwinds are. `heir` stands in for one that was turned or stretched. */
  adopt(old: Whirls, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    this.steps = old.steps;
    Object.assign(this.count, old.count);
    for (const w of this.whirls) {
      const was = old.whirls.find((o) => heir(o.body) === w.body);
      if (!was) continue;
      if (twin(was.body)) Object.assign(w, { dir: was.dir, breath: was.breath });
      w.loads = was.loads.flatMap((l) => (l.parts.every((p) => twin(p)) ? { ...l, parts: l.parts.map((p) => twin(p)!) } : []));
      for (const s of was.spared) if (twin(s)) w.spared.add(twin(s)!);
    }
  }
}

// ------------------------------------------------------------------ helpers

const within = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

function middleOf(parts: Body[]): Vec {
  if (parts.length === 1) return [parts[0].getWorldCenter().x, parts[0].getWorldCenter().y];
  let [mass, x, y] = [0, 0, 0];
  for (const b of parts) {
    const c = b.getWorldCenter();
    mass += b.getMass();
    x += b.getMass() * c.x;
    y += b.getMass() * c.y;
  }
  return [x / mass, y / mass];
}

function speedOf(parts: Body[]): Vec {
  let [mass, x, y] = [0, 0, 0];
  for (const b of parts) {
    const v = b.getLinearVelocity();
    mass += b.getMass();
    x += b.getMass() * v.x;
    y += b.getMass() * v.y;
  }
  return mass ? [x / mass, y / mass] : [0, 0];
}

/** What lies on it has to notice that it goes. */
function wake(parts: Body[]): void {
  for (const b of parts) {
    b.setAwake(true);
    for (let e = b.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  }
}

/** The corners of a fixture on the board, and how far it is rounded beyond them. */
function cornersOf(f: Fixture): { pts: Vec[]; r: number } {
  const body = f.getBody();
  const ball = f.getType() === 'circle';
  const pts = ball ? [(f.getShape() as CircleShape).getCenter()] : ((f.getShape() as PolygonShape).m_vertices ?? []);
  return { pts: pts.map((p): Vec => { const { x, y } = body.getWorldPoint(p); return [x, y]; }), r: ball ? (f.getShape() as CircleShape).getRadius() : 0 };
}

/** How far it reaches up and down from there. */
function heightOf(parts: Body[], y: number): { up: number; down: number } {
  let [up, down] = [0, 0];
  for (const b of parts) {
    for (let f = b.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const { pts, r } = cornersOf(f);
      for (const p of pts) [up, down] = [Math.max(up, p[1] + r - y), Math.max(down, y - p[1] + r)];
    }
  }
  return { up, down };
}

/** From where to where these are inside of a rectangle, or null if they aren't at all. */
function spanOf({ parts }: Bundle, x0: number, x1: number, y0: number, y1: number): Vec | null {
  let [a, b] = [Infinity, -Infinity];
  for (const body of parts) {
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const { pts, r } = cornersOf(f);
      if (r) {
        const off = Math.max(0, y0 - pts[0][1], pts[0][1] - y1);
        if (off >= r) continue;
        const wide = Math.sqrt(r * r - off * off);
        if (pts[0][0] + wide <= x0 || pts[0][0] - wide >= x1) continue;
        [a, b] = [Math.min(a, Math.max(x0, pts[0][0] - wide)), Math.max(b, Math.min(x1, pts[0][0] + wide))];
        continue;
      }
      let left = pts;
      for (const [axis, edge, side] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]] as const) left = clip(left, axis, edge, side);
      for (const p of left) [a, b] = [Math.min(a, p[0]), Math.max(b, p[0])];
    }
  }
  return b > a ? [a, b] : null;
}

/** What is left of a polygon on one side of a line along x or y. */
function clip(pts: Vec[], axis: 0 | 1, edge: number, side: 1 | -1): Vec[] {
  const out: Vec[] = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const [dp, dq] = [(p[axis] - edge) * side, (q[axis] - edge) * side];
    if (dp >= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

const metres = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'metre' : 'metres'}`;

/** What a screen reader is told about them. */
export function describeWhirls({ whirls }: Whirls): string {
  const each = whirls.map(({ def, from, to, low, high }) => {
    const { lifts, speed } = def.whirl!;
    const where = isRover(def)
      ? `goes to and fro between ${from.toFixed(1)} and ${to.toFixed(1)} metres across at ${metres(speed)} a second, and reaches from ${low.toFixed(1)} to ${high.toFixed(1)} metres up`
      : `stands ${Math.min(BOARD_W, from).toFixed(1)} metres across, and reaches from ${low.toFixed(1)} to ${high.toFixed(1)} metres up`;
    return `A whirlwind ${where}. It picks up whatever weighs no more than ${metres(lifts)} of line${lifts + SLACK >= 3.98 ? ', a hen for one' : ', and no hen'}.`;
  });
  return `${each.join(' ')} It lets go of everything where it turns round. Anything loose that is heavier, or pinned, turns it round on its way.`;
}
