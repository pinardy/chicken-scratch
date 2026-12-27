import { AABB, Distance, Vec2, WeldJoint } from 'planck';
import type { Body, Contact, Joint, World } from 'planck';
import { dist, lerp } from './geometry';
import { isGrain } from './grain';
import { isRope } from './inks';
import { paceIn } from './moon';
import { HALF } from './stroke';
import type { InkChoice, Vec } from './types';

/**
 * Honey ink. The engine makes a Honey only on levels that offer it.
 *
 * The rules, so that a player can plan around them:
 *  - Honey is as stiff as plain ink, and everything it touches sticks to it: at once, for good, and however heavy.
 *    That goes for what it is drawn up against, what it falls on and what flies into it, floor and walls included.
 *  - Three things don't stick: ice ink (nothing grips that), corn (it isn't solid) and the fox (he licks it off).
 *  - What is stuck together moves as one. If any of it is stuck to something that can't move, none of it moves:
 *    a gate stuck to a wall stays where it is, and a trampoline can't throw what it is stuck to.
 *  - It is soft. Neither honey nor anything that is stuck to the same honey can break an egg. Crates feel it like any other ink.
 *  - It goes on sticking under water.
 */

/** A line drawn no further than this from something (metres, edge to edge) sticks to it. Lines have to stop a little short. */
export const STICK_REACH = 0.2;
/** Where a long stretch of it sticks, it shows about this often (metres). */
const SPOT_GAP = 1.2;
/**
 * Two things that nothing can stop, such as a mill and a wall, tear it: once they have been this much further apart
 * (metres) for this many steps. A knock can do as much for a moment.
 */
const TEAR = 0.3;
const TEAR_STEPS = 20;
/** A swing loses this share of its speed per second to the air, and more and more of it below IDLE_SPEED (m/s). As with rope. */
const SWING_DRAG = 0.3;
const IDLE_DRAG = 3;
const IDLE_SPEED = 1.6;
/** Rounds of solving per step. A light dab with a heavy load on it needs more than usual, or it gives like rubber. */
export const HONEY_ROUNDS = [30, 10] as const;

/** One place where it has taken hold. */
export interface Spot {
  /** On the middle of the line, and on the edge of what is stuck to it. */
  line: Vec;
  edge: Vec;
}

/** What sticks to one honey shape. */
interface Weld {
  honey: Body;
  other: Body;
  joint: WeldJoint;
  /** Straight from this to the other things on the same honey, past the honey itself. See `brace`. */
  braces: Brace[];
  /** For how many steps in a row it has been overstretched. */
  strained: number;
  /** In the honey's own frame. */
  spots: Spot[];
}

interface Brace {
  joint: Joint;
  /** The two were up against each other when they got stuck, so that is how they stay. */
  touching: boolean;
}

export class Honey {
  readonly welds: Weld[] = [];
  /** How many things have got stuck so far, for the sound. */
  count = 0;
  /** A line was begun on top of something and hasn't come out of it yet: where the pointer is. */
  private inside: Vec | null = null;

  private readonly shapes = new Set<Body>();
  private readonly ice = new Set<Body>();
  /** What came into contact during this step. */
  private readonly met: Array<{ honey: Body; other: Body; at: Vec[] }> = [];
  /** Those that get back on their feet once they are free again. */
  private readonly upright = new Set<Body>();
  /** Pairs that were torn apart. They don't get stuck again, or they would go on for ever. */
  private readonly torn: Array<[Body, Body]> = [];

  constructor(
    private readonly world: World,
    private readonly foxes: ReadonlySet<Body>,
    /** Chicken wire keeps lines from being drawn on to what is behind it. */
    private readonly fenced: (at: Vec) => boolean,
    private readonly clear: (at: Vec) => boolean,
  ) {
    world.on('begin-contact', (c) => this.onContact(c));
    // Also when what it holds is taken off the board.
    world.on('remove-joint', (j) => this.drop(j));
  }

  // -------------------------------------------------------------- drawing

  /** Begin a line at p, which may be on top of something it can stick to. */
  begin(p: Vec): boolean {
    this.inside = null;
    if (this.clear(p)) return true;
    if (this.near([p], 0).size === 0) return false;
    this.inside = p;
    return true;
  }

  get waiting(): boolean {
    return this.inside !== null;
  }

  /** The pointer has moved to p. Once that takes it out into the open, this is where the line starts. */
  leave(p: Vec): [Vec] | null {
    const from = this.inside;
    if (!from) return null;
    const n = Math.ceil(dist(from, p) / 0.03);
    for (let i = 1; i <= n; i++) {
      const at = lerp(from, p, i / n);
      if (!this.clear(at)) continue;
      this.inside = null;
      return [at];
    }
    this.inside = p;
    return null;
  }

