import { PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, RayCastInput, RayCastOutput, World } from 'planck';
import { giveMore, harden, isSoft, soften } from './softContact';
import type { PieceDef, Vec } from './types';

/**
 * Jelly: blocks that give. The engine calls `after` following every physics step; levels without any never create a Jellies.
 *
 * The rules, so that a player can plan around them:
 *  - Whatever presses on it sinks in, by its weight and by how narrow it is, and comes back out when the weight is gone. `jelly` is how soft
 *    it is: what makes a dent in the firmest goes several times as deep in the softest. A hen sinks 4 cm into the one, and 16 into the other.
 *  - On every side it gives at most GIVE of its shorter side. After that it is as solid as anything. So the firmest gets
 *    through a gap of eight tenths of its width by its own weight, and of seven tenths with ink on top. The softest gets through one of six tenths,
 *    and ink only makes it quicker. One of less than four tenths stops them all, whatever is on top.
 *  - It takes all of a knock, and passes none of it on: an egg survives any fall onto it, and it any fall onto an egg. It breaks
 *    no crate, pane or plank, and nor does what falls on it. Its weight counts as ever, for a button or a pair of scales.
 *  - It gives back some of a fall. Firm jelly throws things up again, to between a fifth and half as high as they came from, the thicker it is
 *    the higher, and soft jelly swallows it.
 *  - It is slippery, and slides down slopes of about 13 degrees and more. In a narrow place it squeezes rather than shoots.
 *  - It is one loose block like any other: it can be carried, blown about, weighed, honeyed, tied to a rope and thrown. It goes into a burrow
 *    or a cannon if it fits as it is.
 *  - A flame melts it, as it does ice, after MELTS seconds in the warmth (melt.ts). Light goes through it.
 *
 * The physics: it is one stiff body, and what is soft is how it touches. A contact with it is a spring that can only push, worked out by the
 * engine along with everything else, so that it is steady however heavy, light or wedged things are. The wobble is
 * worked out here from how it moves and is only for show.
 */

/** How far it gives on each side, as a share of its shorter side. */
export const GIVE = 0.3;
/** How hard it pushes back for each metre of depth and each of width (N/m²): the firmest, and the softest as a share of that. */
const FIRM = 640;
const SOFTEST = 1 / 8;
/** Share of critical damping, the firmest and the softest. Low, and what falls on it comes back up. */
const LIVELY = 0.02;
const LAZY = 0.45;
/** Slippery. What two things make of it is the root of both. */
const GRIP = 0.1;
/** On top of that it drags on what moves along it, the more so the deeper that is in: for each m/s and each metre of width (N). It doesn't shoot through a gap, it squeezes. */
const DRAG = 90;
/** Its corners are cut by this share of its shorter side. That helps it into a gap, and leaves room to paint them round. */
const BEVEL = 0.2;
/** How long one lasts in the warmth (s), however big. */
export const MELTS = 7;

/** Landing on it faster than this (m/s) can be heard, but no more often than this (s). */
const PLOP_MIN = 1.5;
const PLOP_GAP = 0.25;

/** The wobble: turns a second for the softest, how fast it dies down, and how far it goes at most (as a share of its size). */
const WOBBLES = 2.6;
const FADES = 0.13;
const MOST_WOBBLE = 0.16;
/** Below this it is taken to be still. */
const STILL = 0.004;

/** Points along its outline. */
const POINTS = 36;

export interface Jelly {
  def: PieceDef;
  body: Body;
  /** How far each point of its outline is pushed in (m), or, below 0, bulges out. Zero all round when nothing touches it. */
  readonly dents: Float64Array;
  /** How far it leans over sideways and up at one side, and how much it is drawn out, each as a share of its size, and how fast that changes. */
  readonly sway: Vec3;
  readonly swing: Vec3;
  /** Its speed and spin a step ago, to tell what shook it. */
  was: Vec;
  /** `Jellies.time` when it last made itself heard. */
  heard: number;
}

type Vec3 = [number, number, number];

export const isJelly = (def: PieceDef): boolean => def.jelly !== undefined && def.shape.kind === 'box';

/** How hard it pushes back, for how soft it is. */
export const firmness = (jelly: number): number => FIRM * SOFTEST ** ((Math.min(10, Math.max(1, jelly)) - 1) / 9);

/** A box with its corners cut off. */
export function jellyCorners(w: number, h: number): Vec[] {
  const [x, y, c] = [w / 2, h / 2, BEVEL * Math.min(w, h)];
  return [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]];
}

