import { AABB, BoxShape, CircleShape, Vec2, testOverlap } from 'planck';
import type { Body, Fixture, World } from 'planck';
import { isSlick } from './coat';
import { REACH, STEM, climb, gapTo, isClear, offFrom, solid, type Solid, type Tip, type Yardstick } from './climb';
import type { DrawnShape, Pin } from './engine';
import { FUSE_SPEED, SPOT_BURN } from './fire';
import { dist, lerp, pathLength, turnAngle } from './geometry';
import type { Geysers } from './geyser';
import { isGrain } from './grain';
import type { Honey } from './honey';
import { heldTo, undoJoint } from './joints';
import type { Ropes } from './rope';
import { HALF, SHARP_TURN, bodiesOf } from './stroke';
import { BOARD_W, type LevelDef, type PieceDef, type Rect, type Vec } from './types';

/**
 * Vines. The engine calls `after` behind every physics step; levels without a `vine` never create a Vines at all.
 *
 * The rules, so that a player can plan around them:
 *  - The first drop of water wakes the seed, be it from a can (cans.ts), a geyser, a pond or a flood. The vine grows a metre a second.
 *  - By itself it stands a metre high at the most, and then it waits. It takes hold of whatever it comes across that keeps still, be it nailed
 *    down, lying there or drawn, and follows that upwards. It never grows down.
 *  - At the end of that, or where it only goes on level, it reaches for the next thing within a metre above it. If there is nothing, it
 *    follows the level, by the shorter way. And at the very end, or on top of something that leads nowhere, it stretches up that last metre
 *    by itself.
 *  - It gets no hold on ice, on dots, on anything that moves, turns or rolls, on animals, or on the floor and the walls.
 *  - Up is up for the plant: neither a board that is tipped nor an upside-down zone on the way makes any difference. But one that is
 *    planted in such a zone grows downwards.
 *  - What has grown is wood, and stays where it is, whatever becomes of what it grew along. It is as solid as a shelf, and part of its pot.
 *  - It pushes nothing aside: where there is no room it goes round, or waits.
 *  - Fire runs along it as along a line, and scissors cut it. What has no root any more withers, and a vine that has been cut or burnt grows no more.
 * The way it goes is worked out in climb.ts.
 */

/** Metres a second. */
export const GROWS = 1;
/** From the first drop until the sprout shows (steps). */
const SPROUT = 24;
/** Where there is no way on, it looks again after so many steps. */
const LOOK_AGAIN = 8;
/** What keeps still, give or take this much (m/s, or 1/s for turning). */
const STILL = 0.25;
/** How long what is cut off can be seen to wither, and the flower to open (steps). */
export const WITHERS = 60;
export const BLOOMS = 40;
/** The way it would go is worked out anew this often while things move (steps). */
const PLAN_AGAIN = 30;
/** What is this close to a bit of vine (m) is fixed to that. */
const TIED = 0.25;
/** A bit that has been put out can't catch fire again for this long (s). */
const DAMP = 2;
/** So much of the way it grew by makes a rustle (m). */
const RUSTLE = 0.6;

/** One stretch of a vine that is there for good, or until something gets at it. */
export interface Part {
  a: Vec;
  b: Vec;
  fixtures: Fixture[];
  /** `Vines.time` when it caught fire. */
  litAt: number | null;
  /** Wet until then. */
  damp: number;
}

export interface Vine {
  def: PieceDef;
  body: Body;
  up: 1 | -1;
  /** Steps since the first drop, or null as long as it is dry. */
  since: number | null;
  /** From the root up. */
  parts: Part[];
  /** Where it comes out of the pot. */
  foot: Vec;
  /** All of the way so far, from there to its tip, and how long that is. */
  stem: Vec[];
  long: number;
  tip: Tip;
  /** The stretch it is growing right now, and how much of that is there, 0..1. It is still soft, and gets in nobody's way. */
  next: Tip | null;
  done: number;
  /** It has been cut or burnt, and grows no more. */
  stunted: boolean;
  /** `Vines.steps` when it was fully grown. */
  grownAt: number | null;
  /** Steps until it looks for a way again. */
  rest: number;
  plan: { key: string; way: Vec[] };
}

