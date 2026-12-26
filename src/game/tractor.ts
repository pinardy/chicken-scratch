import { PolygonShape, Vec2 } from 'planck';
import type { Body, World } from 'planck';
import type { Gears, Hub } from './gears';
import type { Ropes } from './rope';
import { cutAtParts } from './mills';
import type { PieceDef, ShapeDef, Vec } from './types';

/**
 * The tractor: a low wagon with an engine at one end, a pipe on that, and an axle near either end. The axles are hubs (gears.ts) that go where
 * the tractor goes, so what the player draws round one is its wheel. Levels without one never create a Tractors at all.
 *
 * The rules, so that a player can plan around them:
 *  - Without wheels it lies on its belly. A loop round an axle becomes a round wheel as on any hub, any other line across an
 *    axle goes on as it is, and one that is no wheel hobbles. One shape to an axle. A loop round both is no wheel of either.
 *  - A wheel grows out of its axle in a moment, and lifts the tractor as it does.
 *  - The engine starts as soon as both axles have something on them, or WAIT seconds after the first got something, so that there
 *    is time to draw the second wheel. Until then the tractor stands with its brake on.
 *  - It turns both axles at a steady speed, so a big wheel is fast. But it is only so strong, so a big wheel is also weak: it
 *    stalls on a slope that a small one climbs. It never backs up. A trailer has no engine: its axles turn freely.
 *  - What it can't push it leans against, wheels still, and it goes on once that is out of the way. But wheels that have turned for
 *    BOGGED seconds since they last got it anywhere (they slip, or are up in the air) make the engine cut out, and the board comes
 *    to rest. It starts again, as above, when a wheel is put on or taken off.
 *  - The engine is as strong as the tractor is heavy: on the moon it climbs what it does on the farm.
 *  - Wheels are on the side of the tractor. The pen goes across the tractor to draw them, and they turn in front of it, and
 *    in front of birds, eggs and balls too: those are carried or pushed by the tractor itself, never by a wheel. A rope that is
 *    tied to the tractor hangs behind its wheels as well.
 *    Wheels roll on, and bump into, everything else.
 *  - A line that goes across the tractor without going on an axle ends where the tractor begins.
 *  - Wheels don't mesh with the wheels on hubs, or with each other. They bump into them, teeth and all, as into anything else: a
 *    tractor leans on a wheel that is in its way, and doesn't drive it.
 */

export type TractorShape = Extract<ShapeDef, { kind: 'tractor' }>;

/** How tall it is from its belly to the top of its pipe, for each metre of its length. */
const TALL = 0.4;
export const tractorHeight = ({ w }: TractorShape): number => TALL * w;

/** The bed takes up this much of the height, and what stands on it reaches this far up. The rest is the pipe. */
const BED = 0.375;
const DECK = 0.78;
/** How long the engine is and how thick a tailboard, as shares of the length. So are the corner that is off its nose, and half the pipe. */
const ENGINE = 0.24;
const BOARD = 0.07;
const NOSE = 0.05;
const PIPE = 0.022;
/** How far in from the ends the axles are, as a share of the length. */
const INSET = 0.15;
/** An axle is no thicker than this (m), nor than fits in the bed. */
const AXLE = 0.2;

/** It is this much heavier than boards of its size: as much as five hens. That keeps it on its wheels when it runs into a wall. */
const IRON = 3;

/** Its belly is smooth, so that one wheel is enough to drag it along. */
const SKID = 0.25;

/**
 * What the engine can do at each axle (Nm), and the most it pushes with at the rim of a wheel (N), which is a bit less than a wheel has
 * grip for on level ground: so against a wall it stalls instead of spinning on the spot. With these, wheels of any size climb 20 degrees,
 * those up to 1.6 m across 25, only those under a metre 30, and none 35. A step is taken by the front wheel if it is no higher than about
 * half of what that wheel is from its middle to its rim.
 */
export const TORQUE = 9;
export const PUSH = 13;
/** A new wheel starts out this small (m, to the middle of its line) and grows this fast (m/s). */
export const SPROUT = 0.1;
export const GROWS = 3;

/** No wheel reaches further from its axle than this (m), and what an octagon has to be larger by to hold a circle. */
const REACH = 1.3;
const COS8 = Math.cos(Math.PI / 8);
/** Half of how thick a rope is, where a line is cut short by one (m). */
const ROPE = 0.05;
/** With one axle still bare, the engine waits this long (s) before it starts. */
export const WAIT = 3;
/** How far it goes between two putts of the engine (m). */
export const PUTT = 0.3;
/** Wheels that have turned for this long (s) without getting the tractor this far (m) make the engine cut out. */
export const BOGGED = 4;
const NOWHERE = 0.25;

