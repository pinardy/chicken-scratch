import { AABB, Vec2, testOverlap } from 'planck';
import type { Body, Contact } from 'planck';
import { MOST, corners, isTied, placed } from './burrows';
import type { DrawnShape, Game, Pose } from './engine';
import { DEG, dist, lerp } from './geometry';
import { isGrain } from './grain';
import { boardAt } from './panels';
import type { Part } from './parts';
import { fallAt } from './planets';
import { HALF } from './stroke';
import { scaleAt } from './turns';
import type { Vec } from './types';

/**
 * Portal ink. The engine makes a Portals only on levels that offer it, or have a line of it from the start.
 *
 * The rules, so that a player can plan around them:
 *  - A line of it is straight, from where the pen went down to where it came up, and hangs there like a picture in the air. Nothing touches
 *    it, lines can be drawn across it, and it can't be pinned, cut, tied or burnt. Nearly level or upright it is exactly that. What is
 *    shorter than LEAST is no line at all: nothing lands, and nothing is used up.
 *  - Lines go in pairs, by the order they are drawn in: a new one is joined to the one that has been waiting for a partner for longest.
 *    One that has none does nothing, and doesn't set things going either, so there is time to draw the other.
 *  - Whatever has its middle cross the one comes out of the other at that moment, as fast as it was, and as far along the line as it went
 *    in. It works from both sides and both ways.
 *  - Each line has an arrow across it, to the right of the way it was drawn. In along the arrow is out along the arrow, and in against it
 *    is out against it. So what falls into a level line flies sideways out of an upright one.
 *  - What is on its way through has no business on the far side any more, so a line right on the ground or on a wall is a way in as well,
 *    and a way out.
 *  - Anything loose goes through that is no longer than either of the lines. What is longer, pinned, hinged, tied or stuck to something
 *    passes as if there were no line, and so does whatever finds no room at the other end.
 *  - Nothing goes back into the line it has just come out of before it has touched something else. And nothing goes into the same line
 *    more than MOST times, so that no fall goes on for ever.
 *  - Nothing leaves faster than FASTEST, which is more than a fall down the whole board.
 *  - If one of a pair is rubbed out, the other waits for a new partner.
 *  - Going through is no knock, and makes no noise that wakes a dog.
 */

/** Shorter than this (m) it is no line. */
export const LEAST = 0.5;
/** Within so many degrees of level or upright it is made exactly level or upright. */
export const SNAP = 6;
/** As fast as anything leaves (m/s). */
export const FASTEST = 18;
/** Out of a line that lies on something solid, it comes at least this fast (m/s), and fast enough to get this far clear of it (m). */
const PUSH = 1;
const CLEAR = 0.15;
/** A touch this far on the near side of a line still counts as beyond it (m). */
const SKIN = 0.02;
/** How long the ring where something went in or came out can be seen (s). */
export const RING_TIME = 0.45;
/** How many signs there are to tell pairs by (render/portals.ts). Then they start over. */
export const SIGNS = 4;

const SNAP_SIN = Math.sin(SNAP * DEG);

export interface Portal {
  readonly shape: DrawnShape;
  readonly from: Vec;
  readonly to: Vec;
  /** Where its body was then. */
  readonly home: Vec;
  readonly length: number;
  /** Unit vectors: the way it was drawn, and the way its arrow points. */
  readonly along: Vec;
  readonly arrow: Vec;
  mate: Portal | null;
  /** The sign it shares with its partner, 0 to SIGNS - 1. */
  sign: number;
  /** How often each thing has gone in here. */
  readonly passes: Map<Body, number>;
}

/**
 * What a line is to something that is across it: `open` while it goes in, `out` while it comes out, and `shut` if it is nothing but air
 * to it. `side` is which side of the line counts as its own by then, 1 for where the arrow points. What touches it on the other doesn't.
 */
interface Visit {
  state: 'open' | 'out' | 'shut';
  side: number;
  /** Shut only for want of room at the other end. */
  full?: boolean;
  /** How much further along the other line its other half is than it is along this one (m). */
  slip: number;
}

/** Something that is half in the one line and half out of the other, for the painter. */
export interface Crossing {
  /** The line it is at, which side of that it is on, and where its other half is. */
  at: Portal;
  side: number;
  other: Portal;
  slip: number;
}

