import { Vec2 } from 'planck';
import type { Body, CircleShape, Fixture, PolygonShape, World } from 'planck';
import { paceIn } from './moon';
import { areaOf, circle, clipToRect } from './pond';
import { turned, zonesOf } from './turns';
import type { Rect, Vec } from './types';

/**
 * Upside-down zones. The engine calls `before` ahead of every physics step; levels without `upside` never create an Upside.
 *
 * The rules, so that a player can plan around them:
 *  - In there everything falls up, as fast as it falls down elsewhere.
 *  - That goes for every bit of a thing by itself. What lies half in and half out weighs nothing, and a long line that sticks
 *    into a zone with one end has that end lifted, while the other stays heavy.
 *  - So the top edge of a zone is like the surface of water: from below things fall up to it, from above they fall down to
 *    it, and there they stay, half in and half out. Nothing gets past it for good without a push.
 *  - At the bottom edge it is the other way round: things leave it, one way or the other.
 *  - Coming to rest at the top edge takes only a bob or two, as the edge brakes what passes it. In the zone nothing does.
 *  - Water in a zone lifts downwards, so what floats elsewhere goes to the bottom there, and what sinks comes up.
 *  - Balloon ink sinks in there. A chick walks on the ceiling. A fox has his feet on the ground wherever he is, and a crow
 *    flies where it wants.
 *
 * It is done with the `gravityScale` of a body, which the parts of the engine that care ask anyway: 1 outside, -1 inside. What
 * else goes by up and down asks `turnOf` (turns.ts).
 */

/**
 * What brakes a thing at the top edge, for one that is a metre high: how much of its speed it loses per second, and what each m/s adds
 * to that. The second is what counts for whatever comes along fast, thick or thin: it keeps about half of its speed.
 */
const EDGE_DRAG = 7;
const FAST_DRAG = 1;
/** Share of that felt sideways, so that nothing drifts along up there for ever. */
const GLIDE = 0.3;
/** How quickly a thing across any edge stops turning (1/s). */
const SPIN_DRAG = 4;
/** Never more than this (1/s), or something thin would be thrown back. */
const MOST_DRAG = 30;
/** Many-sided enough to pass for round. */
const SIDES = 16;

/** How a body lies in the zones: how much of its weight is in them, and where the middle of that is. */
interface Inside {
  share: number;
  at: Vec;
  /** From its lowest to its highest point (m). */
  height: number;
}

/** The solid parts of a body, all convex, in its own frame. */
interface Outline {
  parts: Array<{ points: Vec[]; mass: number; area: number; at: Vec }>;
  mass: number;
  /** How far the furthest of it is from the body's own middle. */
  reach: number;
  /** A ball. It is lifted by its middle, and not set spinning by the edge of a zone. */
  round: boolean;
  /** What it was worked out from: lines burn, and snowballs grow. */
  key: number;
}

export class Upside {
  /** The zones, cut up so that none lies over another. */
  private readonly rects: Rect[];
  private readonly outlines = new WeakMap<Body, Outline>();

  constructor(
    private readonly world: World,
    readonly zones: Rect[],
  ) {
    this.rects = apart(zones);
    zonesOf.set(world, (body, at) => this.share(body, at).share);
    // So that whoever asks knows before anything has moved.
    for (let b = world.getBodyList(); b; b = b.getNext()) if (b.isDynamic()) this.place(b);
  }