export function shapeJelly(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  body.createFixture({ shape: new PolygonShape(jellyCorners(w, h).map(([x, y]) => new Vec2(x, y))), ...mat, friction: def.friction ?? GRIP, restitution: 0 });
}

/** The shorter side of what a jelly is made of right now: mushrooms and flames change its size. */
function shortSide(body: Body): number {
  let [x, y] = [0, 0];
  for (const v of (body.getFixtureList()!.getShape() as PolygonShape).m_vertices) [x, y] = [Math.max(x, Math.abs(v.x)), Math.max(y, Math.abs(v.y))];
  return 2 * Math.min(x, y);
}

// ------------------------------------------------------------------ jellies

export class Jellies {
  readonly jellies: Jelly[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often something has landed on one, or one on something, and how hard the last time (0..1), for the sound. */
  plops = 0;
  plop = 0;

  private readonly byBody = new Map<Body, Jelly>();

  constructor(world: World, pieces: Array<{ def: PieceDef; body: Body }>) {
    for (const { def, body } of pieces) {
      if (!isJelly(def)) continue;
      const jelly: Jelly = { def, body, dents: new Float64Array(POINTS), sway: [0, 0, 0], swing: [0, 0, 0], was: [0, 0], heard: -Infinity };
      this.jellies.push(jelly);
      this.byBody.set(body, jelly);
    }
    world.on('begin-contact', (contact) => this.meet(contact));
    world.on('end-contact', harden);
  }

  /** The jelly that this body is, if it is one. */
  of(body: Body): Jelly | undefined {
    return this.byBody.get(body);
  }

  /** There is a second one of this (clones.ts). It wobbles along. */
  doubled(from: Body, def: PieceDef, body: Body): void {
    const was = this.byBody.get(from);
    if (!was) return;
    const jelly: Jelly = { ...was, def, body, dents: was.dents.slice(), sway: [...was.sway], swing: [...was.swing] };
    this.jellies.push(jelly);
    this.byBody.set(body, jelly);
  }

  /** True while one still wobbles. */
  get busy(): boolean {
    return this.jellies.some((j) => j.body.isActive() && isSwaying(j));
  }

  private meet(contact: Contact): void {
    const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
    if (fa.isSensor() || fb.isSensor()) return;
    const both = [fa, fb].flatMap((f) => this.byBody.get(f.getBody()) ?? []);
    if (!both.length) return;
    // Two jellies are two springs, one behind the other.
    const k = 1 / both.reduce((sum, j) => sum + 1 / firmness(j.def.jelly!), 0);
    const damping = Math.max(...both.map((j) => LIVELY + ((LAZY - LIVELY) * (j.def.jelly! - 1)) / 9));
    soften(contact, { firm: k, damping, most: both.reduce((sum, j) => sum + GIVE * shortSide(j.body), 0), drag: DRAG });
    const m = contact.getWorldManifold(null);
    if (!m) return;
    const [va, vb] = [fa, fb].map((f) => f.getBody().getLinearVelocityFromWorldPoint(m.points[0]));
    const speed = (va.x - vb.x) * m.normal.x + (va.y - vb.y) * m.normal.y;
    if (speed < PLOP_MIN || both.every((j) => this.time - j.heard < PLOP_GAP)) return;
    for (const j of both) j.heard = this.time;
    this.plops++;
    this.plop = Math.min(1, speed / 9);
  }

  /** After a physics step: see what pushes into each, and let it wobble. */
  after(dt: number): void {
    this.time += dt;
    for (const j of this.jellies) {
      if (!j.body.isActive() || (!j.body.isAwake() && !isSwaying(j))) continue;
      if (j.body.isAwake()) this.press(j);
      wobble(j, dt);
    }
  }

  /** In free play, a changed board goes on where the old one was. */
  adopt(from: unknown, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    const old = from as Jellies;
    this.time = old.time;
    [this.plops, this.plop] = [old.plops, old.plop];
    for (const was of old.jellies) {
      const j = this.byBody.get(heir(was.body)!);
      if (!j) continue;
      j.dents.set(was.dents);
      for (let i = 0; i < 3; i++) [j.sway[i], j.swing[i]] = [was.sway[i], was.swing[i]];
      Object.assign(j, { was: was.was, heard: was.heard });
    }
  }

  /** Mushrooms or a flame have made one so many times as wide and as high as it was a moment ago. */
  resized(body: Body, [w, h]: Vec): void {
    const j = this.byBody.get(body);
    if (!j || j.def.shape.kind !== 'box') return;
    j.def = { ...j.def, shape: { kind: 'box', w: j.def.shape.w * w, h: j.def.shape.h * h } };
    // What touches it by now went by how big it was.
    for (let e = body.getContactList(); e; e = e.next ?? null) giveMore(e.contact, GIVE * (shortSide(body) + (this.byBody.has(e.other!) ? shortSide(e.other!) : 0)));
  }

  /** How far its outline is pushed in by what touches it: up to where that begins, and a bit less further along. */
  private press(j: Jelly): void {
    const { dents, body } = j;
    const rest = restOf(j.def);
    dents.fill(0);
    let touched = false;
    const { p, q: turn } = body.getTransform();
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      const { contact, other } = e;
      if (!other || !contact.isTouching() || !contact.isEnabled() || !isSoft(contact)) continue;
      const f = contact.getFixtureA().getBody() === other ? contact.getFixtureA() : contact.getFixtureB();
      const them = this.byBody.get(other);
      // Two jellies meet in the middle, or nearer to the softer one's.
      const share = them ? firmness(them.def.jelly!) / (firmness(them.def.jelly!) + firmness(j.def.jelly!)) : 1;
      const xf = other.getTransform();
      const { lowerBound: lo, upperBound: hi } = f.getAABB(contact.getFixtureA() === f ? contact.getChildIndexA() : contact.getChildIndexB());
      for (let i = 0; i < POINTS; i++) {
        const { from, to, long } = rest[i];
        p1.setNum(p.x + from[0] * turn.c - from[1] * turn.s, p.y + from[0] * turn.s + from[1] * turn.c);
        p2.setNum(p.x + to[0] * turn.c - to[1] * turn.s, p.y + to[0] * turn.s + to[1] * turn.c);
        if (Math.min(p1.x, p2.x) > hi.x || Math.max(p1.x, p2.x) < lo.x || Math.min(p1.y, p2.y) > hi.y || Math.max(p1.y, p2.y) < lo.y) continue;
        if (!f.getShape().rayCast(hit, ray, xf, 0)) continue;
        touched = true;
        dents[i] = Math.max(dents[i], (1 - hit.fraction) * long * share);
      }
    }
    if (!touched) return;
    // Next to where something pushes in, it is dragged along.
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < POINTS; i++) dents[i] = Math.max(dents[i], dents[(i + POINTS - 1) % POINTS] * 0.62 - 0.012);
      for (let i = POINTS - 1; i >= 0; i--) dents[i] = Math.max(dents[i], dents[(i + 1) % POINTS] * 0.62 - 0.012);
    }
    // What is pushed in here comes out there.
    const free = dents.reduce((n, d) => n + (d <= 0 ? 1 : 0), 0);
    const bulge = Math.min(BULGE * Math.min(rest.w, rest.h), (0.7 * dents.reduce((sum, d) => sum + d, 0)) / Math.max(1, free));
    for (let i = 0; i < POINTS; i++) if (dents[i] <= 0) dents[i] = -bulge;
  }
}

