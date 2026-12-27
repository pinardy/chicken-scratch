import { AABB, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import { isAnimal } from './animals';
import { HEN } from './crates';
import type { DrawnShape } from './engine';
import { flameOf, type Fires } from './fire';
import type { Geysers } from './geyser';
import { isGrain } from './grain';
import { isMudGrip } from './mud';
import type { Oneways } from './oneway';
import { fallAt } from './planets';
import type { Rockets } from './rockets';
import { STROKE_W, bodiesOf } from './stroke';
import type { InkChoice, PieceDef, Rect, Vec } from './types';
import type { Yard } from './yard';

/**
 * Bubbles. The engine calls `before` as the last thing ahead of a physics step, and `after` following it; levels without a wand never create
 * a Bubbles at all.
 *
 * The rules, so that a player can plan around them:
 *  - A wand keeps time from the start of the attempt: the first bubble comes after `first` seconds, and from then on one every `every`
 *    seconds. For a second before that it can be seen to swell. It sits a turn out as long as the last one is still in the way.
 *  - A bubble leaves the way the wand points, and soon does nothing but rise: always at the same speed, with somebody inside or not, in water,
 *    and on the moon. Up is wherever things don't fall. Fans push it along.
 *  - Whatever is loose, fits and weighs no more than a hen and a half goes inside as soon as its middle does: hens, chicks, eggs, small things.
 *    One at a time. In there nothing can touch it, and it stays dry.
 *  - It bursts on anything drawn, but for bouncy ink, which it glides along. It also bursts on what is loose and won't go inside, on every animal
 *    but birds, on scissors and sails, in fire and in the jet of a geyser. And by itself, when it is LIFE seconds old.
 *  - It glides along everything that is nailed down, and along gates. It is stuck under a level shelf, and slips off a sloping one.
 *    One-way platforms let it through the way they let everything through.
 *  - When it bursts, whoever was inside goes on from there, as fast as the bubble was.
 *  - Out of the top of the board an empty one is gone. One with somebody inside bursts up there, and they fall back down.
 *
 * They are no bodies, only circles that the engine moves along. So nothing else on the board has to know of them, no line has to stop at one, and
 * they always take the same way. Who is inside stays the body it was, is given its speed anew in every step, and touches nothing.
 */

/** How fast they rise (m/s), and how fast they leave the wand. */
export const RISE = 1.2;
const BLOW = 2.4;
/** How quickly they get up to speed, or lose it (1/s). */
const EASE = 2;
/** On its way along a slope a bubble is this much faster than the slope alone would have it, but never faster than it rises. */
const SLIPPERY = 3;
/** What a fan adds to their speed for every m/s^2 it has (s), and how much at the most (m/s). */
const DRIFT = 0.18;
const MOST_DRIFT = 4;

/** What fits: up to this far from the skin (m), and no heavier than so many hens. */
const ROOM = 0.04;
const HENS = 1.5;
/** How fast whoever has just gone in gets to the middle (1/s). */
const SETTLE = 7;
/** And how quickly they come to sit up straight (1/s). */
const STRAIGHTEN = 2;

/** How old they get (steps), and from when on they can be seen to get thin. */
export const LIFE = 900;
export const THIN = 120;
/** At most this many from one wand at a time. */
const MOST = 10;
/** For how long they can be seen to swell on the wand (steps). */
const SWELL = 60;
/** What is squashed by more than this share of its size bursts. */
const SQUASHED = 0.35;
/** An empty one is gone this far above the board (m). */
const OUT = 0.3;
/** After so many rides, with nobody drawing anything, it is all the same from there on. */
const SAME = 6;
/** How far one that is sent ahead gets in a step (steps). */
const AHEAD = 12;
/** How fast those that overlap get off each other (m for each step). */
const APART = 0.02;
/** The dials move on every so many steps, for those who see nothing else move. */
const NOTCH = 15;
/** How long the drops of one can be seen (s). */
export const POP_TIME = 0.45;

export interface Wand {
  def: PieceDef;
  body: Body;
  /** In steps: from one bubble to the next, from the start to the first, and how long it has been. */
  every: number;
  first: number;
  age: number;
  /** How big its bubbles are, which way they leave, and where they start from. */
  r: number;
  dir: Vec;
  from: Vec;
  /** As things are now, its bubbles will meet nobody. And the one that has been sent ahead to find that out, as far as it has got. */
  spent: boolean;
  scout: Bubble | null;
  /** See `outlook`. */
  plan?: Plan;
}

export interface Bubble {
  wand: Wand;
  r: number;
  at: Vec;
  prev: Vec;
  v: Vec;
  /** In steps. */
  age: number;
  /** Who is inside, and how far off the middle. */
  rider: Body | null;
  off: Vec;
  /** The side on which something fixed is in its way, as seen from there. */
  wall: Vec | null;
  /** What it was up against when somebody went in, and which therefore doesn't count until they have parted. */
  spared: Set<Body>;
}

/** What will become of a bubble (see `foresee`). */
export interface Plan {
  way: Vec[];
  takes: Body | null;
  bursts: Vec | null;
}

/** What a bubble does about something it meets. */
type Meeting = 'pass' | 'glide' | 'burst' | 'loose';

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly height: number;
  readonly yard: Yard | null;
  readonly fires: Fires | null;
  readonly rockets: Rockets | null;
  readonly geysers: Geysers | null;
  readonly oneways: Oneways | null;
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly upside: { readonly zones: Rect[] } | null;
}

