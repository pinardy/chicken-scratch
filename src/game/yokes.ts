import { AABB, Vec2 } from 'planck';
import type { Body, CircleShape, Fixture, PolygonShape } from 'planck';
import type { Game, PieceInstance } from './engine';
import { flameOf } from './fire';
import { isHen } from './followers';
import { dist, lerp, nearestOnPath, pathLength } from './geometry';
import { isGrain } from './grain';
import { paceIn } from './moon';
import type { Part } from './parts';
import type { Edge } from './snips';
import { Lean, Tether } from './tether';
import type { PieceDef, Vec } from './types';

/**
 * Yoked hens (pieces with `yoke`): two of them on one string. The engine makes this only on levels that have some.
 *
 * The rules, so that a player can plan around them:
 *  - The string gives until it runs out, and then it gives no more. From there on a pull at one end is a pull at the other, just as hard:
 *    who rolls off takes the other along, and who falls is held by the one who is stuck. It never pushes, and it weighs nothing.
 *  - It lies over whatever it comes across and is solid: posts, ledges, drawn lines, loose planks and crates. So two hens can hang over a
 *    post, on either side of it, and the heavier one goes down. It rubs a little there: two alike stay as they are, and a dot on one is
 *    just enough to shift them.
 *  - It presses on what it lies on with the weight of both. A line that isn't held up goes along.
 *  - Birds and other loose balls and animals don't get caught in it, and nor do ropes, corn and other strings. A line that is drawn right
 *    across it goes behind it, until they are clear of each other.
 *  - It is tied round the middle of each of them, so that they can roll as they like.
 *  - Scissors, the knife and fire part it, and then they are two hens like any others.
 *  - What is tied to something doesn't fit down a burrow, into a bubble or through a swap. That goes for the two of them as well.
 *  - At the start it is laid over the top of what stands right between them, if it is long enough for that, or with `over` of all that is
 *    nailed down above them. It is never too short for them.
 *
 * The way of the string is a list of corners, kept up to date after every step: when one that is solid gets to the other side of a stretch it is a
 * new corner, and when the string is straight at one again it is none any more. The pulling is done by a joint (tether.ts).
 */

/** How far from what it lies on the middle of the string runs (m). */
const SKIN = 0.03;
/** It may cut this deep into a corner (m). Any deeper, and it is taken to be in front of the thing. */
const DEEP = 0.045;
/** A hen who is this much further on after one step (m) didn't get there on her own two feet. The string is laid anew then. */
const LEAP = 0.7;
/** Anything further from the string than this (m) can't get to it within a step. */
const ROOM = 0.5;
/** No more corners than this. A string that is wound up further goes in front of the rest. */
const MOST_BENDS = 24;
/** Two corners closer than this (m) are one. */
const SAME = 1e-3;
/** With this much to spare (m) it hangs loose, and when it runs out with this much of a pull (N) that is a tug to be heard. */
const LOOSE = 0.1;
const TUG = 14;
/** A hen who hangs in the air loses this much of her speed every second, and this much more when she hardly swings any more (m/s). So a swing dies down. */
const SWING = 0.3;
const LAST_SWING = 1.5;
const SLOW = 0.5;
const SPIN = 1.5;
/** Fire this close sets it alight (m), and this much later (s) it is through. */
const HEAT = 0.1;
export const SMOULDER = 0.6;
/** For this long after it has parted there is something to see of that (s). */
export const PARTING = 0.5;

/** Who can be at either end of a string: a hen who can move. */
export const canYoke = (p: PieceDef): boolean => isHen(p) && !p.fixed && !p.pivot && !p.rival;

/** Who has her mate to the left of her at the start, for the painter: a hen looks to the right, as long as nobody says otherwise. */
const leftward = new WeakSet<PieceDef>();
export const looksLeft = (p: PieceDef): boolean => leftward.has(p);

