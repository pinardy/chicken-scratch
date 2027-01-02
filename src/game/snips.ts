import { PolygonShape, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { Belts } from './belts';
import { spanOf } from './elastic';
import type { DrawnShape, Pin } from './engine';
import type { Fires } from './fire';
import { dist, lerp, nearestOnPath, pathLength } from './geometry';
import type { Gliders } from './glider';
import type { Honey } from './honey';
import { heldTo, moveJoint, undoJoint } from './joints';
import type { Lifts } from './lifts';
import type { Motors } from './motorInk';
import type { Mushrooms } from './mushrooms';
import { halfOf } from './nibs';
import type { Paint } from './paint';
import type { Pond } from './pond';
import type { Rope, Ropes } from './rope';
import { DRAWN_DAMPING, HALF, STROKE_W, bodiesOf, shapeLine } from './stroke';
import { ownScale } from './turns';
import type { InkChoice, PieceDef, Vec } from './types';
import type { Vines } from './vines';
import type { Yokes } from './yokes';

/**
 * Scissors. The engine calls `after` behind every physics step; levels without any never create a Snips at all.
 *
 * The rules, so that a player can plan around them:
 *  - They keep time from the start of the attempt, whatever else goes on, and snap shut on the beat.
 *  - A dashed line runs between the blades. Whatever the player has drawn that lies across it when they snap is cut
 *    right there, in any ink and however often it crosses. So is the rope of a lift, and the string between two hens. Nothing else is ever cut or hurt.
 *  - Both halves go on as they were, each with its own weight and speed. What was pinned, tied or stuck to the line stays with
 *    the half that it is on.
 *  - Bits shorter than CRUMB are lost, and what is shorter than LEAST slips between the blades: dots, for one.
 *  - Only the handles are solid. The blades are thin, and everything passes in front of them.
 */

/** A bit of line shorter than this (m) is swept up. */
export const CRUMB = 0.2;
/** A line shorter than this (m) can't be cut. */
export const LEAST = 0.6;
/** This much goes at either side of a cut (m), so that the round ends of the two halves just clear each other. */
const TRIM = HALF + 0.005;
/** They take a bigger bite out of copper, or a spark would jump the gap (circuits.ts). */
const WIRE_TRIM = HALF + 0.12;
/** A line whose ends come this close together is a ring, and holds together there. */
const RING_GAP = STROKE_W;

/** All of these are in steps of 1/60 s: how long the blades take to close, how long they stay shut, and how long they quiver first. */
const CLOSING = 5;
const SHUT = 9;
const QUIVER = 36;
/** How long the scraps of a cut are in the air. */
const SCRAPS = 36;

/** Where the parts of a pair of scissors are along its own x, and how far the handles reach up and down. */
export interface Jaws {
  back: number;
  /** The rivet, where the handles end and the blades begin. */
  rivet: number;
  tip: number;
  half: number;
}

export interface Blades extends Jaws {
  def: PieceDef;
  body: Body;
  /** In steps: from one snap to the next, from the start to the first, and how long it has been going. */
  every: number;
  first: number;
  age: number;
}

/** Where a line was cut, for the painter. */
export interface Cut {
  at: Vec;
  ink: InkChoice;
  /** `Snips.steps` when it was. */
  step: number;
}

/** The two ends of a cut. */
export type Edge = readonly [Vec, Vec];

/** What Snips needs of the game. */
export interface Board {
  readonly world: World;
  readonly drawn: DrawnShape[];
  readonly pins: Pin[];
  readonly pond: Pond | null;
  readonly belts: Belts | null;
  readonly ropes: Ropes | null;
  readonly honey: Honey | null;
  readonly fires: Fires | null;
  readonly lifts: Lifts | null;
  readonly mushrooms: Mushrooms | null;
  readonly gliders: Gliders | null;
  readonly motors: Motors | null;
  readonly paint: Paint | null;
  readonly vines: Vines | null;
  readonly yokes: Yokes | null;
}

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1.8, h: 0.8 });

/** How long the handles are, unless that is more than half of the whole. */
export const gripOf = (def: PieceDef): number => sizeOf(def).h * 0.95;

export function jawsOf(def: PieceDef): Jaws {
  const { w, h } = sizeOf(def);
  const back = -w / 2;
  return { back, rivet: back + Math.min(w / 2, gripOf(def)), tip: w / 2, half: h / 2 };
}

