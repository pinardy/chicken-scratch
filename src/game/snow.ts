import { Vec2 } from 'planck';
import type { Body, CircleShape } from 'planck';
import { takeAway } from './fire';
import type { PieceDef } from './types';

/**
 * Snowballs. The engine calls `after` following every physics step; levels without one never create a Snow.
 *
 * The rules, so that a player can plan around them:
 *  - A snowball gets bigger for as long as it moves along something with a `coat` of snow: 20 cm wider for every metre, up
 *    to BIGGEST. How fast it goes makes no difference. Its weight grows along, so twice as wide is four times as heavy.
 *  - It has to touch the snow. A drawn line in between keeps it as small as it is.
 *  - Where it is stuck between two things it grows no further.
 *  - Close to a fire it melts: 60 cm of its width every second, until it is gone or has shrunk away from the heat. A burning
 *    line will do.
 *  - For everything else snow is ground like any other.
 * In free play, where nobody can lay snow, everything that is nailed down counts as snow, and so does the ground.
 */

/** How much the radius grows for every metre along snow, and where that ends (m). One that starts out bigger stays as it is. */
export const GROWS = 0.1;
export const BIGGEST = 0.9;
/** Never more than this in one step (m), so that whatever it touches is pushed along and not shot away. */
const MOST = 0.006;
/** Slower than this (m/s) it is only settling down. */
const CRAWL = 0.05;
/** How fast the radius shrinks at a fire (m/s), and what is too small to last (m). */
const MELTS = 0.3;
const LEAST = 0.12;
/** There is something to be heard every time it has grown by this much (m). */
const CRUNCH = 0.07;

export interface Snowball {
  def: PieceDef;
  body: Body;
  /** How big it is by now. */
  r: number;
  /** Near a fire during this step, and during the last. */
  hot: boolean;
  /** `def` at the size it is now. A new object whenever that changes. */
  now: PieceDef;
  melting: boolean;
  melted: boolean;
}

/** They change size, so they are painted by render/snow.ts instead of the usual piece painters. */
export function isSnowball(def: PieceDef): boolean {
  return def.shape.kind === 'ball' && def.skin === 'snow' && !def.metal && !def.fire;
}

export class Snow {
  readonly balls: Snowball[] = [];
  /** How often one has got a good deal bigger, for the sound. */
  crunches = 0;

  private readonly byBody = new Map<Body, Snowball>();
  private readonly snowy = new Set<Body>();

  constructor(
    pieces: Array<{ def: PieceDef; body: Body }>,
    /** Told when one has changed size. */
    private readonly resized: (body: Body, r: number) => void,
    private readonly free = false,
  ) {
    for (const { def, body } of pieces) {
      if (def.coat === 'snow') this.snowy.add(body);
      if (def.shape.kind !== 'ball' || !isSnowball(def)) continue;
      const ball: Snowball = { def, body, r: def.shape.r, now: def, hot: false, melting: false, melted: false };
      this.balls.push(ball);
      this.byBody.set(body, ball);
    }
  }

  /** The piece at the size it has by now, if this is a snowball. */
  asItIs(body: Body): PieceDef | undefined {
    return this.byBody.get(body)?.now;
  }

  /** Has it melted away? It is off the board then, and nothing is true of it. */
  isMelted(body: Body): boolean {
    return this.byBody.get(body)?.melted ?? false;
  }

  /** True while one is melting, so the board has not settled yet. */
  get melting(): boolean {
    return this.balls.some((b) => b.melting);
  }

  /** There is fire at this. Only means anything to a snowball. */
  heat(body: Body): void {
    const ball = this.byBody.get(body);
    if (ball) ball.hot = true;
  }

  /** Lightning has struck this (storm.ts). A snowball is gone at once. */
  strike(body: Body): void {
    const ball = this.byBody.get(body);
    if (!ball || ball.melted) return;
    ball.melted = true;
    ball.melting = false;
    takeAway(body);
  }

