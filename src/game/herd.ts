import { Vec2 } from 'planck';
import type { Body, World } from 'planck';
import { dogParts, facing, isAsleep, sheepParts } from './animals';
import type { DrawnShape } from './engine';
import { Legs, TWIG, isOnFeet, shapeWalker, type Build, type Walker, type Way } from './legs';
import { weightIn } from './moon';
import type { Oneways } from './oneway';
import type { Pond } from './pond';
import type { PieceDef, Vec } from './types';
import type { Yard } from './yard';

/**
 * The sheepdog and the sheep. The engine calls `before` and `after` around every physics step, and `order` whenever the player has drawn
 * something; levels with neither of them never create a Herd at all.
 *
 * The rules, so that a player can plan around them:
 *
 * The dog
 *  - Every shape is an order, a dot as well and whatever it is drawn with: he runs to where the pen came up. The last one counts, and all dogs on the
 *    board obey it. What becomes of the shape itself after that is all the same to him.
 *  - He only knows left and right. If the spot is up in the air he goes to right below it, and if it is under him to right above it.
 *  - He walks as the pig does (legs.ts): up slopes and steps of a quarter metre, and over bridges, but he never jumps. A wall, a wide gap, a deep
 *    drop or anything heavier than a twig stops him, sheep included. Then he stays as near as he can get, and goes on as soon as there is a way.
 *  - Once he is there he sits, and stays until he is told something else.
 *
 * The sheep
 *  - It runs away from any dog or fox that is nearer than SHY, nose to tail, and stands on about its level. It stops when he is that far off again.
 *  - With one on both sides of it, or nowhere to go, it stays where it is and shivers.
 *  - What is within FLOCK of a sheep that runs goes along, the same way, unless it has a dog of its own to run from.
 *  - Walls, and all that would stop the dog, stop it too. At an edge it stops short, and if it still has to run a moment later, it steps off.
 *  - It floats, and paddles away from him if it has to. Falling does it no harm, nor does the fox.
 */

/** How they are built. How their legs work is in legs.ts. */
const DOG: Build = { knee: 0.27, tall: 0.66, stride: 0.4, foot: 0.24, toe: 0.35, nose: 0.5, sole: 0.35, nimble: true };
const SHEEP: Build = { knee: 0.27, tall: 0.64, stride: 0.3, foot: 0.22, toe: 0.34, nose: 0.5, sole: 0.35, nimble: true };

/** This near (m), from edge to edge, he is too near for a sheep. */
export const SHY = 1.2;
/** And this much higher or lower (m), from sole to sole, he is on another level. */
export const LEVEL = 1;
/** Sheep that are no further apart than this (m) run together. */
export const FLOCK = 0.9;
/** How long a sheep thinks about it before it steps off an edge (s). */
export const DITHER = 0.8;

/** How often they look where they can go (steps), and how far a dog does (m). */
const LOOK = 6;
const FAR = 12;
/** Close enough to where they want to be (m). Once he is there, the dog is happy with a bit more than that. */
const NEAR = 0.04;
const SLACK = 0.25;
/** How sharply they set off and stop (m/s^2), and how slowly they arrive (m/s). */
const PULL = 7;
const BRAKE = 5;
const CREEP = 0.15;
/** How long it takes to turn round (s), and for a dog to prick up his ears. */
export const TURN = 0.16;
export const PRICK = 0.25;
/** What has backed into a corner needs this much room (m) before it tries again. */
const ROOM = 0.3;
/** Getting less far than this (m) in this time (s) one is stuck, and gives up until something changes. That often at the most, for each order. */
const STUCK = 0.03;
const STUCK_TIME = 0.6;
const MOST_TRIES = 8;
/** Nor do they set off more often than this without a new order, so that every attempt comes to an end. */
const MOST_STARTS = 25;
/** Share of its speed at which a sheep paddles, and how hard (1/s). */
const PADDLE = 0.4;
const STROKE = 4;
/** They bleat at most this often, all of them together (s). */
const BLEAT_GAP = 1.4;

