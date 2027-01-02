import { AABB, Distance, DistanceInput, DistanceOutput, PolygonShape, SimplexCache, Transform, Vec2 } from 'planck';
import type { Body, Fixture, Shape } from 'planck';
import type { Game, PieceInstance } from './engine';
import { isGrain } from './grain';
import { isMudGrip } from './mud';
import type { Part } from './parts';
import { fallAt } from './planets';
import { BOARD_W, type PieceDef, type Vec } from './types';

/**
 * The swap. The engine makes one only on levels with `swaps`, which is how often it can be done.
 *
 * The rules, so that a player can plan around them:
 *  - Two loose pieces of the level change places, and nothing else about them changes: each keeps its own speed, its own spin and the
 *    way it is turned. So a hen who sat still is still when she gets there, in mid-air too, and drops from rest. What was flying flies on
 *    from its new place.
 *  - Each is put where the other stood: its middle over the other's middle, and its underside where the other's was, whichever way
 *    things fall there. So what stood on a shelf is followed by something that stands on it.
 *  - Where it doesn't quite fit, it goes to the nearest spot with room, up to NUDGE away. With no room that near for either of them,
 *    nothing happens, and the swap isn't used up.
 *  - Walls don't stop it, nor does chicken wire. A cage that is shut does: what is inside stays inside until a key has opened it.
 *  - Only what is loose and all in one: not what the player drew, not what is nailed down, hinged, tied, stuck on with honey, on a lift,
 *    a wire or under a balloon, and not while it is held by a whistle, a bubble, a crow, a cannon or a whirlwind. Nor animals that go
 *    where they like: the fox, the goat, the crow, the pig, dogs, sheep, and hens and chicks that walk.
 *  - A swap sets the board going, as a first shape does.
 *  - It makes no noise: a sleeping dog hears only what comes of it.
 */
export const NUDGE = 0.5;
/** A swap this far beside something is still meant for it (m). */
export const REACH = 0.6;
/** How long the swirl at both places is to be seen (s). */
export const SWIRL_TIME = 0.5;

/** Looking for room: this far apart, and in this many directions. */
const RING = 0.05;
const WAYS = 16;
/**
 * Things that rest on each other are a little way into each other, and as a level is laid out, before anything has moved, by the whole
 * of their skins. This much is no reason to look for another spot (m).
 */
const SKIN = 0.025;

/** One swap that has been made: where the two came to be, how big each is, and when. */
export interface Swirl {
  at: [Vec, Vec];
  r: [number, number];
  time: number;
}

/** Who has a will of their own. */
const isWilful = ({ shape, follows, walks, rival }: PieceDef): boolean =>
  follows !== undefined || walks !== undefined || rival !== undefined || ['fox', 'goat', 'crow', 'pig', 'dog', 'sheep'].includes(shape.kind);

/** Hangs from something, or is hinged to the board. */
const isHung = ({ pivot, lift, hangs, soars }: PieceDef): boolean => pivot !== undefined || lift !== undefined || hangs !== undefined || soars !== undefined;

/** Where the two of them would go. */
export interface Places {
  a: Vec2;
  b: Vec2;
}

export class Swaps implements Part {
  /** How many swaps are left. */
  left: number;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** The latest ones, for the painter. */
  readonly swirls: Swirl[] = [];
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { swapped: 0 };
  /**
   * Only for show, and no part of the attempt, so nothing in here goes by them: whether the player has the swap in hand, the one they
   * have tapped first, and where two had no room a moment ago. Whoever sets these takes them back as well (components/Swap.tsx).
   */
  inHand = false;
  picked: PieceInstance | null = null;
  refused: Vec[] | null = null;

  constructor(
    protected readonly game: Game,
    total: number,
  ) {
    this.left = total;
  }

  // --------------------------------------------------------------- asking

  /** Whether this one can change places with another right now. */
  canSwap({ def, body }: PieceInstance): boolean {
    return !isWilful(def) && !isHung(def) && this.isLoose(body);
  }

  /** Whether this is free to be taken from where it is: not tied, stuck or held, nor behind bars. The rewind goes by this as well. */
  isLoose(body: Body): boolean {
    const { bubbles, cannons, crows, whirls, keys } = this.game;
    if (!body.isActive() || !body.isDynamic()) return false;
    for (let j = body.getJointList(); j; j = j.next ?? null) if (!isMudGrip(j.joint!)) return false;
    if (bubbles?.holds(body) || cannons?.holds(body) || crows?.carries(body) || whirls?.holds(body)) return false;
    const { x, y } = body.getWorldCenter();
    return !keys?.shuts([x, y]);
  }

