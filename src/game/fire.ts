import { AABB, BoxShape, CircleShape, Distance, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { DrawnShape, Pin, PieceInstance, Pose } from './engine';
import { dist, lerp, nearestOnPath, pathLength, turnAngle } from './geometry';
import type { Geysers } from './geyser';
import type { Honey } from './honey';
import { heldTo, jointsOn, moveJoint, undoJoint } from './joints';
import type { Motors } from './motorInk';
import type { Mushrooms } from './mushrooms';
import type { Paint } from './paint';
import type { Pond } from './pond';
import type { Rockets } from './rockets';
import type { Rope, Ropes } from './rope';
import type { Snow } from './snow';
import { dotOf, halfOf } from './nibs';
import { DRAWN_DAMPING, HALF, SHARP_TURN, bodiesOf } from './stroke';
import { ownScale } from './turns';
import type { Vines } from './vines';
import type { InkChoice, PieceDef, Vec } from './types';

/**
 * Fire. The engine calls `before` and `after` around every physics step; levels with nothing on `fire` never
 * create a Fires at all, and nothing on them can be lit.
 *
 * The rules, kept to what a player can guess:
 *  - What is alight lights what it touches. Its flames stand a little way above it, and count as well.
 *  - A drawn line is a fuse. Fire runs along it from where it was lit, both ways, a metre every second, and
 *    leaves nothing behind. Burnt through in the middle, it falls in two. Rope burns the same.
 *  - Ice doesn't burn. A balloon goes pop.
 *  - A piece that `burns` takes a moment to catch, burns for that long, and is gone.
 *  - Water puts out whatever gets into it. What sits dry in a boat goes on burning.
 *  - A bird that touches anything alight ends the attempt.
 *  - A firefly (daynight.ts) is a fire that comes on by night, and that no bird minds.
 *  - Rockets are in rockets.ts. Here they are lit, and light what is in their flame.
 */

/** How fast fire runs along a line (m/s), and how long any one spot of it is alight (s). */
export const FUSE_SPEED = 1;
export const SPOT_BURN = 1.5;
/** A line that catches fire is cut into bits of this length (m), and into no more than this many. */
const BIT = 0.25;
const MOST_BITS = 90;
/** A line whose ends are this close together is a ring, and fire goes round it. */
const RING_GAP = 0.3;
/** A piece has to be in the flames for this long (s) before it burns. Lines catch at once. */
export const CATCH = 0.4;
/** Closer than this to something alight (m) is touching it. A line drawn right up to a fire leaves less than this. */
const HEAT = 0.12;
/** Anything deeper in the water than this (m) is wet. */
const DAMP = 0.04;
/** A bit of line this close (m) to the jet of a geyser is wet, too. */
const SPRAY = 0.15;
/** How long a puff of smoke or steam hangs about (s). */
export const PUFF_TIME = 1.1;
/** Something that goes on burning can be heard this often (s). */
const CRACKLE = 0.8;

export type Bird = 'hen' | 'chick' | 'egg';

/** A level's own piece that is on fire, or could be. */
export interface Kindling {
  def: PieceDef;
  body: Body;
  prev: Pose;
  /** Burns for ever, unless it gets wet. */
  forever: boolean;
  /** `Fires.time` when it caught fire. Null when it is not alight. */
  litAt: number | null;
  /** How long it has been in the flames of something else (s). */
  warm: number;
  /** Seconds of burning left in it, and that as a share of all it had. */
  left: number;
  /** Has been in the water. A fire that burns for ever doesn't start again. */
  doused: boolean;
  burnt: boolean;
}

/** One bit of a drawn line, or one link of a rope. */
export interface Bit {
  /** In the frame of its body. Two points or more, or one for a dot. */
  points: Vec[];
  length: number;
  body: Body;
  fixtures: Fixture[];
  litAt: number | null;
  /** Has been alight, whether or not it still is. */
  charred: boolean;
  burnt: boolean;
  /** It has got some water, and can't be lit again until then. */
  damp?: number;
}

/** What is still in one piece of a line that has been alight: a run of bits on one body. */
export interface Part {
  body: Body;
  prev: Pose;
  bits: Bit[];
}

/** A drawn shape that is or has been alight. */
export interface Fuse {
  shape: DrawnShape;
  bits: Bit[];
  /** For a closed ring: its first and last bit, which touch. */
  seam: [Bit, Bit] | null;
  /** Empty once there is nothing left, and for rope, which has `ropes` instead. */
  parts: Part[];
  ropes: Rope[];
}

export interface Puff {
  at: Vec;
  time: number;
  kind: 'smoke' | 'steam' | 'pop';
  /** Metres across, more or less. */
  size: number;
}

/** What Fires needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly pins: Pin[];
  readonly pond: Pond | null;
  readonly ropes: Ropes | null;
  readonly honey: Honey | null;
  readonly snow: Snow | null;
  readonly rockets: Rockets | null;
  readonly mushrooms: Mushrooms | null;
  readonly motors: Motors | null;
  readonly paint: Paint | null;
  readonly geysers: Geysers | null;
  readonly vines: Vines | null;
  readonly level: { free?: boolean };
}

/** Told of something solid in a flame, and where on it. */
export type Found = (other: Fixture, at: Vec) => void;

/** Which bird a piece is, if any. A ball with no skin is a hen, unless it is made of iron or fire, or is a key, a firefly or a drop of ink. */
export function birdOf(def: PieceDef): Bird | null {
  if (def.shape.kind !== 'ball' || def.metal || def.fire || def.planet || def.key || def.firefly || def.inkDrop || def.rival) return null;
  const skin = def.skin ?? 'hen';
  return skin === 'hen' || skin === 'chick' || skin === 'egg' ? skin : null;
}

/** How far flames stand above what is burning (m). They are painted this high, and can be felt that far. */
export function flameOf(def: PieceDef): number {
  const { shape } = def;
  if (def.firefly) return 0.05;
  if (!def.fire) return 0.35;
  return shape.kind === 'ball' ? 0.2 + shape.r * 0.4 : shape.kind === 'box' ? Math.min(0.6, 0.25 + shape.w * 0.25) : 0.35;
}
export const LINE_FLAME = 0.22;

export class Fires {
  readonly kindling: Kindling[] = [];
  readonly fuses: Fuse[] = [];
  readonly puffs: Puff[] = [];
  /** The first bird to touch the fire ends the attempt, so there is only ever one. */
  scorched: { def: PieceDef; bird: Bird; body: Body; at: number } | null = null;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { lit: 0, crackle: 0, quenched: 0, popped: 0 };

  private readonly byBody = new Map<Body, Kindling>();
  private readonly birds = new Map<Body, { def: PieceDef; bird: Bird }>();
  private readonly byShape = new Map<DrawnShape, Fuse>();
  private burningFor = 0;

  constructor(private readonly board: Board) {
    for (const { def, body, prev } of board.pieces) {
      const bird = birdOf(def);
      // Where nothing can be lost, eggs just lie there.
      if (bird && !(bird === 'egg' && board.level.free)) this.birds.set(body, { def, bird });
      else if (def.fire || def.firefly || (def.burns && !def.metal && def.shape.kind !== 'ball')) {
        const forever = Boolean(def.fire || def.firefly);
        const k: Kindling = { def, body, prev, forever, litAt: null, warm: 0, left: def.burns ?? Infinity, doused: false, burnt: false };
        this.kindling.push(k);
        this.byBody.set(body, k);
        if (!forever || def.firefly) continue;
        if (this.isWet(k)) k.doused = true;
        else k.litAt = 0;
      }
    }
  }

  // --------------------------------------------------------------- asking

  isBurning(body: Body): boolean {
    const k = this.byBody.get(body);
    return Boolean(k && k.litAt !== null && body.isActive());
  }

  /** Has it burnt away? It is off the board then, and nothing else is true of it. */
  isBurnt(body: Body): boolean {
    return this.byBody.get(body)?.burnt ?? false;
  }

  /** There is a second one of this (clones.ts). Neither is alight. */
  doubled(from: Body, { def, body, prev }: Pick<Kindling, 'def' | 'body' | 'prev'>): void {
    const was = this.byBody.get(from);
    if (!was) return;
    const k: Kindling = { ...was, def, body, prev };
    this.kindling.push(k);
    this.byBody.set(body, k);
  }

  fuseOf(shape: DrawnShape): Fuse | undefined {
    return this.byShape.get(shape);
  }

  /** True if there is a fire here that burns for ever. */
  get flickering(): boolean {
    return this.kindling.some((k) => k.forever && k.litAt !== null);
  }

  /** True while something is burning that will be gone, so the board has not settled yet. */
  get busy(): boolean {
    return (
      this.kindling.some((k) => !k.forever && (k.litAt !== null || k.warm > 0) && k.body.isActive()) ||
      this.fuses.some((f) => f.bits.some((b) => b.litAt !== null))
    );
  }

  /** True while there is smoke in the air that has to be painted. */
  get smoking(): boolean {
    return this.puffs.some((p) => this.time - p.time < PUFF_TIME) || Boolean(this.scorched && this.time - this.scorched.at < PUFF_TIME);
  }

  /** Night has fallen, or a new day has begun (daynight.ts). A firefly that has been in the water stays dark. */
  glow(night: boolean): void {
    for (const k of this.kindling) if (k.def.firefly) k.litAt = night && !k.doused ? (k.litAt ?? this.time) : null;
  }

  /** An egg is a chick from now on (hatching.ts). */
  hatched(def: PieceDef, body: Body): void {
    this.birds.set(body, { def, bird: 'chick' });
  }

  // ----------------------------------------------------------- free play

  /** Free play goes on after a bird has touched the fire. Tells which, and the next can come. */
  carryOn(): Body | null {
    if (!this.scorched) return null;
    const { body } = this.scorched;
    this.scorched = null;
    return body;
  }

  /** All she leaves behind is a little smoke. */
  singe(bird: Body): void {
    this.puff(middleOf(bird), 'smoke', 0.6);
  }

  /** A snowball leaves nothing but steam. */
  melt(body: Body): void {
    this.hiss(middleOf(body), 0.4);
  }

  /** From now on this burns as well, for so long (popcorn.ts). */
  fuel({ def, body, prev }: PieceInstance, left: number): void {
    const k: Kindling = { def, body, prev, forever: false, litAt: null, warm: 0, left, doused: false, burnt: false };
    this.kindling.push(k);
    this.byBody.set(body, k);
  }

  /** The nearest spot of anything alight to this one, if there is any. */
  heatNear([x, y]: Vec): Vec | null {
    let best: Vec | null = null;
    let least = Infinity;
    const look = (f: Fixture) => {
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      const at: Vec = [Math.max(lo.x, Math.min(hi.x, x)), Math.max(lo.y, Math.min(hi.y, y))];
      if (dist(at, [x, y]) < least) [best, least] = [at, dist(at, [x, y])];
    };
    for (const k of this.kindling) if (k.litAt !== null && k.body.isActive()) for (let f = k.body.getFixtureList(); f; f = f.getNext()) look(f);
    for (const { bits } of this.fuses) for (const b of bits) if (b.litAt !== null) b.fixtures.forEach(look);
    this.board.vines?.burning.forEach(look);
    return best;
  }

  /** A plank has broken in two (snaps.ts), and both halves burn on. */
  divide(plank: Body, halves: PieceInstance[]): void {
    const was = this.byBody.get(plank);
    if (!was) return;
    for (const { def, body, prev } of halves) {
      const k: Kindling = { ...was, def, body, prev };
      this.kindling.push(k);
      this.byBody.set(body, k);
    }
  }

  /** Lightning has struck this fixture (storm.ts). Whatever can burn is alight at once, unless it is wet. */
  strike(body: Body, fixture: Fixture, at: Vec): void {
    this.board.vines?.light(fixture);
    const k = this.byBody.get(body);
    if (k && !k.forever && k.litAt === null && !k.burnt && !this.isWet(k)) {
      k.warm = 0;
      k.litAt = this.time;
      this.count.lit++;
    }
    const shape = this.board.drawn.find((d) => !d.gone && bodiesOf(d).includes(body));
    if (shape?.ink === 'balloon') this.pop(shape);
    else if (shape && shape.ink !== 'ice' && shape.ink !== 'copper' && shape.ink !== 'clay') this.kindle(shape, fixture, at);
  }

  /** A piece has another size than it had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    const k = this.byBody.get(body);
    if (k) k.def = def;
    const bird = this.birds.get(body);
    if (bird) bird.def = def;
  }

  /** So has a line, or what is left of it on this body: `to` is where a spot on it is now. Returns its outline, if fire has been at it. */
  stretched(shape: DrawnShape, body: Body, to: (p: Vec) => Vec, times: number): Vec[] | undefined {
    const bits = this.byShape.get(shape)?.bits.filter((b) => b.body === body);
    for (const b of bits ?? []) {
      b.points = b.points.map(to);
      b.length *= times;
    }
    return bits?.length ? outline(bits) : undefined;
  }

  /** Is this within `far` metres of anything that is alight, or of the top of its flames? */
  warms(body: Body, far: number): boolean {
    const near = (own: Body, f: Fixture, flame: number): boolean => {
      const box = f.getAABB(0);
      for (let g = body.getFixtureList(); g; g = g.getNext()) {
        const { lowerBound: lo, upperBound: hi } = g.getAABB(0);
        if (lo.x > box.upperBound.x + far || hi.x < box.lowerBound.x - far || lo.y > box.upperBound.y + far + flame || hi.y < box.lowerBound.y - far) continue;
        if (own.isActive() && [0, flame].some((up) => gap(f, g!, up).d <= far)) return true;
      }
      return false;
    };
    return (
      this.kindling.some((k) => {
        if (k.litAt === null || k.body === body) return false;
        for (let f = k.body.getFixtureList(); f; f = f.getNext()) if (near(k.body, f, flameOf(k.def))) return true;
        return false;
      }) || this.fuses.some(({ bits }) => bits.some((b) => b.litAt !== null && b.fixtures.some((f) => near(b.body, f, LINE_FLAME)))) ||
      (this.board.vines?.burning ?? []).some((f) => near(f.getBody(), f, LINE_FLAME))
    );
  }

  /** Burn on from another board, of which this one is a copy. `twin` finds what stands in for a body there. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Fires;
    this.time = old.time;
    this.burningFor = old.burningFor;
    Object.assign(this.count, old.count);
    this.puffs.push(...old.puffs);
    for (const k of this.kindling) {
      k.prev = this.board.pieces.find((p) => p.body === k.body)!.prev;
      const was = old.kindling.find((o) => twin(o.body) === k.body);
      if (was) Object.assign(k, { litAt: was.litAt, warm: was.warm, left: was.left, doused: was.doused });
    }
    for (const f of old.fuses) if (!f.shape.gone && f.bits.length) this.adoptFuse(f, twin);
  }

  private adoptFuse(f: Fuse, twin: (body: Body) => Body | undefined): void {
    const main = twin(f.shape.body);
    const shape = this.board.drawn.find((d) => d.body === main);
    if (!main || !shape) return;
    const same = new Map(f.bits.map((b): [Bit, Bit] => {
      const body = twin(b.body)!;
      const [was, now] = [fixturesOf(b.body), fixturesOf(body)];
      // A body lists its newest fixture first, and so a copy has them the other way round (see copyBody).
      return [b, { ...b, body, fixtures: b.fixtures.map((x) => now[now.length - 1 - was.indexOf(x)]) }];
    }));
    const bitsOf = (bits: Bit[]) => bits.map((b) => same.get(b)!);
    const parts = f.parts.map((p): Part => {
      const body = twin(p.body)!;
      const bits = bitsOf(p.bits);
      if (body !== main) this.board.pond?.reshape(body, outline(bits), halfOf(shape), shape.ink);
      return { body, bits, prev: body === main ? shape.prev : { ...p.prev, a: p.prev.a + body.getAngle() - p.body.getAngle() } };
    });
    const fuse: Fuse = {
      shape,
      bits: bitsOf(f.bits),
      seam: f.seam && [same.get(f.seam[0]) ?? { ...f.seam[0] }, same.get(f.seam[1]) ?? { ...f.seam[1] }],
      parts,
      ropes: shape.rope ? (shape.ropes ?? [shape.rope]) : [],
    };
    this.fuses.push(fuse);
    this.byShape.set(shape, fuse);
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step. */
  before(dt: number): void {
    this.time += dt;
    for (const { parts } of this.fuses) for (const p of parts) copyPose(p.body, p.prev);
  }

  /** After a physics step. Once the attempt is over (`running` is false) it all burns on, but no bird minds any more. */
  after(dt: number, running: boolean): void {
    this.forget();
    this.quench();
    this.burnOut(dt);
    this.runAlong();
    this.spread(dt, running);
    if (!this.busy) this.burningFor = 0;
    else if ((this.burningFor += dt) >= CRACKLE) {
      this.burningFor = 0;
      this.count.crackle++;
    }
  }

  /** Something else may have taken a shape off the board, or smashed a crate, while it was burning. */
  private forget(): void {
    for (const f of this.fuses) {
      if (f.shape.gone || !this.board.drawn.includes(f.shape)) [f.bits, f.parts, f.ropes] = [[], [], []];
    }
    for (const k of this.kindling) if (!k.body.isActive()) k.litAt = null;
  }

  /** Water puts things out. */
  private quench(): void {
    if (!this.board.pond && !this.board.geysers) return;
    for (const k of this.kindling) {
      if (k.litAt === null || !this.isWet(k)) continue;
      k.litAt = null;
      k.doused = true;
      this.hiss(middleOf(k.body), 0.5);
    }
    for (const f of this.fuses) {
      for (const b of f.bits) {
        if (b.litAt === null || !this.isBitWet(b)) continue;
        b.litAt = null;
        this.hiss(middleOf(b.body, midpoint(b.points)), 0.25);
      }
    }
  }

  /** A drop of water from a can (cans.ts) puts out what it falls on. */
  sprinkle(fixture: Fixture): void {
    const body = fixture.getBody();
    const k = this.byBody.get(body);
    if (k) k.warm = 0;
    if (k && k.litAt !== null) {
      k.litAt = null;
      k.doused = true;
      this.hiss(middleOf(body), 0.5);
    }
    for (const { bits } of this.fuses) {
      for (const b of bits) {
        if (b.litAt === null || !b.fixtures.includes(fixture)) continue;
        b.litAt = null;
        b.damp = this.time + SPOT_BURN;
        this.hiss(middleOf(body, midpoint(b.points)), 0.25);
      }
    }
  }

  private hiss(at: Vec, size: number): void {
    this.count.quenched++;
    this.puff(at, 'steam', size);
  }

  private isWet({ body }: Kindling): boolean {
    if (this.board.geysers?.wets(body)) return true;
    // The pond knows what is dry inside a boat. What is nailed down isn't in one.
    if (body.isDynamic()) return this.board.pond?.isWet(body) ?? false;
    return (this.board.pond?.water ?? []).some((r) => {
      for (let f = body.getFixtureList(); f; f = f.getNext()) {
        const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
        if (lo.x < r.x + r.w - DAMP && hi.x > r.x + DAMP && lo.y < r.y + r.h - DAMP && hi.y > r.y + DAMP) return true;
      }
      return false;
    });
  }

  private isBitWet(b: Bit): boolean {
    const [x, y] = middleOf(b.body, midpoint(b.points));
    if (this.board.geysers?.reaches([x, y], SPRAY)) return true;
    if (!this.board.pond?.isWet(b.body)) return false;
    return this.board.pond.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h - DAMP);
  }

  /** What has burnt for long enough is gone. */
  private burnOut(dt: number): void {
    for (const k of this.kindling) {
      if (k.litAt === null || k.forever || (k.left -= dt) > 0) continue;
      k.litAt = null;
      k.burnt = true;
      this.puff(middleOf(k.body), 'smoke', 0.8);
      takeAway(k.body);
    }
    for (const f of this.fuses) {
      const done = f.bits.filter((b) => b.litAt !== null && !b.burnt && this.time - b.litAt >= SPOT_BURN - 1e-9);
      if (done.length) this.toAsh(f, done);
    }
  }

  private toAsh(f: Fuse, done: Bit[]): void {
    for (const b of done) {
      b.burnt = true;
      b.litAt = null;
    }
    if (f.shape.rope) this.shortenRope(f, done);
    else this.shorten(f);
    f.bits = f.bits.filter((b) => !b.burnt);
    if (f.bits.length === 0) f.shape.gone = true;
  }

  /** Scissors close on a line that is or has been alight (snips.ts). What is between the blades crumbles away. False if nothing is. */
  snip(shape: DrawnShape, between: (body: Body, points: Vec[]) => boolean): boolean {
    const f = this.byShape.get(shape);
    const done = f?.bits.filter((b) => between(b.body, b.points)) ?? [];
    if (done.length) this.toAsh(f!, done);
    return done.length > 0;
  }

  /** Fire goes from each bit of a line to the next. */
  private runAlong(): void {
    for (const f of this.fuses) {
      const { bits } = f;
      bits.forEach((b, i) => {
        if (b.litAt === null) return;
        const due = b.litAt + b.length / FUSE_SPEED;
        if (this.time < due - 1e-9) return;
        for (const n of [bits[i - 1], bits[i + 1], ...acrossSeam(f, b)]) {
          // On the dot, so that how a line was cut up makes no difference. Later only if it had to dry first.
          if (n && joined(f, b, n)) this.lightBit(n, this.time - due < 0.05 ? due : this.time);
        }
      });
    }
  }

  private lightBit(b: Bit, at = this.time): void {
    if (b.litAt !== null || b.burnt || (b.damp ?? 0) > this.time || this.isBitWet(b)) return;
    b.litAt = at;
    b.charred = true;
  }

  // ------------------------------------------------------------- catching

  /** Everything alight lights what it touches. */
  private spread(dt: number, running: boolean): void {
    const shapes = new Map<Body, DrawnShape>();
    for (const d of this.board.drawn) if (!d.gone) for (const b of bodiesOf(d)) shapes.set(b, d);
    const warmed = new Set<Kindling>();
    const caught: Array<{ shape: DrawnShape; fixture: Fixture; at: Vec }> = [];
    const popped = new Set<DrawnShape>();

    // The flame of a rocket (`jet`) is so hot that what is in it catches at once.
    const meet = (mine: DrawnShape | null, near: (found: Found) => void, jet = false, kind = false) =>
      near((other, at) => {
        const body = other.getBody();
        this.board.snow?.heat(body);
        this.board.rockets?.light(body);
        this.board.vines?.light(other);
        const bird = this.birds.get(body);
        if (bird && running && !kind) this.scorched ??= { ...bird, body, at: this.time };
        const k = this.byBody.get(body);
        if (k && !k.forever && k.litAt === null && !k.burnt) {
          warmed.add(k);
          if (jet) k.warm = CATCH;
        }
        const shape = shapes.get(body);
        if (!shape || shape === mine || shape.ink === 'ice' || shape.ink === 'copper' || shape.ink === 'clay') return;
        if (shape.ink === 'balloon') popped.add(shape);
        else caught.push({ shape, fixture: other, at });
      });
    const feel = (own: Body, mine: DrawnShape | null, fixture: Fixture, flame: number, kind = false) => meet(mine, (found) => this.reach(own, fixture, flame, found), false, kind);

    for (const k of this.kindling) {
      if (k.litAt === null || !k.body.isActive()) continue;
      for (let f = k.body.getFixtureList(); f; f = f.getNext()) feel(k.body, null, f, flameOf(k.def), k.def.firefly);
    }
    for (const { shape, bits } of this.fuses) {
      for (const b of bits) if (b.litAt !== null) for (const f of b.fixtures) feel(b.body, shape, f, LINE_FLAME);
    }
    for (const f of this.board.vines?.burning ?? []) feel(f.getBody(), null, f, LINE_FLAME);
    if (this.board.rockets) meet(null, (found) => this.board.rockets!.inFlames(found), true);

    for (const k of this.kindling) {
      if (!warmed.has(k) || this.isWet(k)) k.warm = 0;
      else if ((k.warm += dt) >= CATCH) {
        k.warm = 0;
        k.litAt = this.time;
        this.count.lit++;
      }
    }
    // Found first and lit afterwards: a line is cut into bits when it catches, and its old outline goes.
    for (const { shape, fixture, at } of caught) this.kindle(shape, fixture, at);
    for (const shape of popped) this.pop(shape);
  }

  /** Whatever solid thing is up against a burning fixture, or in the flames above it. `at` is where on that thing. */
  private reach(own: Body, f: Fixture, flame: number, found: Found): void {
    const { world } = this.board;
    const box = new AABB();
    f.getShape().computeAABB(box, own.getTransform(), 0);
    const near: Fixture[] = [];
    world.queryAABB(
      new AABB(new Vec2(box.lowerBound.x - HEAT, box.lowerBound.y - HEAT), new Vec2(box.upperBound.x + HEAT, box.upperBound.y + HEAT + flame)),
      (other) => {
        const body = other.getBody();
        if (body !== own && !other.isSensor() && (body.isDynamic() || this.byBody.has(body) || this.birds.has(body) || this.board.vines?.has(body))) near.push(other);
        return true;
      },
    );
    for (const other of near) {
      const here = gap(f, other, 0);
      if (here.d <= HEAT) {
        found(other, here.at);
        continue;
      }
      // Up in the flames, with nothing in between: they don't go through a shelf.
      const above = [flame / 2, flame].map((up) => gap(f, other, up)).find((g) => g.d <= HEAT);
      if (above && this.open(here.from, here.at, own, other.getBody())) found(other, above.at);
    }
  }

  private open(a: Vec, b: Vec, one: Body, two: Body): boolean {
    let open = true;
    this.board.world.rayCast(new Vec2(...a), new Vec2(...b), (f) => {
      if (f.isSensor() || f.getBody() === one || f.getBody() === two) return -1;
      open = false;
      return 0;
    });
    return open;
  }

  /** A line catches fire at a spot on one of its fixtures. */
  private kindle(shape: DrawnShape, fixture: Fixture, at: Vec): void {
    let f = this.byShape.get(shape);
    if (!f) {
      const bits = shape.rope ? linksOf(shape.rope) : cutUp(shape);
      f = {
        shape,
        bits,
        seam: !shape.rope && bits.length > 3 && dist(shape.points[0], shape.points[shape.points.length - 1]) < RING_GAP ? [bits[0], bits[bits.length - 1]] : null,
        parts: shape.rope ? [] : [{ body: shape.body, prev: { ...shape.prev }, bits }],
        ropes: shape.rope ? [shape.rope] : [],
      };
      this.fuses.push(f);
      this.byShape.set(shape, f);
      this.count.lit++;
    }
    const own = f.bits.find((b) => b.fixtures.includes(fixture));
    if (own) return this.lightBit(own);
    // Its outline has just been cut up, so go by the nearest bit.
    let best: Bit | null = null;
    let least = Infinity;
    for (const b of f.bits) {
      const l = b.body.getLocalPoint(new Vec2(...at));
      const d = dist([l.x, l.y], nearestOnPath([l.x, l.y], b.points));
      if (d >= least) continue;
      least = d;
      best = b;
    }
    if (best) this.lightBit(best);
  }

  private pop(shape: DrawnShape): void {
    if (shape.gone) return;
    const c = shape.body.getWorldCenter();
    this.count.popped++;
    this.puff([c.x, c.y], 'pop', Math.min(1.4, 0.4 + pathLength(shape.points) * 0.12));
    shape.gone = true;
    takeAway(shape.body);
  }

  private puff(at: Vec, kind: Puff['kind'], size: number): void {
    this.puffs.push({ at, time: this.time, kind, size });
    if (this.puffs.length > 10) this.puffs.shift();
  }

  // ------------------------------------------------------- getting shorter

  /** Take the burnt bits off a line. What they held together comes apart. */
  private shorten(f: Fuse): void {
    const { shape } = f;
    const parts: Part[] = [];
    for (const part of f.parts) {
      if (!part.bits.some((b) => b.burnt)) {
        parts.push(part);
        continue;
      }
      const { body } = part;
      const runs = runsOf(part.bits, f.seam);
      const joints = heldTo(this.board, body).map(({ joint, at }) => ({ joint, bit: nearestBit(at, part.bits) }));
      const all = part.bits;
      // The longest run stays where it is. The others move to bodies of their own, with the same frame, so that
      // every point of the line keeps its place in it.
      const stays = runs.reduce<Bit[]>((a, b) => (lengthOf(b) > lengthOf(a) ? b : a), []);
      const fresh = runs.filter((r) => r !== stays).map((r) => this.moveOut(part, r, shape.ink, halfOf(shape)));
      for (const b of part.bits) if (b.burnt) for (const x of b.fixtures) body.destroyFixture(x);
      if (stays.length) parts.push({ ...part, bits: stays });
      parts.push(...fresh);
      this.board.honey?.split(body, (p) => {
        const bit = nearestBit(p, all);
        return bit.burnt ? null : bit.body;
      });
      for (const { joint, bit } of joints) {
        if (bit.burnt) undoJoint(this.board, joint, body);
        else if (bit.body !== body) moveJoint(this.board, joint, body, bit.body);
      }
      for (const b of [body, ...fresh.map((p) => p.body)]) {
        if (!this.board.pins.some((p) => p.joint.getBodyB() === b)) b.setAngularDamping(DRAWN_DAMPING);
      }
      if (stays.length) {
        this.board.pond?.reshape(body, outline(stays), halfOf(shape), shape.ink);
        body.setAwake(true);
      } else {
        this.board.pond?.reshape(body, [], HALF);
        takeAway(body);
      }
    }
    f.parts = parts;
    if (parts.length === 0) return;
    const main = parts.reduce((a, b) => (lengthOf(b.bits) > lengthOf(a.bits) ? b : a));
    shape.body = main.body;
    shape.prev = main.prev;
    shape.points = outline(main.bits);
    shape.links = parts.length > 1 ? parts.map((p) => p.body) : undefined;
  }

  private moveOut({ body: from, prev }: Part, run: Bit[], ink: InkChoice, half = HALF): Part {
    const body = this.board.world.createBody({
      type: 'dynamic',
      position: from.getPosition().clone(),
      angle: from.getAngle(),
      linearDamping: from.getLinearDamping(),
      angularDamping: from.getAngularDamping(),
      gravityScale: ownScale(from),
    });
    const old = run.flatMap((b) => b.fixtures);
    for (const b of run) {
      b.body = body;
      b.fixtures = b.fixtures.map((f) => body.createFixture({ shape: f.getShape(), density: 0, ...materialOf(f) }));
    }
    this.board.honey?.know(body, ink);
    this.board.mushrooms?.parted(from, body);
    this.board.paint?.parted(from, body);
    this.board.motors?.parted(from, body);
    run.flatMap((b) => b.fixtures).forEach((f, i) => f.setDensity(old[i].getDensity()));
    body.resetMassData();
    body.setLinearVelocity(from.getLinearVelocityFromWorldPoint(body.getWorldCenter()));
    body.setAngularVelocity(from.getAngularVelocity());
    for (const f of old) from.destroyFixture(f);
    this.board.pond?.reshape(body, outline(run), half, ink);
    return { body, prev: { ...prev }, bits: run };
  }

  private shortenRope(f: Fuse, done: Bit[]): void {
    const { shape } = f;
    const ropes = this.board.ropes!;
    for (const b of done) {
      this.board.honey?.free(b.body);
      for (const j of jointsOn(b.body)) undoJoint(this.board, j, b.body);
      f.ropes = f.ropes.flatMap((r) => (r.links.some((l) => l.body === b.body) ? ropes.cut(r, b.body) : [r]));
      this.board.pond?.reshape(b.body, [], HALF);
      takeAway(b.body);
    }
    if (f.ropes.length === 0) return;
    const main = f.ropes.reduce((a, b) => (b.links.length > a.links.length ? b : a));
    const middle = main.links[main.links.length >> 1];
    shape.rope = main;
    shape.body = middle.body;
    shape.points = [middle.a, middle.b];
    shape.ropes = f.ropes;
    shape.links = f.ropes.flatMap((r) => r.links.map((l) => l.body));
  }
}

