import { AABB, CircleShape, Distance, PolygonShape, Rot, Transform, Vec2 } from 'planck';
import type { Body, Fixture, Shape } from 'planck';
import { cartPlan } from './carts';
import type { DrawnShape, Game, PieceInstance } from './engine';
import { isMudGrip } from './mud';
import { giveAt } from './softContact';
import { DOT_R, HALF, bodiesOf } from './stroke';
import type { PieceDef, Vec, ZoneDef } from './types';

/**
 * Mushrooms: a patch that makes whatever touches it half as big, or twice as big. The engine calls `after` following every physics
 * step; levels without a patch never create a Mushrooms.
 *
 * The rules, so that a player can plan around them:
 *  - There are three sizes: half, as it was, and double. One patch takes a thing one size down or up, whichever part of it touches.
 *  - It works once. Only when a thing has got well clear of a patch does the same one work on it again.
 *  - It works on everything loose: birds, bales, baskets with their inside, houses, and what the player has drawn. Not on what is
 *    nailed down, turns on a pivot, hangs on a rope or a pulley, is pinned or stuck with honey, nor on rope and animals that walk
 *    or fly. What comes loose while it is still in the mushrooms changes then.
 *  - A piece weighs a quarter afterwards, or four times as much. A drawn line stays as thick as it was, so it weighs half or double, as if
 *    it had been drawn that long. A dot gets smaller and bigger all round, as pieces do.
 *  - It keeps its place and its speed, and changes round its middle in about a quarter of a second. Long things take a little longer.
 *  - Nothing is pushed through anything. What has no room to grow gets as big as it can, and the rest comes as soon as there is room.
 *    A basket closes in on what is in it no further than that either.
 *  - It is no knock: it breaks no eggs and no crates.
 */

/** Steps it takes for a whole size, if nothing is too long or in the way for that. */
const STEPS = 14;
/** The furthest that any part moves in one step (m), and the same with something loose up against it, which has to be pushed aside. */
const STRIDE = 0.05;
const NUDGE = 0.02;
/** Deeper into anything than this (m), and it waits for that to be sorted out first. */
const PRESSED = 0.02;
/** Things that are wedged only come to rest with less than this between them, so what doesn't get out of it by itself gives back a little. */
const EASED = 0.014;
/** From here on (m) it is stuck to what is nailed down, see `ease`. */
const JAMMED = 0.0165;
/** It tries again a few times, and then only once it has moved: this far (m), and further every time, or a heap would never come to rest. */
const TRIES = 3;
const MOVED = 0.05;
/** Out of room it tries again after this many steps, and as many without any growing count as having come to an end. */
const RETRY = 8;
const STUCK = 24;
/** The engine leaves this much air (m) around anything with corners. Less, and it keeps on shoving what is wedged. */
const AIR = 0.0085;
/** No further than this to make room in one step (m). */
const DODGE = 0.12;
/** This far from the mushrooms (m), and it has left them. */
const CLEAR = 0.3;
/** Nothing gets any smaller or bigger than this from its middle to its far end (m), whatever a level starts out with. */
const SMALLEST = 0.05;
const BIGGEST = 7;
/** How long the puff hangs in the air (s), and a patch wobbles. */
export const SPORE_TIME = 0.7;

/** Half, as it was, or double. */
export type Size = -1 | 0 | 1;

export interface Patch {
  def: PieceDef;
  body: Body;
  grows: boolean;
  /** What is in it, and how much further than CLEAR that has to get away because it has shrunk. */
  readonly inside: Map<Body, number>;
  /** `Mushrooms.time` when it last changed something. */
  usedAt: number;
}

export interface Spores {
  at: Vec;
  /** From the middle of the thing to its far end, as it was. */
  reach: number;
  grows: boolean;
  time: number;
}

/** Something on its way to another size. */
interface Change {
  body: Body;
  /** How many sizes up are still to go. Less than nothing on the way down. */
  todo: number;
  wait: number;
  /** For how many steps nothing has come of it. */
  stuck: number;
  /** Wedged between loose things, and where that was. */
  wedged?: { at: Vec };
  /** How often it has had another go since. */
  tries: number;
}

/** What a body belongs to. */
type Thing = { piece: PieceInstance; shape?: undefined } | { piece?: undefined; shape: DrawnShape };