/** A corner that the string lies on. */
export interface Bend {
  body: Body;
  fixture: Fixture;
  /** Which corner of the fixture. */
  k: number;
  local: Vec;
  /** On the board. */
  at: Vec;
  /** What it lies on is to the left (1) or to the right (-1), going from `a` to `b`. */
  side: 1 | -1;
}

export interface Yoke {
  a: PieceInstance;
  b: PieceInstance;
  /** How long the string is (m). */
  length: number;
  bends: Bend[];
  joint: Tether | null;
  /** Where it was cut or burnt through, when, and how far along (m from `a`, m from `b`). */
  parted: { at: Vec; time: number; left: [number, number] } | null;
  /** Where it is alight, and since when. */
  lit: { at: Vec; since: number } | null;
  /** It hangs loose, or did until now. */
  loose: boolean;
  /** When it last ran out with a tug. */
  tugged: number;
}

/** A yoke, and what the routing remembers from one step to the next. */
interface Kept extends Yoke {
  /** Where both were after the last step. */
  was: [Vec, Vec];
  /** Where the things near the string were. */
  poses: Map<Body, Place>;
  /** What the string goes in front of. */
  passed: Set<Body>;
  leans: Map<Body, Lean>;
}

interface Place {
  x: number;
  y: number;
  a: number;
}

interface Node {
  was: Vec;
  at: Vec;
  bend: Bend | null;
}

/** A corner that may become a bend. */
interface Found {
  fixture: Fixture;
  k: number;
  at: Vec;
  side: 1 | -1;
}

/** Something solid near the string. */
interface Thing {
  body: Body;
  fixtures: Fixture[];
}

export class Yokes implements Part {
  readonly yokes: Yoke[];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { yokeTugs: 0, yokesParted: 0 };

  private readonly kept: Kept[] = [];
  private started = false;
  private readonly catching = new WeakMap<Body, boolean>();

  constructor(protected readonly game: Game) {
    const byId = new Map(game.pieces.map((p) => [p.def.id, p]));
    for (const a of game.pieces) {
      const b = a.def.yoke && byId.get(a.def.yoke.to);
      if (!b || b === a || !canYoke(a.def) || !canYoke(b.def)) continue;
      const joint = new Tether(a.body, b.body, a.def.yoke!.length);
      game.world.createJoint(joint);
      if (a.def.x !== b.def.x) leftward.add((a.def.x > b.def.x ? a : b).def);
      this.kept.push({
        a, b, length: a.def.yoke!.length, bends: [], joint, parted: null, lit: null, loose: false, tugged: -Infinity,
        was: [[NaN, 0], [0, 0]], poses: new Map(), passed: new Set(), leans: new Map(),
      });
    }
    this.yokes = this.kept;
  }

  /** The way a string runs right now, from `a` to `b`. `where` says where somebody is, if not where her body is. */
  pathOf(y: Yoke, where = (p: PieceInstance): Vec => middle(p.body)): Vec[] {
    this.ready();
    return [where(y.a), ...y.bends.map((b) => b.at), where(y.b)];
  }

  /** How much of it hangs loose (m). */
  slackOf(y: Yoke): number {
    return Math.max(0, y.length - pathLength(this.pathOf(y)));
  }

  /** The string that this hen is on, if it still holds. */
  of(body: Body): Yoke | undefined {
    return this.yokes.find((y) => !y.parted && (y.a.body === body || y.b.body === body));
  }

  /** The one at the other end. */
  mateOf(body: Body): PieceInstance | undefined {
    const y = this.of(body);
    return y && (y.a.body === body ? y.b : y.a);
  }

  // ----------------------------------------------------------- simulation

  before(_dt: number, _running: boolean): void {
    this.ready();
    this.started = true;
    for (const y of this.kept) if (!y.parted && y.joint!.tension > 1) for (const { body } of [y.a, y.b]) this.calm(body);
  }