export interface Withered {
  points: Vec[];
  step: number;
}

/** What Vines needs of the game. */
interface Board {
  readonly world: World;
  readonly level: Pick<LevelDef, 'upside'>;
  readonly height: number;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly pins: Pin[];
  readonly pond: { readonly water: Rect[] } | null;
  readonly geysers: Geysers | null;
  readonly ropes: Ropes | null;
  readonly honey: Honey | null;
  readonly yard: { look(): void } | null;
}

/** What a vine can't hold on to, apart from what is slippery or on the move. */
const isNoHold = (def: PieceDef): boolean => !['box', 'poly', 'cup', 'plank'].includes(def.shape.kind) || isSlick(def) || Boolean(def.fire || def.blooms);

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 0.9, h: 0.7 });
const inside = ([x, y]: Vec, r: Rect) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

export class Vines {
  readonly vines: Vine[] = [];
  readonly withered: Withered[] = [];
  /** Physics steps, which run on after the attempt is over, and the same in seconds. */
  steps = 0;
  time = 0;
  /** How often each of these has happened, for the sounds: a seed woken, a bit of growth, one fully grown, and one cut through. */
  readonly count = { sprouts: 0, rustles: 0, blooms: 0, vineCuts: 0 };

  /** In the palette, where it shows a sprout right away and no way that it would go. */
  pictured = false;

  private readonly noHold = new Set<Body>();
  /** Something has moved since the plans were made. */
  private stale = false;
  /** Steps for which a new plan is still to be painted. */
  private fresh = 0;

  constructor(private readonly board: Board) {
    const pieces = new Map(board.pieces.map((p) => [p.body, p.def]));
    // Not on the floor and the walls either.
    for (let b = board.world.getBodyList(); b; b = b.getNext()) if (!pieces.has(b) || isNoHold(pieces.get(b)!)) this.noHold.add(b);
    for (const { def, body } of board.pieces) if (def.vine) this.vines.push(this.plant(def, body));
  }

  private plant(def: PieceDef, body: Body): Vine {
    const at = body.getWorldPoint(new Vec2(0, sizeOf(def).h / 2));
    const out = body.getWorldVector(new Vec2(0, 1));
    const foot: Vec = [at.x, at.y];
    const up = (this.board.level.upside ?? []).some((r) => inside(foot, r)) ? -1 : 1;
    return {
      def, body, up, since: null, parts: [], foot, stem: [foot], long: 0, tip: { at: foot, dir: [out.x, out.y], loose: 0, left: null },
      next: null, done: 0, stunted: false, grownAt: null, rest: 0, plan: { key: '', way: [] },
    };
  }

  // --------------------------------------------------------------- asking

  private of(body: Body): Vine | undefined {
    return this.vines.find((v) => v.body === body);
  }

  isGrown(body: Body): boolean {
    return this.vines.some((v) => v.body === body && v.grownAt !== null && !v.stunted);
  }

  /** For what a vine can touch without either of them being able to move, which the physics engine keeps no account of: corn, for one. */
  touches(a: Body, b: Body): boolean {
    const pot = this.of(a) ?? this.of(b);
    const other = pot?.body === a ? b : a;
    if (!pot || other === pot.body || other.isDynamic()) return false;
    for (let f = other.getFixtureList(); f; f = f.getNext()) {
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      for (const p of pot.parts) {
        for (const g of p.fixtures) {
          const box = g.getAABB(0);
          if (box.lowerBound.x > hi.x || box.upperBound.x < lo.x || box.lowerBound.y > hi.y || box.upperBound.y < lo.y) continue;
          if (testOverlap(g.getShape(), 0, f.getShape(), 0, pot.body.getTransform(), other.getTransform())) return true;
        }
      }
    }
    return false;
  }