interface Runner extends Walker {
  def: PieceDef;
  build: Build;
  /** Metres run, for the step. */
  walked: number;
  /** Seconds left of turning round. */
  turning: number;
  starts: number;
  tries: number;
  /** Where it was a while ago, and when. */
  mark: { x: number; at: number };
  /** What it looked like when it gave up. */
  stuck: string | null;
}

export interface Dog extends Runner {
  /** Where the pen came up. */
  order: Vec | null;
  /** Seconds left of hearing it. */
  pricked: number;
  /** Where he wants his nose to be, and whether that is all the way. */
  to: number;
  able: boolean;
  /** He has got to the spot. */
  there: boolean;
}

export interface Sheep extends Runner {
  /** Which way it runs, or would if it could. 0 if it doesn't mind. */
  runs: 1 | -1 | 0;
  /** It has seen the dog itself, and isn't just running along with others. */
  afraid: boolean;
  way: Way | null;
  /** Nowhere to go. It turns to face him then. */
  cornered: boolean;
  /** Seconds it has been standing at an edge, and whether it is on its way down. */
  dithers: number;
  leaps: 'edge' | 'air' | null;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly oneways: Oneways | null;
  readonly yard: Yard | null;
  readonly pond: Pond | null;
  readonly level: { free?: boolean };
}

export const isHerder = (def: PieceDef): boolean => (def.shape.kind === 'dog' && !isAsleep(def)) || def.shape.kind === 'sheep';

/** (Re)build one for the way it is facing. */
export function shapeHerder(body: Body, def: PieceDef, dir: 1 | -1 = facing(def)): void {
  const { shape: s } = def;
  if (s.kind === 'dog' || s.kind === 'sheep') shapeWalker(body, def, s.w, (s.kind === 'dog' ? dogParts : sheepParts)(s.w, dir));
}

export class Herd {
  readonly dogs: Dog[] = [];
  readonly sheep: Sheep[] = [];
  /** For the sounds: how often a dog has been told something, and a sheep has taken fright. */
  readonly count = { barks: 0, bleats: 0 };
  /** Seconds of simulation. */
  time = 0;

  /** Which way one runs from the bees, if they are after it (see bees.ts). */
  scared: ((body: Body) => 1 | -1 | null) | null = null;

  private readonly legs: Legs;
  private readonly weight: number;
  private steps = 0;
  private bleated = -Infinity;

  constructor(private readonly board: Board) {
    this.weight = weightIn(board.world);
    for (const { def, body } of board.pieces) {
      const { shape: s } = def;
      if ((s.kind !== 'dog' && s.kind !== 'sheep') || isAsleep(def)) continue;
      const runner = { def, body, w: s.w, dir: facing(def), pace: 0, stands: true, walked: 0, turning: 0, starts: 0, tries: 0, mark: { x: def.x, at: 0 }, stuck: null };
      if (s.kind === 'dog') this.dogs.push({ ...runner, build: DOG, order: null, pricked: 0, to: def.x, able: true, there: false });
      else this.sheep.push({ ...runner, build: SHEEP, runs: 0, afraid: false, way: null, cornered: false, dithers: 0, leaps: null });
    }
    this.legs = new Legs(board, [...this.dogs, ...this.sheep], (p) => (p as Runner).build);
  }

  /** True while one of them is up to something, also if nothing moves just now. */
  get busy(): boolean {
    return this.dogs.some((d) => d.pace || d.turning || d.pricked) || this.sheep.some((s) => s.pace || s.turning || s.leaps || this.isDithering(s));
  }

  /** It stands at an edge and is about to step off. */
  isDithering(s: Sheep): boolean {
    return s.dithers > 0 && s.stuck === null;
  }

  /** The player has drawn something, and this is where the pen came up. */
  order([x, y]: Vec): void {
    const dogs = this.dogs.filter((d) => d.body.isActive());
    for (const d of dogs) Object.assign(d, { order: [x, y], pricked: PRICK, there: false, able: true });
    // They all have a new lease of life then.
    for (const r of [...dogs, ...this.sheep]) Object.assign(r, { starts: 0, tries: 0, stuck: null });
    if (dogs.length) this.count.barks++;
  }