  /** There is a second one of this (clones.ts), as big as it was by then. */
  doubled(from: Body, def: PieceDef, body: Body): void {
    const was = this.byBody.get(from);
    if (!was) return;
    const ball: Snowball = { ...was, def, body, now: def, hot: false, melting: false };
    this.balls.push(ball);
    this.byBody.set(body, ball);
  }

  /** Mushrooms (mushrooms.ts) have given one another size. From there it goes on growing and melting as ever. */
  scaled(body: Body, def: PieceDef): void {
    const b = this.byBody.get(body);
    if (b && def.shape.kind === 'ball') Object.assign(b, { def, now: def, r: def.shape.r });
  }

  /** After a physics step. `steam` is told where one starts to melt, and where it is gone. */
  after(dt: number, steam: (body: Body) => void): void {
    for (const b of this.balls) {
      const was = b.melting;
      b.melting = b.hot && b.body.isActive();
      if (b.melting && !was && !b.melted) steam(b.body);
      b.hot = false;
      if (!b.body.isActive()) continue;
      if (b.melting) {
        if (b.r - MELTS * dt >= LEAST) this.resize(b, b.r - MELTS * dt);
        else {
          b.melted = true;
          b.melting = false;
          steam(b.body);
          takeAway(b.body);
        }
      } else if (b.body.isDynamic() && b.body.isAwake()) this.grow(b, dt);
    }
  }

  private grow(b: Snowball, dt: number): void {
    const { body, r } = b;
    const most = Math.max(BIGGEST, b.def.shape.kind === 'ball' ? b.def.shape.r : 0);
    if (r >= most) return;
    const v = body.getLinearVelocity();
    let far = 0;
    let off: Vec2 | null = null;
    const held: Vec2[] = [];
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      const { contact, other } = e;
      if (!other || other.isDynamic() || !contact.isTouching() || contact.getFixtureA().isSensor() || contact.getFixtureB().isSensor()) continue;
      const m = contact.getWorldManifold(null);
      if (!m) continue;
      // Away from the other thing.
      const side = contact.getFixtureA().getBody() === body ? -1 : 1;
      const n = new Vec2(m.normal.x * side, m.normal.y * side);
      held.push(n);
      if (!(this.snowy.has(other) || (this.free && other.isStatic()))) continue;
      const along = Math.abs(v.x * n.y - v.y * n.x);
      if (along <= far || along < CRAWL) continue;
      far = along;
      off = n;
    }
    if (!off || held.some((n) => held.some((m) => n.x * m.x + n.y * m.y < -0.2))) return;
    const by = Math.min(MOST, far * dt * GROWS, most - r);
    // Lifted by as much as it grows, so that it is never pressed into the snow.
    const { x, y } = body.getPosition();
    body.setTransform(new Vec2(x + off.x * by, y + off.y * by), body.getAngle());
    this.resize(b, r + by);
    // Rolling as fast as before takes less of a spin.
    body.setAngularVelocity((body.getAngularVelocity() * r) / b.r);
    const start = b.def.shape.kind === 'ball' ? b.def.shape.r : 0;
    if (Math.floor((b.r - start) / CRUNCH) > Math.floor((r - start) / CRUNCH)) this.crunches++;
  }

  private resize(b: Snowball, r: number): void {
    b.r = r;
    b.now = { ...b.now, shape: { kind: 'ball', r } };
    // The one shape it is made of. The engine reads the radius afresh every time, and only has to be told about the weight.
    (b.body.getFixtureList()!.getShape() as CircleShape).m_radius = r;
    b.body.resetMassData();
    if (b.melting) b.body.setAwake(true);
    this.resized(b.body, r);
  }
}

/** What a screen reader is told about them. */
export function describeSnow({ balls }: Snow): string {
  return `${balls.length === 1 ? 'There is a snowball on the board. It gets' : 'There are snowballs on the board. They get'} bigger and heavier by rolling over snow.`;
}