/** What is solid of them: the handles, which taper to the rivet. */
export function handleOutline(def: PieceDef): Vec[] {
  const { back, rivet, half } = jawsOf(def);
  const waist = back + (rivet - back) * 0.6;
  const thin = half * 0.3;
  return [[back, -half], [waist, -half], [rivet, -thin], [rivet, thin], [waist, half], [back, half]];
}

export function shapeSnips(body: Body, def: PieceDef, mat: { friction: number; restitution: number; density: number }): void {
  body.createFixture({ shape: new PolygonShape(handleOutline(def).map(([x, y]) => new Vec2(x, y))), ...mat });
}

export class Snips {
  readonly blades: Blades[] = [];
  readonly cuts: Cut[] = [];
  /** Physics steps, which run on after the attempt is over. */
  steps = 0;
  /** How often each of these has happened, for the sounds: about to snap, snapped, and cut something. */
  readonly count = { quivers: 0, snaps: 0, snipped: 0 };
  /** Whether anything is between any of the blades, worked out at most once a step. */
  private threat: { step: number; is: boolean } = { step: -1, is: false };

  constructor(
    private readonly board: Board,
    pieces: Array<{ def: PieceDef; body: Body }>,
  ) {
    for (const { def, body } of pieces) {
      if (!def.snips) continue;
      const every = inSteps(def.snips.every);
      this.blades.push({ def, body, ...jawsOf(def), every, first: def.snips.first === undefined ? every : inSteps(def.snips.first), age: 0 });
    }
  }

  /** Steps to go until the next snap, and how many there were to begin with. */
  wait({ age, first, every }: Blades): { left: number; of: number } {
    return age < first ? { left: first - age, of: first } : { left: every - ((age - first) % every), of: every };
  }

  /** How far open the blades are, 0..1, and whether they are about to snap. */
  pose(b: Blades): { open: number; quiver: boolean } {
    const { left, of } = this.wait(b);
    if (left <= CLOSING) return { open: (left - 1) / CLOSING, quiver: false };
    const quiver = left <= quiverOf(b);
    // They wait for the first one wide open, so that it can be seen what they are.
    if (b.age < b.first || quiver) return { open: 1, quiver };
    const t = (of - left - SHUT) / Math.max(1, of - SHUT - quiverOf(b));
    return { open: smooth(Math.min(1, Math.max(0, t))), quiver: false };
  }

  /** True while the next snap will still change something, so the board has not settled yet. */
  get busy(): boolean {
    if (this.threat.step !== this.steps) this.threat = { step: this.steps, is: this.blades.some((b) => this.isAnythingOn(this.bite(b))) };
    return this.threat.is;
  }

  /** True while there are scraps in the air. */
  get scattering(): boolean {
    return this.cuts.some((c) => this.steps - c.step < SCRAPS);
  }

  /** How far along the fall of a scrap is, 0..1. Null once it is over. */
  fallOf(cut: Cut): number | null {
    const t = (this.steps - cut.step) / SCRAPS;
    return t < 1 ? t : null;
  }

  /** Free play goes on with another board, where `heir` stands in for a body of this one. */
  adopt(old: Snips, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.steps = old.steps;
    Object.assign(this.count, old.count);
    this.cuts.push(...old.cuts);
    for (const b of this.blades) b.age = old.blades.find((o) => heir(o.body) === b.body)?.age ?? 0;
  }

  // ----------------------------------------------------------- simulation

  /** After a physics step. Once the attempt is over (`running` is false) they stop where they are. */
  after(running: boolean): void {
    this.steps++;
    if (!running) return;
    for (const b of this.blades) {
      b.age++;
      if (this.wait(b).left === quiverOf(b)) this.count.quivers++;
      if (b.age < b.first || (b.age - b.first) % b.every) continue;
      this.count.snaps++;
      if (this.slash(this.bite(b))) this.count.snipped++;
    }
  }

  /** Cut whatever lies across this line. The knife goes by the same rules (knife.ts). False if there was nothing. */
  slash(edge: Edge): boolean {
    let cut = false;
    // A copy, because halves are added on the way.
    for (const d of [...this.board.drawn]) if (this.snap(edge, d)) cut = true;
    for (const { tackle, at } of this.liftsAt(edge)) {
      this.board.lifts!.part(tackle);
      this.cuts.push({ at, ink: 'rope', step: this.steps });
      cut = true;
    }
    for (const at of this.board.vines?.snip(...edge) ?? []) {
      this.cuts.push({ at, ink: 'rope', step: this.steps });
      cut = true;
    }
    for (const at of this.board.yokes?.snip(...edge) ?? []) {
      this.cuts.push({ at, ink: 'rope', step: this.steps });
      cut = true;
    }
    return cut;
  }