  /** Ahead of a physics step: make up their minds. Once the attempt is over they stop where they are. */
  before(dt: number, running: boolean): void {
    this.time += dt;
    const look = this.steps++ % LOOK === 0 && this.legs.stirs(this.busy);
    const all = [...this.dogs, ...this.sheep].filter((r) => r.body.isActive());
    for (const r of all) {
      r.stands = !r.body.isAwake() ? r.stands : isOnFeet(r);
      this.legs.tilt(r, dt);
      if (!running) r.pace = r.turning = 0;
    }
    if (!running) {
      for (const d of this.dogs) d.pricked = 0;
      for (const s of this.sheep) Object.assign(s, { leaps: null, dithers: 0 });
      return;
    }
    for (const d of this.dogs) if (d.body.isActive()) this.herd(d, look, dt);
    this.takeFright();
    for (const s of this.sheep) if (s.body.isActive()) this.flee(s, look, dt);
  }

  after(dt: number): void {
    for (const r of [...this.dogs, ...this.sheep]) if (r.stands && r.pace) r.walked += Math.abs(r.body.getLinearVelocity().x) * dt;
  }

  // -------------------------------------------------------------- the dog

  private herd(d: Dog, look: boolean, dt: number): void {
    const bees = this.scared?.(d.body) ?? null;
    d.pricked = Math.max(0, d.pricked - dt);
    if (this.turnOn(d, dt) || (look && !d.turning)) this.think(d, bees);
    const room = (d.to - noseOf(d, d.dir)) * d.dir;
    const goes = (d.order || bees) && !d.turning && (!d.pricked || bees) && this.keepsOn(d);
    if (goes && room <= NEAR && d.able && !bees) d.there = true;
    this.run(d, goes && room > NEAR && !d.there ? Math.min(d.def.herds ?? 2.5, this.slowing(room)) : 0, dt);
  }

  private think(d: Dog, bees: 1 | -1 | null): void {
    if (!d.stands || (!d.order && !bees)) return;
    if (bees) d.there = false;
    const off = d.order ? d.order[0] - d.body.getPosition().x : 0;
    if (d.there && Math.abs(off) < SLACK) return;
    if (d.there) d.starts++;
    d.there = false;
    const dir = bees ?? (off < 0 ? -1 : 1);
    // A step too far is near enough.
    d.there = !bees && dir !== d.dir && Math.abs(off) < SLACK / 2;
    if (d.there) return;
    if (dir !== d.dir && Math.abs(off) > NEAR) {
      d.turning = TURN;
      return;
    }
    const { end } = this.legs.scout(d, dir, bees ? 2 : Math.min(FAR, Math.abs(off) + d.w));
    const spot = noseOf(d, dir) + off;
    d.able = !bees && (end - spot) * dir >= -NEAR;
    d.to = d.able ? spot : end;
    this.letGo(d);
  }

  // ------------------------------------------------------------- the sheep

