import { Vec2 } from 'planck';
import type { Body, World } from 'planck';
import { facing, sheepParts } from './animals';
import { cartPlan } from './carts';
import { isRope } from './inks';
import { KEY_LIFT } from './keys';
import { paceIn, weightIn } from './moon';
import { turnOf } from './turns';
import type { InkChoice, PieceDef, Rect, Vec } from './types';

/**
 * Still water. The engine calls `before` ahead of every physics step; levels without `water` never
 * create a Pond.
 *
 * The one rule: a thing floats as if it were solid all the way out to its outline (its convex hull).
 * Weight still comes from ink, so a wide hollow shape floats, and a line or a solid scribble, which has
 * next to no outline for its weight, sinks. It also means a cup or a boat keeps its inside dry.
 */

/** Weight of a square metre of water. Pieces lighter than this float, and the default density is 1. */
const WATER_DENSITY = 1.2;
/**
 * How much of its outline a drawn shape really displaces. Under 1 / WATER_DENSITY, so that a bare line
 * sinks: floating is something a shape has to be drawn for.
 */
const INK_LIFT = 0.7;
/** Ice floats, even as a bare line. */
const ICE_LIFT = 1;
/** Feathers soak. Hens and chicks sink, slowly, unless their density is under about 0.8. */
const BALL_LIFT = 0.65;

/** Water resistance, per unit of water displaced: at a crawl, and what each m/s adds. */
const DRAG = 3;
const FAST_DRAG = 0.6;
/** Share of that felt sideways, so that a boat runs before the wind instead of digging in and tipping over. */
const GLIDE = 0.4;
/** How quickly a body that is all under water stops turning (1/s). */
const SPIN_DRAG = 3;
/**
 * Something barely drifting (m/s) or turning (1/s) feels this many times the drag. Otherwise a round shape
 * spends ten seconds rolling its seam to the bottom, too slowly to see, and the board never settles.
 */
const IDLE_SPEED = 0.05;
const IDLE_SPIN = 0.1;
const IDLE_DRAG = 3;
/** A sleeping body is woken when the lift on it changes by more than this (N). */
const WAKE_FORCE = 0.2;

/** Something floats up along with a rising surface once this share of it is out of the water. */
const RIDING = 0.125;

/** Things that meet the water slower than this (m/s) just slip in. */
const SPLASH_MIN = 1.2;
/** At most one splash per body in this time (s), so something bobbing at the surface isn't a drum roll. */
const SPLASH_GAP = 0.5;

export interface Splash {
  /** Where it broke the surface. */
  at: Vec;
  /** Half the width of what went in. The water is thrown up on either side of it. */
  half: number;
  /** `Pond.time` when it did. */
  time: number;
  /** 0..1, by how fast and how wide the thing was. */
  size: number;
}

interface Floater {
  body: Body;
  /** Convex outline in the body's own frame, counter-clockwise. */
  hull: Vec[];
  area: number;
  lift: number;
  /** Balls don't turn in the water because of it: they are pushed through the middle. */
  round: boolean;
  /** What is inside its outline stays dry. */
  vessel: boolean;
  /** Lift on it when it was last awake. */
  felt: number;
  wet: boolean;
  /** How much of its outline is in the water, 0..1. */
  under: number;
  splashed: number;
  /** Outline this step, in world coordinates. */
  world: Vec[];
}

export class Pond {
  /** Seconds of simulation. Unlike `game.time` it runs on after a win. */
  time = 0;
  /** The latest splashes, for the painter, and how many there have been, for the sound. */
  readonly splashes: Splash[] = [];
  splashCount = 0;
  /** The water that a flood (flood.ts) has brought, and how fast it is coming up right now (m/s). A boat that is all the way under it holds no air. */
  rising: { water: Rect; speed: number } | null = null;

  /** What stays dry wherever it goes: whoever is in a bubble (bubbles.ts). */
  dry: ((body: Body) => boolean) | null = null;
  /** What is frozen over (frost.ts): water that is under ice lifts nothing, and what is frozen in stays as wet as it was. */
  ice: { covers(water: Rect): boolean; holds(body: Body): boolean } | null = null;

  /** Largest outline first, so whatever could shelter a body comes before it. */
  private readonly floaters: Floater[] = [];

  constructor(
    private readonly world: World,
    readonly water: Rect[],
    pieces: Array<{ def: PieceDef; body: Body }>,
  ) {
    for (const { def, body } of pieces) {
      // Mills are nailed down, and turn in water as they do in air.
      if (!body.isDynamic() || def.shape.kind === 'mill') continue;
      this.join(def, body);
    }
  }

  /** So does what is left of a plank (snaps.ts), and the second one of something (clones.ts). */
  join(def: PieceDef, body: Body): void {
    const round = def.shape.kind === 'ball';
    this.add(body, pieceOutline(def), round ? BALL_LIFT : def.key ? KEY_LIFT : 1, round, !round && !def.key);
  }