  /** Nothing else would ever stop a hen from swinging. */
  private calm(body: Body): void {
    if (!body.isDynamic() || !body.isAwake() || isTouching(body)) return;
    const v = body.getLinearVelocity();
    const pace = paceIn(this.game.world);
    const drag = pace * body.getMass() * (SWING + LAST_SWING * Math.max(0, 1 - v.length() / (SLOW * pace)));
    body.applyForceToCenter(new Vec2(-v.x * drag, -v.y * drag), false);
    body.applyTorque(-body.getAngularVelocity() * pace * SPIN * body.getInertia(), false);
  }

  after(dt: number, _running: boolean): void {
    this.time += dt;
    for (const y of this.kept) {
      if (y.parted) continue;
      this.follow(y);
      this.feel(y);
      if (this.game.fires) this.scorch(y);
    }
  }

  get busy(): boolean {
    return this.yokes.some((y) => y.lit);
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return this.yokes.some((y) => y.lit || this.time - y.tugged < PARTING || (y.parted && this.time - y.parted.time < PARTING));
  }

  get notch(): string | number {
    return this.count.yokesParted;
  }

  /** Is it just running out, and how hard was that? */
  private feel(y: Kept): void {
    const spare = y.length - y.joint!.span();
    if (spare > LOOSE) y.loose = true;
    else if (y.loose && y.joint!.tension > TUG) {
      y.loose = false;
      y.tugged = this.time;
      this.count.yokeTugs++;
    }
  }

  // ------------------------------------------------------------- parting

  /** Where the line between two points crosses a string, for scissors and the knife (snips.ts). */
  across(...[p, q]: Edge): Vec[] {
    return this.yokes.map((y) => this.meets(y, p, q)).filter((at) => at !== null);
  }

  /** Cut every string there. Gives back where that was. */
  snip(...[p, q]: Edge): Vec[] {
    const out: Vec[] = [];
    for (const y of this.kept) {
      const met = this.meets(y, p, q);
      if (!met) continue;
      this.part(y, met);
      out.push(met);
    }
    return out;
  }

  private meets(y: Yoke, p: Vec, q: Vec): Vec | null {
    if (y.parted) return null;
    const way = this.pathOf(y);
    for (let i = 1; i < way.length; i++) {
      const at = cross(way[i - 1], way[i], p, q);
      if (at) return at;
    }
    return null;
  }

  private part(y: Kept, at: Vec): void {
    const way = this.pathOf(y);
    let first = 0;
    for (let i = 1; i < way.length; i++) {
      const on = nearestOnPath(at, [way[i - 1], way[i]]);
      if (dist(on, at) < 0.01) {
        first += dist(way[i - 1], on);
        break;
      }
      first += dist(way[i - 1], way[i]);
    }
    const all = Math.max(y.length, pathLength(way));
    y.parted = { at, time: this.time, left: [Math.min(first, all), Math.max(0, all - first)] };
    y.lit = null;
    for (const end of [y.a, y.b]) end.body.setAwake(true);
    for (const body of y.leans.keys()) body.setAwake(true);
    this.lean(y, []);
    this.game.world.destroyJoint(y.joint!);
    y.joint = null;
    y.bends = [];
    this.count.yokesParted++;
  }

  /** Anything alight sets fire to a string that it touches. */
  private scorch(y: Kept): void {
    if (y.lit) {
      if (this.time - y.lit.since >= SMOULDER) this.part(y, nearestOnPath(y.lit.at, this.pathOf(y)));
      return;
    }
    const way = this.pathOf(y);
    const { kindling, fuses } = this.game.fires!;
    const light = (at: Vec) => void (y.lit = { at, since: this.time });
    for (const { bits } of fuses) {
      for (const b of bits) {
        if (b.litAt === null) continue;
        for (const q of b.points) {
          const p = b.body.getWorldPoint(new Vec2(q[0], q[1]));
          const at = nearestOnPath([p.x, p.y], way);
          if (dist(at, [p.x, p.y]) < 2 * HEAT) return light(at);
        }
      }
    }
    for (const k of kindling) {
      if (k.litAt === null || !k.body.isActive()) continue;
      const flame = flameOf(k.def);
      for (let f = k.body.getFixtureList(); f; f = f.getNext()) {
        for (const up of [0, flame / 2, flame]) {
          for (let i = 1; i < way.length; i++) {
            const t = cuts(f, [way[i - 1][0], way[i - 1][1] - up], [way[i][0], way[i][1] - up], HEAT);
            if (t !== null) return light(lerp(way[i - 1], way[i], t));
          }
        }
      }
    }
  }

