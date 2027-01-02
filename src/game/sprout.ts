import { AABB, BoxShape, CircleShape, Vec2 } from 'planck';
import type { Body, Fixture, RevoluteJoint, Shape } from 'planck';
import { PIN_FRICTION } from './engine';
import type { DrawnShape, Game } from './engine';
import { DEG, dist, lerp, pathLength } from './geometry';
import { gravityOf } from './moon';
import type { Part } from './parts';
import { HALF } from './stroke';
import { BOARD_W, type Vec } from './types';

/**
 * Growing ink. The engine makes a Sprouts only on levels that offer it.
 *
 * The rules, so that a player can plan around them:
 *  - A line goes on growing from the end where the pen came up, straight on, at SPEED. The way is that of its last metre, from end to
 *    end, and a way within SNAP degrees of level or upright is made exactly that, as nobody draws to the degree.
 *  - It grows by TIMES what was drawn and by no more than MOST, so a short stroke stays short and a long one gets no longer than that.
 *  - It stops for good at the first thing in its way, fixed or loose: pieces, lines, the edge of the board, chicken wire. It never
 *    pushes. What the pen can pass, it grows through. Its own line is not in its way.
 *  - While it grows it hangs where it was drawn, as firm as a shelf, and weighs nothing on what is underneath. When it is done it is a
 *    line like any other, of the weight of all its length, and falls from rest.
 *  - What grows is free: it costs no ink, and a challenge about ink counts what was drawn.
 *  - A dot has no way to go and stays a dot. Neither does a loop grow, whose ends have met.
 *  - Cut through, the part with the bud goes on growing and the rest drops. On fire, moved by anything or changed by a mushroom, it has
 *    done growing. A pin, the eraser and scissors get at it as at any line.
 *  - It grows after the level is won or lost as well, so that nothing hangs in the air for ever.
 */

/** How fast it grows (m/s). */
export const SPEED = 2;
/** It grows by so many times what was drawn, */
export const TIMES = 3;
/** and by no more than this (m). */
export const MOST = 6;
/** Its way is that of this much of its end (m), seen from end to end: the last bit of a shaky hand says nothing. */
export const STRETCH = 1;
/** Within so many degrees of level or upright it grows exactly level or upright. */
export const SNAP = 6;
/** Ends that are this close (m) on a line three times as long have met: a loop. */
const LOOP = 0.4;
/**
 * It gets its outline in pieces of this length (m), as giving a body another shape at every step would cost too much. The painter
 * shows it growing smoothly, a piece behind.
 */
const PIECE = 0.2;
/** It stops this far short of what is in its way (m). */
const GAP = 0.02;

const SNAP_SIN = Math.sin(SNAP * DEG);

/** A line that is growing, or is about to. */
export interface Sprout {
  shape: DrawnShape;
  body: Body;
  /** The line as this last left it. Anybody else gives a shape a new one, which is how a cut shows. */
  points: Vec[];
  /** Where the drawn line ended and what has grown begins, and which way that goes. Both in the frame of the body. */
  from: Vec;
  readonly way: Vec;
  /** How far it may grow in all (m), how far its outline has, and how far that was a piece ago. */
  most: number;
  grown: number;
  before: number;
  /** Steps since its outline last grew, and how many it takes until what can be seen has caught up with that. */
  since: number;
  wait: number;
  /** Where it hangs. Null until things move. */
  hung: { x: number; y: number; a: number } | null;
  /** Something is in the way, or it is as long as it gets. What can be seen of it may have yet to catch up. */
  done: boolean;
  /** It has grown at all. */
  shot: boolean;
  /** The two shapes of what has grown: the stretch and its round end. */
  box: Shape | null;
  cap: Shape | null;
}

/** What has grown on a line that has done growing, for the leaves on it. */
export interface Grown {
  shape: DrawnShape;
  points: Vec[];
  from: Vec;
  way: Vec;
  length: number;
}

/** Which way a line goes on, or null if it doesn't grow: a dot, or a loop. */
export function wayOf(points: Vec[]): Vec | null {
  if (points.length < 2) return null;
  const total = pathLength(points);
  const last = points[points.length - 1];
  const gap = dist(points[0], last);
  if (total < 1e-3 || (gap < LOOP && gap < total / 3)) return null;
  let from = points[0];
  let back = STRETCH;
  for (let i = points.length - 1; i > 0; i--) {
    const d = dist(points[i], points[i - 1]);
    if (d >= back) {
      from = lerp(points[i], points[i - 1], back / d);
      break;
    }
    back -= d;
  }
  // Doubled back on itself, so that its last metre ends where it began: then the very last bit has to do.
  if (dist(from, last) < 0.05) from = points[points.length - 2];
  const far = dist(from, last);
  if (far < 1e-4) return null;
  const [x, y] = [(last[0] - from[0]) / far, (last[1] - from[1]) / far];
  if (Math.abs(y) < SNAP_SIN) return [Math.sign(x), 0];
  if (Math.abs(x) < SNAP_SIN) return [0, Math.sign(y)];
  return [x, y];
}

