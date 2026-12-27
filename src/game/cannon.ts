import { AABB, PolygonShape, Vec2 } from 'planck';
import type { Body, CircleShape, Fixture, World } from 'planck';
import { isAnimal } from './animals';
import type { Crows } from './crow';
import type { DrawnShape } from './engine';
import type { Fires } from './fire';
import { isGrain } from './grain';
import { isMudGrip } from './mud';
import { fallAt } from './planets';
import { isSlight } from './sling';
import { STROKE_W } from './stroke';
import { BOARD_W, type PieceDef, type Rect, type Vec } from './types';

/**
 * Cannons. The engine calls `before` as the last thing ahead of a physics step and `after` once it is done; levels without a cannon
 * never create a Cannons at all.
 *
 * The rules, so that a player can plan around them:
 *  - In at the mouth: whatever has its middle in there, or right in front of it, is drawn in, and sits in the muzzle until the bang. It
 *    lights the fuse. (There is a hollow to fall into, but nothing has to come to rest in it.)
 *  - What reaches further from its middle than the barrel is deep is too big, so it lies across the mouth and nothing happens. Pinned
 *    things, rope by itself, animals on four legs and honey that has stuck to the barrel don't go in either.
 *  - There is room for more until the fuse has burnt down, and it doesn't wait for what comes later.
 *  - The push is the same for every load, and is shared by all that is in there and by WAD metres' worth of straw behind it. So as good
 *    as nothing leaves at `power`, two metres of line half as fast, and four a third as fast. Weight is all that counts.
 *  - It flies along the barrel, one after the other if there are several, and always from the same spot. So as much weight takes
 *    the same way every time, whatever it looks like and however it fell in. A straight line goes in lengthwise.
 *  - A flame at the cannon sets it off at once. Under water the powder is wet: nothing goes in, and what was in there comes loose.
 *  - The bang is no knock to an egg, as it lies in straw. The landing is.
 *  - What falls back into the mouth is fired again, but no more than MOST times, so every attempt comes to an end. Not so in free play.
 */

/** What goes off along with every load, in metres of line. It is what keeps a dot from leaving like a bullet. */
export const WAD = 2;
/** How often the same thing is fired from the same cannon. */
const MOST = 5;
/** These are in steps of 1/60 s: to be drawn in, at the most between two things that leave, and at the most for one to get clear of the barrel. */
const DRAW = 12;
const GAP = 40;
const STUCK = 90;
/** The middle of a load waits this far (m) inside the mouth, and is on its own from this far outside it. */
const SIT = 0.22;
const OFF = 0.3;
/** What has its middle this close (m) in front of the mouth is as good as in. A hen who comes down fast would bounce off the rim otherwise. */
const CATCH = 0.45;
/** Nothing that gets here is faster than this (m/s). */
const FAST = 30;
/** This many times as long as it is wide, and a thing goes in lengthwise. */
const LONG = 2;
/** For how long (s) there is smoke, and the barrel rolls back. */
export const SMOKE = 0.9;
export const RECOIL = 0.4;

/** How fast so many metres of line leave (m/s). */
export const speedOf = (power: number, metres: number): number => (power * WAD) / (WAD + metres);
/** What something weighs, in metres of line. */
export const metresOf = (mass: number): number => mass / STROKE_W;

/** Something in the barrel: one body, or all that honey holds together. */
interface Load {
  parts: Array<{ body: Body; at: Vec; angle: number }>;
  mass: number;
  /** How far it reaches from its middle, in metres. */
  reach: number;
  /** Steps until it is in its place. */
  left: number;
}

export interface Cannon {
  def: PieceDef;
  body: Body;
  /** Unit vector along the barrel, the middle of its mouth, and where the middle of a load waits. */
  way: Vec;
  mouth: Vec;
  seat: Vec;
  loads: Load[];
  /** Steps the fuse has left, or null while it isn't lit. `of` is all of it. */
  fuse: number | null;
  of: number;
  /** What is about to leave, one after the other. */
  volley: Load[];
  speed: number;
  gap: number;
  /** `Cannons.time` of the last bang. */
  firedAt: number;
  shots: Map<Body, number>;
}

/** Something on its way out. */
interface Shot {
  cannon: Cannon;
  body: Body;
  speed: number;
  /** The barrel still leads it. */
  led: boolean;
  age: number;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly pond: { readonly water: Rect[] } | null;
  readonly fires: Fires | null;
  readonly crows: Crows | null;
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly bubbles: { holds(body: Body): boolean } | null;
  readonly level: { free?: boolean; upside?: Rect[] };
}

