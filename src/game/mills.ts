import { CircleShape, PolygonShape, RevoluteJoint, Vec2 } from 'planck';
import type { Body, World } from 'planck';
import { DEG, dist, lerp, pathLength } from './geometry';
import { SLING_BITS } from './sling';
import type { PieceDef, Vec } from './types';

/**
 * Windmills. The engine calls `before` and `after` around every physics step; levels without one never create a
 * Mills at all.
 *
 * The rules, so that a player can plan around them:
 *  - It starts to turn when the attempt does, at a steady speed, and never stops by itself.
 *  - It is only so strong: at the tip of a sail it lifts as much as LIFTS metres of line weigh. Whatever is too
 *    heavy, or wedged between a sail and something fixed, holds it up, and it goes on once that is out of the way.
 *  - Sails are solid to everything, the floor and shelves included. A line drawn while they turn keeps out of them.
 *    Only a slingshot they go behind. It is all thin bits, and grinding against every one of them takes far too long to work out.
 *
 * So it is a motor and not something moved by hand, as a gate is: that would have to push things through a shelf
 * or stop at the slightest touch, and nothing could ever jam it.
 */

/** What a sail can just lift at its tip, in metres of drawn line. Four hens, or a hen on a long rope. */
export const LIFTS = 16;
/** What a metre of line weighs (N). */
const METRE = 0.16 * 10;
/** Heavy enough to bat a hen away without being thrown off its beat, and light enough to be up to speed at once. */
const SAIL_DENSITY = 2;
/** Sails end this short of `r` (m), so that a mill with exactly enough room doesn't scrape. */
const SLACK = 0.02;

/** The other things on the board are at rest once none has moved (m) or turned further than this for this long (s). */
const REST_DRIFT = 0.01;
const REST_TURN = 0.03;
const REST_TIME = 0.5;

/** Below this share of its speed, for this long (s), a mill is stuck. */
const STUCK_SPEED = 0.15;
const STUCK_TIME = 0.4;

export interface Mill {
  def: PieceDef;
  body: Body;
  joint: RevoluteJoint;
  /** The speed it wants to go, in radians per second. */
  speed: number;
  /** Something is holding it up, and has been for this long (s). */
  held: number;
  /** It needs power, and has none (circuits.ts). Then it stands still, as firmly as it turns. */
  off?: boolean;
}

/** A windmill, and not a turnstile, which has the same kind of shape (turnstile.ts). */
export function isMill(def: PieceDef): boolean {
  return def.shape.kind === 'mill' && !def.ratchet;
}

export class Mills {
  readonly mills: Mill[] = [];
  /** How often a sail has come round, and how often a mill got stuck, for the sounds. */
  readonly count = { sweeps: 0, jams: 0 };

  /** Where everything else was when it last got anywhere, and how long ago that is. */
  private from = new Map<Body, { x: number; y: number; a: number }>();
  private rested = 0;

  constructor(world: World, ground: Body, pieces: Array<{ def: PieceDef; body: Body }>) {
    for (const { def, body } of pieces) {
      if (def.shape.kind !== 'mill' || !isMill(def)) continue;
      const speed = (def.turn ?? 60) * DEG;
      const joint = new RevoluteJoint(
        // The other end is the floor, which the sails must still bump into.
        { enableMotor: true, motorSpeed: speed, maxMotorTorque: LIFTS * METRE * def.shape.r, collideConnected: true },
        ground,
        body,
        body.getPosition(),
      );
      world.createJoint(joint);
      this.mills.push({ def, body, joint, speed, held: 0, ...(def.wired && { off: true }) });
    }
  }

  has(body: Body): boolean {
    return this.mills.some((m) => m.body === body);
  }

  isStuck(mill: Mill): boolean {
    return mill.held >= STUCK_TIME;
  }

  /**
   * True while nothing but the mills has got anywhere for a while. What touches a sail never falls asleep, even
   * if it doesn't stir, so that can't be asked of the physics engine.
   */
  get idle(): boolean {
    return this.rested >= REST_TIME;
  }