/** How far a line of this length may grow. */
export const mostOf = (points: Vec[]): number => Math.min(TIMES * pathLength(points), MOST);

export class Sprouts implements Part {
  /** Those that have yet to grow, or are at it, in the order they were drawn. */
  readonly growing: Sprout[] = [];
  /** Those that have. */
  readonly grown: Grown[] = [];
  /** What has happened so far that can be heard: lines that set out, how often one has ticked on its way, and lines that are done. */
  readonly count = { shoots: 0, stretches: 0, fullGrown: 0 };

  constructor(
    protected readonly game: Game,
    /** Whether something keeps lines out. */
    private readonly solid: (f: Fixture) => boolean,
    /** Whether a place is behind chicken wire, or in a cage. */
    private readonly fenced: (p: Vec) => boolean,
  ) {}

  // --------------------------------------------------------------- asking

  get busy(): boolean {
    return this.growing.length > 0;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return this.game.status !== 'ready' && this.growing.length > 0;
  }

  get notch(): string | number {
    return this.count.fullGrown;
  }

  /** The one that grows on this shape, if any. */
  of(shape: DrawnShape): Sprout | undefined {
    return this.growing.find((s) => s.shape === shape);
  }

  /** How much of what has grown there is to see (m): it comes smoothly, and its outline in pieces. */
  shown(s: Sprout): number {
    return s.wait > 0 ? s.before + (s.grown - s.before) * Math.min(1, s.since / s.wait) : s.grown;
  }

  /**
   * Where a line would get to if it were put on the board as it is now, with nothing moving: from the end of what is drawn to the
   * end of what grows. Null for what doesn't grow.
   */
  reachOf(line: Vec[]): { from: Vec; to: Vec } | null {
    const way = wayOf(line);
    if (!way) return null;
    const from = line[line.length - 1];
    const far = this.room(null, from, way, mostOf(line));
    return { from, to: [from[0] + way[0] * far, from[1] + way[1] * far] };
  }

  /** The same for one that is on the board: where it has got to, and where it will end if nothing gets in its way that isn't there now. */
  outlook(s: Sprout): { from: Vec; to: Vec } {
    const tip = this.tipOf(s, this.shown(s));
    const end = this.tipOf(s, s.grown);
    const { x, y } = s.body.getWorldVector(new Vec2(...s.way));
    const far = s.done ? 0 : this.room(s.body, end, [x, y], s.most - s.grown);
    return { from: tip, to: [end[0] + x * far, end[1] + y * far] };
  }

  /** Where its end is on the board, with so much grown. */
  private tipOf({ body, from, way }: Sprout, grown: number): Vec {
    const { x, y } = body.getWorldPoint(new Vec2(from[0] + way[0] * grown, from[1] + way[1] * grown));
    return [x, y];
  }

  // ------------------------------------------------------------ the engine

  /** Something has been drawn. It starts to grow when things move. */
  sow(shape: DrawnShape): void {
    if (shape.ink !== 'sprout' || shape.rope || this.game.gears?.mountedOn(shape.body)) return;
    const way = wayOf(shape.points);
    const most = mostOf(shape.points);
    if (!way || most < 1e-3) return;
    const from = shape.points[shape.points.length - 1];
    this.growing.push({ shape, body: shape.body, points: shape.points, from, way, most, grown: 0, before: 0, since: 0, wait: 0, hung: null, done: false, shot: false, box: null, cap: null });
  }

  /** Ahead of a physics step, and right before it: whatever else has a hand in how things move has none in what hangs. */
  before(_dt: number, _running: boolean): void {
    for (const s of [...this.growing]) {
      if (!this.tend(s)) this.letGo(s);
    }
  }

  after(_dt: number, _running: boolean): void {}

  /** One step of one line. False once it has done growing. */
  private tend(s: Sprout): boolean {
    // A cut leaves the shape with another line, and the bud may be on a body of its own now.
    if (s.shape.points !== s.points && !this.recut(s)) return false;
    const { shape, body } = s;
    if (shape.gone || shape.links || !body.isActive() || this.game.fires?.fuseOf(shape)) return false;
    if (!s.hung) {
      if (!body.isDynamic()) return false;
      const { x, y } = body.getPosition();
      s.hung = { x, y, a: body.getAngle() };
      body.setKinematic();
    }
    // Somebody has carried it off, or let it go.
    if (!hangsAt(body, s.hung)) return false;
    body.setLinearVelocity(new Vec2(0, 0));
    body.setAngularVelocity(0);
    body.setAwake(true);
    if (++s.since < s.wait) return true;
    if (s.done) return false;
    this.lengthen(s);
    return s.wait > 0;
  }

