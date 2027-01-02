import { AABB, BoxShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, CircleShape, PolygonShape } from 'planck';
import type { Game, PieceInstance } from './engine';
import { EARTH } from './moon';
import type { Part } from './parts';
import { pullOn } from './planets';
import type { Vec } from './types';
import { WIND_SPEED, type Wind } from './yard';

/**
 * Parachutes (pieces with `chute`). The engine calls `before` as the last thing ahead of every physics step; levels where nobody has one never
 * create a Chutes at all.
 *
 * The rules, so that a player can plan around them:
 *  - Folded, it is a pack on her back and changes nothing. It opens by itself when she falls faster than OPEN_SPEED, which she does after a drop of
 *    0.45 m, and still has ROOM_BELOW of air under her. So it opens on every drop of 1.25 m or more, and on none that is shorter.
 *  - Open, she sinks at SINK metres a second, whatever she weighs and however far she fell before. What she has of sideways speed fades, by FADE of
 *    it every second. She lands as from a drop of 11 cm: softly enough for an egg or a crate, too softly to wake a dog or to get much out of bellows.
 *  - It folds at once when something bears her, when she is in a bubble, a cannon or under water, and when she hasn't been falling for IDLE
 *    seconds: held by a whistle, a rope or a jet, or thrown upwards. After that it is ready to open again.
 *  - The canopy is cloth: lines and pieces pass through it. But it needs its room, a strip of CORE to each side of her middle, from her head to
 *    its top. Anything solid in there fouls it. A folded one just waits until the strip is clear. An open one is in a tangle: it folds and
 *    stays shut until she has stopped falling (slower than HARDLY), so she drops the rest of the way like a stone. A dot drawn right above her
 *    head is enough for that.
 *  - Wind gets hold of it. Where its middle is in the stream of a fan or of bellows, it is pushed CATCH times as hard as a hen is, on top of what
 *    she gets herself. Wind never makes anything faster than itself, so she is up to its speed that much sooner. An updraft of more than a
 *    quarter of her weight carries her up, and as long as there is wind in it, it stays open.
 *  - A whirlwind takes whoever wears one as if she weighed a quarter of what she does (whirl.ts asks `lightens`), and the canopy is open while it
 *    has her. A geyser carries her up like anybody; she comes down slowly.
 *  - Down is where she falls to: in an upside-down zone the canopy is below her, and near a little planet on the far side of her. On the moon
 *    she sinks half as fast, as everything there does, and wind is four times as strong against her weight as it is anyway.
 *
 * The canopy is paint and a few numbers, not a body. What it does to her is a force on her own body, so that everything else about her stays
 * as it is: what she weighs on a button, how she floats, what a magnet or a planet does with her.
 */

/** How fast she sinks under it on the farm (m/s). */
export const SINK = 1.5;
/** Falling faster than this (m/s on the farm), it opens. */
export const OPEN_SPEED = 3;
/** So much air she needs under her for that, and for nothing else (m). */
export const ROOM_BELOW = 0.7;
/** Share of her sideways speed that she loses every second in still air. */
export const FADE = 1.5;
/** How many times as hard the wind pushes an open canopy as it does a hen. */
export const CATCH = 4;
/** What wears one counts for this share of its weight with a whirlwind. */
export const LIGHTER = 1 / CATCH;
/** Half the width of the strip above her that has to be clear (m). */
export const CORE = 0.4;
/** Not falling for this long (s), it folds. */
export const IDLE = 0.3;
/** How long it takes to open, and to fold (s). */
const UNFURL = 0.2;
const FURL = 0.15;
/** Slower than this (m/s on the farm) she isn't falling. */
const HARDLY = 0.5;
/** How squarely something has to be under her to bear her: the cosine. Steeper than about 70 degrees, it is a wall. */
const BEARS = 0.3;
/** With less pull than this (m/s^2) there is no down: at the edge of an upside-down zone, say. */
const WEIGHTLESS = 0.5;
/** Under water by more than this share, it is wet through. */
const SOAKED = 0.5;
/** How quickly she stops spinning under it (1/s). */
const STEADIES = 5;
/** Wind that changes by more than this (m/s^2) wakes somebody who hangs still in it. */
const WAKES = 0.5;
/** For the painter: how far the canopy trails behind, in radians for every m/s across, and at the most. */
const TRAIL = 0.07;
const MOST_TRAIL = 0.4;