  /** All that is alight, for fire to spread from. */
  get burning(): Fixture[] {
    return this.vines.flatMap((v) => v.parts.flatMap((p) => (p.litAt === null ? [] : p.fixtures)));
  }

  /** Is this the pot of a vine that fire can get at? */
  has(body: Body): boolean {
    return this.vines.some((v) => v.body === body && v.parts.length > 0);
  }

  /** True while one is growing or burning, so the board has not settled yet. One that is waiting for something to hold on to is at rest. */
  get busy(): boolean {
    return this.vines.some((v) => (v.since !== null && v.grownAt === null && !v.stunted && (v.since < SPROUT || v.next !== null)) || v.parts.some((p) => p.litAt !== null));
  }

  /** True while there is something new to paint that is none of the board's business. */
  get stirring(): boolean {
    return this.fresh > 0 || this.withered.some((w) => this.steps - w.step < WITHERS) || this.vines.some((v) => v.grownAt !== null && this.steps - v.grownAt < BLOOMS);
  }

  // --------------------------------------------------------------- water

  /** A drop has fallen on this fixture (cans.ts). */
  wet(fixture: Fixture): void {
    const v = this.of(fixture.getBody());
    if (!v) return;
    this.wake(v);
    const part = v.parts.find((p) => p.fixtures.includes(fixture));
    if (part) this.quench(part);
  }

  private wake(v: Vine): void {
    if (v.since !== null) return;
    v.since = 0;
    this.count.sprouts++;
  }

  private quench(p: Part): void {
    p.litAt = null;
    p.damp = this.time + DAMP;
  }

  // -------------------------------------------------------- fire and blades

  /** Something alight has got to this fixture. */
  light(fixture: Fixture): void {
    const v = this.of(fixture.getBody());
    const part = v?.parts.find((p) => p.fixtures.includes(fixture));
    if (part) this.catchFire(v!, part);
  }

  private catchFire(v: Vine, p: Part): void {
    if (p.litAt !== null || p.damp > this.time || this.isUnder(p)) return;
    p.litAt = this.time;
    v.stunted = true;
    v.next = null;
  }

  private isUnder({ a, b }: Part): boolean {
    return (this.board.pond?.water ?? []).some((r) => inside(lerp(a, b, 0.5), r));
  }

  /** Whether anything of a vine lies across the line from a to b. */
  isAcross(a: Vec, b: Vec): boolean {
    return this.across(a, b).length > 0;
  }

  /** And where: each vine once, as that is all it takes. */
  across(a: Vec, b: Vec): Vec[] {
    return this.vines.map((v) => v.parts.map((p) => cross(p, a, b)).find(Boolean)).filter((at) => at != null);
  }

  /** Scissors close along the line from a to b (snips.ts). Tells where they got something. */
  snip(a: Vec, b: Vec): Vec[] {
    return this.vines.flatMap((v) => {
      const i = v.parts.findIndex((p) => cross(p, a, b));
      if (i < 0) return [];
      const at = cross(v.parts[i], a, b)!;
      this.count.vineCuts++;
      v.stunted = true;
      v.next = null;
      this.lose(v, v.parts.slice(i), true);
      return [at];
    });
  }