  /** Where that would cut something, for the painter. */
  spotsOn(edge: Edge): Vec[] {
    return [...this.board.drawn.flatMap((d) => this.spotsOf(edge, d)), ...this.liftsAt(edge).map(({ at }) => at), ...(this.board.vines?.across(...edge) ?? []), ...(this.board.yokes?.across(...edge) ?? [])];
  }

  private isAnythingOn(edge: Edge): boolean {
    return this.board.drawn.some((d) => this.spotsOf(edge, d).length > 0) || this.liftsAt(edge).length > 0 || Boolean(this.board.vines?.isAcross(...edge)) || Boolean(this.board.yokes?.across(...edge).length);
  }

  /** The ropes of lifts that are between the blades. */
  private liftsAt(edge: Edge): ReturnType<Lifts['between']> {
    return this.board.lifts?.between(...edge) ?? [];
  }

  /** Both ends of the dashed line. */
  private bite({ body, rivet, tip }: Blades): Edge {
    const [a, b] = [rivet, tip].map((x) => body.getWorldPoint(new Vec2(x, 0)));
    return [[a.x, a.y], [b.x, b.y]];
  }

  /** Where a cut gets at this shape, on the board. */
  private spotsOf(edge: Edge, d: DrawnShape): Vec[] {
    if (d.gone || d.ink === 'portal') return [];
    const on = (body: Body, points: Vec[]) => this.crossings(edge, body, points).map((s): Vec => {
      const { x, y } = body.getWorldPoint(new Vec2(...along(points, s)));
      return [x, y];
    });
    const burnt = this.board.fires?.fuseOf(d);
    if (burnt) return burnt.bits.flatMap((x) => on(x.body, x.points));
    if (d.rope) return ropesOf(d).flatMap((r) => (r.links.length > 1 || r.ties.some(Boolean) ? r.links.flatMap((l, i) => on(l.body, spanOf(r, i))) : []));
    return pathLength(d.points) >= LEAST ? on(d.body, d.points) : [];
  }

  /** Cut this one shape where the line crosses it. A thin line that breaks goes in two this way (pens.ts). */
  snap(edge: Edge, d: DrawnShape): boolean {
    if (d.gone || d.ink === 'portal') return false;
    // What fire has been at is in bits already, and one of those goes.
    if (this.board.fires?.fuseOf(d)) {
      return this.board.fires.snip(d, (body, points) => {
        const [at] = this.crossings(edge, body, points);
        if (at === undefined) return false;
        this.scatter(body, along(points, at), d.ink);
        return true;
      });
    }
    return d.rope ? this.cutRope(edge, d) : this.cutLine(edge, d);
  }