type Part = [Fixture, Shape];

/** Planck's shapes, as far as they have to be made anew. It has no way of its own to change one. */
type Insides = Shape & { _clone(): Shape; m_vertices: Vec2[]; m_centroid: Vec2; m_p: Vec2; m_radius: number };

export const isPatch = (def: PieceDef): boolean => Boolean(def.mushroom) && def.shape.kind === 'box';

export class Mushrooms {
  readonly patches: Patch[] = [];
  readonly spores: Spores[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often something has been made smaller and bigger, for the sounds. */
  readonly count = { shrunk: 0, swelled: 0 };

  private readonly sizes = new Map<Body, Size>();
  private readonly changes = new Map<Body, Change>();

  constructor(private readonly game: Game) {
    for (const { def, body } of game.pieces) {
      if (isPatch(def)) this.patches.push({ def, body, grows: def.mushroom === 'grow', inside: new Map(), usedAt: -Infinity });
    }
  }

  // --------------------------------------------------------------- asking

  /** Which of the three sizes something has, or will have once it is done. */
  sizeOf(body: Body): Size {
    return this.sizes.get(body) ?? 0;
  }

  /** True while something is getting bigger or smaller. */
  get busy(): boolean {
    return [...this.changes.values()].some((c) => c.stuck < STUCK && c.body.isActive());
  }

  /** True while there are spores in the air. */
  get puffing(): boolean {
    return this.spores.some((s) => this.time - s.time < SPORE_TIME);
  }

  // ----------------------------------------------------------- simulation

  /** After a physics step. */
  after(dt: number): void {
    this.time += dt;
    for (const p of this.patches) this.meet(p);
    for (const c of this.changes.values()) if (this.goOn(c)) this.changes.delete(c.body);
  }

  private meet(p: Patch): void {
    for (const [body, more] of p.inside) if (!body.isActive() || (!this.changes.has(body) && this.isClear(p, body, CLEAR + more))) p.inside.delete(body);
    for (let e = p.body.getContactList(); e; e = e.next ?? null) {
      const body = e.other;
      if (!body || !e.contact.isTouching() || p.inside.has(body) || !isLoose(body) || !this.thing(body)) continue;
      const was = this.sizeOf(body);
      const reach = reachOf(body);
      const size = Math.max(-1, Math.min(1, was + (p.grows ? 1 : -1))) as Size;
      p.inside.set(body, size < was ? reach / 2 : 0);
      if (size === was || (p.grows ? reach * 2 > BIGGEST : reach / 2 < SMALLEST)) continue;
      this.sizes.set(body, size);
      const c = this.changes.get(body);
      this.changes.set(body, { body, todo: (c?.todo ?? 0) + size - was, wait: 0, stuck: 0, tries: 0 });
      body.setAwake(true);
      p.usedAt = this.time;
      this.count[p.grows ? 'swelled' : 'shrunk']++;
      const { x, y } = body.getWorldCenter();
      this.spores.push({ at: [x, y], reach, grows: p.grows, time: this.time });
      if (this.spores.length > 8) this.spores.shift();
    }
  }

  private isClear({ body, def }: Patch, other: Body, far: number): boolean {
    if (def.shape.kind !== 'box') return true;
    const a = body.getFixtureList()!.getAABB(0);
    for (let f = other.getFixtureList(); f; f = f.getNext()) {
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      if (Math.hypot(Math.max(0, lo.x - a.upperBound.x, a.lowerBound.x - hi.x), Math.max(0, lo.y - a.upperBound.y, a.lowerBound.y - hi.y)) < far) return false;
    }
    return true;
  }

  /** What the body is, if mushrooms do anything to that. */
  private thing(body: Body): Thing | null {
    const piece = this.game.pieces.find((p) => p.body === body);
    if (piece) return !piece.def.lift && !piece.def.soars && ['ball', 'box', 'poly', 'cup', 'plank', 'cart'].includes(piece.def.shape.kind) ? { piece } : null;
    const shape = this.game.drawn.find((d) => bodiesOf(d).includes(body));
    return shape && !shape.gone && !shape.rope ? { shape } : null;
  }

  /** A little further. True once there is nothing left to do. */
  private goOn(c: Change): boolean {
    const { body } = c;
    const thing = body.isActive() && this.thing(body);
    if (!thing) return true;
    if (c.wait > 0) c.wait--;
    c.stuck++;
    // What sleeps has come to rest with no room to spare. Whatever makes some wakes it.
    if (c.wait > 0 || !body.isAwake() || !isLoose(body)) return false;
    const crowd = squeeze(body);
    const way = Math.sign(c.todo);
    const reach = reachOf(body);
    const most = (step: number) => Math.min(1 / STEPS, Math.abs(Math.log2(1 + (way * step) / Math.max(reach, STRIDE * 2))));
    const { x, y } = body.getPosition();
    if (c.wedged) {
      const free = Math.hypot(x - c.wedged.at[0], y - c.wedged.at[1]) > MOVED * (1 + c.tries) ** 2 || (c.tries < TRIES && c.stuck > STUCK * 2);
      if (!free) return false;
      delete c.wedged;
      c.tries++;
      c.stuck = 0;
    }
    if (crowd.deep > (c.stuck > STUCK ? EASED : PRESSED)) {
      if (c.stuck <= STUCK) {
        ease(body);
        for (const b of crowd.around) ease(b);
        return false;
      }
      const back = most(EASED);
      const less = Math.abs(c.todo) + back < 1 && c.stuck < STUCK * 2 ? this.fit(body, thing, 2 ** (-way * back)) : null;
      if (less) {
        this.resize(body, thing, 2 ** (-way * back), less.parts, less.at);
        c.todo += way * back;
      } else c.wedged = { at: [x, y] };
      return false;
    }
    if (c.stuck > STUCK && crowd.around.size > 0) {
      c.wedged = { at: [x, y] };
      return false;
    }
    let go = Math.min(most(crowd.around.size ? NUDGE : STRIDE), Math.abs(c.todo));
    for (let tries = 0; tries < 3; tries++, go /= 2) {
      const k = 2 ** (way * go);
      const next = this.fit(body, thing, k);
      if (!next) continue;
      this.resize(body, thing, k, next.parts, next.at);
      c.todo -= way * go;
      c.stuck = 0;
      return Math.abs(c.todo) < 1e-9;
    }
    c.wait = RETRY;
    return false;
  }

  // ----------------------------------------------------------- finding room

  /** What it is made of when it is `k` times as big, and where it goes so that it is in nothing that can't give way. Null if there is no such place. */
  private fit(body: Body, thing: Thing, k: number): { parts: Part[]; at: Transform } | null {
    const parts = grown(body, thing, k);
    const c = body.getWorldCenter();
    const middle = Rot.mulVec2(new Rot(body.getAngle()), middleOf(parts));
    const at = new Transform();
    at.setNum(new Vec2(c.x - middle.x, c.y - middle.y), body.getAngle());
    // What has no hollows only gets away from everything as it shrinks.
    if (k < 1 && parts.length === 1) return { parts, at };
    // And what is soft is in whatever it touches already. It is pushed out by that, until it can give no more.
    if (this.game.jellies?.of(body)) return { parts, at };

    const near: Array<{ is: Shape; other: Fixture; gap: number }> = [];
    /** Which way it has to give, and by how much. */
    const needs: Array<{ x: number; y: number; by: number }> = [];
    let deep = false;
    for (const [was, is] of parts) {
      if (was.isSensor()) continue;
      const box = new AABB();
      is.computeAABB(box, at, 0);
      box.lowerBound.x -= DODGE;
      box.lowerBound.y -= DODGE;
      box.upperBound.x += DODGE;
      box.upperBound.y += DODGE;
      this.game.world.queryAABB(box, (other) => {
        const b = other.getBody();
        if (b === body || b.isDynamic() || !b.isActive() || other.isSensor() || !meets(was, other)) return true;
        const now = apart(was.getShape(), body.getTransform(), other.getShape(), b.getTransform());
        if (!now) return !(deep = true);
        near.push({ is, other, gap: now.gap });
        // How much closer the nearest spot on it comes by growing.
        const by = (k - 1) * ((now.from[0] - c.x) * now.away[0] + (now.from[1] - c.y) * now.away[1]) - now.gap + Math.min(now.gap, now.keep);
        if (by > 0) needs.push({ x: -now.away[0], y: -now.away[1], by });
        return true;
      });
      if (deep) return null;
    }
    const shift = giveWay(needs);
    if (!shift) return null;
    at.p.x += shift[0];
    at.p.y += shift[1];
    const free = near.every(({ is, other, gap }) => (apart(is, at, other.getShape(), other.getBody().getTransform())?.gap ?? -Infinity) > Math.min(0, gap) - 0.001);
    return free ? { parts, at } : null;
  }

  // --------------------------------------------------------------- changing

  private resize(body: Body, thing: Thing, k: number, parts: Part[], at: Transform): void {
    const v = body.getLinearVelocity().clone();
    const spin = body.getAngularVelocity();
    // New shapes rather than changed ones: in free play a copy of the board can have the old ones as well.
    for (const [f, shape] of parts) (f as unknown as { m_shape: Shape }).m_shape = shape;
    body.resetMassData();
    body.setTransform(at.p, body.getAngle());
    body.setLinearVelocity(v);
    // Something round rolls on as fast as it did.
    body.setAngularVelocity(parts.length === 1 && parts[0][1].getType() === 'circle' ? spin / k : spin);

    const { game } = this;
    game.burrows?.resized(body);
    game.mud?.resized(body);
    const { shape, piece } = thing;
    if (shape) {
      const longer = (p: Vec): Vec => [p[0] * k, p[1] * k];
      if (shape.body === body) shape.points = shape.points.map(longer);
      const points = game.fires?.stretched(shape, body, longer, k) ?? shape.points;
      game.pond?.reshape(body, points, points.length > 1 ? HALF : body.getFixtureList()!.getShape().getRadius(), shape.ink);
      return;
    }
    const def = (piece.def = scaled(piece.def, k));
    for (const z of [...game.zones.values()]) if (z.on === def.id) game.zones.set(z.id, zoneOf(def, z, k));
    game.pond?.resized(def, body);
    game.eggs?.resized(body, def);
    game.fires?.resized(body, def);
    game.followers?.resized(body, def);
    game.walkers?.resized(body, def);
    game.yard?.resized(body, def);
    game.rockets?.resized(body, def);
    game.carts?.resized(body, def);
    game.snow?.scaled(body, def);
    game.ice?.scaled(body, k);
    game.jellies?.resized(body, [k, k]);
    const crate = game.crates?.crates.find((x) => x.body === body);
    if (crate) Object.assign(crate, { def, scar: [crate.scar[0] * k, crate.scar[1] * k] });
  }

  /** Something has come off this: half a line, or half a plank. It is as far along as the rest. */
  parted(from: Body, to: Body): void {
    this.sizes.set(to, this.sizeOf(from));
    const c = this.changes.get(from);
    if (c) this.changes.set(to, { ...c, body: to });
    for (const { inside } of this.patches) if (inside.has(from)) inside.set(to, inside.get(from)!);
  }

  /** Free play goes on with another board, where `heir` stands in for a body of this one. */
  adopt(from: unknown, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    const old = from as Mushrooms;
    this.time = old.time;
    Object.assign(this.count, old.count);
    this.spores.push(...old.spores);
    for (const [body, size] of old.sizes) if (heir(body)) this.sizes.set(heir(body)!, size);
    for (const [body, c] of old.changes) if (heir(body)) this.changes.set(heir(body)!, { ...c, body: heir(body)! });
    for (const was of old.patches) {
      const p = this.patches.find((q) => q.body === heir(was.body));
      if (!p) continue;
      p.usedAt = was.usedAt;
      for (const [body, more] of was.inside) if (heir(body)) p.inside.set(heir(body)!, more);
    }
  }
}

/** What a screen reader is told about them. */
export function describeMushrooms({ patches }: Mushrooms): string {
  const [up, down] = [patches.some((p) => p.grows), patches.some((p) => !p.grows)];
  const what = up && down ? 'Mushrooms with an arrow down make what touches them half as big, and those with an arrow up twice as big' : `The mushrooms make whatever touches them ${up ? 'twice' : 'half'} as big`;
  return `${what}, drawn shapes included.`;
}

// ------------------------------------------------------------------ helpers

/** Not tied to anything, unless it is by a finger in free play. */
export function isLoose(body: Body): boolean {
  if (!body.isDynamic()) return false;
  for (let j = body.getJointList(); j; j = j.next ?? null) if (!isMudGrip(j.joint!) && j.joint!.getType() !== 'mouse-joint') return false;
  return true;
}

/** From the middle of its weight to its far end. */
function reachOf(body: Body): number {
  const c = body.getLocalCenter();
  let far = 0;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const s = f.getShape() as Insides;
    if (f.getType() === 'circle') far = Math.max(far, Math.hypot(s.m_p.x - c.x, s.m_p.y - c.y) + s.m_radius);
    else for (const v of s.m_vertices) far = Math.max(far, Math.hypot(v.x - c.x, v.y - c.y));
  }
  return far;
}