  /** These are gone, and whatever was fixed to them or lay on them is on its own. */
  private lose(v: Vine, lost: Part[], wither: boolean): void {
    if (!lost.length) return;
    const { board } = this;
    const { body } = v;
    const far = (p: Vec, parts: Part[]) => Math.min(...parts.map(({ a, b }) => gapTo(p, solid([a, b], 0, true)).d));
    const kept = v.parts.filter((p) => !lost.includes(p));
    const { w, h } = sizeOf(v.def);
    const goes = ([x, y]: Vec): boolean => {
      if (Math.abs(x) < w / 2 + 0.05 && Math.abs(y) < h / 2 + 0.05) return false;
      const p = body.getWorldPoint(new Vec2(x, y));
      const d = far([p.x, p.y], lost);
      return d < TIED && d < far([p.x, p.y], kept);
    };
    for (const { joint, at } of heldTo(board, body)) if (goes(at)) undoJoint(board, joint, body);
    board.honey?.split(body, (at) => (goes(at) ? null : body));
    for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
    for (const p of lost) for (const f of p.fixtures) body.destroyFixture(f);
    if (wither) this.withered.push({ points: [lost[0].a, ...lost.map((p) => p.b)], step: this.steps });
    if (this.withered.length > 6) this.withered.shift();
    v.parts = kept;
    v.stem = [v.foot, ...kept.map((p) => p.b)];
    v.long = pathLength(v.stem);
    board.yard?.look();
  }

  // ----------------------------------------------------------- simulation

  /** After a physics step. Once the attempt is over (`running` is false) nothing grows any more. */
  after(dt: number, running: boolean): void {
    this.steps++;
    this.time += dt;
    if (this.fresh) this.fresh--;
    for (const v of this.vines) {
      if (v.since === null && this.isSoaked(v)) this.wake(v);
      for (const p of v.parts) if (p.litAt !== null && this.board.geysers?.reaches(lerp(p.a, p.b, 0.5), 2 * STEM)) this.quench(p);
      if (running) this.grow(v, dt);
      this.burn(v);
    }
    if (running && this.steps % PLAN_AGAIN === 0) this.look();
  }

  private isSoaked({ body }: Vine): boolean {
    if (this.board.geysers?.wets(body)) return true;
    const water = this.board.pond?.water;
    if (!water?.length) return false;
    const { lowerBound: lo, upperBound: hi } = body.getFixtureList()!.getAABB(0);
    return water.some((r) => lo.x < r.x + r.w && hi.x > r.x && lo.y < r.y + r.h - 0.04 && hi.y > r.y + 0.04);
  }

  private grow(v: Vine, dt: number): void {
    if (v.since === null || v.stunted || v.grownAt !== null) return;
    if (v.since++ < SPROUT) return;
    if (!v.next) {
      if (v.rest-- > 0) return;
      v.next = climb(this.yardFor(v), v.tip, v.stem);
      v.done = 0;
      if (!v.next) {
        v.rest = LOOK_AGAIN;
        return;
      }
    }
    const { at } = v.next;
    const far = dist(v.tip.at, at);
    v.done += (GROWS * dt) / far;
    const most = v.def.vine!;
    const last = v.long + far * v.done >= most - 1e-6;
    if (v.done < 1 && !last) return;
    // The last bit is only as long as it takes.
    const to = v.done < 1 ? lerp(v.tip.at, at, v.done) : at;
    // Something may have got in the way since it set out.
    if (!this.hasRoom(v, to)) {
      v.next = null;
      v.rest = LOOK_AGAIN;
      return;
    }
    const was = Math.floor(v.long / RUSTLE);
    v.parts.push(this.harden(v, v.tip.at, to));
    v.stem.push(to);
    v.long += dist(v.tip.at, to);
    v.tip = v.done < 1 ? { ...v.next, at: to } : v.next;
    v.next = null;
    this.stale = true;
    this.board.yard?.look();
    if (Math.floor(v.long / RUSTLE) > was) this.count.rustles++;
    if (last) {
      v.grownAt = this.steps;
      this.count.blooms++;
    } else {
      v.next = climb(this.yardFor(v), v.tip, v.stem);
      v.done = 0;
    }
  }

  private hasRoom(v: Vine, to: Vec): boolean {
    const solids = this.near(v, to, STEM * 2 + dist(v.tip.at, to));
    return isClear(v.tip.at, to, solids.filter((s) => !s.pot || v.stem.length > 2));
  }