  // ------------------------------------------------------------- the way

  /** Nothing has moved yet. Only now everything is there that there is at the start, and the player may be putting one of them somewhere else. */
  private ready(): void {
    if (this.started) return;
    for (const y of this.kept) {
      const [a, b] = [middle(y.a.body), middle(y.b.body)];
      if (a[0] === y.was[0][0] && a[1] === y.was[0][1] && b[0] === y.was[1][0] && b[1] === y.was[1][1]) continue;
      this.lay(y, y.a.def.yoke!.length);
      y.length = y.joint!.length = Math.max(y.a.def.yoke!.length, y.joint!.span());
      y.loose = y.length - y.joint!.span() > LOOSE;
    }
  }

  /** Lay it from the one to the other as if there had been none before: over the top of what is between them if it is long enough, or else below, or else in front. */
  private lay(y: Kept, length: number): void {
    const ends: [Vec, Vec] = [middle(y.a.body), middle(y.b.body)];
    const [a, b] = ends;
    const things = this.near(y, [[Math.min(a[0], b[0]) - length, Math.min(a[1], b[1]) - length], [Math.max(a[0], b[0]) + length, Math.max(a[1], b[1]) + length]]);
    y.passed.clear();
    y.poses.clear();
    let nodes: Node[] = ends.map((at) => ({ was: at, at, bend: null }));
    const isUp = y.a.def.yoke!.over && !this.started;
    if (isUp) nodes = this.thrown(ends, things);
    if (!isUp && things.some((t) => isCut(t, nodes))) {
      // Seen from `a`, over the top is to the left if `b` is to the right of it, and then the string bends to the right.
      const over: 1 | -1 = b[0] >= a[0] ? -1 : 1;
      const ways = ([over, -over] as Array<1 | -1>).map((side) => this.round(ends, things, side)).filter((n): n is Node[] => n !== null);
      const fits = ways.filter((n) => lengthOf(n) <= length + 1e-6);
      const upright = Math.abs(b[0] - a[0]) < 0.3 * Math.abs(b[1] - a[1]);
      if (fits.length) nodes = upright ? fits.reduce((m, n) => (lengthOf(n) < lengthOf(m) ? n : m)) : fits[0];
      else for (const t of things) if (isCut(t, nodes)) y.passed.add(t.body);
    }
    this.keep(y, nodes, ends, things);
  }

  /** Round one side of everything that is between them. Null if there is no such way. */
  private round(ends: [Vec, Vec], things: Thing[], side: 1 | -1): Node[] | null {
    const between = new Set<Thing>();
    let nodes: Node[] = ends.map((at) => ({ was: at, at, bend: null }));
    for (let i = 0; i < 8; i++) {
      const more = things.filter((t) => !between.has(t) && isCut(t, nodes));
      if (!more.length) return things.some((t) => isCut(t, nodes)) ? null : nodes;
      for (const t of more) between.add(t);
      const found = [...between].flatMap((t) => t.fixtures.flatMap((fixture) => cornersOf(fixture).map((c, k): Found => ({ fixture, k, at: onBoard(t.body, c), side }))));
      nodes = [nodes[0], ...hull(ends[0], ends[1], found, side), nodes[nodes.length - 1]];
    }
    return null;
  }

