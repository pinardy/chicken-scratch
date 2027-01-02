import { AABB, PolygonShape, RevoluteJoint, Vec2 } from 'planck';
import type { Body, CircleShape, Fixture, Joint, World } from 'planck';
import { bond, type Wet } from './clay';
import { DRAWN, LIGHT, LIVELY, bandLink, string, twangOf, Stretch, type Band } from './elastic';
import type { Pose } from './engine';
import { dist, lerp, nearestOnPath, pathLength } from './geometry';
import { paceIn, weightIn } from './moon';
import { copyBody } from './stroke';
import type { Vec } from './types';

/**
 * Rope ink, and elastic (elastic.ts), which is made of links as well. The engine makes a Ropes only on levels that offer either.
 *
 * A stroke becomes a chain of short, stiff links. An end drawn up against something is tied on there (a
 * Tie) and turns freely around the knot; an end in the open stays loose. A rope never stretches, bends
 * without any effort, weighs what a line of its length weighs, and bumps into everything but other rope.
 */

/** How far apart the bends are (metres). Short enough to drape over a post, long enough to be cheap. */
const LINK = 0.3;
/** Nothing shorter than this (metres) can do as a link. */
const STUB = 0.05;
/** The longest rope, which also bounds what one can cost: 40 links. It is more than the board is wide. */
export const MAX_ROPE = 12;
/** An end within this distance of something is tied on to it. Generous, because fingers are. */
export const TIE_REACH = 0.35;
/** If what a line was started from has moved on meanwhile, the rope still reaches after it this far. */
const FOLLOW = 1.2;
/** A rope that comes back to what it was started from is only tied there again if it is longer than this. */
const LOOP_MIN = 1.5;
/** Rope comes out this much longer than its line, so that one drawn dead straight still sags a little. */
const GIVE = 1.02;

/** Rope bends easily but not for ever: each bend resists a little (N·m), so that a loose end stops swaying. */
const BEND_FRICTION = 0.004;
const LINK_DAMPING = 0.3;
const LINK_SPIN_DAMPING = 1.5;
/**
 * What hangs on a rope loses its swing to the air: the share of its speed lost per second, at full tilt and
 * when it has nearly stopped. Without the second, a pendulum takes minutes to settle.
 */
const SWING_DRAG = 0.3;
const IDLE_DRAG = 3;
const IDLE_SPEED = 1.6;
const SPIN_DRAG = 1.5;
/** Barely stirring (m/s and 1/s), it is all but held, or a hen in a hammock would rock for ever, too little to see. */
const STILL_SPEED = 0.05;
const STILL_SPIN = 0.1;
const STILL_DRAG = 4;
/** Moving no further than this (m) for this long (s) is standing still. */
const REST_DRIFT = 0.015;
const REST_TIME = 1.5;

export const SUBSTEPS = 3;
/** Where clay is the only ink that makes chains: nothing hangs on those for long. */
export const CLAY_SUBSTEPS = 2;
/** Fixtures with the same negative group never collide. */
const ROPE_GROUP = -1;

/** A spot on a body, in the body's own frame. */
export interface Tie {
  body: Body;
  local: Vec;
}

export interface RopeLink {
  body: Body;
  /** Its two ends in its own frame. */
  a: Vec;
  b: Vec;
  /** Pose before the latest physics step, for smooth rendering between steps. */
  prev: Pose;
}

export interface Rope {
  links: RopeLink[];
  /** What the first and the last end are tied to, if anything. */
  ties: [Tie | null, Tie | null];
  /** How long it has stayed put, and where. */
  idle: { time: number; from: Map<Body, Vec> };
  /** Set if it is not rope but elastic. */
  band?: Band;
  /** Set if it is not rope but clay that is still soft. */
  clay?: Wet;
}

export class Ropes {
  readonly ropes: Rope[] = [];
  /** How often elastic has let go, for the sounds, and by how much the last time. */
  readonly count = { twangs: 0 };
  twang = 0;

  /** What the line being drawn starts from: where its first point is in that body's frame. */
  private root: Tie | null = null;
  /** Set while a line was begun on a piece and hasn't left it yet: which piece, and where the pointer is. */
  private inside: { body: Body; at: Vec } | null = null;
  private readonly links = new Set<Body>();
  /** Every line of soft clay has a group of its own: it bumps into all but itself. */
  private group = ROPE_GROUP;