  /** A drawn shape joins in. `points` is its line, in the body's frame. */
  addDrawn(body: Body, points: Vec[], halfWidth: number, ink?: InkChoice): void {
    const round = points.length === 1;
    const edge = points.flatMap((p) => circle(p, halfWidth, 8));
    // Rope joins link by link. Each sinks like the short line it is, and none of them holds water out.
    this.add(body, edge, ink === 'ice' ? ICE_LIFT : INK_LIFT, round, !round && !isRope(ink));
  }

  private add(body: Body, points: Vec[], lift: number, round: boolean, vessel = !round): void {
    const hull = convexHull(points);
    const f: Floater = {
      body, hull, area: areaOf(hull).area, lift, round, vessel, felt: 0, wet: false, under: 0, splashed: -Infinity, world: [],
    };
    // What starts out in the water doesn't splash.
    this.place(f);
    f.wet = this.water.some((r) => clipToRect(f.world, r).length > 0);
    this.insert(f);
  }

  private insert(f: Floater): void {
    const i = this.floaters.findIndex((o) => o.area < f.area);
    this.floaters.splice(i < 0 ? this.floaters.length : i, 0, f);
  }

  /** A drawn shape has lost some of its line (fire.ts), and floats by what is left. With no points, not at all. */
  reshape(body: Body, points: Vec[], halfWidth: number, ink?: InkChoice): void {
    const i = this.floaters.findIndex((o) => o.body === body);
    if (i >= 0) this.floaters.splice(i, 1);
    if (points.length) this.addDrawn(body, points, halfWidth, ink);
  }

  /** A ball or a block of ice has another size than it had (snow.ts, melt.ts), and floats by that. */
  resize(body: Body, r: number | Vec[]): void {
    const f = this.floaters.find((o) => o.body === body);
    if (!f) return;
    this.floaters.splice(this.floaters.indexOf(f), 1);
    f.hull = typeof r === 'number' ? ballOutline(r) : convexHull(r);
    f.area = areaOf(f.hull).area;
    this.place(f);
    this.insert(f);
  }

  /** The same for a piece of any kind (mushrooms.ts). */
  resized(def: PieceDef, body: Body): void {
    this.resize(body, def.shape.kind === 'ball' ? def.shape.r : pieceOutline(def));
  }

  /** Is this in the water, and not dry inside a boat? */
  isWet(body: Body): boolean {
    return this.floaters.find((o) => o.body === body)?.wet ?? false;
  }

  /** How much of this is in the water, 0..1. */
  sunk(body: Body): number {
    return this.floaters.find((o) => o.body === body)?.under ?? 0;
  }

  /** The outline a body floats by, in its own frame, if it can hold things out of the water. */
  vesselHull(body: Body): Vec[] | null {
    const f = this.floaters.find((o) => o.body === body);
    return f?.vessel ? f.hull : null;
  }

  /** Ahead of a physics step: lift and slow whatever is in the water. `still` means nothing is moving. */
  before(dt: number, still: boolean): void {
    this.time += dt;
    if (still) return;
    for (const f of this.floaters) if (f.body.isActive()) this.place(f);
    for (const f of this.floaters) {
      if (!f.body.isActive() || this.ice?.holds(f.body)) continue;
      if (this.dry?.(f.body)) [f.wet, f.under, f.felt] = [false, 0, 0];
      else this.float(f, dt);
    }
  }

  private place(f: Floater): void {
    const { x, y } = f.body.getPosition();
    const a = f.round ? 0 : f.body.getAngle();
    const c = Math.cos(a);
    const s = Math.sin(a);
    f.world = f.hull.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
  }

  private float(f: Floater, dt: number): void {
    const { body } = f;
    let area = 0;
    let mx = 0;
    let my = 0;
    let surface = 0;
    let half = 0;
    let rise = 0;
    const count = (part: Vec[], sign: number) => {
      const m = areaOf(part);
      area += sign * m.area;
      mx += sign * m.area * m.at[0];
      my += sign * m.area * m.at[1];
    };
    for (const r of this.water) {
      const under = this.ice?.covers(r) ? [] : clipToRect(f.world, r);
      if (under.length === 0) continue;
      count(under, 1);
      surface = r.y + r.h;
      if (r === this.rising?.water) rise = this.rising.speed;
      const xs = under.map((p) => p[0]);
      half = (Math.max(...xs) - Math.min(...xs)) / 2;
      // Whatever sits inside a boat is out of the water, and the boat is already lifted for that room.
      for (const v of this.floaters) {
        if (v === f || !v.vessel || !v.body.isActive()) continue;
        if (r === this.rising?.water && v.world.every((p) => p[1] < surface)) continue;
        if (!f.round && this.floaters.indexOf(v) > this.floaters.indexOf(f)) break;
        const shared = clipToHull(under, v.world);
        if (shared.length > 0) count(shared, -1);
      }
    }
    const wet = area > 1e-4;
    const at = wet ? new Vec2(mx / area, my / area) : body.getWorldCenter().clone();
    if (f.round) at.set(body.getWorldCenter());
    const displaced = wet ? WATER_DENSITY * f.lift * area : 0;
    const lift = displaced * -this.world.getGravity().y * turnOf(body);

    if (wet && !f.wet) this.splash(f, at, surface, half);
    f.wet = wet;
    f.under = area / f.area;

    if (!body.isAwake()) {
      if (Math.abs(lift - f.felt) < WAKE_FORCE * weightIn(this.world)) return;
      body.setAwake(true);
    }
    f.felt = lift;
    if (!wet) return;
    const v = body.getLinearVelocityFromWorldPoint(at);
    // What floats on a surface that comes up feels no more drag than on one that stays.
    if (rise) v.y -= rise * Math.max(0, Math.min(1, (1 - f.under) / RIDING));
    // Capped so that something big and nearly weightless is stopped by the water, never thrown back.
    const turning = body.getAngularVelocity();
    const pace = paceIn(this.world);
    const idle = v.length() < IDLE_SPEED * pace && Math.abs(turning) < IDLE_SPIN * pace ? IDLE_DRAG : 1;
    const drag = Math.min(displaced * idle * (DRAG * pace + FAST_DRAG * v.length()), (0.4 * body.getMass()) / dt);
    body.applyForce(new Vec2(-v.x * drag * GLIDE, lift - v.y * drag), at, false);
    const spin = SPIN_DRAG * pace * idle * Math.min(1, area / f.area);
    body.applyTorque(-turning * spin * body.getInertia(), false);
  }