  /** As it lies after it has been thrown over from above. */
  private thrown(ends: [Vec, Vec], things: Thing[]): Node[] {
    const [a, b] = ends;
    const side: 1 | -1 = b[0] >= a[0] ? -1 : 1;
    const found = things.filter((t) => t.body.isStatic()).flatMap((t) => t.fixtures.flatMap((fixture) => cornersOf(fixture).map((c, k): Found => ({ fixture, k, at: onBoard(t.body, c), side }))));
    const between = found.filter(({ at: [x] }) => (x - a[0]) * (x - b[0]) < 0);
    return [{ was: a, at: a, bend: null }, ...hull(a, b, between, side), { was: b, at: b, bend: null }];
  }

  /** After a step: everything has moved a bit, and the string with it. */
  private follow(y: Kept): void {
    const ends: [Vec, Vec] = [middle(y.a.body), middle(y.b.body)];
    if (dist(ends[0], y.was[0]) > LEAP || dist(ends[1], y.was[1]) > LEAP) return this.lay(y, y.length);
    const nodes: Node[] = [{ was: y.was[0], at: ends[0], bend: null }];
    const gone = new Set<Node>();
    for (const bend of y.bends) {
      const corners = bend.fixture.getBody() && bend.body.isActive() && this.isCatching(bend.body) ? cornersOf(bend.fixture) : [];
      const local = corners[bend.k];
      const node: Node = { was: bend.at, at: local ? onBoard(bend.body, local) : bend.at, bend: local ? { ...bend, local } : bend };
      if (local) node.bend!.at = node.at;
      else gone.add(node);
      nodes.push(node);
    }
    nodes.push({ was: y.was[1], at: ends[1], bend: null });
    const things = this.near(y, nodes.flatMap((n) => [n.was, n.at]));
    const solid = things.filter((t) => !y.passed.has(t.body));

    for (let i = nodes.length - 1; i > 0; i--) {
      const found = this.swept(y, solid, nodes[i - 1], nodes[i]);
      if (found.length && nodes.length < MOST_BENDS) nodes.splice(i, 0, ...fresh(hull(nodes[i - 1].at, nodes[i].at, found, found[0].side), nodes));
    }
    this.straighten(nodes, solid, gone);
    for (const t of solid) {
      if (!isCut(t, nodes)) continue;
      y.passed.add(t.body);
      for (const n of nodes) if (n.bend?.body === t.body) gone.add(n);
    }
    if (gone.size) this.straighten(nodes, [], gone);
    for (const body of y.passed) {
      const t = things.find((x) => x.body === body);
      if (!t || !isCut(t, nodes, 0)) y.passed.delete(body);
    }
    this.keep(y, nodes, ends, things);
  }

  /** The corners that got to the other side of a stretch in the last step, deepest first, and all on the same side. */
  private swept(y: Kept, things: Thing[], p: Node, n: Node): Found[] {
    const found: Array<Found & { deep: number }> = [];
    const long = dist(p.at, n.at);
    for (const { body, fixtures } of things) {
      const was = y.poses.get(body);
      for (const fixture of fixtures) {
        cornersOf(fixture).forEach((c, k) => {
          if ((p.bend?.fixture === fixture && p.bend.k === k) || (n.bend?.fixture === fixture && n.bend.k === k)) return;
          const now = onBoard(body, c);
          const then = was ? from(was, c) : now;
          const [s0, s1] = [sideOf(p.was, n.was, then), sideOf(p.at, n.at, now)];
          if (s0 > 0 === s1 > 0 || dist(now, p.at) < SAME || dist(now, n.at) < SAME) return;
          const t = s0 / (s0 - s1);
          const [a, b, v] = [lerp(p.was, p.at, t), lerp(n.was, n.at, t), lerp(then, now, t)];
          const l = dist(a, b) || 1;
          const along = ((v[0] - a[0]) * (b[0] - a[0]) + (v[1] - a[1]) * (b[1] - a[1])) / l;
          // A bit past either end, or one could slip through right where the string bends.
          if (along < -2 * SKIN || along > l + 2 * SKIN) return;
          found.push({ fixture, k, at: now, side: s0 > 0 ? 1 : -1, deep: Math.abs(s1) / (long || 1) });
        });
      }
    }
    found.sort((x, z) => z.deep - x.deep);
    return found.filter((f) => f.side === found[0].side);
  }