export const isTractor = (def: PieceDef): boolean => def.shape.kind === 'tractor';

/** Everything there is to know about the way one is built, in its own frame. */
export interface TractorPlan {
  h: number;
  /** Which end the engine is at, and so which way it goes: 1 for +x, -1 for -x, and 0 for a trailer. */
  front: number;
  /** The solid parts: the bed, then what stands on either end of it, then the pipe if there is an engine. All convex, counter-clockwise. */
  parts: Vec[][];
  /** Once round the outside of all of them. */
  outline: Vec[];
  /** The two axles, the left one first, and how thick they are. */
  axles: [Vec, Vec];
  axle: number;
  /** The top of the bed, and how far the room on it goes to either side. */
  floor: number;
  room: [number, number];
  /** How high what stands on the bed is, and where the top of the pipe is, if there is one. */
  deck: number;
  pipe?: Vec;
}

export function tractorPlan(shape: TractorShape, drives = 0): TractorPlan {
  const { w } = shape;
  const h = tractorHeight(shape);
  // Clockwise wheels roll to the right.
  const front = drives ? -Math.sign(drives) : 0;
  const [y0, floor, deck] = [-h / 2, -h / 2 + BED * h, -h / 2 + DECK * h];
  const y = y0 + (BED * h) / 2;
  // As for one that drives to the right. The other is its mirror image.
  const [back, hood, nose, pipe, t] = [-w / 2 + BOARD * w, w / 2 - ENGINE * w, NOSE * w, w / 2 - 0.68 * ENGINE * w, PIPE * w];
  const boards: Vec[] = [[-w / 2, floor], [back, floor], [back, deck], [-w / 2, deck]];
  const built: Vec[][] = front
    ? [boards, [[hood, floor], [w / 2, floor], [w / 2, deck - nose], [w / 2 - nose, deck], [hood, deck]], [[pipe - t, deck], [pipe + t, deck], [pipe + t, h / 2], [pipe - t, h / 2]]]
    : [boards, [[w / 2 - BOARD * w, floor], [w / 2, floor], [w / 2, deck], [w / 2 - BOARD * w, deck]]];
  const round: Vec[] = [[-w / 2, y0], [w / 2, y0], ...built[1].slice(1, -1), ...(front ? [[pipe + t, deck], [pipe + t, h / 2], [pipe - t, h / 2], [pipe - t, deck]] as Vec[] : []), built[1].at(-1)!, built[1][0], boards[1], boards[2], boards[3]];
  // Turned over, a shape goes round the other way.
  const flip = (pts: Vec[]): Vec[] => (front < 0 ? pts.map(([px, py]): Vec => [-px, py]).reverse() : pts);
  const [rear, engine, stack] = built.map(flip);
  return {
    h,
    front,
    parts: [[[-w / 2, y0], [w / 2, y0], [w / 2, floor], [-w / 2, floor]], ...(front < 0 ? [engine, rear] : [rear, engine]), ...(stack ? [stack] : [])],
    outline: flip(round),
    axles: [[-w / 2 + INSET * w, y], [w / 2 - INSET * w, y]],
    axle: Math.min(AXLE, 0.45 * BED * h),
    floor,
    room: front < 0 ? [-hood, -back] : [back, front ? hood : w / 2 - BOARD * w],
    deck,
    ...(front && { pipe: [front * pipe, h / 2] as Vec }),
  };
}

/** Build one. */
export function shapeTractor(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  if (def.shape.kind !== 'tractor') return;
  for (const pts of tractorPlan(def.shape, def.drives).parts) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat, density: mat.density * IRON, friction: def.friction ?? SKID });
}

/** A thin box round a link of rope, counter-clockwise. */
function strip([ax, ay]: Vec, [bx, by]: Vec): Vec[] {
  const long = Math.hypot(bx - ax, by - ay) || 1;
  const [nx, ny] = [(-(by - ay) / long) * ROPE, ((bx - ax) / long) * ROPE];
  return [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]];
}