  /** Everything that could change places now. */
  *candidates(): Generator<PieceInstance> {
    for (const p of this.game.pieces) if (this.canSwap(p)) yield p;
  }

  /** The nearest thing to p that can change places, if there is one within reach. `not` is one that isn't meant. */
  aim(p: Vec, reach = REACH, not?: PieceInstance): PieceInstance | null {
    let best: PieceInstance | null = null;
    let [least, middle] = [Infinity, Infinity];
    for (const piece of this.candidates()) {
      if (piece === not) continue;
      const far = gapTo(piece.body, p);
      if (far > reach || far > least) continue;
      const { x, y } = piece.body.getWorldCenter();
      const mid = Math.hypot(x - p[0], y - p[1]);
      // Inside two at once, or as far from both: the one whose middle is nearer.
      if (far === least && mid >= middle) continue;
      [best, least, middle] = [piece, far, mid];
    }
    return best;
  }

  /** A spot on this piece that is meant for nothing else: what to hand to `Game.swap` for it. */
  spotOn(piece: PieceInstance, not?: PieceInstance): Vec {
    const { body } = piece;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const points = pointsOf(f.getShape());
      const m = body.getWorldPoint(new Vec2(points.reduce((s, v) => s + v.x, 0) / points.length, points.reduce((s, v) => s + v.y, 0) / points.length));
      if (this.aim([m.x, m.y], 0.05, not) === piece) return [m.x, m.y];
    }
    const { x, y } = body.getWorldCenter();
    return [x, y];
  }

  /** Where each of these two would go if they changed places now, or null if there is no room for that. */
  plan(a: PieceInstance, b: PieceInstance): Places | null {
    if (a === b || !this.canSwap(a) || !this.canSwap(b)) return null;
    const want = { a: this.inPlaceOf(a.body, b.body), b: this.inPlaceOf(b.body, a.body) };
    const leaving = [a.body, b.body];
    // The bigger one first, as it is harder to find room for. The other then makes do with what is left.
    const [first, second] = reachOf(a.body) >= reachOf(b.body) ? (['a', 'b'] as const) : (['b', 'a'] as const);
    const [big, small] = first === 'a' ? [a.body, b.body] : [b.body, a.body];
    const one = this.settle(big, want[first], leaving, null);
    const other = one && this.settle(small, want[second], leaving, { body: big, at: one });
    if (!one || !other) return null;
    return first === 'a' ? { a: one, b: other } : { a: other, b: one };
  }

  // --------------------------------------------------------------- doing

  /** Have what is at `a` and what is at `b` change places. False if that can't be done, or none are left. */
  swap(a: Vec, b: Vec): boolean {
    if (this.left <= 0) return false;
    const one = this.aim(a);
    const other = one && this.aim(b, REACH, one);
    const to = one && other && this.plan(one, other);
    if (!to) return false;
    const { game } = this;
    this.left--;
    this.count.swapped++;
    for (const body of [one.body, other.body]) wakeAround(body);
    move(one, to.a);
    move(other, to.b);
    // The physics would only notice what they touch now at the end of its next step, and until then they would sink in.
    (game.world as unknown as { findNewContacts(): void }).findNewContacts();
    this.swirls.push({ at: [middleOf(one.body), middleOf(other.body)], r: [reachOf(one.body), reachOf(other.body)], time: this.time });
    if (this.swirls.length > 4) this.swirls.shift();
    this.picked = null;
    this.refused = null;
    // Like a first shape, it sets everything going.
    if (game.status === 'ready') {
      if (game.placing?.held) game.place(game.placing.at);
      game.status = 'running';
    }
    return true;
  }

  /** Where `body` goes to take the place of `other`: middle over middle, and underside to underside, whichever way `other` falls. */
  private inPlaceOf(body: Body, other: Body): Vec2 {
    const { x, y } = other.getPosition();
    const down = this.downFor(other, x, y);
    const side: Vec = [-down[1], down[0]];
    const along = reachAlong(other, down) - reachAlong(body, down);
    const across = (reachAlong(other, side) - reachAlong(other, [-side[0], -side[1]]) - reachAlong(body, side) + reachAlong(body, [-side[0], -side[1]])) / 2;
    return new Vec2(x + down[0] * along + side[0] * across, y + down[1] * along + side[1] * across);
  }

  /** Which way this body falls at that spot, one metre long. */
  private downFor(body: Body, x: number, y: number): Vec {
    const g = fallAt(this.game.world, x, y);
    const turn = body.getGravityScale() < 0 ? -1 : 1;
    const size = Math.hypot(g.x, g.y);
    // With nothing pulling, down is as good as any.
    return size > 1e-9 ? [(turn * g.x) / size, (turn * g.y) / size] : [0, -1];
  }

  /** The nearest spot to `want` with room for `body`, turned like that, no more than NUDGE away. Null if there is none. Doubling asks this too (clones.ts). */
  settle(body: Body, want: Vec2, leaving: Body[], placed: { body: Body; at: Vec2 } | null, angle = body.getAngle()): Vec2 | null {
    if (this.isClear(body, want, leaving, placed, angle)) return want;
    // Against the way it falls first, so that it is set down on what is in the way rather than beside it.
    const down = this.downFor(body, want.x, want.y);
    const up = Math.atan2(-down[1], -down[0]);
    for (let r = RING; r <= NUDGE + 1e-9; r += RING) {
      for (let k = 0; k < WAYS; k++) {
        // Up, then a step to either side of that, and so on round.
        const turn = ((k + 1) >> 1) * (k % 2 ? 1 : -1) * ((2 * Math.PI) / WAYS);
        const spot = new Vec2(want.x + r * Math.cos(up + turn), want.y + r * Math.sin(up + turn));
        if (this.isClear(body, spot, leaving, placed, angle)) return spot;
      }
    }
    return null;
  }

  /** Whether `body` would be in nothing there, with `leaving` gone and `placed` where it is going. */
  private isClear(body: Body, at: Vec2, leaving: Body[], placed: { body: Body; at: Vec2 } | null, angle: number): boolean {
    const there = new Transform(at, angle);
    const box = new AABB(new Vec2(Infinity, Infinity), new Vec2(-Infinity, -Infinity));
    const mine: Fixture[] = [];
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      mine.push(f);
      for (let i = f.getShape().getChildCount(); i-- > 0; ) {
        const part = new AABB();
        f.getShape().computeAABB(part, there, i);
        box.combine(part);
      }
    }
    // The walls and the floor are there whether anything stands for them or not. There is no ceiling.
    if (box.lowerBound.x < -SKIN || box.upperBound.x > BOARD_W + SKIN || box.lowerBound.y < -SKIN) return false;
    // Nor does anything get into a cage this way.
    const middle = Transform.mulVec2(there, body.getLocalCenter());
    if (this.game.keys?.shuts([middle.x, middle.y])) return false;
    let clear = true;
    const meets = (f: Fixture, theirs: Transform) => {
      for (const own of mine) {
        if (!own.shouldCollide(f)) continue;
        for (let i = own.getShape().getChildCount(); i-- > 0; ) {
          for (let k = f.getShape().getChildCount(); k-- > 0; ) if (gap(own.getShape(), i, there, f.getShape(), k, theirs) < -SKIN) return true;
        }
      }
      return false;
    };
    this.game.world.queryAABB(box, (f) => {
      const other = f.getBody();
      if (f.isSensor() || other === body || leaving.includes(other) || isGrain(other)) return true;
      if (meets(f, other.getTransform())) clear = false;
      return clear;
    });
    if (clear && placed) {
      const theirs = new Transform(placed.at, placed.body.getAngle());
      for (let f = placed.body.getFixtureList(); f && clear; f = f.getNext()) if (!f.isSensor() && meets(f, theirs)) clear = false;
    }
    return clear;
  }

  // ----------------------------------------------------------- simulation

  before(_dt: number, _running: boolean): void {}

  after(dt: number, _running: boolean): void {
    this.time += dt;
  }

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  /** True while there is a swirl to be seen. */
  get stirring(): boolean {
    const last = this.swirls.at(-1);
    return last !== undefined && this.time - last.time < SWIRL_TIME;
  }

  get notch(): string | number {
    return `${this.count.swapped} ${this.inHand} ${this.picked ? this.game.pieces.indexOf(this.picked) : ''} ${this.refused ?? ''}`;
  }
}