  /** Take out every corner that it doesn't bend round any more, and the ones that are gone. What comes in its way then is a corner instead. */
  private straighten(nodes: Node[], things: Thing[], gone: Set<Node>): void {
    for (let i = 1, tries = 0; i < nodes.length - 1 && tries < 200; tries++) {
      const [p, w, n] = [nodes[i - 1], nodes[i], nodes[i + 1]];
      const turn = sideOf(p.at, w.at, n.at);
      const isSame = dist(p.at, w.at) < SAME || dist(w.at, n.at) < SAME;
      if (!gone.has(w) && !isSame && turn * w.bend!.side >= 0) {
        i++;
        continue;
      }
      nodes.splice(i, 1);
      if (!isSame) {
        const side = turn > 0 ? 1 : -1;
        const found: Found[] = [];
        for (const { body, fixtures } of things) {
          for (const fixture of fixtures) {
            cornersOf(fixture).forEach((c, k) => {
              if (w.bend!.fixture === fixture && w.bend!.k === k && !gone.has(w)) return;
              const at = onBoard(body, c);
              if (isInside(at, p.at, w.at, n.at, side)) found.push({ fixture, k, at, side });
            });
          }
        }
        if (found.length) nodes.splice(i, 0, ...fresh(hull(p.at, n.at, found, side), nodes));
      }
      i = Math.max(1, i - 1);
    }
  }

  private keep(y: Kept, nodes: Node[], ends: [Vec, Vec], things: Thing[]): void {
    const before = y.bends;
    y.bends = nodes.flatMap((n) => n.bend ?? []);
    y.was = ends;
    y.poses = new Map(things.filter((t) => !t.body.isStatic()).map(({ body }) => [body, { x: body.getPosition().x, y: body.getPosition().y, a: body.getAngle() }]));
    y.joint!.corners = y.bends;
    const same = before.length === y.bends.length && before.every((b, i) => b.fixture === y.bends[i].fixture && b.k === y.bends[i].k);
    if (same) return;
    this.lean(y, y.bends.map((b) => b.body).filter((b) => b.isDynamic()));
    if (this.started) for (const body of [y.a.body, y.b.body, ...y.leans.keys()]) if (body.isDynamic()) body.setAwake(true);
  }

  /** Tie in the loose things that it lies on, for the solver, and only those. */
  private lean(y: Kept, on: Body[]): void {
    for (const [body, joint] of y.leans) {
      if (on.includes(body)) continue;
      y.leans.delete(body);
      this.game.world.destroyJoint(joint);
    }
    for (const body of on) {
      if (y.leans.has(body)) continue;
      const joint = new Lean(y.a.body, body);
      this.game.world.createJoint(joint);
      y.leans.set(body, joint);
    }
  }

  /** Everything solid around these points that the string can be caught on. */
  private near(y: Yoke, points: Vec[]): Thing[] {
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    const box = new AABB(new Vec2(Math.min(...xs) - ROOM, Math.min(...ys) - ROOM), new Vec2(Math.max(...xs) + ROOM, Math.max(...ys) + ROOM));
    const hen = y.a.body.getFixtureList()!;
    const found = new Map<Body, Fixture[]>();
    this.game.world.queryAABB(box, (f) => {
      const body = f.getBody();
      // It is stopped by what would stop a hen.
      if (f.isSensor() || !body.isActive() || !isStopping(hen, f) || !this.isCatching(body)) return true;
      const own = found.get(body);
      if (own) own.push(f);
      else found.set(body, [f]);
      return true;
    });
    return [...found].map(([body, fixtures]) => ({ body, fixtures }));
  }