  cancel(): void {
    this.inside = null;
  }

  /** Where a line in this ink would stick if it were finished now: honey to anything, and other inks to honey. */
  preview(line: Vec[], half: number, ink: InkChoice): Spot[] {
    if (ink === 'ice' || isRope(ink) || (ink === 'honey' && this.inside)) return [];
    const near = this.near(line, half);
    if (ink === 'honey') return [...near.values()].flat();
    return [...near].flatMap(([body, spots]) => (this.shapes.has(body) ? spots.map(swap) : []));
  }

  /** A shape has been drawn: stick it to what it was drawn up against, if either of them is honey. */
  add(body: Body, points: Vec[], half: number, ink: InkChoice): void {
    this.know(body, ink);
    const { x, y } = body.getPosition();
    for (const [other, spots] of this.near(points.map(([px, py]) => [x + px, y + py]), half, body)) {
      if (ink === 'honey') this.stick(body, other, spots);
      else if (this.shapes.has(other)) this.stick(other, body, spots.map(swap));
    }
  }

  /** What there is to know about a shape, apart from what it sticks to. That is enough for a copy, which has `adopt` for the rest. */
  know(body: Body, ink: InkChoice): void {
    if (ink === 'ice') this.ice.add(body);
    if (ink !== 'honey') return;
    this.shapes.add(body);
    // Things stay exactly where they are caught, so they had better be caught right at the edge.
    body.setBullet(true);
  }

  /** Everything within reach of a line that can be stuck to, nearest spots first. `mine` is the line's own body. */
  private near(line: Vec[], half: number, mine?: Body): Map<Body, Spot[]> {
    const r = half + STICK_REACH;
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    const all = new AABB(new Vec2(Math.min(...xs) - r, Math.min(...ys) - r), new Vec2(Math.max(...xs) + r, Math.max(...ys) + r));
    const pieces = chop(line);
    const found = new Map<Body, Array<Spot & { gap: number }>>();
    this.world.queryAABB(all, (f) => {
      const body = f.getBody();
      if (f.isSensor() || body === mine || !this.holds(body)) return true;
      const box = f.getAABB(0);
      for (const [a, b] of pieces) {
        if (Math.max(a[0], b[0]) + r < box.lowerBound.x || Math.min(a[0], b[0]) - r > box.upperBound.x) continue;
        if (Math.max(a[1], b[1]) + r < box.lowerBound.y || Math.min(a[1], b[1]) - r > box.upperBound.y) continue;
        const input = new Distance.Input();
        const output = new Distance.Output();
        const cache = new Distance.Cache();
        cache.count = 0;
        input.proxyA.setVertices([new Vec2(...a), new Vec2(...b)], 2, 0);
        input.proxyB.set(f.getShape(), 0);
        input.transformB.set(body.getTransform());
        input.useRadii = false;
        Distance(output, cache, input);
        const round = f.getShape().getRadius();
        const gap = output.distance - round - half;
        if (gap > STICK_REACH) continue;
        const on: Vec = [output.pointA.x, output.pointA.y];
        const heart: Vec = [output.pointB.x, output.pointB.y];
        const edge = output.distance > round ? lerp(on, heart, 1 - round / output.distance) : on;
        if (this.fenced(edge)) continue;
        const spots = found.get(body);
        if (spots) spots.push({ line: on, edge, gap });
        else found.set(body, [{ line: on, edge, gap }]);
      }
      return true;
    });
    return new Map([...found].map(([body, spots]) => [body, spaced(spots.sort((a, b) => a.gap - b.gap))]));
  }