function move({ body, prev }: PieceInstance, to: Vec2): void {
  body.setTransform(to, body.getAngle());
  // So that it isn't seen to fly across the board between two steps.
  prev.x = to.x;
  prev.y = to.y;
  prev.a = body.getAngle();
}

/** What leans on it or lies under it has to notice that it has gone. */
export function wakeAround(body: Body): void {
  body.setAwake(true);
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
}

/** The corners of a shape in its body's own frame, or the middle of a circle. */
function pointsOf(shape: Shape): Vec2[] {
  const s = shape as unknown as { m_vertices?: Vec2[]; m_vertex1?: Vec2; m_vertex2?: Vec2; m_p?: Vec2 };
  return s.m_vertices ?? (s.m_vertex1 && s.m_vertex2 ? [s.m_vertex1, s.m_vertex2] : [s.m_p!]);
}

/** How far a body reaches from where it is, that way. `way` is one metre long. */
export function reachAlong(body: Body, [dx, dy]: Vec): number {
  const local = body.getLocalVector(new Vec2(dx, dy));
  let far = -Infinity;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const shape = f.getShape();
    for (const p of pointsOf(shape)) far = Math.max(far, p.x * local.x + p.y * local.y + shape.getRadius());
  }
  return Number.isFinite(far) ? far : 0;
}