  /** A stretch of vine turns to wood. */
  private harden(v: Vine, a: Vec, b: Vec): Part {
    const { body } = v;
    const mat = { friction: 0.6, restitution: 0.05, density: 0 };
    const here = (p: Vec) => body.getLocalPoint(new Vec2(...p));
    const [p, q] = [here(a), here(b)];
    const middle = new Vec2((p.x + q.x) / 2, (p.y + q.y) / 2);
    const fixtures = [body.createFixture({ shape: new BoxShape(dist(a, b) / 2, STEM, middle, Math.atan2(q.y - p.y, q.x - p.x)), ...mat })];
    const before = v.stem.at(-2);
    // Sharp bends are rounded, as on a line (stroke.ts), and so is the tip.
    if (before && turnAngle(before, a, b) > SHARP_TURN) fixtures.push(body.createFixture({ shape: new CircleShape(p, STEM), ...mat }));
    return { a, b, fixtures, litAt: null, damp: 0 };
  }

  private burn(v: Vine): void {
    if (!v.parts.some((p) => p.litAt !== null)) return;
    v.parts.forEach((p, i) => {
      if (p.litAt === null) return;
      if (this.isUnder(p)) return this.quench(p);
      if (this.time < p.litAt + dist(p.a, p.b) / FUSE_SPEED - 1e-9) return;
      for (const n of [v.parts[i - 1], v.parts[i + 1]]) if (n && dist(n.a, p.b) * dist(n.b, p.a) < 1e-9) this.catchFire(v, n);
    });
    this.lose(v, v.parts.filter((p) => p.litAt !== null && this.time - p.litAt >= SPOT_BURN - 1e-9), false);
    // What is past a gap has no root. Once nothing burns there any more, it withers.
    const gap = v.parts.findIndex((p, i) => dist(p.a, i ? v.parts[i - 1].b : v.foot) > 1e-6);
    if (gap >= 0 && !v.parts.slice(gap).some((p) => p.litAt !== null)) this.lose(v, v.parts.slice(gap), true);
  }

  // ------------------------------------------------------------ the way up

  private yardFor(v: Vine, extra: Solid[] = []): Yardstick {
    const slippery = new Set(this.board.drawn.filter((d) => (d.ink === 'ice' || d.points.length < 2) && !d.gone).flatMap(bodiesOf));
    const { height } = this.board;
    // One look round is all it takes most of the time. If it has to look far ahead, it is quicker to know the whole board.
    let looked = extra.length > 0;
    let all: Solid[] | null = null;
    return {
      up: v.up,
      height,
      near: (at, reach) => {
        if (!looked) {
          looked = true;
          return this.near(v, at, reach, slippery);
        }
        all ??= [...this.near(v, [BOARD_W / 2, height / 2], height, slippery), ...extra];
        return all.filter((s) => offFrom(at, s) < reach);
      },
    };
  }

  private near(v: Vine, [x, y]: Vec, reach: number, slippery?: Set<Body>): Solid[] {
    const out: Solid[] = [];
    this.board.world.queryAABB(new AABB(new Vec2(x - reach, y - reach), new Vec2(x + reach, y + reach)), (f) => {
      const body = f.getBody();
      if (f.isSensor() || !body.isActive() || isGrain(body)) return true;
      const pot = body === v.body;
      // Its own stem is seen to by itself (see `stem` in climb.ts).
      if (pot && f.getNext()) return true;
      const s = f.getShape() as unknown as { m_p?: Vec2; m_radius: number; m_vertices?: Vec2[] };
      const pts = (s.m_vertices ?? [s.m_p!]).map((p): Vec => {
        const w = body.getWorldPoint(p);
        return [w.x, w.y];
      });
      out.push(solid(pts, s.m_vertices ? 0 : s.m_radius, !pot && !this.noHold.has(body) && !slippery?.has(body) && isStill(body), pot, !isStill(body)));
      return true;
    });
    return out;
  }