// ---------------------------------------------------------------- silhouette

/** Sizes in the frame of the cannon, with the mouth on the right. */
export function boreOf(def: PieceDef) {
  const { w, h } = def.shape.kind === 'box' ? def.shape : { w: 1.8, h: 1.2 };
  const wall = Math.min(0.1, 0.12 * h);
  return { w, h, rim: w / 2, floor: 0, wall, mouth: h / 2 - wall, back: 0.4 * h, bore: 0.4 * h - wall };
}

/** Its solid parts, convex: the breech, and the two sides of the barrel, which gets wider towards the mouth. Physics and paint both use these. */
export function cannonParts(def: PieceDef): Vec[][] {
  const { w, h, rim, floor, mouth, back, bore } = boreOf(def);
  const round = 0.3 * back;
  const side: Vec[] = [[floor, bore], [rim, mouth], [rim, h / 2], [floor, back]];
  return [
    [[-w / 2, -back + round], [-w / 2 + round, -back], [floor, -back], [floor, back], [-w / 2 + round, back], [-w / 2, back - round]],
    side,
    side.map(([x, y]): Vec => [x, -y]).reverse(),
  ];
}

/** All of it in one, for the painters. */
export function cannonOutline(def: PieceDef): Vec[] {
  const { w, h, rim, floor, back } = boreOf(def);
  const round = 0.3 * back;
  const half: Vec[] = [[-w / 2, back - round], [-w / 2 + round, back], [floor, back], [rim, h / 2]];
  return [...half, ...half.map(([x, y]): Vec => [x, -y]).reverse()];
}

export function shapeCannon(body: Body, def: PieceDef, mat: { friction: number; restitution: number; density: number }): void {
  for (const pts of cannonParts(def)) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
}

