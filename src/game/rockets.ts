import { Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { Pose } from './engine';
import type { Found } from './fire';
import { EARTH, paceIn } from './moon';
import type { Pond } from './pond';
import { turnOf } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * Firework rockets. The engine calls `before` ahead of every physics step, and fire.ts says when fire has got to one; levels
 * without a rocket never create a Rockets at all, and without a fire nothing can light them.
 *
 * The rules, kept to what a player can guess:
 *  - Any fire that touches a rocket lights its fuse. That fizzes for a moment, which hurts nobody, and off it goes.
 *  - It flies straight the way its cap points. It pushes as hard as its own weight has it, so whatever it carries, pushes or tows
 *    slows it down, and too much keeps it on the ground. What leans on it turns it, and it goes on the way it has been turned.
 *  - Only the flame at its tail is hot, and only while it is there. That lights at once whatever is in it (hay, ink, the next rocket),
 *    and is the end of a bird. It is as long as it looks, and doesn't go through things.
 *  - Water at its tail puts out the fuse, which can be lit again once it is dry. A flame that gets wet is out for good.
 *  - Burnt out it is a light, empty tube that stays on the board. The burst of stars is only for show.
 */

/** How long the fuse fizzes (s). */
export const FUSE_TIME = 0.7;
/** How far the flame reaches out of the tail (m), where nothing is in its way. */
export const TAIL = 0.75;
/** No rocket drives itself faster than this (m/s). */
const TOP_SPEED = 11;
/**
 * What keeps a rocket under way on its course: how fast it loses what speed it has to the side and what turn it has (1/s), and how many
 * times harder it is to turn than its size would have it. A real one has a long stick for that. It lets one tow a rope without going head over heels.
 */
const FINS = 6;
const STICK = 6;
const STEADY = 6;
const SPENT_STEADY = 1;
/** What a spent rocket weighs, as a share of what it did, and how much the air slows it (1/s): it is only paper by then. */
const EMPTY = 0.4;
const SPENT_DRAG = 0.8;
/** This far above the top of the board (m) it burns out whatever it has left, so that it always comes down again. */
const CEILING = 5;
/** Where the flame comes out, as seen from the middle, is this far inside the box (m), so that it feels what the tail stands on. */
const INSIDE = 0.05;
/** How long the burst of stars lasts, and a puff of the trail (s). */
export const BURST_TIME = 1;
export const TRAIL_TIME = 0.8;
const TRAIL_EVERY = 0.05;

export interface Rocket {
  def: PieceDef;
  body: Body;
  prev: Pose;
  w: number;
  h: number;
  /** Seconds left of the fuse. Null while it isn't lit. */
  fuse: number | null;
  /** Its flame is on. */
  flying: boolean;
  /** Seconds of burning left in it. */
  left: number;
  spent: boolean;
  /** How far the flame gets just now (m). */
  flame: number;
  /** `Rockets.time` when it burst, and where. */
  burst: { at: Vec; time: number } | null;
}

export class Rockets {
  readonly rockets: Rocket[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { fizzed: 0, launched: 0, burst: 0 };
  /** Smoke along the way, for the painter. */
  readonly trail: Array<{ at: Vec; time: number }> = [];

  private readonly byBody = new Map<Body, Rocket>();
  private puffed = 0;

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body; prev: Pose }>,
    private readonly pond: Pond | null,
    /** How tall the board is (m). */
    private readonly height: number,
  ) {
    for (const { def, body, prev } of pieces) {
      if (!def.rocket || def.shape.kind !== 'box' || !body.isDynamic()) continue;
      const { w, h } = def.shape;
      const r: Rocket = { def, body, prev, w, h, fuse: null, flying: false, left: def.rocket.lasts, spent: false, flame: 0, burst: null };
      this.rockets.push(r);
      this.byBody.set(body, r);
    }
  }

  /** It has another size than it had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    const r = this.byBody.get(body);
    if (!r || def.shape.kind !== 'box') return;
    Object.assign(r, { def, w: def.shape.w, h: def.shape.h });
    if (r.flying) steady(body);
  }

  // --------------------------------------------------------------- asking

  /** True while a fuse fizzes or a rocket burns, so the board has not settled yet. */
  get busy(): boolean {
    return this.rockets.some((r) => (r.fuse !== null || r.flying) && r.body.isActive());
  }

  /** True while there are stars or smoke in the air that have to be painted. */
  get sparkling(): boolean {
    return this.rockets.some((r) => r.burst && this.time - r.burst.time < BURST_TIME) || this.trail.some((p) => this.time - p.time < TRAIL_TIME);
  }

  /** Whether its fuse or its flame burns right now. */
  isBurning(body: Body): boolean {
    const r = this.byBody.get(body);
    return Boolean(r && (r.fuse !== null || r.flying) && body.isActive());
  }

  // ----------------------------------------------------------- simulation

  /** There is fire at this. Only means anything to a rocket that is still to go. */
  light(body: Body): void {
    const r = this.byBody.get(body);
    if (!r || r.spent || r.flying || r.fuse !== null || this.isWet(r)) return;
    r.fuse = FUSE_TIME;
    this.count.fizzed++;
    body.setAwake(true);
  }

  /** Ahead of a physics step. `steam` is told what the water has put out. */
  before(dt: number, steam: (body: Body) => void): void {
    this.time += dt;
    let smoke = false;
    for (const r of this.rockets) {
      const { body } = r;
      if (r.fuse === null && !r.flying) continue;
      if (!body.isActive()) {
        r.fuse = null;
        r.flying = false;
        continue;
      }
      if (this.isWet(r)) {
        steam(body);
        r.fuse = null;
        if (r.flying) this.spend(r);
        continue;
      }
      if (r.fuse !== null) {
        if ((r.fuse -= dt) > 1e-9) continue;
        r.fuse = null;
        r.flying = true;
        steady(body);
        this.count.launched++;
      }
      if (r.left <= 1e-9 || body.getPosition().y > this.height + CEILING) {
        this.burst(r);
        continue;
      }
      r.left -= dt;
      this.push(r, dt);
      if (this.time - this.puffed >= TRAIL_EVERY) {
        smoke = true;
        this.trail.push({ at: pointOn(r, -r.h / 2 - 0.2), time: this.time });
        if (this.trail.length > 40) this.trail.shift();
      }
    }
    if (smoke) this.puffed = this.time;
  }

  /** Along its own axis, for its own weight. Across that its fins hold it: neither its weight nor an old course takes it off to the side. */
  private push({ def, body }: Rocket, dt: number): void {
    const { x, y } = body.getWorldVector(new Vec2(0, 1));
    const v = body.getLinearVelocity();
    const along = v.x * x + v.y * y;
    const across = v.x * y - v.y * x;
    const push = Math.min(def.rocket!.push, Math.max(0, (TOP_SPEED - along) / dt));
    // The part of gravity that pulls it aside is -g * x that way, if the board is level.
    const g = this.world.getGravity();
    const hold = turnOf(body) * (g.y * x - g.x * y) - across * FINS;
    const m = body.getMass();
    body.applyForce(new Vec2((x * push + y * hold) * m, (y * push - x * hold) * m), body.getWorldCenter(), true);
  }

  private burst(r: Rocket): void {
    r.burst = { at: pointOn(r, r.h / 2), time: this.time };
    this.count.burst++;
    this.spend(r);
  }

  private spend(r: Rocket): void {
    r.flying = false;
    r.spent = true;
    r.left = 0;
    r.flame = 0;
    r.body.setAngularDamping(SPENT_STEADY);
    r.body.setLinearDamping(SPENT_DRAG * paceIn(this.world));
    const f = r.body.getFixtureList()!;
    f.setDensity(f.getDensity() * EMPTY);
    r.body.resetMassData();
  }

  /** What counts is its tail. In a boat it is dry (the pond knows). */
  private isWet(r: Rocket): boolean {
    if (!this.pond?.isWet(r.body)) return false;
    const [x, y] = pointOn(r, -r.h / 2 + INSIDE);
    return this.pond.water.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h);
  }

  /** After a physics step: tell of everything that is in a flame. Only the nearest things are, as it doesn't go through them. */
  inFlames(found: Found): void {
    for (const r of this.rockets) {
      if (!r.flying || !r.body.isActive()) continue;
      r.flame = 0;
      for (const side of [0, -0.3, 0.3]) {
        const from = new Vec2(...pointOn(r, -r.h / 2 + INSIDE, side * r.w));
        const to = new Vec2(...pointOn(r, -r.h / 2 - TAIL, side * r.w));
        let far = 1;
        const hit: Fixture[] = [];
        this.world.rayCast(from, to, (fixture, _point, _normal, fraction) => {
          if (fixture.isSensor() || fixture.getBody() === r.body) return -1;
          far = fraction;
          hit[0] = fixture;
          return fraction;
        });
        r.flame = Math.max(r.flame, far * (TAIL + INSIDE) - INSIDE);
        if (hit.length) found(hit[0], [from.x + (to.x - from.x) * far, from.y + (to.y - from.y) * far]);
      }
    }
  }

  /** Whether this is within `far` metres of a flame that is on. */
  warms(body: Body, far: number): boolean {
    return this.rockets.some((r) => {
      if (!r.flying || !r.body.isActive()) return false;
      const flame = [0, 0.5, 1].map((s) => pointOn(r, -r.h / 2 - s * r.flame));
      for (let f = body.getFixtureList(); f; f = f.getNext()) {
        const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
        if (flame.some(([x, y]) => Math.hypot(Math.max(lo.x - x, 0, x - hi.x), Math.max(lo.y - y, 0, y - hi.y)) <= far)) return true;
      }
      return false;
    });
  }

  /** The nearest spot in the flame of any of them to this one, if one is flying. */
  heatNear([x, y]: Vec): Vec | null {
    const all = this.rockets.filter((r) => r.flying && r.body.isActive()).flatMap((r) => [0, 0.5, 1].map((s) => pointOn(r, -r.h / 2 - s * r.flame)));
    return all.reduce<Vec | null>((best, p) => (!best || Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best), null);
  }

  // ----------------------------------------------------------- free play

  /** Burn on from another board, of which this one is a copy. `twin` finds what stands in for a body there. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Rockets;
    this.time = old.time;
    this.puffed = old.puffed;
    Object.assign(this.count, old.count);
    this.trail.push(...old.trail);
    for (const was of old.rockets) {
      const r = this.byBody.get(twin(was.body)!);
      if (!r) continue;
      if (was.spent) this.spend(r);
      else if (was.flying) steady(r.body);
      Object.assign(r, { fuse: was.fuse, flying: was.flying, left: was.left, flame: was.flame, burst: was.burst });
    }
  }
}

function steady(body: Body): void {
  body.setAngularDamping(STEADY);
  body.setMassData({ mass: body.getMass(), center: body.getLocalCenter().clone(), I: body.getInertia() * STICK });
}

/** A spot on the board, `up` from the middle of a rocket towards its cap and `side` to its right. */
function pointOn({ body }: Rocket, up: number, side = 0): Vec {
  const p = body.getWorldPoint(new Vec2(side, up));
  return [p.x, p.y];
}