export class Portals implements Part {
  /** All that are on the board, in the order they were drawn. */
  readonly lines: Portal[] = [];
  /** What has happened so far that can be heard: pairs made, and things that went through. */
  readonly count = { portalPairs: 0, portalPasses: 0 };
  /** How fast the last thing was that went through, 0..1. */
  size = 0;
  /** Where things went in and came out lately. */
  readonly rings: Array<{ at: Vec; line: Portal; time: number; size: number; out: boolean }> = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;

  private readonly visits = new Map<Body, Map<Portal, Visit>>();
  /** The line a thing came out of, until it touches something. */
  private readonly cameOut = new Map<Body, Portal>();
  private readonly radii = new WeakMap<Body, { mass: number; r: number }>();

  constructor(
    protected readonly game: Game,
    /** Whether the pen can go straight from here to there. */
    private readonly clear: (a: Vec, b: Vec) => boolean,
  ) {
    const { world } = game;
    world.on('begin-contact', (c) => {
      if (this.isBeyond(c)) return c.setEnabled(false);
      if (!c.isEnabled() || c.getFixtureA().isSensor() || c.getFixtureB().isSensor()) return;
      this.cameOut.delete(c.getFixtureA().getBody());
      this.cameOut.delete(c.getFixtureB().getBody());
    });
    world.on('pre-solve', (c) => {
      if (this.isBeyond(c)) c.setEnabled(false);
    });
  }

