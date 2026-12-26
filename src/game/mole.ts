import { AABB, BoxShape, PolygonShape, Vec2, testOverlap } from 'planck';
import type { Body, Joint, World } from 'planck';
import type { DrawnShape } from './engine';
import { isMudGrip } from './mud';
import { STROKE_W } from './stroke';
import type { PieceDef, Rect, Vec } from './types';

/**
 * The mole. The engine calls `after` once a physics step is done; levels without a molehill never create a Moles at all.
 *
 * The rules, so that a player can plan around them:
 *  - He keeps time from the start of the attempt, whatever else goes on. Shortly before he comes the earth trembles and his snout shows.
 *  - Up he pops, and whatever lies on the hole, with all that is piled on top of it, flies off the way the mound points, at `kick`
 *    m/s and whatever it weighs. He stays up for a moment, and what gets there while he does goes the same way.
 *  - He is only small. If it all weighs more than LID metres of line, or is held in place, he bumps his head and stays in.
 *  - A plank on a pivot that lies on the hole is pushed up at that end.
 *  - After MOST throws he has had enough for today, so every attempt comes to an end. Not so in free play.
 *  - He has soft paws, and hurts nobody: not even an egg, until it lands. Under water he doesn't come out.
 * The mound itself is solid, with sloping sides and a hollow on top for things to come to rest in.
 */

/** The heaviest load he can shift, in metres of plain line. That is two hens and a bit. */
export const LID = 10;
const HEAVIEST = LID * STROKE_W;

/** How often he throws something at the most. */
const MOST = 12;

/** All of these are in steps of 1/60 s: for how long there are signs of him, how long he throws what gets there, and how long he can be seen. */
export const SIGNS = 42;
const THROWS = 9;
const SEEN = 26;

/** The hole goes from one of these to the other, as shares of the width, and is this deep at the most. */
const RIM = 0.3;
const HOLLOW = 0.1;
/** What is this close (m) above the rim is within his reach. */
const REACH = 0.1;
/** What lies on something else has it under it, give or take this much. Cosine of the angle. */
const ON_TOP = 0.5;
/** A pivot this close (m) to the line he pushes along is nothing he could turn it about. */
const LEAST_ARM = 0.2;
/** For the painter. */
const DOTS = 8;

export interface Mole {
  def: PieceDef;
  body: Body;
  /** In steps: from one time to the next, from the start to the first, and how long it has been. */
  every: number;
  first: number;
  age: number;
  /** Steps since he last came up, or bumped his head. */
  since: number;
  bumped: boolean;
  /** The hole, in the frame of the mound. */
  mouth: BoxShape;
  /** How often he has thrown something, and what he has thrown this time. */
  tosses: number;
  thrown: Set<Body>;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly pond: { readonly water: Rect[] } | null;
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly level: { free?: boolean };
}

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1.4, h: 0.5 });

/** How far the hole goes to each side, and where its rim and the deepest spot are, in the frame of the mound. */
export function hollowOf(def: PieceDef): { rim: number; top: number; dip: number } {
  const { w, h } = sizeOf(def);
  return { rim: RIM * w, top: h / 2, dip: h / 2 - Math.min(HOLLOW * w, h / 2) };
}

/** The solid parts of the mound, in its own frame. Physics and paint both use these. */
export function moundParts(def: PieceDef): Vec[][] {
  const { w, h } = sizeOf(def);
  const { rim, top, dip } = hollowOf(def);
  const x = w / 2;
  const left: Vec[] = [[0, -top], [0, dip], [-rim, top], [-rim - 0.06 * w, top - 0.02 * w], [-0.45 * w, top - 0.45 * h], [-x, -top]];
  return [left, left.map(([a, b]): Vec => [-a, b]).reverse()];
}

export function shapeMound(body: Body, def: PieceDef, mat: { friction: number; restitution: number; density: number }): void {
  for (const pts of moundParts(def)) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
}