export class Cannons {
  readonly cannons: Cannon[] = [];
  /** For the sounds: how often something has gone in, a fuse has been lit, and there was a bang. */
  readonly count = { rammed: 0, primed: 0, booms: 0 };
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  private shots: Shot[] = [];

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (!def.cannon || def.shape.kind !== 'box') continue;
      const { rim } = boreOf(def);
      const at = ({ x, y }: Vec2): Vec => [x, y];
      this.cannons.push({
        def, body,
        way: at(body.getWorldVector(new Vec2(1, 0))),
        mouth: at(body.getWorldPoint(new Vec2(rim, 0))),
        seat: at(body.getWorldPoint(new Vec2(rim - SIT, 0))),
        loads: [], fuse: null, of: Math.max(1, Math.round(def.cannon.fuse * 60)), volley: [], speed: 0, gap: 0, firedAt: -Infinity, shots: new Map(),
      });
    }
    // What is in the barrel is in nobody's way, so that more can go in. What leaves it doesn't scrape along.
    board.world.on('pre-solve', (contact) => {
      const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
      if (this.holds(a) || this.holds(b) || this.isLeaving(a, b)) contact.setEnabled(false);
    });
  }

  // --------------------------------------------------------------- asking

  /** Is this in one of the barrels? */
  holds(body: Body): boolean {
    return this.cannons.some((c) => [...c.loads, ...c.volley].some((l) => l.parts.some((p) => p.body === body)));
  }

  /** Is one of these on its way out of the other, or are they on their way out together? */
  private isLeaving(a: Body, b: Body): boolean {
    const [from, to] = [a, b].map((body) => this.shots.find((s) => s.body === body)?.cannon);
    return Boolean((from && (from === to || from.body === b)) || to?.body === a);
  }

  /** True while a fuse is burning or something has yet to leave. */
  get busy(): boolean {
    return this.cannons.some((c) => c.fuse !== null || c.volley.length > 0);
  }

  /** True while there is smoke in the air. */
  get smoking(): boolean {
    return this.cannons.some((c) => this.time - c.firedAt < SMOKE);
  }

  /** What is in there now, in metres of line. */
  weightIn(c: Cannon): number {
    return metresOf(c.loads.reduce((sum, l) => sum + l.mass, 0));
  }

  isWet({ mouth: [x, y] }: Cannon): boolean {
    return Boolean(this.board.pond?.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h));
  }

  // ----------------------------------------------------------------- steps

  /** Last thing ahead of a physics step, as nothing else has a say in what is in the barrel. */
  before(dt: number): void {
    for (const c of this.cannons) {
      for (const load of [...c.loads, ...c.volley]) {
        for (const { body, at, angle } of load.parts) {
          const p = body.getPosition();
          const n = Math.max(1, load.left) * dt;
          const still = load.left <= 0;
          body.setLinearVelocity(still ? new Vec2(0, 0) : new Vec2((at[0] - p.x) / n, (at[1] - p.y) / n));
          body.setAngularVelocity(still ? 0 : (angle - body.getAngle()) / n);
        }
      }
    }
    for (const s of this.shots) if (s.led) s.body.setLinearVelocity(new Vec2(s.cannon.way[0] * s.speed, s.cannon.way[1] * s.speed));
  }

  /** After a physics step. Once the attempt is over (`running` is false) no fuse burns on. */
  after(dt: number, running: boolean): void {
    this.time += dt;
    for (const s of this.shots) this.follow(s);
    this.shots = this.shots.filter((s) => s.led || !this.isClear(s));
    for (const c of this.cannons) {
      this.settle(c);
      this.leave(c);
      if (!running) continue;
      if (this.isWet(c)) {
        for (const load of c.loads.splice(0)) for (const { body } of load.parts) free(body);
        c.fuse = null;
        continue;
      }
      this.takeIn(c);
      if (c.fuse === null) continue;
      if (!c.loads.length) c.fuse = null;
      else if (--c.fuse <= 0 || this.isLit(c)) this.fire(c);
    }
  }

  /** Whatever is in there comes to its place, unless it is gone: cut, vanished, or in the claws of a crow. */
  private settle(c: Cannon): void {
    const gone = (l: Load) => l.parts.some(({ body }) => !body.isActive() || body.isDynamic() || this.board.crows?.carries(body));
    for (const list of [c.loads, c.volley]) {
      for (const load of list.filter(gone)) {
        list.splice(list.indexOf(load), 1);
        for (const { body } of load.parts) if (body.isActive() && body.isKinematic() && !this.board.crows?.carries(body)) free(body);
      }
      for (const load of list) {
        if (load.left <= 0 || --load.left > 0) continue;
        // To the very spot, so that every shot starts from there.
        for (const { body, at, angle } of load.parts) body.setTransform(new Vec2(at[0], at[1]), angle);
      }
    }
  }

  private takeIn(c: Cannon): void {
    const { rim, floor, mouth } = boreOf(c.def);
    const front = rim + CATCH;
    const zone = new AABB();
    new PolygonShape([[floor, -mouth], [front, -mouth], [front, mouth], [floor, mouth]].map(([x, y]) => new Vec2(x, y))).computeAABB(zone, c.body.getTransform(), 0);
    zone.extend(FAST / 60);
    const near = new Set<Body>();
    this.board.world.queryAABB(zone, (f) => {
      if (f.getBody().isDynamic() && !f.isSensor()) near.add(f.getBody());
      return true;
    });
    for (const body of near) {
      if (this.shots.some((s) => s.body === body) || !body.isDynamic()) continue;
      // Where it is by the next step counts as well, since something fast would have bounced off by then.
      const [at, v] = [body.getWorldCenter(), body.getLinearVelocity()];
      const isIn = (t: number) => {
        const { x, y } = c.body.getLocalPoint(new Vec2(at.x + t * v.x, at.y + t * v.y));
        return x > floor && x < front && Math.abs(y) < mouth;
      };
      if (!isIn(0) && !isIn(1 / 60)) continue;
      const load = this.loadOf(body, c);
      if (!load) continue;
      for (const p of load.parts) {
        // What lay on it has to notice.
        for (let e = p.body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
        for (let j = p.body.getJointList(); j; j = j.next ?? null) if (isMudGrip(j.joint!)) this.board.world.destroyJoint(j.joint!);
        p.body.setKinematic();
      }
      c.loads.push(load);
      this.count.rammed++;
      if (c.fuse !== null) continue;
      c.fuse = c.of;
      this.count.primed++;
    }
  }

  /** All that would go in with this, and where it would sit. Null if it can't. */
  private loadOf(body: Body, c: Cannon): Load | null {
    if (isGrain(body)) return null;
    const { pieces, drawn, honey } = this.board;
    const all = honey ? honey.clump(body) : [body];
    if (!all) return null;
    if (all.some((b) => isHeld(b) || this.board.bubbles?.holds(b) || drawn.some((d) => d.rope && d.links?.includes(b)))) return null;
    if (all.some((b) => pieces.some((p) => p.body === b && (p.def.shape.kind === 'fox' || isAnimal(p.def.shape))))) return null;
    if (!this.board.level.free && all.some((b) => (c.shots.get(b) ?? 0) >= MOST)) return null;
    const mass = all.reduce((sum, b) => sum + b.getMass(), 0);
    const [x, y] = [0, 1].map((i) => all.reduce((sum, b) => sum + b.getMass() * [b.getWorldCenter().x, b.getWorldCenter().y][i], 0) / mass);
    const { reach, lies } = spread(all, [x, y]);
    if (reach > boreOf(c.def).w / 2) return null;
    let turn = 0;
    if (lies !== null) {
      const off = Math.atan2(c.way[1], c.way[0]) - lies;
      turn = off - Math.PI * Math.round(off / Math.PI);
    }
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const parts = all.map((b) => {
      const p = b.getPosition();
      const [dx, dy] = [p.x - x, p.y - y];
      return { body: b, at: [c.seat[0] + cos * dx - sin * dy, c.seat[1] + sin * dx + cos * dy] as Vec, angle: b.getAngle() + turn };
    });
    return { parts, mass, reach, left: DRAW };
  }

  /** Is there a flame right at it, or is something burning in the barrel? */
  private isLit(c: Cannon): boolean {
    return Boolean(this.board.fires?.warms(c.body, 0.05));
  }

  private fire(c: Cannon): void {
    const ready = c.loads.filter((l) => l.left <= 0);
    if (!ready.length) return;
    c.loads = c.loads.filter((l) => !ready.includes(l));
    c.fuse = c.loads.length ? c.of : null;
    if (c.fuse) this.count.primed++;
    c.speed = speedOf(c.def.cannon!.power, metresOf(ready.reduce((sum, l) => sum + l.mass, 0)));
    // Last in, first out.
    c.volley.push(...ready.reverse());
    c.gap = 0;
    c.firedAt = this.time;
    this.count.booms++;
    this.leave(c);
  }

  /** The next one in the barrel gets going. They keep their distance, so as not to knock each other off their way. */
  private leave(c: Cannon): void {
    if (!c.volley.length || c.gap-- > 0) return;
    const load = c.volley.shift()!;
    // Far enough ahead of the next one not to touch it.
    c.gap = c.volley.length ? Math.min(GAP, Math.ceil(((load.reach + c.volley[0].reach + 0.1) / c.speed) * 60)) : 0;
    for (const { body } of load.parts) {
      free(body);
      body.setLinearVelocity(new Vec2(c.way[0] * c.speed, c.way[1] * c.speed));
      // A small thing at this speed could skip a thin line. See sling.ts.
      if (isSlight(body)) body.setBullet(true);
      c.shots.set(body, (c.shots.get(body) ?? 0) + 1);
      this.shots.push({ cannon: c, body, speed: c.speed, led: true, age: 0 });
    }
  }

  /** The barrel leads it a bit past the mouth, unless something is in the way there. */
  private follow(s: Shot): void {
    s.age++;
    if (!s.led) return;
    const { way } = s.cannon;
    const v = s.body.getLinearVelocity();
    if (!s.body.isActive() || !s.body.isDynamic() || this.outOf(s.cannon, s.body) >= OFF || v.x * way[0] + v.y * way[1] < 0.3 * s.speed) s.led = false;
  }

  /** How far the middle of this is in front of the mouth, in metres. */
  private outOf({ way, mouth }: Cannon, body: Body): number {
    const { x, y } = body.getWorldCenter();
    return (x - mouth[0]) * way[0] + (y - mouth[1]) * way[1];
  }

  private isClear({ body, cannon, age }: Shot): boolean {
    if (!body.isActive() || age > STUCK) return true;
    // Or else it would be taken straight back in.
    if (this.outOf(cannon, body) <= CATCH) return false;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      const a = f.getAABB(0);
      for (let g = cannon.body.getFixtureList(); g; g = g.getNext()) if (AABB.testOverlap(a, g.getAABB(0))) return false;
    }
    return true;
  }

  /** For free play: go on from another board on which the same cannons are. One that was turned or stretched has dropped what was in it. */
  adopt(old: Cannons, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    Object.assign(this.count, old.count);
    for (const c of this.cannons) {
      const was = old.cannons.find((o) => twin(o.body) === c.body);
      if (!was) continue;
      const same = (list: Load[]) => list.flatMap((l) => (l.parts.every((p) => twin(p.body)) ? { ...l, parts: l.parts.map((p) => ({ ...p, body: twin(p.body)! })) } : []));
      Object.assign(c, { loads: same(was.loads), volley: same(was.volley), fuse: was.fuse, speed: was.speed, gap: was.gap, firedAt: was.firedAt });
      for (const l of [...c.loads, ...c.volley]) for (const { body } of l.parts) body.setKinematic();
      for (const s of old.shots) if (s.cannon === was && twin(s.body)) this.shots.push({ ...s, cannon: c, body: twin(s.body)! });
    }
  }

  // ----------------------------------------------------------- for painters

  private readonly arcs = new Map<Cannon, Vec[]>();

  /** The way that one metre of line takes, up to the first thing it meets, as things are on this board to begin with. A point for every step. */
  arcOf(c: Cannon): Vec[] {
    let arc = this.arcs.get(c);
    if (!arc) this.arcs.set(c, (arc = this.flightOf(c, 1)));
    return arc;
  }

  flightOf(c: Cannon, metres: number): Vec[] {
    const v = speedOf(c.def.cannon!.power, metres);
    let [x, y] = [c.mouth[0] + OFF * c.way[0], c.mouth[1] + OFF * c.way[1]];
    let [vx, vy] = [c.way[0] * v, c.way[1] * v];
    const out: Vec[] = [[x, y]];
    for (let i = 0; i < 400; i++) {
      const up = this.board.level.upside?.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) ? -1 : 1;
      const g = fallAt(this.board.world, x, y);
      vx += (g.x * up) / 60;
      vy += (g.y * up) / 60;
      const to = new Vec2(x + vx / 60, y + vy / 60);
      let hit = to.x < 0 || to.x > BOARD_W || to.y < 0;
      this.board.world.rayCast(new Vec2(x, y), to, (f) => {
        if (f.isSensor() || f.getBody() === c.body) return -1;
        hit = true;
        return 0;
      });
      if (hit) break;
      out.push([(x = to.x), (y = to.y)]);
    }
    return out;
  }
}