const [p1, p2] = [new Vec2(), new Vec2()];
const ray: RayCastInput = { p1, p2, maxFraction: 1 };
const hit: RayCastOutput = { normal: new Vec2(), fraction: 0 };

/** What a screen reader is told about them. */
export function describeJelly({ jellies }: Jellies): string {
  return jellies.length === 1 ? 'There is a block of jelly on the board. It gives under weight, squeezes through gaps, and is a soft place to land.' : `There are ${jellies.length} blocks of jelly on the board. They give under weight, squeeze through gaps, and are soft places to land.`;
}

// ------------------------------------------------------------------ outline

/** How far it bulges, as a share of its shorter side. By as much it is painted smaller than it is while nothing touches it. */
const BULGE = 0.04;

/** A point on its outline at rest, and the one inside of it that it can be pushed towards. */
interface Feeler {
  from: Vec;
  to: Vec;
  long: number;
}
type Rest = Feeler[] & { w: number; h: number };
const rests = new WeakMap<object, Rest>();

/** Its outline when nothing touches it. */
function restOf(def: PieceDef): Rest {
  const known = rests.get(def.shape);
  if (known) return known;
  const { w, h } = def.shape as { w: number; h: number };
  const short = Math.min(w, h);
  const inset = BULGE * short;
  const [x, y, r] = [w / 2 - inset, h / 2 - inset, 0.29 * short];
  // Round the corners, and as far along the sides as is left of the way round.
  const [flat, up] = [2 * (x - r), 2 * (y - r)];
  const arc = (Math.PI / 2) * r;
  const round = 2 * (flat + up) + 4 * arc;
  const spot = (s: number): Vec => {
    const legs: Array<[number, (d: number) => Vec]> = [
      [flat, (d) => [-x + r + d, -y]],
      [arc, (d) => [x - r + r * Math.sin(d / r), -y + r - r * Math.cos(d / r)]],
      [up, (d) => [x, -y + r + d]],
      [arc, (d) => [x - r + r * Math.cos(d / r), y - r + r * Math.sin(d / r)]],
      [flat, (d) => [x - r - d, y]],
      [arc, (d) => [-x + r - r * Math.sin(d / r), y - r + r * Math.cos(d / r)]],
      [up, (d) => [-x, y - r - d]],
      [arc, (d) => [-x + r - r * Math.cos(d / r), -y + r - r * Math.sin(d / r)]],
    ];
    for (const [long, where] of legs) {
      if (s <= long) return where(s);
      s -= long;
    }
    return [-x + r, -y];
  };
  const deep = 1.15 * GIVE * short;
  const list = Array.from({ length: POINTS }, (_, i): Feeler => {
    const to = spot(((i + 0.5) / POINTS) * round);
    const from: Vec = [clamp(to[0], w / 2 - inset - deep), clamp(to[1], h / 2 - inset - deep)];
    return { from, to, long: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const rest = Object.assign(list, { w, h });
  rests.set(def.shape, rest);
  return rest;
}

const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** Its outline as it is now, in its own frame. Without `wobbly` only what pushes into it counts. */
export function jellyOutline(def: PieceDef, jelly?: Jelly, wobbly = true): Vec[] {
  const rest = restOf(def);
  if (!jelly) return rest.map(({ to }) => to);
  const { dents, sway } = jelly;
  // It is held where something pushes in, and wobbles about that.
  let [held, cx, cy] = [0, 0, 0];
  for (let i = 0; i < POINTS; i++) {
    if (dents[i] <= 0) continue;
    held += dents[i];
    cx += dents[i] * rest[i].to[0];
    cy += dents[i] * rest[i].to[1];
  }
  if (held) [cx, cy] = [cx / held, cy / held];
  const deepest = Math.max(1e-6, ...dents);
  return rest.map(({ from, to, long }, i): Vec => {
    const k = 1 - Math.min(0.92, dents[i] / long);
    const [x, y] = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
    if (!wobbly) return [x, y];
    const loose = dents[i] <= 0 ? 1 : Math.max(0, 1 - dents[i] / Math.min(deepest, 0.03));
    const [ux, uy] = [(x - cx) / rest.w, (y - cy) / rest.h];
    return [x + loose * rest.w * (sway[0] * uy * (rest.h / rest.w) - sway[2] * ux * 0.6), y + loose * rest.h * (sway[1] * ux * (rest.w / rest.h) + sway[2] * uy)];
  });
}

const isSwaying = ({ sway, swing }: Jelly): boolean => sway.some((s, i) => Math.abs(s) > STILL || Math.abs(swing[i]) > STILL * 12);

/** Whatever shakes it sets it wobbling, about how it lies now. */
function wobble(j: Jelly, dt: number): void {
  const { x, y } = j.body.getLinearVelocity();
  const [c, s] = [Math.cos(j.body.getAngle()), Math.sin(j.body.getAngle())];
  const [dx, dy] = [x - j.was[0], y - j.was[1]];
  j.was = [x, y];
  const [ax, ay] = [dx * c + dy * s, dy * c - dx * s];
  const { w, h } = restOf(j.def);
  const soft = 0.4 + 0.06 * j.def.jelly!;
  const rate = 2 * Math.PI * WOBBLES * (1.5 - 0.05 * j.def.jelly!);
  const kicks = [-ax / h, (-ay / w) * 0.35, -ay / h];
  for (let i = 0; i < 3; i++) {
    j.swing[i] += kicks[i] * soft - (rate * rate * j.sway[i] + 2 * FADES * rate * j.swing[i]) * dt;
    j.sway[i] = clamp(j.sway[i] + j.swing[i] * dt, MOST_WOBBLE);
    if (Math.abs(j.sway[i]) >= MOST_WOBBLE) j.swing[i] = 0;
  }
  if (!isSwaying(j)) for (let i = 0; i < 3; i++) j.sway[i] = j.swing[i] = 0;
}