export class Moles {
  readonly moles: Mole[] = [];
  /** For the sounds: how often the earth has begun to tremble, he has popped up, has thrown something, and has bumped his head. */
  readonly count = { trembles: 0, peeks: 0, heaves: 0, bonks: 0 };
  /** Physics steps, which run on after the attempt is over. */
  private steps = 0;
  private due: { step: number; is: boolean } = { step: -1, is: false };

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (!def.mole) continue;
      const { rim, top, dip } = hollowOf(def);
      const mouth = new BoxShape(rim, (REACH + top - dip) / 2, new Vec2(0, (top + REACH + dip) / 2));
      const every = inSteps(def.mole.every);
      this.moles.push({ def, body, every, first: def.mole.first === undefined ? every : inSteps(def.mole.first), age: 0, since: Infinity, bumped: false, mouth, tosses: 0, thrown: new Set() });
    }
  }

  /** Steps to go until he comes, and how many there were to begin with. */
  wait({ age, first, every }: Mole): { left: number; of: number } {
    return age < first ? { left: first - age, of: first } : { left: every - ((age - first) % every), of: every };
  }

  /** How far out he is, 0..1, and how far along the signs of him are, 0..1. */
  pose(m: Mole): { out: number; signs: number } {
    if (m.since < SEEN && !m.bumped) return { out: m.since < 3 ? (m.since + 1) / 3 : Math.min(1, (SEEN - m.since) / 8), signs: 0 };
    const { left } = this.wait(m);
    return { out: 0, signs: left <= signsOf(m) && !this.isAway(m) ? 1 - left / signsOf(m) : 0 };
  }

  /** True while the next time he comes will still change something, so the board has not settled yet. */
  get busy(): boolean {
    if (this.due.step !== this.steps) this.due = { step: this.steps, is: this.moles.some((m) => !this.isAway(m) && (this.loadOf(m, this.atMouth(m))?.size ?? 0) > 0) };
    return this.due.is;
  }

  /** After a physics step. Once the attempt is over (`running` is false) he goes in and stays there. */
  after(running: boolean): void {
    this.steps++;
    for (const m of this.moles) {
      m.since++;
      if (!running) continue;
      m.age++;
      const { left, of } = this.wait(m);
      if (left === signsOf(m) && !this.isAway(m)) this.count.trembles++;
      if (m.age >= m.first && left === of) this.come(m);
      else if (m.since < THROWS && !m.bumped) this.toss(m);
    }
  }

  private come(m: Mole): void {
    if (this.isAway(m)) return;
    m.since = 0;
    m.thrown.clear();
    m.bumped = this.loadOf(m, this.atMouth(m)) === null;
    if (m.bumped) this.count.bonks++;
    else {
      this.count.peeks++;
      this.toss(m);
    }
  }

  private toss(m: Mole): void {
    const load = this.loadOf(m, this.atMouth(m).filter((b) => !m.thrown.has(b)));
    if (!load?.size) return;
    const { kick } = m.def.mole!;
    const up = upOf(m);
    for (const [body, pivot] of load) {
      m.thrown.add(body);
      body.setAwake(true);
      if (pivot) {
        const spin = kick / leverOf(m, body, pivot).arm;
        if (body.getAngularVelocity() / spin > 1) continue;
        const c = body.getWorldCenter();
        body.setAngularVelocity(spin);
        body.setLinearVelocity(new Vec2(-spin * (c.y - pivot.y), spin * (c.x - pivot.x)));
        continue;
      }
      const v = body.getLinearVelocity();
      const more = kick - Vec2.dot(v, up);
      if (more > 0) body.setLinearVelocity(new Vec2(v.x + up.x * more, v.y + up.y * more));
    }
    m.tosses++;
    this.count.heaves++;
  }

  /** Has he had enough, or is his hole under water? */
  isAway(m: Mole): boolean {
    if (m.tosses >= MOST && !this.board.level.free) return true;
    const { x, y } = holeOf(m);
    return Boolean(this.board.pond?.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h));
  }

  /** What lies on the hole, or is just getting there. */
  private atMouth(m: Mole): Body[] {
    const xf = m.body.getTransform();
    const box = new AABB();
    m.mouth.computeAABB(box, xf, 0);
    const found = new Set<Body>();
    this.board.world.queryAABB(box, (f) => {
      const b = f.getBody();
      if (b.isDynamic() && b.isActive() && !f.isSensor() && testOverlap(m.mouth, 0, f.getShape(), 0, xf, b.getTransform())) found.add(b);
      return true;
    });
    // On its way out already, it is out of his reach.
    const up = upOf(m);
    return [...found].filter((b) => Vec2.dot(b.getLinearVelocity(), up) < 0.5 * m.def.mole!.kick);
  }

  /** All that would go with that, and what it turns about if it is on a pivot. Null if that is too much for him, or held in place. */
  private loadOf(m: Mole, bottom: Body[]): Map<Body, Vec2 | null> | null {
    const load = new Map<Body, Vec2 | null>();
    if (!bottom.length) return load;
    const { drawn, honey } = this.board;
    const ropes = new Set(drawn.flatMap((d) => (d.rope ? (d.links ?? []) : [])));
    let weight = 0;
    const todo = [...bottom];
    for (const body of todo) {
      if (load.has(body)) continue;
      const held = holdsOn(body);
      // Rope is no lid. It moves as far as it can.
      if (ropes.has(body)) {
        if (!held.length) load.set(body, null);
        continue;
      }
      if (held.length) {
        const lever = held.length === 1 && held[0].getType() === 'revolute-joint' && leverOf(m, body, held[0].getAnchorB());
        if (!lever || Math.abs(lever.arm) < LEAST_ARM) return null;
        load.set(body, lever.pivot);
        weight += lever.weight;
        continue;
      }
      const all = honey ? honey.clump(body) : [body];
      if (!all) return null;
      for (const b of all) {
        if (load.has(b)) continue;
        load.set(b, null);
        weight += b.getMass();
        todo.push(...ridersOf(b, m));
      }
    }
    return weight > HEAVIEST ? null : load;
  }

  /** For free play: go on from another board on which the same mounds are. `heir` stands in for one that was turned or stretched. */
  adopt(old: Moles, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const m of this.moles) {
      const was = old.moles.find((o) => heir(o.body) === m.body);
      if (was) Object.assign(m, { age: was.age, since: was.since, bumped: was.bumped, tosses: was.tosses });
    }
  }
}