  /** The way this vine would go from here if everything stayed as it is, from its tip on. `lines` are on their way onto the board. */
  route(v: Vine, lines: Vec[][] = []): Vec[] {
    if (v.stunted || v.grownAt !== null) return [];
    const key = `${this.steps - (this.steps % PLAN_AGAIN)}|${v.stem.length}|${this.board.drawn.length}|${lines.map((l) => l.length).join()}`;
    if (v.plan.key === key) return v.plan.way;
    v.plan = { key, way: this.scout(v, lines) };
    return v.plan.way;
  }

  private scout(v: Vine, lines: Vec[][]): Vec[] {
    const extra = lines.flatMap((l) => (l.length > 1 ? l.slice(1).map((b, i) => solid([l[i], b], HALF, true)) : []));
    const yard = this.yardFor(v, extra);
    const trail = [...v.stem];
    const way = [v.tip.at];
    let t: Tip | null = v.tip;
    for (let left = v.def.vine! - v.long; left > 1e-6; ) {
      t = climb(yard, t, trail);
      if (!t) break;
      const far = dist(way[way.length - 1], t.at);
      const to = far > left ? lerp(way[way.length - 1], t.at, left / far) : t.at;
      way.push(to);
      trail.push(to);
      left -= far;
    }
    return way;
  }

  /** While things move, the way ahead changes. */
  private look(): void {
    if (!this.vines.some((v) => !v.stunted && v.grownAt === null)) return;
    const moving = this.board.pieces.some((p) => isMoving(p.body)) || this.board.drawn.some((d) => !d.gone && bodiesOf(d).some(isMoving));
    if (moving || this.stale) this.fresh = 2;
    this.stale = moving;
  }

  // ----------------------------------------------------------- free play

  /** Grow on from another board, where `twin` finds the body here for one from there. A pot that has been moved starts anew. */
  adopt(old: Vines, twin: (body: Body) => Body | undefined): void {
    this.steps = old.steps;
    this.time = old.time;
    Object.assign(this.count, old.count);
    this.withered.push(...old.withered);
    for (const v of this.vines) {
      const was = old.vines.find((o) => twin(o.body) === v.body);
      if (!was) continue;
      const { since, long, tip, next, done, stunted, grownAt, rest } = was;
      for (const p of was.parts) {
        const part = this.harden(v, p.a, p.b);
        v.parts.push({ ...part, litAt: p.litAt, damp: p.damp });
        v.stem.push(p.b);
      }
      Object.assign(v, { since, long, tip, next, done, stunted, grownAt, rest, stem: [...was.stem] });
    }
    this.board.yard?.look();
  }
}

function isStill(body: Body): boolean {
  if (body.isStatic()) return true;
  return body.getLinearVelocity().length() < STILL && Math.abs(body.getAngularVelocity()) < STILL;
}

const isMoving = (body: Body): boolean => !body.isStatic() && body.isAwake() && body.isActive();

/** Where a stretch crosses the line from a to b. */
function cross({ a: p, b: q }: Part, a: Vec, b: Vec): Vec | null {
  const side = ([x, y]: Vec, o: Vec, d: Vec) => (x - o[0]) * (d[1] - o[1]) - (y - o[1]) * (d[0] - o[0]);
  const [dp, dq] = [side(p, a, b), side(q, a, b)];
  if (dp > 0 === dq > 0 || side(a, p, q) > 0 === side(b, p, q) > 0) return null;
  return lerp(p, q, dp / (dp - dq));
}

/** What a screen reader is told about them. */
export function describeVines({ vines }: Vines): string {
  const one = vines.length === 1;
  const long = one ? `a vine up to ${vines[0].def.vine} ${vines[0].def.vine === 1 ? 'metre' : 'metres'} long grows` : `vines up to ${vines.map((v) => v.def.vine).join(' and ')} metres long grow`;
  return `There ${one ? 'is a pot with a seed' : `are ${vines.length} pots with seeds`} in it. Once water has got to ${one ? 'it' : 'them'}, ${long} out of ${one ? 'it' : 'them'}, up along whatever there is to hold on to. By itself a vine gets no further than ${REACH} metre.`;
}