const inSteps = (s: number): number => Math.max(1, Math.round(s * 60));

/** Where the hoop of a wand is, in its own frame: bubbles start from the middle of its top edge. */
export const hoopAt = ({ shape }: PieceDef): number => (shape.kind === 'box' ? shape.h / 2 : 0.4);

export class Bubbles {
  readonly wands: Wand[] = [];
  readonly bubbles: Bubble[] = [];
  /** Where some have just burst, for the painter. By `time`. */
  readonly pops: Array<{ at: Vec; r: number; time: number }> = [];
  /** How often each of these has happened, for the sounds: a bubble has left a wand, taken somebody in, and burst. */
  readonly count = { bubblesBlown: 0, bubblesFilled: 0, bubblesBurst: 0 };
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;

  private over = false;
  private shapes = 0;
  private rides = 0;
  /** Only what is nailed down counts for now (see `foresee`). */
  private bare = false;
  private readonly defs = new Map<Body, PieceDef>();
  private readonly inks = new Map<Body, InkChoice>();
  /** Who is in a bubble. */
  private readonly riders = new Set<Body>();

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (!def.wand) continue;
      const { every, first = every, size } = def.wand;
      const up = body.getWorldVector(new Vec2(0, 1));
      const from = body.getWorldPoint(new Vec2(0, hoopAt(def) + size));
      this.wands.push({ def, body, every: inSteps(every), first: inSteps(first), age: 0, r: size, dir: [up.x, up.y], from: [from.x, from.y], spent: false, scout: null });
    }
    // Whoever is inside has nothing to do with anything outside.
    board.world.on('pre-solve', (c) => {
      if (this.riders.size && (this.riders.has(c.getFixtureA().getBody()) || this.riders.has(c.getFixtureB().getBody()))) c.setEnabled(false);
    });
  }

  // --------------------------------------------------------------- asking

  /** Is this in a bubble? */
  holds(body: Body): boolean {
    return this.riders.has(body);
  }

  /** Steps to go until the next bubble leaves. */
  wait({ age, first, every }: Wand): number {
    return age < first ? first - age : every - ((age - first) % every);
  }

  /** How far the next one has swollen, 0..1. */
  swell(w: Wand): number {
    if (this.over || !w.age) return 0;
    const long = Math.min(SWELL, Math.round(0.7 * (w.age < w.first ? w.first : w.every)));
    return Math.max(0, 1 - this.wait(w) / long);
  }

  /** True while there is anything of them to be seen that moves. */
  get showing(): boolean {
    return this.bubbles.length > 0 || this.popping || this.wands.some((w) => this.swell(w) > 0);
  }

  get popping(): boolean {
    return this.pops.some((p) => this.time - p.time < POP_TIME);
  }

  /**
   * True while somebody is on a ride, or a bubble to come may still meet somebody. Otherwise the board has settled, however many there are. Once the
   * attempt is over, it has when the last of them is gone.
   */
  get busy(): boolean {
    if (this.over) return this.bubbles.length > 0;
    return !this.stale && (this.riders.size > 0 || this.wands.some((w) => !w.spent));
  }

  /** They have taken somebody for a ride so often that nothing new will come of it. */
  get stale(): boolean {
    return this.rides >= SAME;
  }

  /** What the first bubble of this wand is going to do, asked before anything moves, when it stays the same. */
  outlook(w: Wand): Plan {
    return (w.plan ??= this.foresee(w, 60));
  }

  /** A number that changes whenever the dials look different. */
  get notch(): number {
    return this.wands.reduce((sum, w) => sum + Math.ceil(w.age / NOTCH), 0);
  }

  /**
   * Which way the next bubble of this wand would go with everything as it is now: where it would be every `gap` steps, whom it would take in, and
   * where it would burst. `bare` leaves out all that is loose or drawn. Nothing changes by it.
   */
  foresee(w: Wand, gap: number, bare = false): Plan {
    this.bare = bare;
    const plan = this.ahead(w, gap);
    this.bare = false;
    return plan;
  }

  private ahead(w: Wand, gap: number): Plan {
    this.look();
    const plan: Plan = { way: [], takes: null, bursts: null };
    const b = this.fresh(w);
    while (b.age <= LIFE && b.at[1] < this.board.height + b.r) {
      if (b.age % gap === 0) plan.way.push(b.at);
      b.age++;
      if (this.move(b, 1 / 60, (body) => this.pretend(b, body))) continue;
      plan.bursts = b.at;
      break;
    }
    plan.takes = b.rider;
    return plan;
  }

  // ----------------------------------------------------------- simulation

  /** Last thing ahead of a physics step, as nothing else has a say in where they go. After the attempt no new ones come. */
  before(dt: number, running: boolean): void {
    this.over = !running;
    this.time += dt;
    const { drawn, height } = this.board;
    const shapes = drawn.filter((d) => !d.gone).length;
    if (shapes !== this.shapes) {
      this.shapes = shapes;
      this.rides = 0;
      this.stir();
    }
    if (running) for (const w of this.wands) this.tick(w);
    if (this.bubbles.length || !this.wands.every((w) => w.spent)) this.look();
    if (running) for (const w of this.wands) this.scout(w, dt);
    for (const b of [...this.bubbles]) {
      b.prev = b.at;
      b.age++;
      // An egg can hatch in there, and is another body from then on.
      if (b.rider && !(this.defs.has(b.rider) && b.rider.isActive())) this.letGo(b);
      if (b.age > LIFE || !this.move(b, dt)) this.burst(b);
      else if (b.at[1] > height + b.r + OUT) {
        if (b.rider) this.burst(b);
        else this.bubbles.splice(this.bubbles.indexOf(b), 1);
      }
    }
    this.part();
    for (const b of this.bubbles) this.carry(b, dt);
  }

  /** After a physics step: as long as anything else moves, it may still get in the way of a bubble. */
  after(): void {
    const { pieces, drawn } = this.board;
    const moves = (b: Body) => b.isDynamic() && b.isAwake() && b.isActive();
    if (pieces.some((p) => moves(p.body) && p.def.shape.kind !== 'mill') || drawn.some((d) => !d.gone && bodiesOf(d).some(moves))) this.stir();
  }

  private stir(): void {
    for (const w of this.wands) [w.spent, w.scout] = [false, null];
  }

  /** With all the rest at a standstill, send one ahead that nobody sees, to tell whether the ones to come will meet anybody. */
  private scout(w: Wand, dt: number): void {
    if (w.spent) return;
    const b = (w.scout ??= this.fresh(w));
    for (let i = 0; i < AHEAD && !b.rider; i++) {
      if (b.age++ < LIFE && b.at[1] < this.board.height + b.r && this.move(b, dt, (body) => this.pretend(b, body))) continue;
      w.spent = true;
      return;
    }
  }

  /** What is on the board now. Pieces come and go, lines get cut in two, and all of them are told apart by their bodies. */
  private look(): void {
    this.defs.clear();
    for (const { def, body } of this.board.pieces) this.defs.set(body, def);
    this.inks.clear();
    for (const d of this.board.drawn) if (!d.gone) for (const body of bodiesOf(d)) this.inks.set(body, d.ink);
  }

  private tick(w: Wand): void {
    w.age++;
    if (w.age < w.first || (w.age - w.first) % w.every) return;
    const mine = this.bubbles.filter((b) => b.wand === w);
    if (mine.length >= MOST || this.bubbles.some((b) => Math.hypot(b.at[0] - w.from[0], b.at[1] - w.from[1]) < 0.9 * (b.r + w.r))) return;
    this.bubbles.push(this.fresh(w));
    this.count.bubblesBlown++;
  }

  private fresh(wand: Wand): Bubble {
    const { r, from, dir } = wand;
    return { wand, r, at: from, prev: from, v: [dir[0] * BLOW, dir[1] * BLOW], age: 0, rider: null, off: [0, 0], wall: null, spared: new Set() };
  }

  /** One step along its way. False if that is the end of it. `take` is what to do about somebody who goes inside. */
  private move(b: Bubble, dt: number, take = (body: Body) => this.take(b, body)): boolean {
    if (b.rider && !this.fits(b, b.rider)) return false;
    const want = this.aim(b);
    const ease = Math.min(1, EASE * dt);
    b.v = [b.v[0] + (want[0] - b.v[0]) * ease, b.v[1] + (want[1] - b.v[1]) * ease];
    b.at = [b.at[0] + b.v[0] * dt, b.at[1] + b.v[1] * dt];
    b.wall = null;
    let squashed = 0;
    // It may be up against several things at once, and out of one it can get into the next.
    for (let round = 0; round < 3; round++) {
      squashed = 0;
      const near = new Set<Body>();
      for (const f of this.around(b)) {
        const { far, nx, ny } = gapTo(f, b.at);
        if (far >= b.r) continue;
        const body = f.getBody();
        const meeting = this.meets(b, body);
        if (meeting === 'pass') continue;
        if (meeting === 'burst') return false;
        if (meeting === 'loose') {
          near.add(body);
          if (round || b.spared.has(body)) continue;
          if (b.rider || !this.fits(b, body)) return false;
          const c = body.getWorldCenter();
          if (Math.hypot(c.x - b.at[0], c.y - b.at[1]) < b.r) take(body);
          continue;
        }
        const deep = b.r - far;
        squashed = Math.max(squashed, deep);
        b.at = [b.at[0] + nx * deep, b.at[1] + ny * deep];
        b.wall = [nx, ny];
        const into = b.v[0] * nx + b.v[1] * ny;
        if (into < 0) b.v = [b.v[0] - into * nx, b.v[1] - into * ny];
      }
      if (!round) for (const s of b.spared) if (!near.has(s)) b.spared.delete(s);
      if (squashed < 1e-4) break;
    }
    return squashed < SQUASHED * b.r && !this.isHot(b) && !this.board.geysers?.reaches(b.at, 0.6 * b.r);
  }

  /** The speed it is after: up, and along with the wind. Near a planet, up is away from that. */
  private aim(b: Bubble): Vec {
    const g = fallAt(this.board.world, ...b.at);
    const size = Math.hypot(g.x, g.y) || 1;
    const rise = (-RISE * (1 - 2 * this.turned(b))) / size;
    let [x, y] = [g.x * rise, g.y * rise];
    const [wx, wy] = this.wind(b);
    [x, y] = [x + wx, y + wy];
    if (!b.wall) return [x, y];
    const [nx, ny] = b.wall;
    const into = x * nx + y * ny;
    if (into >= 0) return [x, y];
    // Along a slope, then, with just enough of a push to stay on it.
    const [ax, ay] = [x - into * nx, y - into * ny];
    const along = Math.hypot(ax, ay);
    const times = Math.min(SLIPPERY, Math.hypot(x, y) / Math.max(along, 1e-6));
    return [ax * times - 0.1 * nx, ay * times - 0.1 * ny];
  }

  /** How much of it is where things fall up, 0..1. */
  private turned({ at: [x, y], r }: Bubble): number {
    const share = (from: number, long: number, p: number) => Math.min(1, Math.max(0, Math.min(p - from, from + long - p) / (2 * r) + 0.5));
    return Math.max(0, ...(this.board.upside?.zones ?? []).map((z) => Math.min(share(z.x, z.w, x), share(z.y, z.h, y))));
  }

  /** What the fans add to its speed. */
  private wind({ at, r }: Bubble): Vec {
    let [x, y] = [0, 0];
    for (const w of this.board.yard?.winds ?? []) {
      if (w.off) continue;
      const n = w.from.length;
      const [dx, dy] = w.dir;
      const [ox, oy] = [at[0] - (w.from[0][0] + w.from[n - 1][0]) / 2, at[1] - (w.from[0][1] + w.from[n - 1][1]) / 2];
      const far = ox * dx + oy * dy;
      // The rays run from one side to the other, whichever way that is.
      const across = oy * dx - ox * dy;
      const ray = Math.min(n - 1, Math.max(0, Math.floor((across / w.width + 0.5) * n)));
      // Somebody inside stops the wind, but they do so for the bubble.
      if (far < -r || far > w.free[ray] + r) continue;
      const cover = Math.min(across + r, w.width / 2) - Math.max(across - r, -w.width / 2);
      if (cover <= 0) continue;
      const push = Math.min(MOST_DRIFT, DRIFT * (w.gust ?? w.def.wind!.push)) * Math.max(0, 1 - (Math.max(0, far) / w.reach) ** 2) * Math.min(1, cover / (2 * r));
      [x, y] = [x + dx * push, y + dy * push];
    }
    return [x, y];
  }

  /** Whatever may be touching it. */
  private around({ at: [x, y], r }: Bubble): Fixture[] {
    const found: Fixture[] = [];
    this.board.world.queryAABB(new AABB(new Vec2(x - r, y - r), new Vec2(x + r, y + r)), (f) => {
      if (!f.isSensor() && f.getBody().isActive()) found.push(f);
      return true;
    });
    return found;
  }

  private meets(b: Bubble, body: Body): Meeting {
    if (body === b.rider || this.riders.has(body)) return 'pass';
    const ink = this.inks.get(body);
    if (this.bare && (ink !== undefined || (body.isDynamic() && this.defs.get(body)?.shape.kind !== 'mill'))) return 'pass';
    if (ink !== undefined) return ink === 'bouncy' ? 'glide' : 'burst';
    if (isGrain(body)) return this.bare ? 'pass' : 'burst';
    const def = this.defs.get(body);
    // The floor and the walls.
    if (!def) return 'glide';
    const { kind } = def.shape;
    const speed = Math.hypot(...b.v) || 1;
    if (this.board.oneways?.isOpenTo(body, [b.v[0] / speed, b.v[1] / speed])) return 'pass';
    if (isAnimal(def.shape) || kind === 'fox' || kind === 'mill' || def.snips || def.fire) return 'burst';
    if (body.isDynamic()) return 'loose';
    // What moves by itself is a gate, or else the crow has it.
    return body.isStatic() || def.gate ? 'glide' : 'pass';
  }

  /** Whether there is room for it inside, and nothing that holds it. */
  private fits({ r }: Bubble, body: Body): boolean {
    const { fires, rockets, honey } = this.board;
    if (body.getMass() > HENS * HEN || sizeOf(body) > r - ROOM) return false;
    for (let j = body.getJointList(); j; j = j.next ?? null) if (!isMudGrip(j.joint!)) return false;
    return !fires?.isBurning(body) && !rockets?.isBurning(body) && !(honey && honey.clump(body)?.length !== 1);
  }

  /** Has it got into a fire, or the flames above one? */
  private isHot(b: Bubble): boolean {
    return Boolean(this.board.fires?.kindling.some((k) => {
      if (k.litAt === null || !k.body.isActive()) return false;
      const flame = flameOf(k.def);
      for (let f = k.body.getFixtureList(); f; f = f.getNext()) {
        for (const up of [0, flame / 2, flame]) if (gapTo(f, [b.at[0], b.at[1] - up]).far < 0.9 * b.r) return true;
      }
      return false;
    }));
  }

  // ------------------------------------------------------------- the rider

  private take(b: Bubble, body: Body): void {
    this.pretend(b, body);
    this.riders.add(body);
    this.count.bubblesFilled++;
    this.rides++;
    // Whatever lay on it has to notice.
    for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  }

  /** All that a bubble which is only thought of has to know. */
  private pretend(b: Bubble, body: Body): void {
    const c = body.getWorldCenter();
    b.rider = body;
    b.off = [c.x - b.at[0], c.y - b.at[1]];
    b.spared = new Set(this.around(b).filter((f) => gapTo(f, b.at).far < b.r && this.meets(b, f.getBody()) === 'loose').map((f) => f.getBody()));
  }

  /** Have whoever is inside end this step where the bubble does. */
  private carry(b: Bubble, dt: number): void {
    const { rider } = b;
    if (!rider) return;
    // Mud takes hold of whatever is in it, but not of this.
    for (let j = rider.getJointList(); j; ) {
      const next = j.next ?? null;
      if (isMudGrip(j.joint!)) this.board.world.destroyJoint(j.joint!);
      j = next;
    }
    const far = Math.hypot(...b.off);
    const left = far && 1 - Math.min(1, SETTLE * dt, (2 * dt) / far);
    b.off = [b.off[0] * left, b.off[1] * left];
    const c = rider.getWorldCenter();
    const g = this.board.world.getGravity();
    // Less what gravity is about to add to it.
    const fall = rider.getGravityScale() * dt;
    rider.setAwake(true);
    rider.setLinearVelocity(new Vec2((b.at[0] + b.off[0] - c.x) / dt - g.x * fall, (b.at[1] + b.off[1] - c.y) / dt - g.y * fall));
    const lean = rider.getAngle();
    rider.setAngularVelocity(-STRAIGHTEN * Math.atan2(Math.sin(lean), Math.cos(lean)));
  }

  private letGo(b: Bubble): void {
    if (b.rider) this.riders.delete(b.rider);
    b.rider = null;
  }

  private burst(b: Bubble): void {
    const { rider } = b;
    if (rider?.isActive()) {
      rider.setLinearVelocity(new Vec2(...b.v));
      rider.setAngularVelocity(0);
      rider.setAwake(true);
    }
    this.letGo(b);
    this.bubbles.splice(this.bubbles.indexOf(b), 1);
    this.count.bubblesBurst++;
    this.pops.push({ at: b.at, r: b.r, time: this.time });
    if (this.pops.length > 8) this.pops.shift();
  }

  /** Those that have run into each other lie side by side. */
  private part(): void {
    const all = this.bubbles;
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const [dx, dy] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
        const far = Math.hypot(dx, dy);
        const by = Math.min(APART, (a.r + b.r - far) / 2);
        if (by <= 0) continue;
        const [nx, ny] = far > 1e-6 ? [dx / far, dy / far] : [0, 1];
        a.at = [a.at[0] - nx * by, a.at[1] - ny * by];
        b.at = [b.at[0] + nx * by, b.at[1] + ny * by];
      }
    });
  }

  /** For free play: go on from another board. `heir` stands in for a wand that was turned or stretched. */
  adopt(old: Bubbles, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    this.time = old.time;
    Object.assign(this.count, old.count);
    this.pops.push(...old.pops);
    for (const w of this.wands) {
      const was = old.wands.find((o) => heir(o.body) === w.body);
      if (!was) continue;
      w.age = was.age;
      for (const b of old.bubbles) {
        if (b.wand !== was) continue;
        const rider = b.rider && twin(b.rider);
        if (b.rider && !rider) continue;
        this.bubbles.push({ ...b, wand: w, rider: rider ?? null, spared: new Set([...b.spared].flatMap((s) => twin(s) ?? [])) });
        if (rider) this.riders.add(rider);
      }
    }
  }
}