/** What a screen reader is told about it. */
export function describeFires({ kindling }: Fires): string {
  const n = kindling.filter((k) => !k.forever).length;
  if (!kindling.some((k) => k.forever && !k.def.firefly)) return `Fire runs along a drawn line like a fuse${n ? `, and ${n === 1 ? 'one thing' : `${n} things`} on the board can burn` : ''}. Birds must not touch it.`;
  const what = n ? `There is fire on the board, and ${n === 1 ? 'one thing' : `${n} things`} that can burn.` : 'There is fire on the board.';
  return `${what} Fire runs along a drawn line like a fuse. Birds must not touch it.`;
}

// ------------------------------------------------------------------ helpers

/** The bit of a line that a spot is on. */
function nearestBit(p: Vec, bits: Bit[]): Bit {
  const far = (b: Bit) => dist(p, nearestOnPath(p, b.points));
  return bits.reduce((a, b) => (far(b) < far(a) ? b : a));
}

function copyPose(body: Body, out: Pose): void {
  const p = body.getPosition();
  out.x = p.x;
  out.y = p.y;
  out.a = body.getAngle();
}

/** Off the board, for good. Whatever leant on it, lay on it or was tied to it is on its own now. */
export function takeAway(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) e.other?.setAwake(true);
  for (let j = body.getJointList(); j; j = j.next ?? null) j.other?.setAwake(true);
  body.setActive(false);
  body.setAwake(false);
}