export interface Tractor {
  def: PieceDef;
  body: Body;
  plan: TractorPlan;
  /** Its axles as the hubs they are. */
  axles: Hub[];
  /** Where it was when the engine last putted. */
  heard: Vec;
  /** For how long it has had something on an axle while things move (s), and whether the engine runs. A trailer never starts. */
  waited: number;
  started: boolean;
  /** Where it was when its wheels last got it somewhere, and for how long they have turned in vain since (s). */
  from: Vec;
  spun: number;
  /** What was on its axles when the engine cut out. Null if it hasn't. */
  cut: Array<Body | null> | null;
}

export class Tractors {
  readonly tractors: Tractor[] = [];
  /** How often an engine has started, has putted and has cut out, for the sounds. */
  readonly count = { engineStarts: 0, putts: 0, engineStops: 0 };
  private readonly chassis = new Set<Body>();
  /** Everything round, and how large it is. */
  private readonly balls = new Map<Body, number>();

  constructor(
    world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
    private readonly gears: Gears,
    /** The ropes of the board, once there are any. */
    private readonly ropes: () => Ropes | null,
  ) {
    for (const { def, body } of pieces) {
      if (def.shape.kind === 'ball') this.balls.set(body, def.shape.r);
      if (def.shape.kind !== 'tractor') continue;
      const { x, y } = body.getPosition();
      const axles = gears.hubs.filter((h) => h.body === body);
      this.tractors.push({ def, body, plan: tractorPlan(def.shape, def.drives), axles, heard: [x, y], waited: 0, started: false, from: [x, y], spun: 0, cut: null });
      this.chassis.add(body);
      // Until the engine starts, the axles are held as those of a motor without power are.
      for (const h of axles) if (h.speed) h.off = true;
    }
    // Wheels are on the side of the tractor, and whoever rides on it or stands next to it is behind them.
    world.on('pre-solve', (contact) => {
      if (this.passes(contact.getFixtureA().getBody(), contact.getFixtureB().getBody())) contact.setEnabled(false);
    });
  }

  // --------------------------------------------------------------- asking

  /** The pen goes across a tractor, to draw its wheels, and across what its wheels turn in front of: a rope that is tied to it, and whoever rides on it. */
  letsPen(body: Body): boolean {
    if (this.chassis.has(body) || this.near(body)) return true;
    const ropes = this.ropes();
    return ropes !== null && this.tractors.some((t) => ropes.hangsFrom(body, t.body));
  }

  /** The tractor that something round is on or next to, where a wheel of it could be. */
  private near(ball: Body): Tractor | undefined {
    const r = this.balls.get(ball);
    if (r === undefined || !ball.isActive()) return undefined;
    const { x, y } = ball.getPosition();
    return this.tractors.find((t) => t.body.isActive() && t.axles.some(({ at }) => Math.hypot(at[0] - x, at[1] - y) <= REACH + r));
  }

  /** Is one of these two on an axle, and in front of the other? */
  passes(a: Body, b: Body): boolean {
    return this.behind(a, b) || this.behind(b, a);
  }

  /** Is this behind that, if that is on an axle? Whatever is round is, and so is a rope that is tied to the same tractor. */
  private behind(it: Body, wheel: Body): boolean {
    const hub = this.gears.mountedOn(wheel)?.hub;
    if (!hub?.axle) return false;
    return this.balls.has(it) || Boolean(this.ropes()?.hangsFrom(it, hub.body));
  }

  /** True while an engine runs and has something to turn. */
  isDriving(t: Tractor): boolean {
    return t.started && t.axles.some((h) => h.on !== null);
  }

  /** True while an engine is about to start, so the board has not settled yet. */
  get busy(): boolean {
    return this.tractors.some((t) => t.plan.front !== 0 && !t.started && !t.cut && t.axles.some((h) => h.on !== null));
  }