interface Crowd {
  /** How deep it is in whatever it touches (m), or what it touches in something else. */
  deep: number;
  /** The loose things among them. */
  around: Set<Body>;
}

function squeeze(body: Body): Crowd {
  const all: Crowd = { deep: 0, around: new Set() };
  const look = (b: Body) => {
    for (const { deep, other } of touches(b)) {
      all.deep = Math.max(all.deep, deep);
      if (b === body && other.isDynamic()) all.around.add(other);
    }
  };
  look(body);
  for (const b of all.around) look(b);
  return all;
}

/** Everything solid that a body touches, how deep they are in each other (m), and which way out of that is. */
function* touches(body: Body): Generator<{ other: Body; deep: number; out: Vec }> {
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    const { contact, other } = e;
    if (!contact.isTouching() || !contact.isEnabled() || contact.getFixtureA().isSensor() || contact.getFixtureB().isSensor()) continue;
    const m = contact.getWorldManifold(null);
    if (!m || !other) continue;
    const way = contact.getFixtureA().getBody() === body ? -1 : 1;
    yield { other, deep: -Math.min(...m.separations.slice(0, contact.getManifold().pointCount)) - giveAt(contact), out: [m.normal.x * way, m.normal.y * way] };
  }
}

/**
 * What is pressed right up against something that is nailed down gets stuck to it: planck takes it back to where it was at every step, so as not
 * to have it pass through. A hair's breadth of air, and it can be pushed along again.
 */