function fixturesOf(body: Body): Fixture[] {
  const all: Fixture[] = [];
  for (let f = body.getFixtureList(); f; f = f.getNext()) all.push(f);
  return all;
}

function middleOf(body: Body, local?: Vec): Vec {
  const p = local ? body.getWorldPoint(new Vec2(...local)) : body.getWorldCenter();
  return [p.x, p.y];
}

const midpoint = (points: Vec[]): Vec => alongPath(points, pathLength(points) / 2);

function alongPath(points: Vec[], at: number): Vec {
  let left = at;
  for (let i = 1; i < points.length; i++) {
    const d = dist(points[i - 1], points[i]);
    if (left <= d) return lerp(points[i - 1], points[i], d ? left / d : 0);
    left -= d;
  }
  return points[points.length - 1];
}

const lengthOf = (bits: Bit[]): number => bits.reduce((sum, b) => sum + b.length, 0);

/** The line through a run of bits. */
export function outline(bits: Bit[]): Vec[] {
  return bits.flatMap((b, i) => (i ? b.points.slice(1) : b.points));
}

/** Whether two neighbours in the list still hang together, or there is a gap where something burnt. */
function joined({ shape, seam }: Fuse, a: Bit, b: Bit): boolean {
  if (shape.rope) return jointsOn(a.body).some((j) => j.getBodyA() === b.body || j.getBodyB() === b.body);
  if (seam?.includes(a) && seam.includes(b)) return true;
  const touch = (p: Bit, q: Bit) => dist(p.points[p.points.length - 1], q.points[0]) < 1e-6;
  return a.body === b.body && (touch(a, b) || touch(b, a));
}