export interface Chute {
  piece: PieceInstance;
  body: Body;
  /** It is meant to be open. */
  out: boolean;
  /** How far it is: 0 folded, 1 open. */
  open: number;
  /** Unit vector from her to the canopy: against the way she falls. */
  up: Vec;
  /** For the painter: how far the canopy hangs back from that, in radians anticlockwise, and how many steps it has been out. */
  lean: number;
  age: number;
  /** Steps in a row that she hasn't been falling. */
  idle: number;
  /** How hard the wind had hold of it when it was last felt (m/s^2). */
  wind: number;
  /** Something got into it while it was open. It stays shut until she has stopped falling. */
  tangled: boolean;
}

/** Where the canopy of something that reaches `r` metres from its middle is: half its width, and how far up its rim and its top are. */
export function canopyOf(r: number): { half: number; rim: number; top: number } {
  const half = Math.min(1.4, 0.45 + 0.7 * r);
  const rim = r + 0.55;
  return { half, rim, top: rim + 0.6 * half };
}

/** How far a body reaches from its middle. Read off the body, as mushrooms and hatching change it. */
export function reachOf(body: Body): number {
  let r = 0;
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    if (f.getType() === 'circle') r = Math.max(r, (f.getShape() as CircleShape).getCenter().length() + f.getShape().getRadius());
    else if (f.getType() === 'polygon') for (const v of (f.getShape() as PolygonShape).m_vertices) r = Math.max(r, v.length());
  }
  return r;
}

export class Chutes implements Part {
  readonly chutes: Chute[] = [];
  /** How often one has opened and folded, for the sounds. */
  readonly count = { chuteOpens: 0, chuteFolds: 0 };

  private readonly byBody = new Map<Body, Chute>();
  /** The strip above her, for asking what is in it, and how high it was made. */
  private strip = new BoxShape(CORE, 1);
  private stripHigh = 2;
  private readonly stripAt = new Transform();
  private readonly stripBox = new AABB();

  constructor(protected readonly game: Game) {
    for (const piece of game.pieces) {
      if (!piece.def.chute || !piece.body.isDynamic() || piece.def.pivot) continue;
      const c: Chute = { piece, body: piece.body, out: false, open: 0, up: [0, 1], lean: 0, age: 0, idle: 0, wind: 0, tangled: false };
      this.chutes.push(c);
      this.byBody.set(piece.body, c);
    }
  }

  // --------------------------------------------------------------- asking

  /** The parachute of this, if it has one. */
  of(body: Body): Chute | undefined {
    return this.byBody.get(body);
  }

  /** What share of its weight this counts for with a whirlwind. */
  lightens(body: Body): number {
    return this.byBody.has(body) ? LIGHTER : 1;
  }

  /** Nothing of this is under way that isn't a body on the move: whoever sinks is awake. */
  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  /** A canopy is on its way out or in. */
  get stirring(): boolean {
    return this.chutes.some((c) => c.open > 0 && c.open < 1);
  }

  get notch(): number {
    return this.chutes.reduce((sum, c) => sum + Math.round(c.open * 16), 0);
  }

  // ----------------------------------------------------------- simulation

  before(dt: number, _running: boolean): void {
    for (const c of this.chutes) this.fly(c, dt);
  }

  after(_dt: number, _running: boolean): void {}