/** How far the edge of a fixture is from a spot, less than 0 if that is inside, and which way is out of it from there. */
function gapTo(f: Fixture, [x, y]: Vec): { far: number; nx: number; ny: number } {
  const body = f.getBody();
  const s = f.getShape() as unknown as { m_p?: Vec2; m_radius: number; m_vertices?: Vec2[]; m_normals?: Vec2[] };
  if (s.m_p) {
    const c = body.getWorldPoint(s.m_p);
    const [dx, dy] = [x - c.x, y - c.y];
    const d = Math.hypot(dx, dy);
    return d > 1e-9 ? { far: d - s.m_radius, nx: dx / d, ny: dy / d } : { far: -s.m_radius, nx: 0, ny: 1 };
  }
  const p = body.getLocalPoint(new Vec2(x, y));
  const pts = s.m_vertices ?? [];
  // The side it is furthest out of, or inside: closest to getting out of.
  let side = 0;
  let out = -Infinity;
  pts.forEach((v, i) => {
    const n = s.m_normals![i];
    const d = (p.x - v.x) * n.x + (p.y - v.y) * n.y;
    if (d > out) [side, out] = [i, d];
  });
  if (!pts.length) return { far: Infinity, nx: 0, ny: 0 };
  if (out <= 0) {
    const n = body.getWorldVector(s.m_normals![side]);
    return { far: out, nx: n.x, ny: n.y };
  }
  let far = Infinity;
  let [nx, ny] = [0, 0];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const [ex, ey] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey)));
    const [dx, dy] = [p.x - a.x - ex * t, p.y - a.y - ey * t];
    const d = Math.hypot(dx, dy);
    if (d < far) [far, nx, ny] = [d, dx / d, dy / d];
  });
  const n = body.getWorldVector(new Vec2(nx, ny));
  return { far, nx: n.x, ny: n.y };
}