  constructor(
    private readonly world: World,
    /** Not everything holds a knot: chicken wire keeps them out, and the fox won't stand for one. */
    private readonly holds: (body: Body, at: Vec) => boolean,
    private readonly clear: (at: Vec) => boolean,
    /** How many rounds a step takes here. */
    readonly rounds = SUBSTEPS,
  ) {}

  // -------------------------------------------------------------- drawing

  // What a rope ends up tied to follows from its line and the board as they are when it is finished, and
  // from nothing else, so that an undo can play the line back. All the state here does is shape that line.

  /** Begin a line at p, which may be on top of a piece. False if there is nothing there to tie on to either. */
  begin(p: Vec): boolean {
    this.cancel();
    const near = this.near(p)?.body;
    if (this.clear(p)) {
      if (near) this.root = tieAt(near, p);
      return true;
    }
    const body = this.under(p) ?? near;
    if (!body) return false;
    this.inside = { body, at: p };
    return true;
  }

  /** True while the line still has to come out of the piece it was begun on. */
  get waiting(): boolean {
    return this.inside !== null;
  }

  /**
   * The pointer has moved to p. Once that takes it out of the piece the line was begun on, this is the start
   * of the line: right on the edge of the piece, which leaves no doubt about what it is tied to, and just clear of it.
   */
  leave(p: Vec): [Vec, Vec] | null {
    const from = this.inside;
    if (!from) return null;
    const n = Math.ceil(dist(from.at, p) / 0.03);
    for (let i = 1; i <= n; i++) {
      const at = lerp(from.at, p, i / n);
      if (!this.clear(at)) continue;
      const spot = surfaceNear(from.body, at);
      // Out in the open, but on the far side of something else.
      if (!spot || dist(spot, at) > TIE_REACH || !this.holds(from.body, spot)) break;
      this.root = tieAt(from.body, spot);
      this.inside = null;
      return [spot, at];
    }
    from.at = p;
    return null;
  }

  /** If what the line was started from has moved on, its first point goes along, as long as it can. */
  follow(line: Vec[]): void {
    const { root } = this;
    if (!root) return;
    const at = worldOf(root);
    const next = line[1] ?? at;
    if (root.body.isActive() && dist(at, next) <= Math.max(FOLLOW, dist(line[0], next)) && this.holds(root.body, at) && this.open(next, at, root.body)) {
      line[0] = at;
    } else this.root = null;
  }

  cancel(): void {
    this.root = null;
    this.inside = null;
  }

  /** Where the ends of a line would be tied on right now. */
  preview(line: Vec[], elastic = false): [Vec | null, Vec | null] {
    if (this.inside) return [this.inside.at, null];
    const [start, end] = this.ties(line);
    if (elastic && meets(line, [start, end])) return [null, line[0]];
    return [start && worldOf(start), end && worldOf(end)];
  }

  private ties(line: Vec[]): Rope['ties'] {
    const start = this.near(line[0]);
    if (line.length < 2) return [start, null];
    const bars = pathLength(line) < LOOP_MIN ? start?.body : undefined;
    return [start, this.near(line[line.length - 1], bars)];
  }

  private under(p: Vec): Body | null {
    let found: Body | null = null;
    this.around(p, 0.01, (f) => {
      if (!found && f.testPoint(new Vec2(p[0], p[1])) && this.holds(f.getBody(), p)) found = f.getBody();
    });
    return found;
  }

  private near(p: Vec, except?: Body): Tie | null {
    let tie: Tie | null = null;
    let best = TIE_REACH;
    this.around(p, TIE_REACH, (f) => {
      const body = f.getBody();
      if (body === except) return;
      const spot = surfaceOf(f, p);
      const d = dist(spot, p);
      if (d > best || (tie && d === best) || !this.holds(body, spot)) return;
      best = d;
      tie = tieAt(body, spot);
    });
    return tie;
  }

  private around(p: Vec, r: number, each: (f: Fixture) => void): void {
    this.world.queryAABB(new AABB(new Vec2(p[0] - r, p[1] - r), new Vec2(p[0] + r, p[1] + r)), (f) => {
      if (!f.isSensor()) each(f);
      return true;
    });
  }

  /** Nothing solid between two points, apart from `except`. */
  private open(a: Vec, b: Vec, except: Body): boolean {
    if (dist(a, b) < 1e-6) return true;
    let open = true;
    this.world.rayCast(new Vec2(a[0], a[1]), new Vec2(b[0], b[1]), (f) => {
      if (f.isSensor() || f.getBody() === except) return -1;
      open = false;
      return 0;
    });
    return open;
  }

  // --------------------------------------------------------------- making