  /** Ahead of a physics step: turn round whatever has gone in or come out. */
  before(): void {
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      // What sleeps stays as it is, but it may have come from another board.
      if (b.isDynamic() && b.isActive() && (b.isAwake() || !turned.has(b))) this.pull(b);
    }
  }

  private place(body: Body): { own: number; inside: Inside } {
    const { x, y } = body.getPosition();
    const inside = this.share(body, [x, y]);
    let t = turned.get(body);
    if (!t) turned.set(body, (t = { own: body.getGravityScale(), turn: 1 }));
    t.turn = 1 - 2 * inside.share;
    body.setGravityScale(t.own * t.turn);
    return { own: t.own, inside };
  }

  private pull(body: Body): void {
    const { own, inside } = this.place(body);
    const { share, at, height } = inside;
    if (share <= 0 || share >= 1 || own === 0) return;
    const { round } = this.outlineOf(body);
    const g = this.world.getGravity();
    const size = g.length() || 1;
    const [ux, uy] = [-g.x / size, -g.y / size];
    const mass = body.getMass();
    const c = body.getWorldCenter();
    const [dx, dy] = [at[0] - c.x, at[1] - c.y];
    // Its gravityScale already lifts it as a whole. What is left is that this doesn't happen at the middle.
    if (!round) body.applyTorque(-2 * own * share * mass * (dx * g.y - dy * g.x), false);
    // At the top edge it is pulled back from both sides. At the bottom, where it is sent off, there is nothing to brake.
    const edge = 4 * share * (1 - share);
    const top = edge * Math.max(0, (-(dx * ux + dy * uy) / (Math.hypot(dx, dy) || 1)) * Math.sign(own));
    const pace = paceIn(this.world);
    const v = body.getLinearVelocity();
    if (top > 0) {
      const drag = mass * Math.min(MOST_DRAG, top * ((EDGE_DRAG * pace) / Math.sqrt(height) + (FAST_DRAG * v.length()) / height));
      const up = (v.x * ux + v.y * uy) * (1 - GLIDE);
      body.applyForceToCenter(new Vec2(-drag * (GLIDE * v.x + up * ux), -drag * (GLIDE * v.y + up * uy)), false);
    }
    const spin = SPIN_DRAG * pace * (round ? top : edge);
    body.applyTorque(-spin * body.getAngularVelocity() * (body.getInertia() - mass * body.getLocalCenter().lengthSquared()), false);
  }

  /** How it would lie in the zones with its own middle there. */
  private share(body: Body, [x, y]: Vec): Inside {
    const out = this.outlineOf(body);
    const { reach } = out;
    const near = this.rects.filter((r) => x > r.x - reach && x < r.x + r.w + reach && y > r.y - reach && y < r.y + r.h + reach);
    if (!near.length) return { share: 0, at: [x, y], height: 0 };
    if (near.some((r) => x >= r.x + reach && x <= r.x + r.w - reach && y >= r.y + reach && y <= r.y + r.h - reach)) return { share: 1, at: [x, y], height: 0 };
    const c = Math.cos(out.round ? 0 : body.getAngle());
    const s = Math.sin(out.round ? 0 : body.getAngle());
    const put = ([px, py]: Vec): Vec => [x + px * c - py * s, y + px * s + py * c];
    let [mass, mx, my] = [0, 0, 0];
    let [low, high] = [Infinity, -Infinity];
    for (const part of out.parts) {
      const points = part.points.map(put);
      const box = around(points);
      [low, high] = [Math.min(low, box.y0), Math.max(high, box.y1)];
      let left = part.mass;
      for (const r of near) {
        if (box.x1 <= r.x || box.x0 >= r.x + r.w || box.y1 <= r.y || box.y0 >= r.y + r.h) continue;
        const whole = box.x0 >= r.x && box.x1 <= r.x + r.w && box.y0 >= r.y && box.y1 <= r.y + r.h;
        const { area, at } = whole ? { area: part.area, at: put(part.at) } : areaOf(clipToRect(points, r));
        const m = Math.min(left, (part.mass * area) / part.area);
        left -= m;
        mass += m;
        mx += m * at[0];
        my += m * at[1];
      }
    }
    return mass > 0 ? { share: Math.min(1, mass / out.mass), at: [mx / mass, my / mass], height: high - low } : { share: 0, at: [x, y], height: 0 };
  }

  private outlineOf(body: Body): Outline {
    let count = 0;
    for (let f = body.getFixtureList(); f; f = f.getNext()) count++;
    const key = body.getMass() * 1000 + count;
    const known = this.outlines.get(body);
    if (known?.key === key) return known;
    const parts: Outline['parts'] = [];
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      // The bends of a line weigh nothing.
      if (f.isSensor() || f.getDensity() <= 0) continue;
      const points = outlineOf(f);
      const { area, at } = areaOf(points);
      if (area > 0) parts.push({ points, area, at, mass: area * f.getDensity() });
    }
    const out: Outline = {
      parts,
      key,
      mass: parts.reduce((sum, p) => sum + p.mass, 0),
      reach: Math.max(0, ...parts.flatMap((p) => p.points.map(([x, y]) => Math.hypot(x, y)))),
      round: count === 1 && body.getLocalCenter().length() < 1e-6 && body.getFixtureList()!.getType() === 'circle',
    };
    this.outlines.set(body, out);
    return out;
  }
}

function outlineOf(f: Fixture): Vec[] {
  if (f.getType() === 'circle') {
    const shape = f.getShape() as CircleShape;
    const { x, y } = shape.getCenter();
    return circle([x, y], shape.getRadius(), SIDES);
  }
  return f.getType() === 'polygon' ? (f.getShape() as PolygonShape).m_vertices.map((p): Vec => [p.x, p.y]) : [];
}

function around(points: Vec[]): { x0: number; y0: number; x1: number; y1: number } {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  return { x0, y0, x1, y1 };
}

/** The same places as one list of rectangles that only ever touch. */
export function apart(zones: Rect[]): Rect[] {
  let out: Rect[] = [];
  for (const z of zones) {
    if (!(z.w > 0 && z.h > 0)) continue;
    out = [...out.flatMap((r) => without(r, z)), z];
  }
  return out;
}

/** What is left of a rectangle once another has been cut out of it. */
function without(r: Rect, z: Rect): Rect[] {
  const [x0, x1] = [Math.max(r.x, z.x), Math.min(r.x + r.w, z.x + z.w)];
  const [y0, y1] = [Math.max(r.y, z.y), Math.min(r.y + r.h, z.y + z.h)];
  if (x0 >= x1 || y0 >= y1) return [r];
  return [
    { x: r.x, y: r.y, w: x0 - r.x, h: r.h },
    { x: x1, y: r.y, w: r.x + r.w - x1, h: r.h },
    { x: x0, y: r.y, w: x1 - x0, h: y0 - r.y },
    { x: x0, y: y1, w: x1 - x0, h: r.y + r.h - y1 },
  ].filter(({ w, h }) => w > 1e-9 && h > 1e-9);
}

/** For whoever can't see the board. */
export const describeUpside = ({ zones }: Upside): string =>
  `There ${zones.length === 1 ? 'is a marked area' : `are ${zones.length} marked areas`} on the board where everything falls upwards.`;