  private fly(c: Chute, dt: number): void {
    const { body } = c;
    const { whirls, bubbles, cannons, pond } = this.game;
    const was = c.out;
    // Gone, whistled at, or put away.
    if (!body.isActive() || !body.isDynamic() || bubbles?.holds(body) || cannons?.holds(body)) {
      c.tangled = false;
      return this.set(c, false, was, dt);
    }
    if (whirls?.holds(body)) {
      c.tangled = false;
      // The whirlwind fills it, and does all the carrying itself.
      c.up = [0, 1];
      c.lean *= 0.85;
      c.idle = 0;
      return this.set(c, this.hasRoom(c), was, dt);
    }
    if (!body.isAwake()) {
      // Whoever sleeps with an open canopy hangs in the wind. She has to notice when that changes.
      if (c.out && Math.abs(this.windOn(c).size - c.wind) > WAKES) body.setAwake(true);
      else return this.set(c, c.out, was, dt);
    }

    // Which way she falls, and how hard: the world's pull as the zones have turned it, and a planet's.
    const g = this.game.world.getGravity();
    const scale = body.getGravityScale();
    const pull = pullOn(body);
    const [ax, ay] = [g.x * scale + (pull?.x ?? 0), g.y * scale + (pull?.y ?? 0)];
    const weight = Math.hypot(ax, ay);
    const v = body.getLinearVelocity();
    if (weight < WEIGHTLESS) {
      c.tangled = false;
      c.idle++;
      return this.set(c, c.out && c.idle * dt < IDLE, was, dt);
    }
    const [dx, dy] = [ax / weight, ay / weight];
    const pace = Math.sqrt(weight / EARTH);
    const falls = v.x * dx + v.y * dy;
    const soaked = (pond?.sunk(body) ?? 0) > SOAKED;

    // Most of the time she doesn't fall, and then this is all there is to do.
    if (!c.out && falls <= OPEN_SPEED * pace) {
      if (falls <= HARDLY * pace) c.tangled = false;
      return this.set(c, false, was, dt);
    }
    if (c.tangled) return this.set(c, false, was, dt);
    c.up = [-dx, -dy];
    const room = this.hasRoom(c);
    // An open canopy with something in it is in a tangle, and no use again until she has come to rest. One that was never out just waits.
    if (c.out && !room) c.tangled = true;
    if (soaked || !room || this.isBorne(c, dx, dy) || (!c.out && !this.hasAirBelow(c, dx, dy))) return this.set(c, false, was, dt);
    const wind = this.windOn(c);
    c.wind = wind.size;
    c.idle = falls > HARDLY * pace || wind.size > WAKES ? 0 : c.idle + 1;
    if (c.idle * dt >= IDLE) return this.set(c, false, was, dt);
    this.set(c, true, was, dt);
    c.age++;

    const mass = body.getMass();
    const full = c.open;
    // The air under the canopy: it takes what is too much of her speed, and does so before it is there, so that no speed is too much for it.
    const next = falls + weight * dt;
    const k = (EARTH / (SINK * SINK)) * full * dt;
    const brake = next > 0 && k > 1e-9 ? (Math.sqrt(1 + 4 * k * next) - 1) / (2 * k) - next : 0;
    // Still air slows her sideways. In the wind, it is the wind that says how fast she goes.
    const [sx, sy] = [v.x - falls * dx, v.y - falls * dy];
    const fade = wind.size > 0 ? 0 : -(1 - Math.exp(-FADE * full * dt));
    body.applyForceToCenter(
      new Vec2((mass * (brake * dx + fade * sx)) / dt + mass * wind.x * full, (mass * (brake * dy + fade * sy)) / dt + mass * wind.y * full),
      false,
    );
    const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared();
    body.applyTorque(-body.getAngularVelocity() * inertia * STEADIES * full, false);

    const across = sx * dy - sy * dx;
    c.lean += (Math.max(-MOST_TRAIL, Math.min(MOST_TRAIL, across * TRAIL)) - c.lean) * 0.12;
  }

  /** Open or fold it, and move the cloth along. */
  private set(c: Chute, out: boolean, was: boolean, dt: number): void {
    c.out = out;
    if (out !== was) this.count[out ? 'chuteOpens' : 'chuteFolds']++;
    if (!out) c.idle = 0;
    c.open = out ? Math.min(1, c.open + dt / UNFURL) : Math.max(0, c.open - dt / FURL);
    if (!out && c.open === 0) [c.age, c.lean] = [0, 0];
  }