  /**
   * What is left of a finished line, given in world coordinates: all of it if it goes on an axle or misses every tractor, and else
   * its longest stretch clear of them. `half` is half the thickness of the line. Null if nothing is clear.
   */
  trim(line: Vec[], half: number, limp: boolean): Vec[] | null {
    const on = limp ? undefined : this.gears.plan(line)?.hub;
    const at = (body: Body, pts: Vec[]) => pts.map(([x, y]): Vec => {
      const w = body.getWorldPoint(new Vec2(x, y));
      return [w.x, w.y];
    });
    // Its ropes are in the way of what is no wheel of it, as it is itself.
    const ropes = (but?: Body) =>
      (limp ? [] : (this.ropes()?.ropes ?? []))
        .filter((r) => r.ties.some((t) => t && this.chassis.has(t.body)) && !r.ties.some((t) => t?.body === but))
        .flatMap((r) => r.links.map((l) => at(l.body, strip(l.a, l.b))));
    // And so is whoever rides on it. A line ends where a bird begins.
    const riders = (but?: Body) =>
      [...this.balls].flatMap(([ball, r]) => {
        const by = this.near(ball);
        if (!by || by.body === but) return [];
        const { x, y } = ball.getPosition();
        return [Array.from({ length: 8 }, (_, i): Vec => [x + (r / COS8) * Math.cos((i + 0.5) * (Math.PI / 4)), y + (r / COS8) * Math.sin((i + 0.5) * (Math.PI / 4))])];
      });
    const parts = (but?: Body) => [...this.tractors.filter((t) => t.body.isActive() && t.body !== but).flatMap(({ body, plan }) => plan.parts.map((pts) => at(body, pts))), ...ropes(but), ...riders(but)];
    const cut = cutAtParts(line, parts(on?.axle && on.body), half);
    // Cut short by another tractor, it may not get as far as the axle any more.
    if (cut === line || !cut || !on?.axle || this.gears.plan(cut)?.hub === on) return cut;
    return cutAtParts(line, parts(), half);
  }

  // ----------------------------------------------------------- simulation

  /** After a physics step. */
  after(dt: number, running: boolean): void {
    for (const t of this.tractors) {
      const on = t.axles.filter((h) => h.on !== null).length;
      const { x, y } = t.body.getPosition();
      // Another wheel, or one less, and it is worth another try.
      if (t.cut?.some((was, i) => was !== (t.axles[i].on?.body ?? null))) Object.assign(t, { cut: null, waited: 0 });
      if (running && on && t.plan.front && !t.started && !t.cut) {
        t.waited += dt;
        if (on === t.axles.length || t.waited >= WAIT) {
          Object.assign(t, { started: true, from: [x, y], spun: 0 });
          for (const h of t.axles) h.off = false;
          this.count.engineStarts++;
        }
      } else if (running && t.started) {
        // Leaning on something with its wheels still is no effort, and can go on for as long as it likes.
        const turns = t.axles.some((h) => h.on && Math.abs(h.on.body.getAngularVelocity() - t.body.getAngularVelocity()) > Math.abs(h.speed) / 4);
        if (Math.hypot(x - t.from[0], y - t.from[1]) > NOWHERE) Object.assign(t, { from: [x, y], spun: 0 });
        else if (turns && (t.spun += dt) >= BOGGED) {
          Object.assign(t, { started: false, cut: t.axles.map((h) => h.on?.body ?? null) });
          for (const h of t.axles) h.off = true;
          this.count.engineStops++;
        }
      }
      if (!running || !this.isDriving(t)) t.heard = [x, y];
      else if (Math.hypot(x - t.heard[0], y - t.heard[1]) >= PUTT) {
        t.heard = [x, y];
        this.count.putts++;
      }
    }
  }

  /** Free play goes on with another board. */
  adopt(old: Tractors, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const t of this.tractors) {
      const was = old.tractors.find((o) => twin(o.body) === t.body);
      if (!was) continue;
      const { waited, started, heard, from, spun } = was;
      Object.assign(t, { waited, started, heard, from, spun, cut: was.cut && was.cut.map((b) => (b && twin(b)) ?? null) });
      for (const h of t.axles) if (h.speed) h.off = !started;
    }
  }
}

/** For whoever can't see the board. */
export function describeTractors({ tractors }: Tractors): string {
  const driven = tractors.filter((t) => t.plan.front);
  const trailers = tractors.length - driven.length;
  const ways = [...new Set(driven.map((t) => (t.plan.front > 0 ? 'right' : 'left')))];
  const parts = [
    ...(driven.length === 1 ? [`a tractor that drives to the ${ways[0]}`] : driven.length ? [`${driven.length} tractors that drive to the ${ways.join(' or ')}`] : []),
    ...(trailers ? [trailers === 1 ? 'a trailer' : `${trailers} trailers`] : []),
  ];
  const many = tractors.length > 1;
  return `There ${many ? 'are' : 'is'} ${parts.join(' and ')} without wheels. A loop drawn round an axle becomes a wheel${driven.length ? '. The engine starts when both axles have one, or three seconds after the first, and cuts out if the wheels turn for four seconds without getting anywhere' : ''}. Wheels turn in front of birds and eggs.`;
}