function ease(body: Body): void {
  for (const { other, deep, out } of touches(body)) {
    if (other.isDynamic() || deep < JAMMED) continue;
    const by = Math.min(deep - EASED / 2, JAMMED);
    const { x, y } = body.getPosition();
    body.setTransform(new Vec2(x + out[0] * by, y + out[1] * by), body.getAngle());
    return;
  }
}

/** Whether the engine would keep these two apart. */
function meets(a: Fixture, b: Fixture): boolean {
  const group = a.getFilterGroupIndex();
  if (group && group === b.getFilterGroupIndex()) return group > 0;
  return Boolean(a.getFilterMaskBits() & b.getFilterCategoryBits() && a.getFilterCategoryBits() & b.getFilterMaskBits());
}

/**
 * How far apart two outlines are, how far the engine likes them to be when they lie together, the nearest spot on the first, and the way from there to the other. Null if they are so deep in each other that
 * there is no telling.
 */
function apart(a: Shape, atA: Transform, b: Shape, atB: Transform): { gap: number; keep: number; from: Vec; away: Vec } | null {
  const input = new Distance.Input();
  const output = new Distance.Output();
  const cache = new Distance.Cache();
  cache.count = 0;
  input.proxyA.set(a, 0);
  input.proxyB.set(b, 0);
  input.transformA.set(atA);
  input.transformB.set(atB);
  // Measured between the hearts of the shapes, as elsewhere. Only what is round has more to it than that.
  input.useRadii = false;
  Distance(output, cache, input);
  const { distance, pointA, pointB } = output;
  if (distance < 1e-5) return null;
  const [ra, rb] = [a, b].map((s) => (s.getType() === 'circle' ? s.getRadius() : 0));
  const keep = (ra ? 0 : AIR) + (rb ? 0 : AIR);
  const away: Vec = [(pointB.x - pointA.x) / distance, (pointB.y - pointA.y) / distance];
  return { gap: distance - ra - rb, keep, from: [pointA.x + away[0] * ra, pointA.y + away[1] * ra], away };
}