  /** Another piece, or as much of one as there is room for. */
  private lengthen(s: Sprout): void {
    const { body } = s;
    const want = Math.min(PIECE, s.most - s.grown);
    const { x, y } = body.getWorldVector(new Vec2(...s.way));
    const far = want > 1e-6 ? this.room(body, this.tipOf(s, s.grown), [x, y], want) : 0;
    s.before = s.grown;
    s.since = 0;
    // What can be seen of it takes this long to get there.
    s.wait = far < 1e-4 ? 0 : Math.max(1, Math.round((far / SPEED) * 60));
    if (far < want - 1e-6 || s.grown + far > s.most - 1e-6) s.done = true;
    if (!s.wait) return;
    if (!s.shot) this.count.shoots++;
    s.shot = true;
    s.grown += far;
    const to: Vec = [s.from[0] + s.way[0] * s.grown, s.from[1] + s.way[1] * s.grown];
    const box = new BoxShape(s.grown / 2, HALF, new Vec2((s.from[0] + to[0]) / 2, (s.from[1] + to[1]) / 2), Math.atan2(s.way[1], s.way[0]));
    const cap = new CircleShape(new Vec2(to[0], to[1]), HALF);
    const [stretch, end] = [s.box && fixtureOf(body, s.box), s.cap && fixtureOf(body, s.cap)];
    if (stretch && end) {
      // New shapes on the old fixtures, as mushrooms.ts does it: whatever lies on them goes on lying there.
      (stretch as unknown as { m_shape: Shape }).m_shape = box;
      (end as unknown as { m_shape: Shape }).m_shape = cap;
      body.setTransform(body.getPosition(), body.getAngle());
    } else {
      const like = body.getFixtureList()!;
      const mat = { friction: like.getFriction(), restitution: like.getRestitution(), filterGroupIndex: like.getFilterGroupIndex() };
      body.createFixture({ shape: box, density: 1, ...mat });
      body.createFixture({ shape: cap, density: 0, ...mat });
    }
    [s.box, s.cap] = [box, cap];
    // The same list, so that the picture of the line is not made anew ten times a second (render/sprout.ts paints what grows).
    if (s.points[s.points.length - 1] === s.from) s.points.push(to);
    else s.points[s.points.length - 1] = to;
    if (Math.floor(s.grown / (2 * PIECE)) > Math.floor(s.before / (2 * PIECE))) this.count.stretches++;
  }

  /**
   * How far the end of a line can go on from `tip`, up to `want` metres. As the pen looks ahead: three rays for the width of the line,
   * and then the place itself. `self` is not in its own way.
   */
  private room(self: Body | null, tip: Vec, [ux, uy]: Vec, want: number): number {
    const { world, level, height } = this.game;
    let far = want;
    // The edge of the board.
    if (ux > 0) far = Math.min(far, (BOARD_W - HALF - tip[0]) / ux);
    if (ux < 0) far = Math.min(far, (HALF - tip[0]) / ux);
    if (uy > 0) far = Math.min(far, (height - HALF - tip[1]) / uy);
    if (uy < 0) far = Math.min(far, (HALF - tip[1]) / uy);
    // Chicken wire.
    for (const r of level.noDraw ?? []) far = Math.min(far, wayInto(tip, [ux, uy], r) - GAP);
    if (!(far > 0)) return 0;
    const reach = far + HALF + GAP;
    for (const off of [0, HALF, -HALF]) {
      const from = new Vec2(tip[0] - uy * off, tip[1] + ux * off);
      let hit = 1;
      world.rayCast(from, new Vec2(from.x + ux * reach, from.y + uy * reach), (f, _point, _normal, fraction) => {
        if (f.getBody() === self || !this.solid(f)) return -1;
        hit = fraction;
        return fraction;
      });
      far = Math.min(far, hit * reach - HALF - GAP);
    }
    if (!(far > 0)) return 0;
    // What the rays have passed on either side of, and a cage.
    const end: Vec = [tip[0] + ux * far, tip[1] + uy * far];
    if (this.fenced(end)) return 0;
    let clear = true;
    const probes = [end, [end[0] + ux * HALF, end[1] + uy * HALF]].map(([px, py]) => new Vec2(px, py));
    world.queryAABB(new AABB(new Vec2(end[0] - HALF, end[1] - HALF), new Vec2(end[0] + HALF, end[1] + HALF)), (f) => {
      if (f.getBody() === self || !this.solid(f) || !probes.some((p) => f.testPoint(p))) return true;
      clear = false;
      return false;
    });
    return clear ? far : 0;
  }

