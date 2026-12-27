import { FrictionJoint, Vec2 } from 'planck';
import type { Body, CircleShape, Joint, PolygonShape, World } from 'planck';
import { isGrain } from './grain';
import { paceIn, weightIn } from './moon';
import { areaOf, circle, clipToRect, convexHull } from './pond';
import type { Rect, Vec } from './types';

/**
 * Mud. The engine calls `before` ahead of every physics step; levels without `mud` never create a Mud.
 *
 * The rules, so that a player can plan around them:
 *  - Mud doesn't lift anything, it only holds on. It bears so much for every metre that a thing is wide. What is long and
 *    light for its weight lies on top, and what is small and heavy sinks to the bottom, slowly.
 *  - In ink: a line that lies flat always stays up. To carry a hen as well it has to be 2.7 m long; on a shorter one she
 *    goes in to her belly, and on less than half a metre all the way.
 *  - Whatever rolls in is slowed down, the more so the deeper it is in. After that it stays put until it is pushed or
 *    pulled harder than the mud holds it.
 *  - That makes it a soft landing: what falls in deep enough has lost its speed before it gets to the bottom.
 *  - As with water, a thing counts as solid out to its outline.
 * A fox knows his way through, and windmills turn in it as they do in the air.
 *
 * The physics is a joint between a thing and the ground that has nothing but friction in it. Unlike a force, it is worked
 * out together with everything that rests on the thing, so a loaded plank lies as still in mud as it does on a shelf.
 */

/** How much a metre of width bears (N). A hen on her own weighs about twice what mud bears of her. */
const HOLD = 4;
/** What it adds to that for every m/s. */
const DRAG = 8;
/** Something that hardly moves (m/s) is held this much better, so that it comes to a stop instead of creeping on for ever. */
const IDLE_SPEED = 0.05;
const IDLE_HOLD = 1.2;

/** Things that go in slower than this (m/s) just slip in. */
const SPLAT_MIN = 1.2;
/** At most one splat per body in this time (s). */
const SPLAT_GAP = 0.6;
/** How long the blobs are in the air (s). */
export const SPLAT_TIME = 0.6;

export interface Splat {
  /** Where it went in, on the surface or at the side. */
  at: Vec;
  /** Half the width of what went in. */
  half: number;
  /** `Mud.time` when it did. */
  time: number;
  /** 0..1, by how fast and how wide the thing was. */
  size: number;
}

/** A body's convex outline in its own frame, and what it was worked out from: lines burn, and snowballs grow. */
interface Outline {
  hull: Vec[];
  reach: number;
  parts: number;
  r: number;
}

/** What planck keeps to itself about a joint while it works one out. */
interface Insides {
  m_linearImpulse: Vec2;
  m_rB: Vec2;
  m_invMassB: number;
  m_invIB: number;
  m_bodyB: { c_velocity: { v: Vec2; w: number } };
}

/**
 * Planck's own friction joint works out what holds a thing from sliding, and then forgets to let it act (1.4.2: it compares
 * the impulse with itself). The turning it does right. So this lets the rest of it act.
 */
class Grip extends FrictionJoint {
  override solveVelocityConstraints(step: Parameters<FrictionJoint['solveVelocityConstraints']>[0]): void {
    const me = this as unknown as Insides;
    const { x, y } = me.m_linearImpulse;
    super.solveVelocityConstraints(step);
    const [px, py] = [me.m_linearImpulse.x - x, me.m_linearImpulse.y - y];
    const now = me.m_bodyB.c_velocity;
    now.v.x += me.m_invMassB * px;
    now.v.y += me.m_invMassB * py;
    now.w += me.m_invIB * (me.m_rB.x * py - me.m_rB.y * px);
  }
}

/** Is this joint only the mud's hold on something? Nothing is tied to the board by that. */
export const isMudGrip = (j: Joint): boolean => j.getType() === 'friction-joint';

export class Mud {
  /** Seconds of simulation. Unlike `game.time` it runs on after a win. */
  time = 0;
  /** The latest splats, for the painter, and how many there have been, for the sound. */
  readonly splats: Splat[] = [];
  splatCount = 0;

  /** What the joints hold on to: nailed down and nowhere. */
  private readonly bed: Body;
  private readonly held = new Map<Body, Grip>();
  private readonly outlines = new WeakMap<Body, Outline>();
  private readonly splatted = new Map<Body, number>();

  constructor(
    private readonly world: World,
    readonly mud: Rect[],
    /** Turn in it as they do in the air. */
    private readonly mills: ReadonlySet<Body>,
  ) {
    this.bed = world.createBody({ type: 'static' });
    // Also when something else takes a body off the board, or apart.
    world.on('remove-joint', (j) => {
      for (const [body, joint] of this.held) if (joint === j) this.held.delete(body);
    });
  }

  /** True while there are blobs in the air. */
  get splatting(): boolean {
    return this.splats.some((s) => this.time - s.time < SPLAT_TIME);
  }

  /** In free play, a changed board goes on where the old one was. */
  adopt(old: Mud, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    this.splatCount = old.splatCount;
    this.splats.push(...old.splats);
    for (const [body, time] of old.splatted) {
      const now = twin(body);
      if (now) this.splatted.set(now, time);
    }
  }