/** In a ring, the first bit and the last are next to each other. */
const acrossSeam = ({ seam }: Fuse, b: Bit): Bit[] =>
  seam && b === seam[0] && !seam[1].burnt ? [seam[1]] : seam && b === seam[1] && !seam[0].burnt ? [seam[0]] : [];

/** The runs of bits that are left, in order. One that goes through the seam of a ring stays whole. */
function runsOf(bits: Bit[], seam: Fuse['seam']): Bit[][] {
  const runs: Bit[][] = [];
  bits.forEach((b, i) => {
    if (b.burnt) return;
    if (i > 0 && !bits[i - 1].burnt) runs[runs.length - 1].push(b);
    else runs.push([b]);
  });
  if (seam && runs.length > 1 && runs[0][0] === seam[0] && runs.at(-1)!.at(-1) === seam[1]) runs.unshift([...runs.pop()!, ...runs.shift()!]);
  return runs;
}

function linksOf(rope: Rope): Bit[] {
  return rope.links.map(({ body, a, b }) => ({
    points: [a, b], length: dist(a, b), body, fixtures: [body.getFixtureList()!], litAt: null, charred: false, burnt: false,
  }));
}

const materialOf = (f: Fixture) => ({
  friction: f.getFriction(),
  restitution: f.getRestitution(),
  filterGroupIndex: f.getFilterGroupIndex(),
  filterCategoryBits: f.getFilterCategoryBits(),
  filterMaskBits: f.getFilterMaskBits(),
});