  /** Who runs, and which way. */
  private takeFright(): void {
    const threats = [
      ...this.dogs.filter((d) => d.body.isActive()).map((d) => ({ x: d.body.getPosition().x, y: soleOf(d), r: d.w / 2 })),
      ...(this.board.yard?.foxes ?? []).flatMap(({ def, body, scare }) => {
        const { x, y } = body.getPosition();
        return def.shape.kind === 'fox' && body.isActive() && !scare?.fled ? { x, y: y - 0.33 * def.shape.w, r: def.shape.w / 2 } : [];
      }),
    ];
    const ways = this.sheep.map((s): { way: Sheep['runs']; own: boolean } => {
      if (!s.body.isActive() || this.isWornOut(s)) return { way: 0, own: false };
      const bees = this.scared?.(s.body);
      if (bees) return { way: bees, own: true };
      const { x } = s.body.getPosition();
      const y = soleOf(s);
      const near = threats.filter((t) => Math.abs(t.x - x) - t.r - s.w / 2 < SHY && Math.abs(t.y - y) <= LEVEL);
      const left = near.some((t) => t.x < x);
      const right = near.some((t) => t.x >= x);
      return { way: left === right ? 0 : left ? 1 : -1, own: left || right };
    });
    // Those that have nothing to run from themselves run along with the next one that does, and so on through the flock.
    for (let more = true; more; ) {
      more = false;
      this.sheep.forEach((s, i) => {
        if (ways[i].own || ways[i].way || !s.body.isActive() || this.isWornOut(s)) return;
        const { x } = s.body.getPosition();
        let nearest = FLOCK;
        this.sheep.forEach((o, k) => {
          const gap = Math.abs(o.body.getPosition().x - x) - (o.w + s.w) / 2;
          if (!ways[k].way || o.leaps || gap >= nearest || Math.abs(soleOf(o) - soleOf(s)) > LEVEL) return;
          nearest = gap;
          ways[i] = { way: ways[k].way, own: false };
          more = true;
        });
      });
    }
    this.sheep.forEach((s, i) => {
      const { way, own } = ways[i];
      if (way && way !== s.runs) {
        s.starts++;
        s.way = null;
      }
      if (own && !s.afraid && this.time - this.bleated >= BLEAT_GAP) {
        this.count.bleats++;
        this.bleated = this.time;
      }
      Object.assign(s, { runs: way, afraid: own });
    });
  }

  private flee(s: Sheep, look: boolean, dt: number): void {
    this.turnOn(s, dt);
    if (s.leaps) {
      if (!s.stands) s.leaps = 'air';
      if ((s.leaps === 'air' && s.stands) || !this.keepsOn(s)) Object.assign(s, { leaps: null, way: null, dithers: 0 });
      else return this.run(s, s.def.shies ?? 2, dt);
    }
    if (!s.runs) {
      Object.assign(s, { cornered: false, dithers: 0, way: null });
      return this.run(s, 0, dt);
    }
    if (!s.stands) return this.paddle(s);
    const speed = s.def.shies ?? 2;
    if (look || !s.way) {
      s.way = this.legs.scout(s, s.runs, s.w + 0.5 + speed ** 2 / (2 * BRAKE * this.weight));
      this.letGo(s);
    }
    const { end, stop, by } = s.way;
    const room = (end - noseOf(s, s.runs)) * s.runs;
    const mate = by && this.sheep.find((o) => o.body === by);
    s.cornered = stop !== null && stop !== 'drop' && room < (s.cornered ? ROOM : NEAR) && (!mate || mate.cornered);
    const face = s.cornered ? (-s.runs as 1 | -1) : s.runs;
    if (face !== s.dir && !s.turning) s.turning = TURN;
    const goes = !s.turning && !s.cornered && this.keepsOn(s);
    this.run(s, goes && room > NEAR ? Math.min(speed, this.slowing(room)) : 0, dt);
    s.dithers = goes && stop === 'drop' && room <= NEAR ? s.dithers + dt : 0;
    if (s.dithers >= DITHER) Object.assign(s, { leaps: 'edge', dithers: 0 });
  }

  /** Off its feet there is only one thing it can do, and that only in the water. */
  private paddle(s: Sheep): void {
    s.pace = 0;
    if (!s.runs || !this.board.pond?.isWet(s.body)) return;
    if (s.dir !== s.runs && !s.turning) s.turning = TURN;
    const slip = s.runs * PADDLE * (s.def.shies ?? 2) - s.body.getLinearVelocity().x;
    if (slip * s.runs > 0) s.body.applyForceToCenter(new Vec2(STROKE * s.body.getMass() * slip, 0), true);
  }

  // ------------------------------------------------------------- all of them

  /** Goes on turning round. True when it has just finished. */
  private turnOn(r: Runner, dt: number): boolean {
    if (!r.turning) return false;
    r.turning = Math.max(0, r.turning - dt);
    if (r.turning) return false;
    r.dir = r.dir === 1 ? -1 : 1;
    shapeHerder(r.body, r.def, r.dir);
    r.body.setAwake(true);
    return true;
  }

  private slowing(room: number): number {
    return Math.max(CREEP, Math.sqrt(2 * BRAKE * this.weight * Math.max(0, room)));
  }