  /**
   * Turn the finished line into a rope, or into elastic that is stretched so many times its length. Weight is that of the line, however it is
   * cut up into links.
   */
  make(line: Vec[], half: number, mat: { friction: number; restitution: number }, stretch = 0, soft = false): Rope {
    // A rubber band that is put down again (free play) stays one, whatever it lies next to by now.
    const again = stretch > 0 && stretch !== DRAWN && dist(line[0], line[line.length - 1]) === 0;
    const ties = again || soft ? ([null, null] as Rope['ties']) : this.ties(line);
    const band: Band | undefined = stretch ? { ring: again || meets(line, ties), peak: stretch } : undefined;
    const clay: Wet | undefined = soft ? { dry: 0, ring: meets(line, ties) } : undefined;
    const give = soft ? 1 : GIVE;
    const group = soft ? --this.group : ROPE_GROUP;
    this.cancel();
    const path = [...line];
    if (band?.ring || clay?.ring) path.push(line[0]);
    if (ties[0]) path.unshift(worldOf(ties[0]));
    if (ties[1]) path.push(worldOf(ties[1]));
    const length = pathLength(path);
    const nodes = evenly(path, Math.max(LINK * (stretch / DRAWN || 1), length / (MAX_ROPE / LINK)));
    // A curl so small that its one link would end where it begins, and weigh nothing: that link goes right across it instead.
    if (nodes.length === 2 && dist(nodes[0], nodes[1]) < STUB) {
      nodes[1] = path.reduce((a, b) => (dist(nodes[0], b) > dist(nodes[0], a) ? b : a));
    }
    const reach = pathLength(nodes);
    // Elastic weighs what it did when it was freshly drawn, however far it is stretched now.
    const density = (pathLength(line) / reach) * (stretch ? (LIGHT * DRAWN) / stretch : 1);
    const links = nodes.slice(1).map((q, i, { length: n }): RopeLink => {
      const p = nodes[i];
      const c = lerp(p, q, 0.5);
      const body = this.world.createBody({
        type: 'dynamic',
        position: new Vec2(c[0], c[1]),
        linearDamping: LINK_DAMPING * paceIn(this.world),
        angularDamping: LINK_SPIN_DAMPING * paceIn(this.world),
      });
      const slack: Vec = [(p[0] - c[0]) * give, (p[1] - c[1]) * give];
      const end: Vec = [(q[0] - c[0]) * give, (q[1] - c[1]) * give];
      const { a, b, from, to } = band ? bandLink(p, q, stretch, i === 0 && !band.ring, i === n - 1 && !band.ring) : { a: slack, b: end, from: slack, to: end };
      const f = body.createFixture({
        shape: capsule(from, to, half),
        density: 1,
        ...mat,
        // One fixture each, and rope never bumps into rope: that would only make tangles, and slow ones.
        filterGroupIndex: group,
      });
      // The rounded ends overlap, so weigh each link by its length instead.
      f.setDensity((density * dist(p, q) * 2 * half) / body.getMass());
      body.resetMassData();
      this.links.add(body);
      return { body, a, b, prev: { x: c[0], y: c[1], a: 0 } };
    });
    const rope: Rope = { links, ties, idle: { time: 0, from: new Map() }, ...(band && { band }), ...(clay && { clay }) };
    this.join(rope);
    for (const t of ties) t?.body.setAwake(true);
    this.ropes.push(rope);
    return rope;
  }

  /**
   * The same rope in another world, link for link as it hangs there. `twin` is what stands in for a body in this
   * one; an end tied to something that has nothing to stand in for it comes loose.
   */
  copy(from: Rope, twin: (body: Body, at: Vec) => Body | undefined): Rope {
    const links = from.links.map((l): RopeLink => {
      const body = copyBody(this.world, l.body);
      this.group = Math.min(this.group, body.getFixtureList()!.getFilterGroupIndex());
      this.links.add(body);
      return { body, a: l.a, b: l.b, prev: { ...l.prev, a: l.prev.a + body.getAngle() - l.body.getAngle() } };
    });
    const [head, tail] = from.ties.map((t): Tie | null => {
      const body = t && twin(t.body, t.local);
      return body ? { body, local: t.local } : null;
    });
    const rope: Rope = { links, ties: [head, tail], idle: { time: 0, from: new Map() }, ...(from.band && { band: { ...from.band } }), ...(from.clay && { clay: { ...from.clay } }) };
    this.join(rope);
    this.ropes.push(rope);
    return rope;
  }