  private isCatching(body: Body): boolean {
    const known = this.catching.get(body);
    if (known !== undefined) return known;
    const def = this.game.pieces.find((p) => p.body === body)?.def;
    const is = def ? (SOLID.has(def.shape.kind) || (def.shape.kind === 'ball' && body.isStatic())) && !def.key : !isGrain(body) && !this.game.drawn.some((d) => d.links?.includes(body));
    this.catching.set(body, is);
    return is;
  }
}

/** Not the animals, nor what rolls. */
const SOLID = new Set<PieceDef['shape']['kind']>(['box', 'poly', 'plank', 'cup', 'cart', 'mill']);

// ------------------------------------------------------------------ helpers

const middle = (body: Body): Vec => {
  const { x, y } = body.getWorldCenter();
  return [x, y];
};

function isTouching(body: Body): boolean {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching() && !e.contact.getFixtureA().isSensor() && !e.contact.getFixtureB().isSensor()) return true;
  return false;
}

/** How far to the left of the line from p to q that is, times how long the line is. */
const sideOf = (p: Vec, q: Vec, v: Vec): number => (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]);

const lengthOf = (nodes: Node[]): number => pathLength(nodes.map((n) => n.at));

function onBoard(body: Body, [x, y]: Vec): Vec {
  const { p, q } = body.getTransform();
  return [p.x + q.c * x - q.s * y, p.y + q.s * x + q.c * y];
}

function from({ x, y, a }: Place, [px, py]: Vec): Vec {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [x + c * px - s * py, y + s * px + c * py];
}

function isStopping(a: Fixture, b: Fixture): boolean {
  const group = a.getFilterGroupIndex();
  if (group !== 0 && group === b.getFilterGroupIndex()) return group > 0;
  return (a.getFilterMaskBits() & b.getFilterCategoryBits()) !== 0 && (b.getFilterMaskBits() & a.getFilterCategoryBits()) !== 0;
}

/** The ones that aren't corners of the string already. */
const fresh = (more: Node[], nodes: Node[]): Node[] => more.filter((m) => !nodes.some((n) => n.bend?.fixture === m.bend!.fixture && n.bend.k === m.bend!.k));

const outlines = new WeakMap<Fixture, { key: number; corners: Vec[] }>();

/** The corners of something solid in the frame of its body, a string's width further out. Round things have a good many. */
function cornersOf(f: Fixture): Vec[] {
  const shape = f.getShape();
  if (shape.getType() === 'circle') {
    const { x, y } = (shape as CircleShape).getCenter();
    const r = shape.getRadius();
    const known = outlines.get(f);
    if (known?.key === r) return known.corners;
    const n = r < 0.2 ? 8 : 16;
    const corners = Array.from({ length: n }, (_, k): Vec => {
      const a = ((k + 0.5) * 2 * Math.PI) / n;
      return [x + (r + SKIN) * Math.cos(a), y + (r + SKIN) * Math.sin(a)];
    });
    outlines.set(f, { key: r, corners });
    return corners;
  }
  if (shape.getType() !== 'polygon') return [];
  const points = (shape as PolygonShape).m_vertices;
  // Ice gets smaller as it melts, and jelly changes its shape.
  const key = points.reduce((s, p, i) => s + (i + 1) * (p.x + 7 * p.y), 0);
  const known = outlines.get(f);
  if (known?.key === key) return known.corners;
  const corners = points.map((p, i): Vec => {
    const [a, b] = [points[(i + points.length - 1) % points.length], points[(i + 1) % points.length]];
    const [la, lb] = [Math.hypot(p.x - a.x, p.y - a.y) || 1, Math.hypot(b.x - p.x, b.y - p.y) || 1];
    // Planck's outlines go round anticlockwise, so outside is to the right of each side.
    const [x, y] = [(p.y - a.y) / la + (b.y - p.y) / lb, -(p.x - a.x) / la - (b.x - p.x) / lb];
    const l = Math.hypot(x, y) || 1;
    return [p.x + (x / l) * SKIN, p.y + (y / l) * SKIN];
  });
  outlines.set(f, { key, corners });
  return corners;
}