  /** Go on from another board, where `twin` finds the body here for one from there. How far each has turned is in its body. */
  adopt(old: Mills, twin: (body: Body) => Body | undefined): void {
    for (const m of this.mills) m.held = old.mills.find((o) => twin(o.body) === m.body)?.held ?? 0;
    this.rested = old.rested;
    this.from = new Map([...old.from].flatMap(([body, at]) => {
      const here = twin(body);
      return here ? [[here, at] as const] : [];
    }));
  }

  /** Ahead of a physics step. Once the attempt is over (`running` is false) they stop, and let the board come to rest. */
  before(running: boolean): void {
    for (const { joint, body, speed, off } of this.mills) {
      const wish = running && !off ? speed : 0;
      if (joint.getMotorSpeed() === wish) continue;
      joint.setMotorSpeed(wish);
      body.setSleepingAllowed(wish === 0);
    }
  }

  /** After a physics step. `others` is everything else that can move. */
  after(dt: number, running: boolean, others: Iterable<Body>): void {
    if (!running) return;
    for (const m of this.mills) this.watch(m, dt);
    const awake = [...others].filter((b) => b.isDynamic() && b.isAwake() && b.isActive() && !this.has(b));
    const strayed = awake.some((b) => {
      const was = this.from.get(b);
      const { x, y } = b.getPosition();
      return !was || Math.hypot(x - was.x, y - was.y) > REST_DRIFT || Math.abs(b.getAngle() - was.a) > REST_TURN;
    });
    this.rested = strayed ? 0 : this.rested + dt;
    if (strayed) this.from = new Map(awake.map((b) => [b, { x: b.getPosition().x, y: b.getPosition().y, a: b.getAngle() }]));
  }

  private watch(m: Mill, dt: number): void {
    const going = m.off ? 1 : m.body.getAngularVelocity() / m.speed;
    const was = this.isStuck(m);
    m.held = going < STUCK_SPEED ? m.held + dt : 0;
    if (this.isStuck(m) && !was) this.count.jams++;
    // A sail passes the lowest point.
    const step = sailAngle(m.def);
    const round = (a: number) => Math.floor((a + Math.PI / 2) / step);
    const a = m.body.getAngle();
    if (round(a) !== round(a - m.body.getAngularVelocity() * dt)) this.count.sweeps++;
  }
}

/** What a screen reader is told about them. */
export function describeMills({ mills }: Mills): string {
  const ways = new Set(mills.map((m) => (m.speed > 0 ? 'counter-clockwise' : 'clockwise')));
  const way = ways.size === 1 ? ` ${[...ways][0]}` : '';
  return mills.length === 1 ? `A windmill turns${way} once things move.` : `${mills.length} windmills turn${way} once things move.`;
}

// ------------------------------------------------------------------- outline

const sailAngle = (def: PieceDef): number => (def.shape.kind === 'mill' ? (2 * Math.PI) / def.shape.sails : Math.PI);

export const hubRadius = (r: number): number => 0.14 + 0.05 * r;

/** One sail lying along +x, narrow at the hub and wide at the tip. Physics and paint both use it. */
export function sailOutline(r: number): Vec[] {
  const root = 0.07 + 0.015 * r;
  const tip = 0.1 + 0.055 * r;
  // The corners are what comes furthest.
  const end = Math.sqrt((r - SLACK) ** 2 - tip ** 2);
  return [[0, -root], [end, -tip], [end, tip], [0, root]];
}

/** The arms of a turnstile are plain bars, on a wheel. */
export const wheelRadius = (r: number): number => 0.2 + 0.1 * r;
export function armOutline(r: number): Vec[] {
  const half = 0.075 + 0.02 * r;
  const end = Math.sqrt((r - SLACK) ** 2 - half ** 2);
  return [[0, -half], [end, -half], [end, half], [0, half]];
}

/** Every sail in the mill's own frame. */
export function sailsOf(def: PieceDef): Vec[][] {
  if (def.shape.kind !== 'mill') return [];
  const { r, sails } = def.shape;
  const outline = def.ratchet ? armOutline(r) : sailOutline(r);
  return Array.from({ length: sails }, (_, i) => {
    const c = Math.cos((i / sails) * 2 * Math.PI);
    const s = Math.sin((i / sails) * 2 * Math.PI);
    return outline.map(([x, y]): Vec => [x * c - y * s, x * s + y * c]);
  });
}