  /** Does something hold her up: is she touching anything that is under her? */
  private isBorne({ body }: Chute, dx: number, dy: number): boolean {
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      const { contact } = e;
      if (!contact.isTouching() || !contact.isEnabled() || contact.getFixtureA().isSensor() || contact.getFixtureB().isSensor()) continue;
      const m = contact.getWorldManifold(null);
      if (!m) continue;
      // The normal points from A to B.
      const side = contact.getFixtureA().getBody() === body ? 1 : -1;
      if (side * (m.normal.x * dx + m.normal.y * dy) > BEARS) return true;
    }
    return false;
  }

  /** Is the strip above her clear of everything solid, so that the canopy has its room? */
  private hasRoom(c: Chute): boolean {
    const { body, up } = c;
    const r = reachOf(body);
    const { top } = canopyOf(r);
    const from = r + 0.1;
    const { x, y } = body.getWorldCenter();
    const mid = (from + top) / 2;
    if (Math.abs(top - from - this.stripHigh) > 1e-6) [this.strip, this.stripHigh] = [new BoxShape(CORE, (top - from) / 2), top - from];
    this.stripAt.setNum(new Vec2(x + up[0] * mid, y + up[1] * mid), Math.atan2(-up[0], up[1]));
    this.strip.computeAABB(this.stripBox, this.stripAt, 0);
    let clear = true;
    this.game.world.queryAABB(this.stripBox, (f) => {
      const other = f.getBody();
      if (f.isSensor() || other === body) return true;
      const shape = f.getShape();
      for (let i = 0; clear && i < shape.getChildCount(); i++) clear = !testOverlap(this.strip, 0, shape, i, this.stripAt, other.getTransform());
      return clear;
    });
    return clear;
  }

  /** Is there air under her for it to open in? One look straight down is enough. */
  private hasAirBelow({ body }: Chute, dx: number, dy: number): boolean {
    const { x, y } = body.getWorldCenter();
    const far = reachOf(body) + ROOM_BELOW;
    let clear = true;
    this.game.world.rayCast(new Vec2(x, y), new Vec2(x + dx * far, y + dy * far), (f) => {
      if (f.isSensor() || f.getBody() === body) return -1;
      clear = false;
      return 0;
    });
    return clear;
  }

  /**
   * What the wind does to the canopy, in m/s^2 for her, and how much of it there is at all. It is the fan's own rule (yard.ts), for the middle
   * of the canopy instead of for what a ray hits: the stream is as wide as the fan, dies away towards its reach, and stops at the first solid
   * thing, which the yard has found already. She herself is never in the way of her own canopy.
   */
  private windOn(c: Chute): { x: number; y: number; size: number } {
    const out = { x: 0, y: 0, size: 0 };
    const winds = this.game.yard?.winds;
    if (!winds?.length) return out;
    const { body, up } = c;
    const r = reachOf(body);
    const { half, rim, top } = canopyOf(r);
    const at = body.getWorldCenter();
    const high = (rim + top) / 2;
    const [px, py] = [at.x + up[0] * high, at.y + up[1] * high];
    const v = body.getLinearVelocity();
    for (const w of winds) {
      if (w.off) continue;
      const push = pushOf(w);
      if (!(push > 0)) continue;
      const [dx, dy] = w.dir;
      const n = w.from.length;
      const [ox, oy] = [px - (w.from[0][0] + w.from[n - 1][0]) / 2, py - (w.from[0][1] + w.from[n - 1][1]) / 2];
      const far = ox * dx + oy * dy;
      if (far <= 0 || far >= w.reach) continue;
      // The rays are numbered from the right of the stream to its left.
      const left = oy * dx - ox * dy;
      // How much of the canopy is in the stream, going by how it lies to it: edge on it is thin, face on it is wide.
      const along = Math.abs(dx * up[0] + dy * up[1]);
      const thick = half * along + ((top - rim) / 2) * Math.sqrt(1 - Math.min(1, along * along));
      const share = Math.min(1, (w.width / 2 + thick - Math.abs(left)) / (2 * thick));
      if (share <= 0) continue;
      const ray = Math.min(n - 1, Math.max(0, Math.floor(((left + w.width / 2) / w.width) * n)));
      if (far > w.free[ray]) {
        const [hx, hy] = [w.from[ray][0] + dx * w.free[ray] - at.x, w.from[ray][1] + dy * w.free[ray] - at.y];
        if (Math.hypot(hx, hy) > r + 0.05) continue;
      }
      const air = CATCH * push * (1 - (far / w.reach) ** 2) * share;
      // As the yard has it: a canopy that goes with the wind feels less of it, and one that crosses it is slowed.
      const slip = Math.min(2, Math.max(0, 1 - (v.x * dx + v.y * dy) / WIND_SPEED));
      const across = (v.x * dy - v.y * dx) / WIND_SPEED;
      out.x += air * (dx * slip - dy * across);
      out.y += air * (dy * slip + dx * across);
      out.size += air;
    }
    return out;
  }

  /** In free play, a changed board goes on where the old one was. */
  /** What a screen reader is told about them. */
  describe(): string {
    const { chutes } = this;
    if (!chutes.length) return '';
    const out = chutes.filter((c) => c.out).length;
    const who = chutes.length === 1 ? 'One piece has a parachute on its back' : `${chutes.length} pieces have parachutes on their backs`;
    const now = out === 0 ? '' : chutes.length === 1 ? ' It is open now.' : ` ${out} of them ${out === 1 ? 'is' : 'are'} open now.`;
    return `${who}. It opens on a drop of more than about a metre. Then its wearer sinks slowly and lands softly, and wind carries it a long way. Anything that gets into an open one tangles it, and its wearer drops.${now}`;
  }

  adopt(old: Chutes, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const c of this.chutes) {
      const was = old.chutes.find((o) => twin(o.body) === c.body);
      if (was) Object.assign(c, { out: was.out, open: was.open, up: [...was.up], lean: was.lean, age: was.age, idle: was.idle, wind: was.wind, tangled: was.tangled });
    }
  }
}

/** How hard a fan or a pair of bellows blows at this moment. */
const pushOf = (w: Wind): number => w.gust ?? w.def.wind?.push ?? 0;