  private keepsOn(r: Runner): boolean {
    return r.stuck === null && !this.isWornOut(r);
  }

  private isWornOut(r: Runner): boolean {
    return r.starts >= MOST_STARTS && !this.board.level.free;
  }

  private run(r: Runner, wish: number, dt: number): void {
    if (!r.stands) r.pace = 0;
    else r.pace = wish > r.pace ? Math.min(wish, r.pace + PULL * this.weight * dt) : Math.max(wish, r.pace - 2 * BRAKE * this.weight * dt);
    const { x } = r.body.getPosition();
    if (!r.pace || Math.abs(x - r.mark.x) > STUCK) r.mark = { x, at: this.time };
    if (!r.pace) return;
    r.body.setAwake(true);
    if (this.time - r.mark.at <= STUCK_TIME) return;
    r.stuck = this.mood(r);
    r.tries++;
    r.pace = 0;
  }

  /** Have another go if things are no longer as they were when it gave up. */
  private letGo(r: Runner): void {
    if (r.stuck !== null && (r.tries < MOST_TRIES || this.board.level.free) && r.stuck !== this.mood(r)) r.stuck = null;
  }

  private mood(r: Runner): string {
    return this.legs.around(r, 'runs' in r ? `${(r as Sheep).runs}` : `${(r as Dog).order?.[0]}`);
  }

  /** For the painter: how high the ground is under a spot. */
  groundUnder([x, y]: Vec): number {
    let ground = 0;
    this.board.world.rayCast(new Vec2(x, y), new Vec2(x, -1), (f, point, _n, fraction) => {
      const b = f.getBody();
      if (f.isSensor() || !b.isActive() || this.dogs.some((d) => d.body === b) || this.sheep.some((s) => s.body === b)) return -1;
      ground = point.y;
      return fraction;
    });
    return Math.max(0, ground);
  }

  /** For free play: go on from another board on which the same animals stand. */
  adopt(old: Herd, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    this.time = old.time;
    this.bleated = old.bleated;
    const carry = (r: Runner, was: Runner) => {
      const { pace, stands, walked, turning, dir } = was;
      Object.assign(r, { pace, stands, walked, turning, mark: { x: r.body.getPosition().x, at: this.time } });
      if (dir !== r.dir) shapeHerder(r.body, r.def, (r.dir = dir));
    };
    // A dog that has just been put there hears what the others have been told.
    const last = old.dogs.find((d) => d.order)?.order ?? null;
    for (const d of this.dogs) {
      const was = old.dogs.find((o) => twin(o.body) === d.body);
      if (!was) {
        d.order = last;
        continue;
      }
      carry(d, was);
      const { order, pricked, to, able, there } = was;
      Object.assign(d, { order, pricked, to, able, there });
    }
    for (const s of this.sheep) {
      const was = old.sheep.find((o) => twin(o.body) === s.body);
      if (!was) continue;
      carry(s, was);
      const { runs, afraid, cornered, dithers, leaps } = was;
      Object.assign(s, { runs, afraid, cornered, dithers, leaps });
    }
  }
}

const noseOf = ({ body, build, w }: Runner, dir: 1 | -1): number => body.getPosition().x + dir * build.nose * w;
const soleOf = ({ body, build, w }: Runner): number => body.getPosition().y - build.sole * w;

/** What a screen reader is told about them. */
export function describeHerd({ dogs, sheep }: Herd): string {
  const dog = dogs.length === 1 ? 'The sheepdog runs' : 'The sheepdogs run';
  return [
    dogs.length && `${dog} to wherever a line ends, or to a dot, as long as there is a way on foot. Anything heavier than ${TWIG} metres of line stops ${dogs.length === 1 ? 'him' : 'them'}.`,
    sheep.length && `${sheep.length === 1 ? 'The sheep keeps' : `The ${sheep.length} sheep keep`} more than a metre away from any dog or fox, and ${sheep.length === 1 ? 'steps' : 'step'} off an edge if he stays that near.`,
  ]
    .filter(Boolean)
    .join(' ');
}