  /** How far along a line (m) a cut crosses it, in order. `points` are in the frame of `body`. */
  private crossings(edge: Edge, body: Body, points: Vec[]): number[] {
    const [a, b] = edge.map((p): Vec => {
      const l = body.getLocalPoint(new Vec2(...p));
      return [l.x, l.y];
    });
    const found: number[] = [];
    let walked = 0;
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      const long = dist(p, q);
      const t = meet(p, q, a, b);
      if (t !== null && !(found.length && walked + t * long - found[found.length - 1] < 1e-6)) found.push(walked + t * long);
      walked += long;
    }
    return found;
  }

  // -------------------------------------------------------------- cutting

  private cutLine(edge: Edge, d: DrawnShape): boolean {
    const { board } = this;
    const { body, points, ink } = d;
    // The round ends of a thick line are bigger, and those of a thin one smaller.
    const half = halfOf(d);
    const trim = (ink === 'copper' ? WIRE_TRIM : TRIM) + (half - HALF);
    const total = pathLength(points);
    const at = total < LEAST ? [] : this.crossings(edge, body, points);
    if (at.length === 0) return false;
    for (const s of at) this.scatter(body, along(points, s), ink);

    const stops = [-trim, ...at, total + trim];
    let bits = stops.slice(1).map((to, i) => stretch(points, stops[i] + trim, to - trim));
    // The two ends of a ring are one bit, unless that is where it was cut.
    const [first, last] = [bits[0], bits[bits.length - 1]];
    if (first.length && last.length && dist(points[0], points[points.length - 1]) < RING_GAP) {
      const seam = dist(points[0], points[points.length - 1]) < 1e-3 ? 1 : 0;
      bits = [[...last, ...first.slice(seam)], ...bits.slice(1, -1)];
    }
    bits = bits.filter((x) => pathLength(x) >= CRUMB);
    if (bits.length === 0) return this.shred(d);
    const longest = bits.reduce((x, y) => (pathLength(y) > pathLength(x) ? y : x));
    // The longest stays on the body it had. The others get one of their own in the very same place.
    const bodies = bits.map((x) => (x === longest ? body : this.twinOf(body)));

    const held = heldTo(board, body);
    const mat = materialOf(body.getFixtureList()!);
    const was = { spin: body.getAngularVelocity(), of: body.getWorldCenter().clone(), v: body.getLinearVelocity().clone() };
    for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
    for (let f = body.getFixtureList(); f; f = body.getFixtureList()) body.destroyFixture(f);
    bodies.forEach((x, i) => {
      shapeLine(x, bits[i], mat, half);
      const c = x.getWorldCenter();
      x.setLinearVelocity(new Vec2(was.v.x - was.spin * (c.y - was.of.y), was.v.y + was.spin * (c.x - was.of.x)));
      x.setAngularVelocity(was.spin);
      x.setAwake(true);
      if (x !== body) board.honey?.know(x, ink);
      if (x !== body) board.mushrooms?.parted(body, x);
      if (x !== body) board.paint?.parted(body, x);
      if (x !== body) board.gliders?.parted(body, x);
      if (x !== body) board.motors?.parted(body, x);
      board.pond?.reshape(x, bits[i], half, ink);
      board.belts?.addDrawn(x, bits[i]);
    });

    // What was fixed right where it was cut, or to a bit that is lost, goes to the nearest half, if that is near enough.
    const home = (p: Vec): Body | null => {
      const far = bits.map((x) => dist(p, nearestOnPath(p, x)));
      const near = Math.min(...far);
      return near <= CRUMB + trim ? bodies[far.indexOf(near)] : null;
    };
    board.honey?.split(body, home);
    bodies.forEach((x, i) => bodies.slice(0, i).forEach((y) => board.honey?.parted(x, y)));
    for (const { joint, at: spot } of held) {
      const to = home(spot);
      if (!to) undoJoint(board, joint, body);
      else if (to !== body) moveJoint(board, joint, body, to);
    }

    d.points = longest;
    bodies.forEach((x, i) => {
      if (x !== body) board.drawn.push({ body: x, points: bits[i], ink, prev: { ...d.prev }, half: true, goes: d.goes, ...(d.pen && { pen: d.pen }) });
    });
    this.repin(d);
    for (const x of bodies) if (!board.pins.some((p) => p.joint.getBodyB() === x)) x.setAngularDamping(DRAWN_DAMPING);
    return true;
  }

  /** Cut so small that nothing worth keeping is left. */
  private shred(d: DrawnShape): boolean {
    const { board } = this;
    const { body } = d;
    for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
    board.honey?.free(body);
    for (const { joint } of heldTo(board, body)) undoJoint(board, joint, body);
    board.pond?.reshape(body, [], HALF);
    d.gone = true;
    body.setActive(false);
    body.setAwake(false);
    return true;
  }

  private cutRope(edge: Edge, d: DrawnShape): boolean {
    const { board } = this;
    let cut = false;
    const parts = ropesOf(d).flatMap((rope) => {
      const { links } = rope;
      const bends = new Set<number>();
      links.forEach((l, i) => {
        const span = spanOf(rope, i);
        const [s] = this.crossings(edge, l.body, span);
        if (s === undefined) return;
        const bend = s < dist(...span) / 2 ? i : i + 1;
        // Rather between two links than at a knot. A rope of a single link comes off what it is tied to.
        const at = links.length > 1 ? Math.min(links.length - 1, Math.max(1, bend)) : rope.ties[bend] ? bend : 1 - bend;
        if (links.length === 1 && !rope.ties[at]) return;
        if (!bends.has(at)) this.scatter(l.body, along(span, s), d.ink);
        bends.add(at);
      });
      // From the far end, so that the numbers of the others stay right.
      const out: Rope[] = [];
      let rest = rope;
      let opened = 0;
      for (const at of [...bends].sort((x, y) => y - x)) {
        const [head, tail] = board.ropes!.part(rest, at + opened);
        // A rubber band is one line now, that begins where it was cut.
        if (rest.band?.ring || rest.clay?.ring) opened = links.length - at;
        if (tail) out.push(tail);
        rest = head;
      }
      cut ||= bends.size > 0;
      return [rest, ...out];
    });
    if (!cut) return false;
    const longest = parts.reduce((x, y) => (y.links.length > x.links.length ? y : x));
    Object.assign(d, ropeShape(longest), { ropes: undefined });
    for (const rope of parts) if (rope !== longest) board.drawn.push({ ink: d.ink, half: true, ...ropeShape(rope) });
    this.repin(d);
    return true;
  }

  /** A pin belongs to the half that it is in. */
  private repin(d: DrawnShape): void {
    const { pins, drawn } = this.board;
    for (const pin of pins) if (pin.shape === d) pin.shape = drawn.find((x) => bodiesOf(x).includes(pin.joint.getBodyB())) ?? d;
  }

  /** Another body with the very same frame, for part of a line to go on with. */
  private twinOf(from: Body): Body {
    return this.board.world.createBody({
      type: 'dynamic',
      position: from.getPosition().clone(),
      angle: from.getAngle(),
      linearDamping: from.getLinearDamping(),
      angularDamping: from.getAngularDamping(),
      gravityScale: ownScale(from),
    });
  }

  private scatter(body: Body, local: Vec, ink: InkChoice): void {
    const { x, y } = body.getWorldPoint(new Vec2(...local));
    this.cuts.push({ at: [x, y], ink, step: this.steps });
    if (this.cuts.length > 12) this.cuts.shift();
  }
}