  private join(rope: Rope): void {
    if (rope.band) return string(this.world, rope);
    if (rope.clay) return bond(this.world, rope);
    const { links, ties } = rope;
    const n = links.length;
    const hinge = (a: Tie, b: Tie) =>
      this.world.createJoint(
        new RevoluteJoint({
          bodyA: a.body,
          bodyB: b.body,
          localAnchorA: new Vec2(...a.local),
          localAnchorB: new Vec2(...b.local),
          enableMotor: true,
          motorSpeed: 0,
          maxMotorTorque: BEND_FRICTION * weightIn(this.world),
        }),
      );
    const head = (l: RopeLink): Tie => ({ body: l.body, local: l.a });
    const tail = (l: RopeLink): Tie => ({ body: l.body, local: l.b });
    for (let i = 1; i < n; i++) hinge(tail(links[i - 1]), head(links[i]));
    if (ties[0]) hinge(ties[0], head(links[0]));
    if (ties[1]) hinge(ties[1], tail(links[n - 1]));
  }

  // ----------------------------------------------------------- simulation

  /**
   * One physics step, in thirds. A chain of light links under a heavy bale stretches like elastic if it is
   * solved in one go; shorter steps cure that far better than more rounds of solving, at the same cost.
   */
  step(dt: number): void {
    // Wind and water push for the whole of it.
    this.world.setAutoClearForces(false);
    for (let i = 0; i < this.rounds; i++) this.world.step(dt / this.rounds, 10, 4);
    this.world.clearForces();
  }

  /** Ahead of a physics step. */
  before(dt: number, clump?: (body: Body) => Body[] | null): void {
    for (const { links, band, clay } of this.ropes) {
      for (const l of links) {
        const { x, y } = l.body.getPosition();
        l.prev.x = x;
        l.prev.y = y;
        l.prev.a = l.body.getAngle();
        if (!clay && l.body.isAwake()) this.calm(l.body, band && LIVELY);
      }
    }
    const calmed = new Set<Body>();
    for (const rope of this.ropes) {
      if (rope.clay) continue;
      const twang = rope.band ? twangOf(rope, dt) : 0;
      if (twang) [this.twang, this.count.twangs] = [twang, this.count.twangs + 1];
      if (!rope.links.some((l) => l.body.isAwake())) continue;
      const loads = this.loads(rope);
      // And whatever honey has stuck to them.
      if (clump) for (const body of loads) for (const b of clump(body) ?? []) if (!this.links.has(b)) loads.add(b);
      for (const body of loads) {
        if (calmed.has(body) || !body.isAwake() || this.propped(body)) continue;
        calmed.add(body);
        this.calm(body, rope.band && LIVELY);
      }
      this.rest(rope, loads, dt);
    }
  }

  /** Everything loose that is tied to a rope or lies on it. */
  private loads({ links, ties }: Rope): Set<Body> {
    const loads = new Set<Body>();
    // A mill has a mind of its own.
    const loose = (b?: Body | null): b is Body => Boolean(b?.isDynamic() && b.isActive() && b.isSleepingAllowed());
    for (const t of ties) if (loose(t?.body)) loads.add(t!.body);
    for (const l of links) {
      for (let e = l.body.getContactList(); e; e = e.next ?? null) {
        if (loose(e.other) && e.contact.isTouching()) loads.add(e.other);
      }
    }
    for (const l of links) loads.delete(l.body);
    return loads;
  }

  /**
   * Under a great weight the odd link never stops trembling, too little to see but enough to keep the whole
   * board awake. So a rope is also at rest once neither it nor its loads have got anywhere for a while.
   */
  private rest(rope: Rope, loads: Set<Body>, dt: number): void {
    const { idle } = rope;
    const bodies = [...rope.links.map((l) => l.body), ...loads];
    const strayed = bodies.some((b) => {
      const from = idle.from.get(b);
      const { x, y } = b.getPosition();
      return !from || Math.hypot(x - from[0], y - from[1]) > REST_DRIFT;
    });
    if (strayed) {
      idle.time = 0;
      idle.from = new Map(bodies.map((b) => [b, [b.getPosition().x, b.getPosition().y]]));
    } else if ((idle.time += dt) >= REST_TIME / paceIn(this.world)) {
      idle.time = 0;
      for (const b of bodies) b.setAwake(false);
    }
  }