  /** After a cut: go on with the part that has the bud. False if there is none. */
  private recut(s: Sprout): boolean {
    const tip = s.points[s.points.length - 1];
    const old = s.body;
    // Every half has the frame of the whole, until the next step (snips.ts).
    const heir = this.game.drawn.find((d) => !d.gone && !d.links && d.ink === 'sprout' && d.points.length > 1 && dist(d.points[d.points.length - 1], tip) < 1e-6 && hangsAt(d.body, { x: old.getPosition().x, y: old.getPosition().y, a: old.getAngle() }, false));
    if (!heir) return false;
    // What has grown so far is part of its line now, and it grows on from the end of that, no further than it would have got.
    Object.assign(s, { shape: heir, body: heir.body, points: heir.points, from: heir.points[heir.points.length - 1], most: s.most - s.grown, grown: 0, before: 0, box: null, cap: null });
    if (s.hung && heir.body !== old) {
      // The part without the bud drops, and the other hangs where it is.
      if (old.isKinematic()) free(old);
      heir.body.setKinematic();
    }
    return true;
  }

  /** It has done growing: a line like any other from here on. */
  private letGo(s: Sprout): void {
    const { game } = this;
    const { shape, body } = s;
    this.growing.splice(this.growing.indexOf(s), 1);
    // Only what is still this one's own. Whoever has taken it away has seen to the rest.
    const own = shape.points === s.points && !shape.gone;
    if (own && s.grown > 0) {
      // A list of its own at last, which tells the painter to make its picture anew.
      shape.points = [...s.points];
      this.grown.push({ shape, points: shape.points, from: s.from, way: s.way, length: s.grown });
      if (!game.fires?.fuseOf(shape)) {
        game.pond?.reshape(body, shape.points, HALF, shape.ink);
        game.belts?.addDrawn(body, shape.points);
      }
    }
    if (s.shot) this.count.fullGrown++;
    if (!s.hung || !hangsAt(body, s.hung)) return;
    free(body);
    // A pin was made for the weight it had then.
    for (const pin of game.pins) {
      if (pin.joint.getBodyB() !== body) continue;
      const joint = pin.joint as RevoluteJoint;
      const mass = body.getMass();
      const arm = Vec2.distance(body.getLocalCenter(), joint.getLocalAnchorB());
      const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared() + mass * arm * arm;
      joint.setMaxMotorTorque(PIN_FRICTION * gravityOf(game.level) * Math.sqrt(mass * inertia));
    }
  }

  /** Free play goes on with another board, of which `twin` finds the bodies. What was growing grows on. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Sprouts;
    Object.assign(this.count, old.count);
    const now = (shape: DrawnShape) => this.game.drawn.find((d) => d.body === twin(shape.body));
    for (const g of old.grown) {
      const shape = now(g.shape);
      if (shape && shape.points === g.points) this.grown.push({ ...g, shape });
    }
    for (const s of old.growing) {
      const shape = now(s.shape);
      if (!shape || shape.points !== s.points) continue;
      // The copy is loose, and hangs again from the next step on.
      this.growing.push({ ...s, shape, body: shape.body, hung: null });
    }
  }
}

/** Let a body that hangs fall, from rest. What leans on it has to notice. */
function free(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  body.setDynamic();
  body.setLinearVelocity(new Vec2(0, 0));
  body.setAngularVelocity(0);
  body.setAwake(true);
}

/** Whether a body is where it was hung up, and still hangs. */
function hangsAt(body: Body, { x, y, a }: { x: number; y: number; a: number }, held = true): boolean {
  const at = body.getPosition();
  return (!held || body.isKinematic()) && at.x === x && at.y === y && body.getAngle() === a;
}

function fixtureOf(body: Body, shape: Shape): Fixture | null {
  for (let f = body.getFixtureList(); f; f = f.getNext()) if (f.getShape() === shape) return f;
  return null;
}

/** How far it is from p along a direction to where that gets into a rectangle. Infinite if it never does, and 0 inside of it. */
function wayInto([px, py]: Vec, [ux, uy]: Vec, r: { x: number; y: number; w: number; h: number }): number {
  let [lo, hi] = [0, Infinity];
  for (const [p, u, min, max] of [[px, ux, r.x, r.x + r.w], [py, uy, r.y, r.y + r.h]]) {
    if (Math.abs(u) < 1e-9) {
      if (p < min || p > max) return Infinity;
      continue;
    }
    const [a, b] = [(min - p) / u, (max - p) / u];
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  return lo <= hi ? lo : Infinity;
}

/** What a screen reader is told about it. */
export const describeSprouts = (): string =>
  `A line in growing ink keeps growing the way you drew it, by up to ${TIMES} times its length and ${MOST} metres at most, until something is in its way. It hangs where you drew it while it grows, and then it falls. What grows costs no ink.`;