/** From the middle of its weight to the furthest of it (m). */
function sizeOf(body: Body): number {
  const c = body.getLocalCenter();
  let size = 0;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const s = f.getShape() as unknown as { m_p?: Vec2; m_radius: number; m_vertices?: Vec2[] };
    if (s.m_p) size = Math.max(size, Math.hypot(s.m_p.x - c.x, s.m_p.y - c.y) + s.m_radius);
    else for (const v of s.m_vertices ?? []) size = Math.max(size, Math.hypot(v.x - c.x, v.y - c.y));
  }
  return size;
}

/** The biggest hen, by her radius, that there is room for in a bubble of that size (m). */
export const roomIn = (size: number): number => size - ROOM;
/** The most that one carries, in metres of plain line. */
export const LIFTS = (HENS * HEN) / STROKE_W;

const secs = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'second' : 'seconds'}`;

/** What a screen reader is told about them. */
export function describeBubbles({ wands }: Bubbles): string {
  const when = wands.map(({ def }) => {
    const { every, first = every } = def.wand!;
    return first === every ? `every ${secs(every)}` : `after ${secs(first)}, and then every ${secs(every)}`;
  });
  return `${wands.length === 1 ? 'There is a bubble wand' : `There are ${wands.length} bubble wands`}: a bubble leaves ${when.join('; ')}, and rises. It takes a hen, a chick or an egg along inside, and bursts on anything drawn.`;
}