  // --------------------------------------------------------------- asking

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return this.game.status !== 'ready' && this.rings.some(({ time }) => this.time - time < RING_TIME);
  }

  get notch(): string | number {
    return `${this.lines.length} ${this.count.portalPairs} ${this.lines.reduce((n, l) => n + (l.mate ? 1 : 0), 0)}`;
  }

  /** True while there is a line without a partner. */
  get waits(): boolean {
    return this.lines.some((l) => !l.mate);
  }

  /** The line on this shape. */
  of(shape: DrawnShape): Portal | undefined {
    return this.lines.find((l) => l.shape === shape);
  }

  /** What is half in and half out just now. */
  crossing(body: Body): Crossing | null {
    for (const [at, { state, side, slip }] of this.visits.get(body) ?? []) if (state !== 'shut' && at.mate) return { at, side, other: at.mate, slip };
    return null;
  }

  /** Whether this contact is on the far side of a line that one of the two is on its way through, where that isn't any more. */
  isBeyond(c: Contact): boolean {
    if (!this.visits.size) return false;
    const [a, b] = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
    const all = [...(this.visits.get(a) ?? []), ...(this.visits.get(b) ?? [])].filter(([, v]) => v.state !== 'shut');
    if (!all.length) return false;
    const m = c.getWorldManifold(null);
    if (!m?.pointCount) return false;
    return all.some(([line, { side }]) => {
      for (let i = 0; i < m.pointCount; i++) {
        const { s, d } = spotOf(line, [m.points[i].x, m.points[i].y]);
        if (d * side > SKIN || s < -HALF || s > line.length + HALF) return false;
      }
      return true;
    });
  }

  // -------------------------------------------------------------- the pen

  /** What becomes of a line that is drawn: straight, and as far as the pen could have gone that way. Null if it is too short to be one. */
  lay(stroke: Vec[]): Vec[] | null {
    const from = stroke[0];
    const end = stroke[stroke.length - 1];
    const long = dist(from, end);
    if (long < LEAST) return null;
    const [ux, uy] = [(end[0] - from[0]) / long, (end[1] - from[1]) / long];
    const flat: Vec | null = Math.abs(uy) < SNAP_SIN ? [Math.sign(ux), 0] : Math.abs(ux) < SNAP_SIN ? [0, Math.sign(uy)] : null;
    if (flat) {
      const to: Vec = [from[0] + flat[0] * long, from[1] + flat[1] * long];
      if (this.clear(from, to)) return [from, to];
    }
    if (this.clear(from, end)) return [from, end];
    // The pen went round something. The line stops there.
    let far = 0;
    for (let d = 0.1; d < long && this.clear(from, lerp(from, end, d / long)); d += 0.1) far = d;
    return far < LEAST ? null : [from, lerp(from, end, far / long)];
  }

  /** The line in hand as it would land, for the painter, and the one that it would be joined to. */
  plan(): { from: Vec; to: Vec; mate: Portal | null; sign: number } | null {
    const { stroke, strokeInk } = this.game;
    const line = stroke && strokeInk === 'portal' ? this.lay(stroke) : null;
    if (!line) return null;
    const mate = this.partnerFor(line[0]);
    return { from: line[0], to: line[1], mate, sign: mate?.sign ?? this.freeSign() };
  }

  /** It is on the board from here on, and yet it isn't: no body of it that anything could meet. */
  hang(shape: DrawnShape): void {
    const { body } = shape;
    const on = ([x, y]: Vec): Vec => {
      const p = body.getWorldPoint(new Vec2(x, y));
      return [p.x, p.y];
    };
    let [from, to] = [on(shape.points[0]), on(shape.points[shape.points.length - 1])];
    // In a mirror the arrow is turned round as well.
    if (this.game.mirror?.beyond) [from, to] = [to, from];
    body.setStatic();
    body.setActive(false);
    body.setAwake(false);
    const length = dist(from, to);
    if (length < LEAST - 1e-6) return;
    this.tidy();
    const along: Vec = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const mate = this.partnerFor(from);
    const line: Portal = { shape, from, to, home: [body.getPosition().x, body.getPosition().y], length, along, arrow: [along[1], -along[0]], mate, sign: mate?.sign ?? this.freeSign(), passes: new Map() };
    this.lines.push(line);
    if (!mate) return;
    mate.mate = line;
    this.count.portalPairs++;
  }

  /** The one that has waited longest. On levels cut into small boards, on the same one. */
  private partnerFor(from: Vec): Portal | null {
    const cut = this.game.panels?.cut;
    return this.lines.find((l) => !l.mate && !l.shape.gone && (!cut || boardAt(cut, l.from[cut.axis]) === boardAt(cut, from[cut.axis]))) ?? null;
  }

  private freeSign(): number {
    for (let sign = 0; sign < SIGNS; sign++) if (!this.lines.some((l) => l.sign === sign)) return sign;
    return this.lines.length % SIGNS;
  }

  /** What has been rubbed out leaves the other of the two on its own. */
  private tidy(): void {
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const line = this.lines[i];
      if (!line.shape.gone) continue;
      if (line.mate) line.mate.mate = null;
      this.lines.splice(i, 1);
      for (const [body, at] of this.visits) if ((at.delete(line) || (line.mate && at.delete(line.mate))) && !at.size) this.visits.delete(body);
    }
  }

  // ------------------------------------------------------------ the engine

  /** Ahead of a physics step, and before the engine notes where things are, so that nothing is seen to fly across the board. */
  before(dt: number, _running: boolean): void {
    this.time += dt;
    this.tidy();
    // Somebody may have woken up all there is.
    for (const { shape } of this.lines) if (shape.body.isAwake()) shape.body.setAwake(false);
    if (!this.lines.some((l) => l.mate)) return;
    const { game } = this;
    for (const { body } of game.pieces) this.look(body, dt);
    for (const d of game.drawn) if (!d.gone && !d.links) this.look(d.body, dt);
    for (const { body } of game.silos?.grains ?? []) this.look(body, dt);
  }

  after(_dt: number, _running: boolean): void {}

  private look(body: Body, dt: number): void {
    if (!body.isDynamic() || !body.isActive()) {
      this.visits.delete(body);
      return;
    }
    const at = this.visits.get(body);
    if (!body.isAwake() && ![...(at?.values() ?? [])].some((v) => v.full)) return;
    for (const line of this.lines) {
      if (line.mate) this.visit(body, line, dt);
    }
  }

  private visit(body: Body, line: Portal, dt: number): void {
    const { x, y } = body.getWorldCenter();
    const { s, d } = spotOf(line, [x, y]);
    const v = body.getLinearVelocity();
    const vd = v.x * line.arrow[0] + v.y * line.arrow[1];
    const r = this.radiusOf(body);
    const old = this.visits.get(body)?.get(line);
    const reach = r + Math.abs(vd) * dt;
    if (Math.abs(d) > reach || s < -r || s > line.length + r) return this.forget(body, line);
    let now = old;
    if (!now || now.full) {
      // Only what has its middle over the line is going in. The rest goes past its end.
      if (s < 0 || s > line.length || d === 0) return;
      const met = this.greet(body, line, r, Math.sign(d));
      if (!met) return this.forget(body, line);
      now = met;
      this.note(body, line, now);
      if (old?.full && now.state === 'open') body.setAwake(true);
    }
    if (now.state === 'out') {
      // Fallen back the way it came: then the line is nothing to it.
      if (d * now.side < 0 && vd * now.side < 0) now.state = 'shut';
      return;
    }
    now.slip = this.outAt(line, r, s) - s;
    if (now.state === 'open' && d * now.side + vd * now.side * dt <= 0) this.pass(body, line, now, r, s, d, v);
  }

  private note(body: Body, line: Portal, visit: Visit): void {
    let at = this.visits.get(body);
    if (!at) this.visits.set(body, (at = new Map()));
    at.set(line, visit);
  }

  private forget(body: Body, line: Portal): void {
    const at = this.visits.get(body);
    if (at?.delete(line) && !at.size) this.visits.delete(body);
  }

  /** Something has come to the line. Does it go in? Null for what the line is nothing to. */
  private greet(body: Body, line: Portal, r: number, side: number): Visit | null {
    const { game } = this;
    const mate = line.mate!;
    // A hair's breadth doesn't matter.
    if (2 * r > Math.min(line.length, mate.length) + 1e-3 || isTied(body) || game.bubbles?.holds(body) || game.cannons?.holds(body)) return null;
    if (this.cameOut.get(body) === line || (!game.level.free && (line.passes.get(body) ?? 0) >= MOST)) return { state: 'shut', side, slip: 0 };
    const { s } = spotOf(line, [body.getWorldCenter().x, body.getWorldCenter().y]);
    return this.roomFor(body, line, r, s, side) === null ? { state: 'shut', side, slip: 0, full: true } : { state: 'open', side, slip: 0 };
  }

  /** How far along the other line it comes out. All of it is between the two ends. */
  private outAt(line: Portal, r: number, s: number): number {
    const { length } = line.mate!;
    return Math.max(Math.min(r, length / 2), Math.min(length - Math.min(r, length / 2), (s / line.length) * length));
  }

  /**
   * Whether there is room at the other end: 0 if there is all around it, and otherwise how far it has to get to be clear of what the line
   * lies on. Null if there is none.
   */
  private roomFor(body: Body, line: Portal, r: number, s: number, side: number): number | null {
    const mate = line.mate!;
    const at = this.outAt(line, r, s);
    const turn = turnOf(line, mate);
    for (const far of [0, r / 2, r]) {
      const out = -side * far;
      const spot: Vec = [mate.from[0] + mate.along[0] * at + mate.arrow[0] * out, mate.from[1] + mate.along[1] * at + mate.arrow[1] * out];
      if (this.hasRoom(body, spot, body.isFixedRotation() ? body.getAngle() : body.getAngle() + turn)) return far;
    }
    return null;
  }

  private hasRoom(body: Body, [x, y]: Vec, angle: number): boolean {
    const place = placed(body, new Vec2(x, y), angle);
    const grain = isGrain(body);
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const shape = f.getShape();
      let free = true;
      for (let i = 0; free && i < shape.getChildCount(); i++) {
        const box = new AABB();
        shape.computeAABB(box, place, i);
        this.game.world.queryAABB(box, (other) => {
          const o = other.getBody();
          // Grain comes in a stream, and one makes way for the next.
          if (o === body || other.isSensor() || !o.isActive() || (grain && isGrain(o))) return true;
          free = !testOverlap(shape, i, other.getShape(), 0, place, o.getTransform());
          return free;
        });
      }
      if (!free) return false;
    }
    return true;
  }

  private pass(body: Body, line: Portal, visit: Visit, r: number, s: number, d: number, v: { x: number; y: number }): void {
    const mate = line.mate!;
    const { side } = visit;
    // It may have got past the end of the line in the meantime, or something in the way at the other end.
    const far = s < -HALF || s > line.length + HALF ? null : this.roomFor(body, line, r, s, side);
    if (far === null) {
      visit.state = 'shut';
      return;
    }
    const at = this.outAt(line, r, s);
    const turn = turnOf(line, mate);
    const [vs, vd] = [v.x * line.along[0] + v.y * line.along[1], v.x * line.arrow[0] + v.y * line.arrow[1]];
    const speed = Math.hypot(vs, vd);
    const slower = speed > FASTEST ? FASTEST / speed : 1;
    // Out on the other side: with the arrow if it went in with it.
    let out = -side * vd * slower;
    const spot = new Vec2(mate.from[0] + mate.along[0] * at + mate.arrow[0] * d, mate.from[1] + mate.along[1] * at + mate.arrow[1] * d);
    if (far > 0) {
      const fall = fallAt(this.game.world, spot.x, spot.y);
      const against = Math.max(0, side * (fall.x * mate.arrow[0] + fall.y * mate.arrow[1]) * scaleAt(body, [spot.x, spot.y]));
      out = Math.max(out, PUSH, Math.sqrt(2 * against * (far + CLEAR)));
    }
    const angle = body.isFixedRotation() ? body.getAngle() : body.getAngle() + turn;
    const place = placed(body, spot, angle);
    body.setTransform(place.p, angle);
    body.setLinearVelocity(new Vec2(mate.along[0] * vs * slower - mate.arrow[0] * side * out, mate.along[1] * vs * slower - mate.arrow[1] * side * out));
    body.setAwake(true);
    line.passes.set(body, (line.passes.get(body) ?? 0) + 1);
    // Wherever else it was, it isn't there any more.
    this.visits.delete(body);
    this.note(body, mate, { state: 'out', side: -side, slip: s - at });
    this.cameOut.set(body, mate);
    // Grain comes in dozens, so it goes without a ring and a sound.
    if (isGrain(body)) return;
    this.size = Math.min(1, (speed * slower) / 12);
    this.ring(line, s, false);
    this.ring(mate, at, true);
    this.count.portalPasses++;
  }

  private ring(line: Portal, s: number, out: boolean): void {
    this.rings.push({ at: [line.from[0] + line.along[0] * s, line.from[1] + line.along[1] * s], line, time: this.time, size: this.size, out });
    if (this.rings.length > 8) this.rings.shift();
  }

  /** How far a thing reaches from its middle. Whatever gets another size gets another weight. */
  private radiusOf(body: Body): number {
    const known = this.radii.get(body);
    const mass = body.getMass();
    if (known?.mass === mass) return known.r;
    const c = body.getLocalCenter();
    let r = 0;
    for (const { at, r: round } of corners(body)) r = Math.max(r, Math.hypot(at.x - c.x, at.y - c.y) + round);
    this.radii.set(body, { mass, r });
    return r;
  }

  /** Free play goes on with another board, of which `twin` finds the bodies. The pairs stay what they are. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Portals;
    this.time = old.time;
    this.size = old.size;
    Object.assign(this.count, old.count);
    const now = new Map(old.lines.map((l) => [l, this.lines.find((n) => n.shape.body === twin(l.shape.body))]));
    for (const [was, line] of now) {
      if (!line) continue;
      line.mate = (was.mate && now.get(was.mate)) ?? null;
      line.sign = was.sign;
      for (const [body, n] of was.passes) {
        const b = twin(body);
        if (b) line.passes.set(b, n);
      }
    }
    for (const [body, at] of old.visits) {
      const b = twin(body);
      for (const [was, visit] of at) {
        const line = now.get(was);
        if (b && line?.mate) this.note(b, line, { ...visit });
      }
    }
    for (const [body, was] of old.cameOut) {
      const [b, line] = [twin(body), now.get(was)];
      if (b && line) this.cameOut.set(b, line);
    }
    for (const ring of old.rings) {
      const line = now.get(ring.line);
      if (line) this.rings.push({ ...ring, line });
    }
  }
}

/** Where a place is as seen from a line: how far along it, and how far off it the way its arrow points. */
export function spotOf({ from, along, arrow }: Portal, [x, y]: Vec): { s: number; d: number } {
  const [dx, dy] = [x - from[0], y - from[1]];
  return { s: dx * along[0] + dy * along[1], d: dx * arrow[0] + dy * arrow[1] };
}