/** Back among the things that move. */
function free(body: Body): void {
  body.setDynamic();
  body.setLinearVelocity(new Vec2(0, 0));
  body.setAngularVelocity(0);
  body.setAwake(true);
}

/** Pinned, pivoted or tied to something that can't move. */
function isHeld(body: Body): boolean {
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!)) return true;
  return false;
}

/** How far all of this reaches from its middle, and which way it lies (an angle) if it is long. */
function spread(all: Body[], [cx, cy]: Vec): { reach: number; lies: number | null } {
  let reach = 0;
  let [xx, xy, yy] = [0, 0, 0];
  for (const body of all) {
    for (let f: Fixture | null = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const ball = f.getType() === 'circle' ? (f.getShape() as CircleShape) : null;
      const r = ball?.getRadius() ?? 0;
      for (const p of ball ? [ball.getCenter()] : (f.getShape() as PolygonShape).m_vertices) {
        const { x, y } = body.getWorldPoint(p);
        const [dx, dy] = [x - cx, y - cy];
        reach = Math.max(reach, Math.hypot(dx, dy) + r);
        xx += dx * dx;
        xy += dx * dy;
        yy += dy * dy;
      }
    }
  }
  const [mean, off] = [(xx + yy) / 2, Math.hypot((xx - yy) / 2, xy)];
  // Balls are as long as they are wide, and only their middle has been counted.
  return { reach, lies: mean > 1e-6 && Math.sqrt((mean + off) / Math.max(1e-9, mean - off)) > LONG ? Math.atan2(2 * xy, xx - yy) / 2 : null };
}

/** What a screen reader is told about them. */
export function describeCannons(all: Cannons): string {
  return all.cannons
    .map((c) => {
      const [x, y] = c.way;
      const way = Math.abs(x) < 0.26 ? (y > 0 ? 'straight up' : 'straight down') : `${y > 0.26 ? 'up ' : y < -0.26 ? 'down ' : ''}to the ${x > 0 ? 'right' : 'left'}`;
      const end = all.arcOf(c).at(-1)!;
      return `A cannon with its mouth ${c.mouth[0].toFixed(1)} metres across and ${c.mouth[1].toFixed(1)} up fires what gets into it ${way}, ${c.def.cannon!.fuse} seconds later. The lighter that is, the further it flies: one metre of line gets to ${end[0].toFixed(1)} metres across and ${end[1].toFixed(1)} up.`;
    })
    .join(' ');
}