/** Rebuild a line out of short bits, each with outlines of its own, so that they can go one by one. Same shape, same weight. */
function cutUp({ body, points, pen }: DrawnShape): Bit[] {
  const half = halfOf(pen);
  const bit = (pts: Vec[], fixtures: Fixture[]): Bit => ({
    points: pts, length: Math.max(pathLength(pts), 1e-3), body, fixtures, litAt: null, charred: false, burnt: false,
  });
  const old = fixturesOf(body);
  if (points.length === 1) return [{ ...bit(points, old), length: 2 * dotOf(pen) }];

  const mat = materialOf(old[0]);
  const total = pathLength(points);
  const n = Math.min(MOST_BITS, Math.max(1, Math.round(total / BIT)));
  const bits: Bit[] = [];
  let from = points[0];
  let next = 1;
  let walked = 0;
  for (let i = 0; i < n; i++) {
    const end = (total * (i + 1)) / n;
    const pts: Vec[] = [from];
    // Corners on the way belong to the bit they are in.
    while (next < points.length - 1 && walked + dist(from, points[next]) < end - 1e-6) {
      walked += dist(from, points[next]);
      pts.push((from = points[next++]));
    }
    const d = dist(from, points[next]);
    from = i === n - 1 ? points[points.length - 1] : lerp(from, points[next], d ? (end - walked) / d : 0);
    walked = end;
    pts.push(from);
    bits.push(bit(pts, []));
  }
  const boxes: Fixture[] = [];
  bits.forEach((b, i) => {
    const round = (at: Vec) => b.fixtures.push(body.createFixture({ shape: new CircleShape(new Vec2(...at), half), density: 0, ...mat }));
    b.points.forEach((p, k) => {
      const q = b.points[k + 1];
      const before = k > 0 ? b.points[k - 1] : bits[i - 1]?.points.at(-2);
      // Ends and sharp corners are rounded, as they were (see buildLine).
      if (q ? !before || turnAngle(before, p, q) > SHARP_TURN : i === n - 1) round(p);
      if (!q) return;
      const len = dist(p, q);
      if (len < 1e-4) return;
      const middle = new Vec2((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      const shape = new BoxShape(len / 2, half, middle, Math.atan2(q[1] - p[1], q[0] - p[0]));
      const f = body.createFixture({ shape, density: 0, ...mat });
      b.fixtures.push(f);
      boxes.push(f);
    });
  });
  for (const f of old) body.destroyFixture(f);
  for (const f of boxes) f.setDensity(1);
  body.resetMassData();
  body.setAwake(true);
  return bits;
}

/** How far apart two fixtures are with the first held `up` metres higher, and the nearest spot on each. */
function gap(a: Fixture, b: Fixture, up: number): { d: number; from: Vec; at: Vec } {
  const input = new Distance.Input();
  const output = new Distance.Output();
  const cache = new Distance.Cache();
  cache.count = 0;
  input.proxyA.set(a.getShape(), 0);
  input.proxyB.set(b.getShape(), 0);
  input.transformA.set(a.getBody().getTransform());
  input.transformA.p.y += up;
  input.transformB.set(b.getBody().getTransform());
  // Measured between the hearts of the shapes, because planck's own sum for their skins gives nonsense when they overlap.
  input.useRadii = false;
  Distance(output, cache, input);
  const { distance, pointA, pointB } = output;
  const [ra, rb] = [a.getShape().getRadius(), b.getShape().getRadius()];
  const from: Vec = [pointA.x, pointA.y];
  const at: Vec = [pointB.x, pointB.y];
  if (distance <= ra + rb) return { d: 0, from, at };
  return { d: distance - ra - rb, from: lerp(from, at, ra / distance), at: lerp(at, from, rb / distance) };
}