/** Give a mill its body. It can turn, however fixed the piece says it is: what it is nailed down by is the hub. */
export function shapeMill(body: Body, def: PieceDef): void {
  if (def.shape.kind !== 'mill') return;
  const mat = { density: SAIL_DENSITY, friction: def.friction ?? 0.5, restitution: def.bounce ?? 0.05, filterMaskBits: 0xffff & ~SLING_BITS };
  body.setDynamic();
  body.setGravityScale(0);
  body.setSleepingAllowed(false);
  for (const sail of sailsOf(def)) body.createFixture({ shape: new PolygonShape(sail.map(([x, y]) => new Vec2(x, y))), ...mat });
  body.createFixture({ shape: new CircleShape((def.ratchet ? wheelRadius : hubRadius)(def.shape.r)), ...mat });
}

// ------------------------------------------------------------- lines and sails

/**
 * What is left of a finished line once the sails that have swung into it since are cut out: its longest clear
 * stretch. `half` is half the thickness of the line. Null if nothing is clear.
 */
export function cutAtMills(line: Vec[], mills: ReadonlyArray<Pick<Mill, 'def' | 'body'>>, half: number): Vec[] | null {
  const parts = mills.flatMap(({ def, body }) =>
    [...sailsOf(def), hubOutline(def)].map((pts) => pts.map(([x, y]): Vec => {
      const w = body.getWorldPoint(new Vec2(x, y));
      return [w.x, w.y];
    })),
  );
  return cutAtParts(line, parts, half);
}

/** The same for any convex, counter-clockwise outlines, given where they are on the board. */
export function cutAtParts(line: Vec[], parts: Vec[][], half: number): Vec[] | null {
  const path = line.length === 1 ? [line[0], line[0]] : line;
  const runs: Vec[][] = [];
  let run: Vec[] = [];
  const end = () => {
    if (run.length) runs.push(run);
    run = [];
  };
  let whole = true;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const cuts = parts.map((pts) => within(a, b, pts, half)).filter((c) => c !== null).sort((p, q) => p[0] - q[0]);
    let t = 0;
    for (const [from, to] of cuts) {
      whole = false;
      if (from > t) {
        if (!run.length) run.push(lerp(a, b, t));
        run.push(lerp(a, b, from));
      }
      end();
      t = Math.max(t, to);
    }
    if (t >= 1) continue;
    if (!run.length) run.push(lerp(a, b, t));
    run.push(b);
  }
  end();
  if (whole) return line;
  const longest = runs.reduce<Vec[] | null>((best, r) => (best && pathLength(best) >= pathLength(r) ? best : r), null);
  return longest && dist(longest[0], longest[longest.length - 1]) + pathLength(longest) > 1e-6 ? longest : null;
}

/** A hub as a polygon that just goes round it. */
function hubOutline(def: PieceDef): Vec[] {
  const n = 12;
  const r = (def.ratchet ? wheelRadius : hubRadius)(def.shape.kind === 'mill' ? def.shape.r : 1) / Math.cos(Math.PI / n);
  return Array.from({ length: n }, (_, i): Vec => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]);
}

/** The stretch of a-b, as shares of it, that is closer than `half` to a convex, counter-clockwise outline. */
function within(a: Vec, b: Vec, pts: Vec[], half: number): [number, number] | null {
  let from = 0;
  let to = 1;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const d = dist(p, q);
    // How far outside this edge the two ends are.
    const out = ([x, y]: Vec) => ((x - p[0]) * (q[1] - p[1]) - (y - p[1]) * (q[0] - p[0])) / d - half;
    const [da, db] = [out(a), out(b)];
    if (da >= 0 && db >= 0) return null;
    if (da > 0) from = Math.max(from, da / (da - db));
    else if (db > 0) to = Math.min(to, da / (da - db));
  }
  return from < to ? [from, to] : null;
}