/** The smallest step that does what all of these ask for, or null if they want it to go two ways at once. */
function giveWay(needs: Array<{ x: number; y: number; by: number }>): Vec | null {
  let [x, y] = [0, 0];
  for (let round = 0; round < 12; round++) {
    let most = 0;
    for (const n of needs) {
      const less = n.by - x * n.x - y * n.y;
      if (less <= 1e-6) continue;
      most = Math.max(most, less);
      x += n.x * less;
      y += n.y * less;
    }
    if (most < 1e-4) return [x, y];
    if (Math.hypot(x, y) > DODGE) return null;
  }
  return null;
}

/** Every part of a body at `k` times its size. A line stays as thick as it is. */
function grown(body: Body, { shape, piece }: Thing, k: number): Part[] {
  const fixtures: Fixture[] = [];
  for (let f = body.getFixtureList(); f; f = f.getNext()) fixtures.push(f);
  if (piece?.def.shape.kind === 'cart') {
    // Its boards are as thick as ever too, so it is simply built again. A body has its newest part first.
    const { parts, axles, r } = cartPlan(scaled(piece.def, k).shape as { w: number; h: number });
    const fresh = [...parts.map((pts) => new PolygonShape(pts.map(([x, y]) => new Vec2(x, y)))), ...axles.map(([x, y]) => new CircleShape(new Vec2(x, y), r))].reverse();
    return fixtures.map((f, i) => [f, fresh[i]]);
  }
  const line = shape && !(fixtures.length === 1 && fixtures[0].getType() === 'circle');
  return fixtures.map((f) => {
    const s = (f.getShape() as Insides)._clone() as Insides;
    if (s.getType() === 'circle') {
      s.m_p.mul(k);
      if (!line) s.m_radius *= k;
      return [f, s];
    }
    if (line) {
      // The first two corners are at one end of a stretch of line, and the other two at the other.
      const [a, b, c, d] = s.m_vertices;
      for (const [p, q] of [[a, b], [c, d]]) {
        const [x, y] = [((p.x + q.x) / 2) * (k - 1), ((p.y + q.y) / 2) * (k - 1)];
        for (const v of [p, q]) v.set(v.x + x, v.y + y);
      }
    } else for (const v of s.m_vertices) v.mul(k);
    s.m_centroid.mul(k);
    return [f, s];
  });
}