  private propped(body: Body): boolean {
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      if (e.other && !this.links.has(e.other) && e.contact.isTouching()) return true;
    }
    return false;
  }

  /** With `share`, only by that much, but still all the way to a stop. */
  private calm(body: Body, share = 1): void {
    const v = body.getLinearVelocity();
    const spin = body.getAngularVelocity();
    const pace = paceIn(this.world);
    const still = v.length() < STILL_SPEED * pace && Math.abs(spin) < STILL_SPIN * pace ? STILL_DRAG : 0;
    const drag = pace * (still + (SWING_DRAG + IDLE_DRAG * Math.max(0, 1 - v.length() / (IDLE_SPEED * pace))) * share);
    body.applyForceToCenter(new Vec2(-v.x * drag * body.getMass(), -v.y * drag * body.getMass()), false);
    body.applyTorque(-spin * pace * (still + SPIN_DRAG) * body.getInertia(), false);
  }

  /** It is a chain no more: clay that has dried (clay.ts). */
  drop(rope: Rope): void {
    this.ropes.splice(this.ropes.indexOf(rope), 1);
    for (const l of rope.links) this.links.delete(l.body);
  }

  /** One link has burnt away (fire.ts). What is left of the rope on either side is a rope of its own from now on. */
  cut(rope: Rope, link: Body): Rope[] {
    const i = rope.links.findIndex((l) => l.body === link);
    if (rope.band?.ring) return this.unring(rope, i, 1);
    const left = [
      { links: rope.links.slice(0, i), ties: [rope.ties[0], null] },
      { links: rope.links.slice(i + 1), ties: [null, rope.ties[1]] },
    ].filter((r) => r.links.length > 0).map((r) => ({ ...r, idle: { time: 0, from: new Map() }, ...(rope.band && { band: { ...rope.band } }) }) as Rope);
    this.ropes.splice(this.ropes.indexOf(rope), 1, ...left);
    this.links.delete(link);
    return left;
  }

  /**
   * Scissors have gone through it at a bend (snips.ts): the one ahead of link `i`. Nothing of it is lost. Before the first link
   * or after the last there is only a knot, and that comes undone.
   */
  part(rope: Rope, i: number): Rope[] {
    const { links, ties } = rope;
    const [a, b] = [links[i - 1]?.body ?? ties[0]?.body, links[i]?.body ?? ties[1]?.body];
    for (let j = a && b ? a.getJointList() : null; j; j = j.next ?? null) {
      if (j.other !== b || (j.joint!.getType() !== 'revolute-joint' && !(j.joint instanceof Stretch))) continue;
      this.world.destroyJoint(j.joint!);
      break;
    }
    for (const body of [a, b]) body?.setAwake(true);
    if (rope.band?.ring || rope.clay?.ring) return this.unring(rope, i, 0);
    if (i === 0 || i === links.length) {
      ties[i ? 1 : 0] = null;
      return [rope];
    }
    const idle = () => ({ time: 0, from: new Map() });
    const band = () => ({ ...(rope.band && { band: { ...rope.band } }), ...(rope.clay && { clay: { ...rope.clay } }) });
    const halves: Rope[] = [
      { links: links.slice(0, i), ties: [ties[0], null], idle: idle(), ...band() },
      { links: links.slice(i), ties: [null, ties[1]], idle: idle(), ...band() },
    ];
    this.ropes.splice(this.ropes.indexOf(rope), 1, ...halves);
    return halves;
  }

  /** A rubber band has come apart ahead of link `i`, and has lost that many links there. What is left has two ends, and begins behind the gap. */
  private unring(rope: Rope, i: number, lost: number): Rope[] {
    const links = [...rope.links.slice(i + lost), ...rope.links.slice(0, i)];
    const left: Rope[] = links.length ? [{ links, ties: [null, null], idle: { time: 0, from: new Map() }, ...(rope.band && { band: { ...rope.band, ring: false } }), ...(rope.clay && { clay: { ...rope.clay, ring: false } }) }] : [];
    this.ropes.splice(this.ropes.indexOf(rope), 1, ...left);
    for (const l of rope.links.slice(i, i + lost)) this.links.delete(l.body);
    return left;
  }

  /** What a rope is tied to by this joint has come apart: the knot goes along to another body, or comes undone. */
  retie(joint: Joint, from: Body, to: Body | null, at?: Vec): void {
    const l = from.getLocalPoint(joint.getBodyA() === from ? joint.getAnchorA() : joint.getAnchorB());
    for (const { ties } of this.ropes) {
      ties.forEach((t, i) => {
        if (t?.body === from && dist(t.local, [l.x, l.y]) < 1e-4) ties[i] = to && { body: to, local: at ?? t.local };
      });
    }
  }

  /** What a rope is tied to has shrunk to this share of its width and height (melt.ts), and its knots stay on the edge of it. */
  shrink(body: Body, share: Vec): void {
    for (const { ties } of this.ropes) for (const t of ties) if (t?.body === body) t.local = [t.local[0] * share[0], t.local[1] * share[1]];
  }

  /** Is this body part of a rope that is tied to `to`? Then it goes where that goes. */
  hangsFrom(link: Body, to: Body): boolean {
    if (!this.links.has(link)) return false;
    return this.ropes.some(({ links, ties }) => ties.some((t) => t?.body === to) && links.some((l) => l.body === link));
  }

  /** Is a rope tied to this body? Counts as touching it: the knot does, though the engine sees no contact. */
  tied(link: Body, to: Body): boolean {
    return this.ropes.some(
      ({ links, ties: [a, b] }) =>
        (a?.body === to && links[0].body === link) || (b?.body === to && links[links.length - 1].body === link),
    );
  }
}