  private splash(f: Floater, at: Vec2, surface: number, half: number): void {
    const speed = -f.body.getLinearVelocityFromWorldPoint(at).y;
    if (speed < SPLASH_MIN || this.time - f.splashed < SPLASH_GAP) return;
    f.splashed = this.time;
    this.splashCount++;
    this.splashes.push({
      at: [at.x, surface],
      half,
      time: this.time,
      size: Math.min(1, (speed / 9) * (0.6 + 0.4 * Math.sqrt(f.area))),
    });
    if (this.splashes.length > 6) this.splashes.shift();
  }
}

// ---------------------------------------------------------------- outlines

export function circle([x, y]: Vec, r: number, n: number): Vec[] {
  return Array.from({ length: n }, (_, i): Vec => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
}

function ballOutline(r: number): Vec[] {
  // Slightly outside the circle, so that the many-sided stand-in has the circle's area.
  const n = 20;
  return circle([0, 0], r * Math.sqrt((2 * Math.PI) / n / Math.sin((2 * Math.PI) / n)), n);
}

function pieceOutline(def: PieceDef): Vec[] {
  const s = def.shape;
  switch (s.kind) {
    case 'ball':
      return ballOutline(s.r);
    case 'poly':
      return s.points;
    case 'box':
    case 'cup':
      return corners(s.w, -s.h / 2, s.h / 2);
    case 'plank':
      return corners(s.w, -s.h / 2, s.h / 2 + (s.lip ?? 0));
    case 'cart': {
      const { r, axles, parts } = cartPlan(s);
      return [...parts.flat(), ...axles.flatMap((at) => circle(at, r, 8))];
    }
    // Wool floats. No other animal does.
    case 'sheep':
      return sheepParts(s.w, facing(def)).flat();
    default:
      return [];
  }
}

function corners(w: number, bottom: number, top: number): Vec[] {
  return [[-w / 2, bottom], [w / 2, bottom], [w / 2, top], [-w / 2, top]];
}

/** Andrew's monotone chain. Counter-clockwise. */
export function convexHull(points: Vec[]): Vec[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (pts: Vec[]) => {
    const out: Vec[] = [];
    for (const q of pts) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 1e-9) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

function cross(a: Vec, b: Vec, c: Vec): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Area and centroid of a convex polygon. */
export function areaOf(p: Vec[]): { area: number; at: Vec } {
  let area = 0;
  let x = 0;
  let y = 0;
  for (let i = 2; i < p.length; i++) {
    const t = cross(p[0], p[i - 1], p[i]) / 2;
    area += t;
    x += (t * (p[0][0] + p[i - 1][0] + p[i][0])) / 3;
    y += (t * (p[0][1] + p[i - 1][1] + p[i][1])) / 3;
  }
  return area > 1e-9 ? { area, at: [x / area, y / area] } : { area: 0, at: p[0] ?? [0, 0] };
}

/** The part of a convex polygon to the left of the line from a to b. */
function clip(poly: Vec[], a: Vec, b: Vec): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const dp = cross(a, b, p);
    const dq = cross(a, b, q);
    if (dp >= 0) out.push(p);
    if (dp >= 0 !== dq >= 0) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function clipToHull(poly: Vec[], hull: Vec[]): Vec[] {
  let out = poly;
  for (let i = 0; i < hull.length && out.length > 0; i++) out = clip(out, hull[i], hull[(i + 1) % hull.length]);
  return out;
}

export function clipToRect(poly: Vec[], { x, y, w, h }: Rect): Vec[] {
  return clipToHull(poly, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
}