function middleOf(parts: Part[]): Vec2 {
  let mass = 0;
  let [x, y] = [0, 0];
  for (const [f, s] of parts) {
    if (!f.getDensity()) continue;
    const data = { mass: 0, center: new Vec2(), I: 0 };
    s.computeMass(data, f.getDensity());
    mass += data.mass;
    x += data.center.x * data.mass;
    y += data.center.y * data.mass;
  }
  return new Vec2(x / (mass || 1), y / (mass || 1));
}

function scaled(def: PieceDef, k: number): PieceDef {
  const s = def.shape;
  const by = <T extends object>(o: T, ...keys: Array<keyof T>): T => ({ ...o, ...Object.fromEntries(keys.filter((x) => o[x] !== undefined).map((x) => [x, (o[x] as number) * k])) });
  switch (s.kind) {
    case 'ball':
      return { ...def, shape: by(s, 'r') };
    case 'poly':
      return { ...def, shape: { ...s, points: s.points.map(([x, y]): Vec => [x * k, y * k]) } };
    case 'cup':
      return { ...def, shape: by(s, 'w', 'h', 't') };
    case 'plank':
      return { ...def, shape: by(s, 'w', 'h', 'lip') };
    case 'box':
    case 'cart':
      return { ...def, shape: by(s, 'w', 'h') };
    default:
      return def;
  }
}

/** An area that goes along with a piece grows along, too. The room in a house is what its walls leave. */
function zoneOf(def: PieceDef, z: ZoneDef, k: number): ZoneDef {
  if (def.shape.kind === 'cart' && z.id === `${def.id}.inside`) return { ...z, ...cartPlan(def.shape).room };
  return { ...z, x: z.x * k, y: z.y * k, w: z.w * k, h: z.h * k };
}

/** How much bigger or smaller than usual a drawn dot is. */
export const dotSize = ({ body, points }: DrawnShape): number => (points.length === 1 ? (body.getFixtureList()?.getShape().getRadius() ?? DOT_R) / DOT_R : 1);