// ---------------------------------------------------------------- geometry

/** Elastic only: the ends of this line hold on to nothing but each other. */
const meets = (line: Vec[], ties: Rope['ties']): boolean =>
  !ties[0] && !ties[1] && pathLength(line) >= LOOP_MIN && dist(line[0], line[line.length - 1]) <= TIE_REACH;

function tieAt(body: Body, [x, y]: Vec): Tie {
  const l = body.getLocalPoint(new Vec2(x, y));
  return { body, local: [l.x, l.y] };
}

/** Where a tie is on the board now. */
export function worldOf({ body, local }: Tie): Vec {
  const w = body.getWorldPoint(new Vec2(local[0], local[1]));
  return [w.x, w.y];
}

/** The spot on a fixture's outline closest to p. */
function surfaceOf(f: Fixture, p: Vec): Vec {
  const body = f.getBody();
  const at = (v: { x: number; y: number }): Vec => worldOf({ body, local: [v.x, v.y] });
  if (f.getType() === 'circle') {
    const shape = f.getShape() as CircleShape;
    const c = at(shape.getCenter());
    const d = dist(c, p);
    return d < 1e-6 ? [c[0], c[1] + shape.getRadius()] : lerp(c, p, shape.getRadius() / d);
  }
  const outline = (f.getShape() as PolygonShape).m_vertices.map(at);
  return nearestOnPath(p, [...outline, outline[0]]);
}

function surfaceNear(body: Body, p: Vec): Vec | null {
  let best: Vec | null = null;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const spot = surfaceOf(f, p);
    if (!best || dist(spot, p) < dist(best, p)) best = spot;
  }
  return best;
}

/** Points along a line, each `step` from the last as the crow flies, from its first point to its last. */
export function evenly(line: Vec[], step: number): Vec[] {
  const out: Vec[] = [line[0]];
  let from = line[0];
  for (let i = 1; i < line.length; i++) {
    const b = line[i];
    let a = line[i - 1];
    while (dist(from, b) >= step) {
      // Walk along this stretch to where it gets `step` away.
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (dist(from, lerp(a, b, mid)) < step) lo = mid;
        else hi = mid;
      }
      a = from = lerp(a, b, hi);
      out.push(from);
    }
  }
  const end = line[line.length - 1];
  // What is left over is a link of its own if it is long enough, or else makes the last one a bit longer.
  if (out.length > 1 && dist(from, end) < step / 2) out.pop();
  out.push(end);
  return out;
}

/** A link: a bar with round-ish ends, as one convex shape. */
function capsule(a: Vec, b: Vec, r: number): PolygonShape {
  const d = dist(a, b) || 1;
  const u: Vec = [((b[0] - a[0]) / d) * r, ((b[1] - a[1]) / d) * r];
  const v: Vec = [-u[1], u[0]];
  const at = (p: Vec, x: number, y: number) => new Vec2(p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y);
  return new PolygonShape([
    at(a, 0, 1), at(a, -0.87, 0.5), at(a, -0.87, -0.5), at(a, 0, -1),
    at(b, 0, -1), at(b, 0.87, -0.5), at(b, 0.87, 0.5), at(b, 0, 1),
  ]);
}

/** Where to hang the shape's own frame: on the middle link. */
export function middleOf(rope: Rope): { body: Body; at: Vec } {
  const { body } = rope.links[rope.links.length >> 1];
  const { x, y } = body.getPosition();
  return { body, at: [x, y] };
}