/** By how much things are turned on the way from the one to the other (radians). */
export function turnOf(a: Portal, b: Portal): number {
  return Math.atan2(a.along[0] * b.along[1] - a.along[1] * b.along[0], a.along[0] * b.along[0] + a.along[1] * b.along[1]);
}

/** Where the other half of something is that is half through: the same place, as seen from the other line. */
export function acrossTo({ at: a, other: b, slip }: Crossing, { x, y, a: angle }: Pose): Pose {
  const { s, d } = spotOf(a, [x, y]);
  const at = s + slip;
  return { x: b.from[0] + b.along[0] * at + b.arrow[0] * d, y: b.from[1] + b.along[1] * at + b.arrow[1] * d, a: angle + turnOf(a, b) };
}

/** What a screen reader is told about it. */
export function describePortals({ lines }: Portals): string {
  const there = lines.length ? ` ${lines.length === 1 ? 'There is one line' : `There are ${lines.length} lines`} of it here${lines.some((l) => !l.mate) ? ', and one has no partner yet' : ''}.` : '';
  return `Lines in portal ink go in pairs: what crosses the one comes out of the other, as fast as it was. Each has an arrow to the right of the way it is drawn, and in along the arrow is out along the arrow. They hang where they are drawn, and nothing touches them.${there}`;
}