/** How high it flies by itself (m), and how much it could just about lift (kg). For the editor. */
export function powerOf({ shape, density = 1, rocket }: PieceDef, gravity = EARTH): { climb: number; lifts: number } {
  if (!rocket || shape.kind !== 'box' || rocket.push <= gravity) return { climb: 0, lifts: 0 };
  const gain = rocket.push - gravity;
  const drag = SPENT_DRAG * Math.sqrt(gravity / EARTH);
  const speeding = Math.min(rocket.lasts, TOP_SPEED / gain);
  const v = gain * speeding;
  // Slowed by the air it doesn't get quite as far as it would on the speed it has.
  const coast = v / drag - (gravity / drag ** 2) * Math.log(1 + (v * drag) / gravity);
  return { climb: (v * speeding) / 2 + TOP_SPEED * (rocket.lasts - speeding) + coast, lifts: (gain / gravity) * shape.w * shape.h * density };
}

/** What a screen reader is told about them. */
export function describeRockets({ rockets }: Rockets): string {
  const n = rockets.length;
  return `There ${n === 1 ? 'is a rocket' : `are ${n} rockets`} on the board. Once fire has reached ${n === 1 ? 'it, it' : 'one, it'} flies the way its cap points. The flame at its tail is hot, so keep birds out of it.`;
}