/** What a screen reader is told about them. */
export function describeSnips({ blades }: Snips): string {
  const seconds = (steps: number) => `${Number((steps / 60).toFixed(1))} ${steps === 60 ? 'second' : 'seconds'}`;
  const beat = ({ every, first }: Blades) => `snaps shut every ${seconds(every)}${first === every ? '' : `, for the first time after ${seconds(first)},`}`;
  if (blades.length === 1) return `A pair of scissors ${beat(blades[0])} and cuts any drawn line that is between its blades.`;
  return `${blades.length} pairs of scissors cut any drawn line that is between their blades. ${blades.map((b) => `One ${beat(b)}`.replace(/,$/, '')).join('. ')}.`;
}

// ------------------------------------------------------------------ helpers

const inSteps = (s: number) => Math.max(1, Math.round(s * 60));
/** Quick ones have less time to tell. */
const quiverOf = ({ every }: Blades) => Math.min(QUIVER, Math.round(every * 0.35));
const smooth = (t: number) => t * t * (3 - 2 * t);

const ropesOf = (d: DrawnShape): Rope[] => d.ropes ?? (d.rope ? [d.rope] : []);

function ropeShape(rope: Rope): Pick<DrawnShape, 'body' | 'points' | 'prev' | 'links' | 'rope'> {
  const middle = rope.links[rope.links.length >> 1];
  return { body: middle.body, points: [middle.a, middle.b], prev: { ...middle.prev }, links: rope.links.map((l) => l.body), rope };
}

const materialOf = (f: Fixture) => ({ friction: f.getFriction(), restitution: f.getRestitution() });

/** Where on p-q it crosses a-b, as a share of p-q. */
function meet(p: Vec, q: Vec, a: Vec, b: Vec): number | null {
  const side = ([x, y]: Vec) => (x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0]);
  const [dp, dq] = [side(p), side(q)];
  if (dp > 0 === dq > 0) return null;
  const t = dp / (dp - dq);
  const [x, y] = lerp(p, q, t);
  const u = (x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]);
  return u < 0 || u > (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 ? null : t;
}

function along(points: Vec[], at: number): Vec {
  for (let i = 1; i < points.length; i++) {
    const d = dist(points[i - 1], points[i]);
    if (at <= d) return lerp(points[i - 1], points[i], d ? at / d : 0);
    at -= d;
  }
  return points[points.length - 1];
}

/** The part of a line between two distances along it. Empty if there is nothing between them. */
function stretch(points: Vec[], from: number, to: number): Vec[] {
  if (to - from < 1e-3) return [];
  const out: Vec[] = [along(points, from)];
  let walked = 0;
  for (let i = 1; i < points.length - 1; i++) {
    walked += dist(points[i - 1], points[i]);
    if (walked > from + 1e-3 && walked < to - 1e-3) out.push(points[i]);
  }
  out.push(along(points, to));
  return out;
}