  private holds(body: Body): boolean {
    return body.isActive() && !this.foxes.has(body) && !this.ice.has(body) && !isGrain(body);
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step: what is stuck to something that turns about a pin or a pivot would swing for minutes. */
  before(): void {
    const pace = paceIn(this.world);
    const done = new Set<Body>();
    for (const { honey } of this.welds) {
      if (done.has(honey) || !honey.isAwake()) continue;
      const { all, hinged } = this.group(honey);
      for (const b of all) {
        done.add(b);
        if (!hinged || !b.isDynamic() || !b.isAwake()) continue;
        const v = b.getLinearVelocity();
        const drag = pace * (SWING_DRAG + IDLE_DRAG * Math.max(0, 1 - v.length() / (IDLE_SPEED * pace))) * b.getMass();
        b.applyForceToCenter(new Vec2(-v.x * drag, -v.y * drag), false);
      }
    }
  }

  private onContact(contact: Contact): void {
    const fa = contact.getFixtureA();
    const fb = contact.getFixtureB();
    if (fa.isSensor() || fb.isSensor()) return;
    const a = fa.getBody();
    const b = fb.getBody();
    const honey = this.shapes.has(a) ? a : this.shapes.has(b) ? b : null;
    if (!honey) return;
    const other = honey === a ? b : a;
    if (!this.holds(other)) return;
    contact.setRestitution(0);
    const m = contact.getWorldManifold(null);
    const at = m ? m.points.slice(0, contact.getManifold().pointCount).map((p): Vec => [p.x, p.y]) : [];
    this.met.push({ honey, other, at });
  }

  /**
   * After a physics step, which is when joints can be made: what has touched sticks. The step itself has already
   * stopped them against each other, so it takes hold of them without a jerk.
   */
  after(): void {
    for (const w of [...this.welds]) {
      const gone = !w.honey.isActive() || !w.other.isActive();
      w.strained = Vec2.distance(w.joint.getAnchorA(), w.joint.getAnchorB()) < TEAR ? 0 : w.strained + 1;
      if (!gone && w.strained < TEAR_STEPS) continue;
      if (!gone) this.torn.push([w.honey, w.other]);
      this.world.destroyJoint(w.joint);
    }
    // One landing can touch in several places at once.
    const landed = new Map<Body, Map<Body, Vec[]>>();
    for (const { honey, other, at } of this.met) {
      const mine = landed.get(honey) ?? new Map<Body, Vec[]>();
      landed.set(honey, mine.set(other, [...(mine.get(other) ?? []), ...at]));
    }
    this.met.length = 0;
    for (const [honey, others] of landed) {
      for (const [other, at] of others) {
        if (!honey.isActive() || !other.isActive() || this.joins(honey, other)) continue;
        if (this.torn.some(([a, b]) => (a === honey && b === other) || (a === other && b === honey))) continue;
        this.stick(honey, other, spaced(at.map((p) => ({ line: p, edge: p }))));
      }
    }
  }

  /** A chick that walks never turns, and stuck to a seesaw it would keep that from turning as well. */
  private limber(body: Body): void {
    if (!body.isFixedRotation()) return;
    body.setFixedRotation(false);
    this.upright.add(body);
  }

  private stick(honey: Body, other: Body, spots: Spot[]): void {
    if (this.joins(honey, other)) return;
    this.limber(other);
    const local = ([x, y]: Vec): Vec => {
      const l = honey.getLocalPoint(new Vec2(x, y));
      return [l.x, l.y];
    };
    const at = spots[0] ? new Vec2(...spots[0].edge) : honey.getWorldCenter();
    const joint = this.world.createJoint(new WeldJoint({}, other, honey, at))!;
    const weld: Weld = { honey, other, joint, braces: [], strained: 0, spots: spots.map((s) => ({ line: local(s.line), edge: local(s.edge) })) };
    this.brace(weld, at);
    this.welds.push(weld);
    this.count++;
    honey.setAwake(true);
    other.setAwake(true);
  }

  /**
   * A small dab between a wall and a bale weighs next to nothing, and the engine would have the bale sag from it as
   * if it were rubber. So what sticks to the same honey is joined up directly as well. That also ends any contact
   * between them, which would only pull against the joint.
   *
   * The latest thing may have given the honey a jolt. The other one belongs where its own joint says, not where it
   * has been knocked to this moment, or the two joints would pull against each other for ever.
   */
  private brace(weld: Weld, at: Vec2): void {
    for (const w of this.welds) {
      if (w.honey !== weld.honey || (!w.other.isDynamic() && !weld.other.isDynamic())) continue;
      const angle = w.honey.getAngle() - w.joint.getReferenceAngle();
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const from = w.joint.getAnchorB();
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      const { x, y } = w.joint.getLocalAnchorA();
      const joint = this.world.createJoint(
        new WeldJoint({
          bodyA: w.other,
          bodyB: weld.other,
          localAnchorA: new Vec2(x + c * dx + s * dy, y - s * dx + c * dy),
          localAnchorB: weld.other.getLocalPoint(at),
          referenceAngle: weld.other.getAngle() - angle,
        }),
      )!;
      const brace = { joint, touching: touching(w.other, weld.other) };
      weld.braces.push(brace);
      w.braces.push(brace);
    }
  }

  /**
   * Free play goes on with another board: whatever was stuck there is stuck here, at the very same angle. `twin` is
   * what stands in for a body of the old board. A piece that has been turned or made bigger has none, but it has an
   * `heir`, which sticks as long as the honey still reaches it.
   */
  adopt(from: Honey, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined = twin): void {
    // Its copy may have been turned right round a few times less.
    const turned = (body: Body) => twin(body)!.getAngle() - body.getAngle();
    const again = <T extends Joint>(joint: T): T => {
      const j = joint as unknown as WeldJoint;
      const [a, b] = [j.getBodyA(), j.getBodyB()];
      const def = {
        bodyA: twin(a)!, bodyB: twin(b)!, localAnchorA: j.getLocalAnchorA(), localAnchorB: j.getLocalAnchorB(),
        referenceAngle: j.getReferenceAngle() + turned(b) - turned(a),
      };
      return this.world.createJoint(new WeldJoint(def)) as unknown as T;
    };
    const braces = new Map<Joint, Brace>();
    const lost: Weld[] = [];
    for (const w of from.welds) {
      const [honey, other] = [twin(w.honey), twin(w.other)];
      if (!honey || !other) {
        lost.push(w);
        continue;
      }
      this.limber(other);
      const mine: Weld = { honey, other, joint: again(w.joint), braces: [], strained: w.strained, spots: w.spots };
      for (const b of w.braces) {
        if (!twin(b.joint.getBodyA()) || !twin(b.joint.getBodyB())) continue;
        // The things at either end share it.
        const brace = braces.get(b.joint) ?? { joint: again(b.joint), touching: b.touching };
        braces.set(b.joint, brace);
        mine.braces.push(brace);
      }
      this.welds.push(mine);
    }
    for (const [a, b] of from.torn) if (twin(a) && twin(b)) this.torn.push([twin(a)!, twin(b)!]);
    for (const w of lost) {
      const [honey, other] = [twin(w.honey), heir(w.other)];
      // What it held up may have been fast asleep.
      honey?.setAwake(true);
      twin(w.other)?.setAwake(true);
      if (!honey || !other) continue;
      const at = w.spots.map((s): Vec => {
        const p = honey.getWorldPoint(new Vec2(...s.line));
        return [p.x, p.y];
      });
      const spots = at.flatMap((p) => this.near([p], HALF, honey).get(other) ?? []);
      if (spots.length) this.stick(honey, other, spaced(spots));
    }
    this.count = from.count;
  }

  /** Is this one of the joints that hold things to honey? */
  owns(joint: Joint): boolean {
    return this.welds.some((w) => w.joint === joint || w.braces.some((b) => b.joint === joint));
  }

  /**
   * A line has burnt through (see fire.ts), be it honey or stuck to some: what holds goes on holding, but with the bit
   * that it is on. `home` has the body that a spot of the line, in the line's own frame, is part of by now, or null if
   * that has gone up in smoke.
   */
  split(line: Body, home: (at: Vec) => Body | null): void {
    const { count } = this;
    for (const w of this.welds.filter((x) => x.honey === line || x.other === line)) {
      const onBoard = ([x, y]: Vec): Vec => {
        const p = w.honey.getWorldPoint(new Vec2(x, y));
        return [p.x, p.y];
      };
      const parts = new Map<Body | null, Spot[]>();
      for (const spot of w.spots) {
        const p = line === w.honey ? spot.line : line.getLocalPoint(new Vec2(...onBoard(spot.edge)));
        const body = home(Array.isArray(p) ? p : [p.x, p.y]);
        parts.set(body, [...(parts.get(body) ?? []), spot]);
      }
      const moved = [...parts].flatMap(([body, spots]) =>
        body && body !== line ? [{ body, spots: spots.map((s): Spot => ({ line: onBoard(s.line), edge: onBoard(s.edge) })) }] : [],
      );
      const { honey, other } = w;
      const stays = parts.get(line);
      if (stays) w.spots = stays;
      else this.world.destroyJoint(w.joint);
      for (const { body, spots } of moved) this.stick(honey === line ? body : honey, honey === line ? other : body, spots);
    }
    // Nothing has got stuck that wasn't already.
    this.count = count;
  }

  /** Two halves of a line that has just been cut lie end to end, and stay cut even if it was honey. */
  parted(a: Body, b: Body): void {
    this.torn.push([a, b]);
  }

  /** Let go of everything that has to do with this body. */
  free(body: Body): void {
    for (const w of this.welds.filter((x) => x.honey === body || x.other === body)) this.world.destroyJoint(w.joint);
  }

  private drop(joint: Joint): void {
    const i = this.welds.findIndex((w) => w.joint === joint);
    if (i < 0) return;
    const [{ honey, other, braces }] = this.welds.splice(i, 1);
    for (const w of this.welds) w.braces = w.braces.filter((b) => !braces.includes(b));
    for (const b of braces) this.world.destroyJoint(b.joint);
    if (this.upright.has(other) && !this.welds.some((w) => w.other === other)) {
      this.upright.delete(other);
      other.setFixedRotation(true);
    }
    // They may have been resting on it.
    for (const b of [honey, other]) if (b.isActive()) b.setAwake(true);
  }

  /** Are these two stuck to each other? */
  joins(a: Body, b: Body): boolean {
    return this.welds.some((w) => (w.honey === a && w.other === b) || (w.honey === b && w.other === a));
  }

  /** That, or stuck to the same honey while up against each other. The engine sees no contact between such things. */
  touches(a: Body, b: Body): boolean {
    if (this.joins(a, b)) return true;
    const isB = (body: Body) => body === b;
    return this.welds.some((w) => w.other === a && w.braces.some((x) => x.touching && (isB(x.joint.getBodyA()) || isB(x.joint.getBodyB()))));
  }

  /** Is this honey? */
  has(body: Body): boolean {
    return this.shapes.has(body);
  }

  /** Is it held in place by something that can't move? */
  isFast(body: Body): boolean {
    return this.group(body).all.some((b) => b !== body && !b.isDynamic());
  }

  /** Everything that goes where `body` goes, itself included. Null if some of that is held where it is. */
  clump(body: Body): Body[] | null {
    const { all, hinged } = this.group(body);
    return hinged || all.some((b) => b !== body && !b.isDynamic()) ? null : all;
  }

  /** Everything stuck together with `body`, as far as the first things that can't move, and whether it turns about a pin or a pivot. */
  private group(body: Body): { all: Body[]; hinged: boolean } {
    const all = [body];
    let hinged = false;
    for (const b of all) {
      if (b !== body && !b.isDynamic()) continue;
      for (let j = b.getJointList(); j; j = j.next ?? null) {
        if (j.other && !j.other.isDynamic() && j.joint!.getType() === 'revolute-joint') hinged = true;
      }
      for (const { honey, other } of this.welds) {
        const next = honey === b ? other : other === b ? honey : null;
        if (next && !all.includes(next)) all.push(next);
      }
    }
    return { all, hinged };
  }

  /** How hard everything stuck to a fixed body bears down on it, against `up` (N). `dt` is how long the last round took. */
  bearing(body: Body, up: Vec, dt: number): number {
    let sum = 0;
    for (const w of this.welds) {
      if (w.other !== body) continue;
      for (const j of [w.joint, ...w.braces.map((b) => b.joint)]) {
        const f = j.getReactionForce(1 / dt);
        // It is the force on the joint's second body.
        sum += (f.x * up[0] + f.y * up[1]) * (j.getBodyA() === body ? 1 : -1);
      }
    }
    return sum;
  }
}

/** The same spot, seen from the other side. */
const swap = ({ line, edge }: Spot): Spot => ({ line: edge, edge: line });

/** The stretches of a line, none of them longer than SPOT_GAP. A dot is one of no length. */
function chop(line: Vec[]): Array<[Vec, Vec]> {
  if (line.length === 1) return [[line[0], line[0]]];
  return line.slice(1).flatMap((b, i) => {
    const a = line[i];
    const n = Math.max(1, Math.ceil(dist(a, b) / SPOT_GAP));
    return Array.from({ length: n }, (_, k): [Vec, Vec] => [lerp(a, b, k / n), lerp(a, b, (k + 1) / n)]);
  });
}

/** Whether two bodies are up against each other, give or take a hair. */
function touching(a: Body, b: Body): boolean {
  for (let f = a.getFixtureList(); f; f = f.getNext()) {
    for (let g = b.getFixtureList(); g; g = g.getNext()) {
      if (f.isSensor() || g.isSensor()) continue;
      const input = new Distance.Input();
      const output = new Distance.Output();
      const cache = new Distance.Cache();
      cache.count = 0;
      input.proxyA.set(f.getShape(), 0);
      input.proxyB.set(g.getShape(), 0);
      input.transformA.set(a.getTransform());
      input.transformB.set(b.getTransform());
      input.useRadii = true;
      Distance(output, cache, input);
      if (output.distance < 0.03) return true;
    }
  }
  return false;
}

/** Leave out the spots that are close to one before them. */
function spaced(spots: Spot[]): Spot[] {
  const out: Spot[] = [];
  for (const { line, edge } of spots) if (out.every((o) => dist(o.edge, edge) > SPOT_GAP * 0.6)) out.push({ line, edge });
  return out;
}