  /** Ahead of a physics step: take hold of whatever is in the mud, and let go of what is not. */
  before(dt: number): void {
    this.time += dt;
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      // What sleeps is held as it was.
      if (b.isDynamic() && b.isActive() && b.isAwake() && !this.mills.has(b)) this.hold(b, dt);
    }
  }

  private hold(body: Body, dt: number): void {
    const { hull, reach } = this.outlineOf(body);
    const { x, y } = body.getPosition();
    const near = this.mud.filter((r) => x > r.x - reach && x < r.x + r.w + reach && y > r.y - reach && y < r.y + r.h + reach);
    let area = 0;
    let [mx, my] = [0, 0];
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    if (near.length) {
      const c = Math.cos(body.getAngle());
      const s = Math.sin(body.getAngle());
      const outline = hull.map(([px, py]): Vec => [x + px * c - py * s, y + px * s + py * c]);
      for (const r of near) {
        const under = clipToRect(outline, r);
        const part = areaOf(under);
        area += part.area;
        mx += part.area * part.at[0];
        my += part.area * part.at[1];
        for (const [ux, uy] of under) [x0, y0, x1, y1] = [Math.min(x0, ux), Math.min(y0, uy), Math.max(x1, ux), Math.max(y1, uy)];
      }
    }
    let joint = this.held.get(body);
    if (area < 1e-6) {
      if (joint) this.world.destroyJoint(joint);
      return;
    }
    const at = new Vec2(mx / area, my / area);
    const v = body.getLinearVelocityFromWorldPoint(at);
    if (!joint) {
      joint = new Grip({ maxForce: 0, maxTorque: 0 }, this.bed, body, at);
      this.world.createJoint(joint);
      this.held.set(body, joint);
      this.splat(body, v, [x0, y0, x1, y1]);
    }
    joint.getLocalAnchorB().set(body.getLocalPoint(at));

    const [w, h] = [x1 - x0, y1 - y0];
    const speed = v.length();
    const [weight, pace] = [weightIn(this.world), paceIn(this.world)];
    // Which way it is headed, or would be if nothing held it. Sinking, its width counts, and going along, its depth.
    const down = v.y + this.world.getGravity().y * body.getGravityScale() * dt;
    const aside = v.x + this.world.getGravity().x * body.getGravityScale() * dt;
    const across = (Math.abs(aside) * h + Math.abs(down) * w) / (Math.hypot(aside, down) || 1);
    joint.setMaxForce(across * (HOLD * weight * (speed < IDLE_SPEED * pace ? IDLE_HOLD : 1) + DRAG * pace * speed));
    const arm = Math.max(w, h) / 2;
    joint.setMaxTorque(arm * arm * (HOLD * weight + DRAG * pace * arm * Math.abs(body.getAngularVelocity())));
  }

  private splat(body: Body, v: Vec2, [x0, y0, x1, y1]: number[]): void {
    const speed = v.length();
    if (speed < SPLAT_MIN || isGrain(body) || this.time - (this.splatted.get(body) ?? -Infinity) < SPLAT_GAP) return;
    this.splatted.set(body, this.time);
    this.splatCount++;
    const { reach } = this.outlineOf(body);
    this.splats.push({
      at: [(x0 + x1) / 2, Math.abs(v.y) > Math.abs(v.x) * 0.5 ? y1 : (y0 + y1) / 2],
      half: (x1 - x0) / 2,
      time: this.time,
      size: Math.min(1, (speed / 9) * (0.6 + 0.6 * Math.min(1, reach))),
    });
    if (this.splats.length > 6) this.splats.shift();
  }

  /** It has another size than it had (melt.ts). */
  resized(body: Body): void {
    this.outlines.delete(body);
  }

  private outlineOf(body: Body): Outline {
    const first = body.getFixtureList();
    const r = first?.getShape().getRadius() ?? 0;
    let parts = 0;
    for (let f = first; f; f = f.getNext()) parts++;
    const known = this.outlines.get(body);
    if (known && known.parts === parts && known.r === r) return known;
    const points: Vec[] = [];
    for (let f = first; f; f = f.getNext()) {
      if (f.isSensor()) continue;
      if (f.getType() === 'circle') {
        const shape = f.getShape() as CircleShape;
        const at = shape.getCenter();
        points.push(...circle([at.x, at.y], shape.getRadius(), parts > 1 ? 8 : 20));
      } else if (f.getType() === 'polygon') {
        points.push(...(f.getShape() as PolygonShape).m_vertices.map((p): Vec => [p.x, p.y]));
      }
    }
    const hull = points.length ? convexHull(points) : [];
    const outline = { hull, parts, r, reach: Math.max(0, ...hull.map(([px, py]) => Math.hypot(px, py))) };
    this.outlines.set(body, outline);
    return outline;
  }
}

/** What a screen reader is told about it. */
export const describeMud = (): string => 'There is mud on the board. It slows down whatever goes in, and a hen gets stuck, but a long line lies on top.';