/** The middle of what is solid of it, and how far that reaches from there at the most. */
function boxOf(body: Body): { at: Vec; r: number } {
  const [right, left, up, down] = [reachAlong(body, [1, 0]), reachAlong(body, [-1, 0]), reachAlong(body, [0, 1]), reachAlong(body, [0, -1])];
  const { x, y } = body.getPosition();
  return { at: [x + (right - left) / 2, y + (up - down) / 2], r: Math.max(right + left, up + down) / 2 };
}

export const middleOf = (body: Body): Vec => boxOf(body).at;
export const reachOf = (body: Body): number => boxOf(body).r;

const input = new DistanceInput();
const output = new DistanceOutput();
const cache = new SimplexCache();

/** How far a polygon is taken in on every side before it is measured, so that being a little way into something can be told from being deep in it (m). */
const THIN = 0.03;
const thinned = new WeakMap<Shape, { shape: Shape; by: number }>();

/** The same polygon, smaller by `by` all round. Anything else, and a polygon too thin for that, as it is. */
function thin(shape: Shape): { shape: Shape; by: number } {
  let known = thinned.get(shape);
  if (known) return known;
  known = { shape, by: 0 };
  const { m_vertices: points, m_normals: normals } = shape as unknown as { m_vertices?: Vec2[]; m_normals?: Vec2[] };
  if (shape.getType() === 'polygon' && points && normals && points.length >= 3) {
    const n = points.length;
    // Each corner goes in along both of its sides.
    const inner = points.map((v, i) => {
      const [a, b] = [normals[(i + n - 1) % n], normals[i]];
      const k = THIN / (1 + a.x * b.x + a.y * b.y);
      return new Vec2(v.x - k * (a.x + b.x), v.y - k * (a.y + b.y));
    });
    // If a side has come out the wrong way round, there was not that much of it.
    const sound = inner.every((v, i) => {
      const [w, was, then] = [inner[(i + 1) % n], points[i], points[(i + 1) % n]];
      return (w.x - v.x) * (then.x - was.x) + (w.y - v.y) * (then.y - was.y) > 1e-6;
    });
    if (sound) known = { shape: new PolygonShape(inner), by: THIN };
  }
  thinned.set(shape, known);
  return known;
}

/**
 * How far two shapes are apart, and below 0 how far they are in each other. That can be told down to where the middle of a circle, or what
 * `thin` leaves of a polygon, gets into the other: anything deeper counts as -1.
 */
function gap(a: Shape, i: number, at: Transform, b: Shape, k: number, bt: Transform): number {
  const { shape, by } = thin(a);
  input.recycle();
  input.proxyA.set(shape, i);
  input.proxyB.set(b, k);
  input.transformA.set(at);
  input.transformB.set(bt);
  input.useRadii = false;
  output.recycle();
  cache.recycle();
  Distance(output, cache, input);
  return output.distance < 1e-9 ? -1 : output.distance - by - a.getRadius() - b.getRadius();
}

/** How far it is from p to the nearest solid bit of a body, and 0 inside of it. */
export function gapTo(body: Body, p: Vec): number {
  const q = body.getLocalPoint(new Vec2(p[0], p[1]));
  let least = Infinity;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const shape = f.getShape();
    const points = pointsOf(shape);
    if (points.length === 1) {
      least = Math.min(least, Math.max(0, Math.hypot(q.x - points[0].x, q.y - points[0].y) - shape.getRadius()));
      continue;
    }
    // Polygons go round anticlockwise: to the left of every side is inside. An edge or a chain has no inside.
    let inside = shape.getType() === 'polygon';
    let far = Infinity;
    points.forEach((a, n) => {
      const b = points[(n + 1) % points.length];
      if (n === points.length - 1 && shape.getType() !== 'polygon') return;
      const [ex, ey, px, py] = [b.x - a.x, b.y - a.y, q.x - a.x, q.y - a.y];
      if (ex * py - ey * px < 0) inside = false;
      const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1)));
      far = Math.min(far, Math.hypot(px - t * ex, py - t * ey));
    });
    least = Math.min(least, inside ? 0 : far);
  }
  return least;
}

/** What a screen reader is told about it. */
export const describeSwaps = (times: number): string =>
  `You can have two loose things change places, ${times === 1 ? 'once' : `${times} times`}: take the swap in hand and tap one, then the other. Each keeps its own speed, so what sat still drops from rest. Walls and chicken wire don't stop it, but a shut cage does.`;