/** Where a stretch first goes through a fixture that is bigger all round by `grow` (m), as a share of it. Null if it doesn't. */
function cuts(f: Fixture, p: Vec, q: Vec, grow: number): number | null {
  const shape = f.getShape();
  const body = f.getBody();
  const [a, b] = [body.getLocalPoint(new Vec2(p[0], p[1])), body.getLocalPoint(new Vec2(q[0], q[1]))];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  if (shape.getType() === 'circle') {
    const c = (shape as CircleShape).getCenter();
    const r = shape.getRadius() + grow;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.min(1, Math.max(0, ((c.x - a.x) * dx + (c.y - a.y) * dy) / l2)) : 0;
    return r > 0 && Math.hypot(a.x + t * dx - c.x, a.y + t * dy - c.y) < r ? t : null;
  }
  if (shape.getType() !== 'polygon') return null;
  const points = (shape as PolygonShape).m_vertices;
  let [from, to] = [0, 1];
  for (let i = 0; i < points.length; i++) {
    const [u, v] = [points[i], points[(i + 1) % points.length]];
    const l = Math.hypot(v.x - u.x, v.y - u.y) || 1;
    const [nx, ny] = [(v.y - u.y) / l, -(v.x - u.x) / l];
    const far = (a.x - u.x) * nx + (a.y - u.y) * ny - grow;
    const rate = dx * nx + dy * ny;
    if (Math.abs(rate) < 1e-12) {
      if (far > 0) return null;
      continue;
    }
    const t = -far / rate;
    if (rate < 0) from = Math.max(from, t);
    else to = Math.min(to, t);
    if (from >= to) return null;
  }
  return from;
}

/** Does any stretch go through this, deeper than it may? */
const isCut = ({ fixtures }: Thing, nodes: Node[], deep = DEEP): boolean => nodes.some((n, i) => i > 0 && fixtures.some((f) => cuts(f, nodes[i - 1].at, n.at, -deep) !== null));

/** The string drawn tight round these, from p to n: the corners that stick out furthest. */
function hull(p: Vec, n: Vec, found: Found[], side: 1 | -1): Node[] {
  const long = dist(p, n) || 1;
  let best: Found | null = null;
  let most = 1e-6;
  for (const f of found) {
    const deep = (-side * sideOf(p, n, f.at)) / long;
    if (deep > most) [best, most] = [f, deep];
  }
  if (!best) return [];
  const rest = found.filter((f) => f !== best);
  const { fixture, k, at } = best;
  const body = fixture.getBody();
  const bend: Bend = { body, fixture, k, local: cornersOf(fixture)[k], at, side };
  return [...hull(p, at, rest, side), { was: at, at, bend }, ...hull(at, n, rest, side)];
}

/** Whether v is in the triangle that a stretch from p to n leaves behind at w. */
function isInside(v: Vec, p: Vec, w: Vec, n: Vec, side: 1 | -1): boolean {
  return -side * sideOf(p, n, v) > 1e-6 * dist(p, n) && side * sideOf(p, w, v) >= -1e-9 && side * sideOf(w, n, v) >= -1e-9;
}

/** Where two stretches cross, if they do. */
function cross(p: Vec, q: Vec, a: Vec, b: Vec): Vec | null {
  const [s0, s1] = [sideOf(a, b, p), sideOf(a, b, q)];
  const [t0, t1] = [sideOf(p, q, a), sideOf(p, q, b)];
  if (s0 > 0 === s1 > 0 || t0 > 0 === t1 > 0) return null;
  return lerp(p, q, s0 / (s0 - s1));
}

/** What a screen reader is told about them. */
export function describeYokes({ yokes }: Yokes): string {
  const one = 'Two hens are tied together with a string. When it runs out, each of them pulls the other along, and it catches on posts and lines.';
  if (yokes.length === 1) return one;
  return yokes.length ? `${yokes.length} pairs of hens are each tied together with a string. When it runs out, they pull each other along, and it catches on posts and lines.` : '';
}