const inSteps = (s: number): number => Math.max(1, Math.round(s * 60));
/** The faster he comes and goes, the less warning there is. */
export const signsOf = ({ every, first, age }: Mole): number => Math.min(SIGNS, Math.round((age < first ? first : every) * 0.4));

const upOf = (m: Mole): Vec2 => m.body.getWorldVector(new Vec2(0, 1));
const holeOf = (m: Mole): Vec2 => m.body.getWorldPoint(new Vec2(0, sizeOf(m.def).h / 2));

/** The joints that tie a body to something that can't move. */
function holdsOn(body: Body): Joint[] {
  const out: Joint[] = [];
  for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!)) out.push(j.joint!);
  return out;
}

/** How far to the side of its pivot the hole is (left of it is negative), and what it feels like there to push it up. */
function leverOf(m: Mole, body: Body, at: Vec2): { pivot: Vec2; arm: number; weight: number } {
  const pivot = at.clone();
  const [hole, up] = [holeOf(m), upOf(m)];
  const arm = (hole.x - pivot.x) * up.y - (hole.y - pivot.y) * up.x;
  const mass = body.getMass();
  const spin = body.getInertia() - mass * body.getLocalCenter().lengthSquared() + mass * Vec2.distanceSquared(body.getWorldCenter(), pivot);
  return { pivot, arm, weight: spin / (arm * arm) };
}

/** What lies on this, with the mound pointing up. */
function ridersOf(body: Body, m: Mole): Body[] {
  const up = upOf(m);
  const out: Body[] = [];
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    if (!e.other?.isDynamic() || !e.contact.isTouching()) continue;
    const n = e.contact.getWorldManifold(null)?.normal;
    if (n && Vec2.dot(n, up) * (e.contact.getFixtureA().getBody() === body ? 1 : -1) > ON_TOP) out.push(e.other);
  }
  return out;
}

/** How high a hen gets who is thrown straight up, in metres. */
export const tossHeight = (kick: number, gravity: number): number => (kick * kick) / (-2 * gravity);

/** For the painter, before anything moves: the first bit of the way of a hen who lies on the hole. */
export function moleDots(m: Mole, gravity: number): Vec[] {
  const up = upOf(m);
  const at = holeOf(m);
  const { kick } = m.def.mole!;
  // Up to the top, or as far as that would be.
  const long = kick / -gravity;
  return Array.from({ length: DOTS }, (_, i): Vec => {
    const t = ((i + 1) / DOTS) * long;
    return [at.x + up.x * (0.45 + kick * t), at.y + up.y * (0.45 + kick * t) + (gravity * t * t) / 2];
  });
}

/** What a screen reader is told about them. */
export function describeMoles({ moles }: Moles, gravity: number): string {
  return moles
    .map(({ def: { angle = 0, mole } }) => {
      const way = Math.abs(angle) < 15 ? `about ${tossHeight(mole!.kick, gravity).toFixed(1)} metres up` : `up to the ${angle > 0 ? 'left' : 'right'}`;
      return `Every ${mole!.every} seconds a mole pops out of the molehill and throws what lies on it ${way}. More than ${LID} metres of line keep him in.`;
    })
    .join(' ');
}
