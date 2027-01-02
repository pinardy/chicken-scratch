import { PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, Fixture, World } from 'planck';
import { FLINCH, Nerves, hopOn, makeScare, noseOn, planHop, type Hop, type Scare } from './foxes';
import { paceIn } from './moon';
import { goRound, pullAt, type Round } from './planets';
import type { PieceDef, Vec } from './types';

/**
 * Farm hazards and helpers: fans, trampolines and the fox. The engine calls `before` and `after`
 * around every physics step; levels without any of them never create a Yard at all.
 */

/** Wind is felt along rays this far apart, so whatever stands in front shields what is behind it. */
const RAY_GAP = 0.1;
/** Things are never blown faster than this (m/s), and lose speed across the stream at the same rate. */
export const WIND_SPEED = 8;
/** Force per metre of front that gives a standard hen (r = 0.45, density 1) an acceleration of 1. */
const HEN_LOAD = 0.9;
/** Drawn lines are all front and no weight. Without this they would be gone before the hen notices. */
const LINE_DRAG = 0.4;
/** A sleeping body is woken when the wind on it changes by more than this (N). */
const WAKE_FORCE = 0.4;

/** Slower landings than this just come to rest. */
const SPRING_MIN = 1;
/** Every repeat bounce by the same body reaches this share of the one before, so bouncing always ends. */
const SPRING_FADE = 0.6;
/** A long shape lands one end at a time. Touches this close together (s) count as one bounce. */
const SPRING_WINDOW = 0.25;

const FOX_SPEED = 1.2;
/** The fox stands still this long (s) before he turns round. */
const FOX_PAUSE = 0.4;

export interface Wind {
  def: PieceDef;
  body: Body;
  /** Unit vector the wind blows along. */
  dir: Vec;
  reach: number;
  width: number;
  /** Where each ray leaves the fan, and how far it gets before something stops it. */
  from: Vec[];
  free: number[];
  /** It needs power, and has none (circuits.ts). */
  off?: boolean;
  /** Bellows (bellows.ts): how hard they blow at this moment, in place of a fan's `push`. */
  gust?: number;
  /** The player's own gust (gusts.ts), which its own painter paints, and how far along each ray it begins. */
  swiped?: boolean;
  start?: number[];
}

export interface Trampoline {
  def: PieceDef;
  body: Body;
  up: Vec;
  /** `Yard.time` of the latest bounce, for the wobble. */
  sprungAt: number;
  bounces: Map<Body, { count: number; at: number }>;
}

export interface Fox {
  def: PieceDef;
  body: Body;
  /** Which way he faces: 1 = right, -1 = left. */
  dir: 1 | -1;
  /** Seconds left before he turns round; 0 while walking. */
  pause: number;
  /** Metres walked, for the bob in his step. */
  walked: number;
  /** The birds on the board. They are never in his way. */
  prey: ReadonlyMap<Body, PieceDef>;
  /** `cunning` only: what he is in the middle of, and whether he is crouching to look at something in his way. */
  hop: Hop | null;
  minding: boolean;
  /** The little planet he stands on, if he does. */
  round?: Round | null;
  /** `nerve` only. */
  scare: Scare | null;
  /** By day, on levels where day and night take turns (daynight.ts). */
  asleep?: boolean;
}

interface Landing {
  tramp: Trampoline;
  body: Body;
  /** How fast it came down onto the mat. */
  speed: number;
}

/** Hens and chicks are what the fox is after. A ball with no skin is a hen, unless it is made of iron or fire. */
function isBird(def: PieceDef): boolean {
  return def.shape.kind === 'ball' && !def.metal && !def.fire && !def.planet && !def.key && !def.firefly && !def.inkDrop && !def.rival && ['hen', 'chick'].includes(def.skin ?? 'hen');
}

/** Fan, trampoline or fox. They are painted by render/yard.ts instead of the usual piece painters. */
export function isYardPiece(def: PieceDef): boolean {
  return Boolean(def.wind || def.spring) || def.shape.kind === 'fox';
}

export class Yard {
  readonly winds: Wind[] = [];
  readonly trampolines: Trampoline[] = [];
  readonly foxes: Fox[] = [];
  /** The bird the fox got hold of, once he has. */
  caught: PieceDef | null = null;
  /** In the dark: whether a fox with his nose here, facing that way, has a light ahead that he won't walk into (see lights.ts). */
  shuns: ((nose: Vec, dir: 1 | -1) => boolean) | null = null;
  /** Whether the wind goes through this, blowing that way: a one-way platform (see oneway.ts). */
  lets: ((body: Body, dir: Vec) => boolean) | null = null;
  /** What stands still right in front of a fox who faces that way (whistle.ts). He would walk through it, as neither of them can be pushed. */
  halted: ((fox: Body, dir: 1 | -1) => Body | null) | null = null;
  /** Seconds of simulation. Unlike `game.time` it runs on after a win, while things are still coming to rest. */
  time = 0;
  /** How often a fox has hopped over something, for the sounds. */
  hops = 0;
  /** Keeps count of the hits, on levels with a fox who can lose his nerve. */
  readonly nerves: Nerves | null;

  /** The level's own pieces, to tell them from drawn lines. */
  private readonly pieces: Set<Body>;
  private readonly birds = new Map<Body, PieceDef>();
  /** The engine lets a fox and a gate pass through each other, so he has to look out for them himself. */
  private readonly gates: Array<{ def: PieceDef; body: Body }>;
  /** Wind force on each body when it was last awake. */
  private readonly felt = new Map<Body, number>();
  private readonly landings: Landing[] = [];

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
  ) {
    this.pieces = new Set(pieces.map((p) => p.body));
    this.gates = pieces.filter((p) => p.def.gate);
    for (const { def, body } of pieces) {
      if (isBird(def)) this.birds.set(body, def);
      if (def.wind && def.shape.kind === 'box') this.winds.push(makeWind(def, body, def.wind.reach, def.shape));
      if (def.spring) {
        const up = body.getWorldVector(new Vec2(0, 1));
        this.trampolines.push({ def, body, up: [up.x, up.y], sprungAt: -Infinity, bounces: new Map() });
      }
      if (def.shape.kind === 'fox') {
        this.foxes.push(this.makeFox(def, body));
      }
    }
    if (this.trampolines.length || this.foxes.length) world.on('begin-contact', (c) => this.onContact(c));
    this.nerves = this.foxes.some((f) => f.scare) ? new Nerves(world, this.foxes, new Set(this.trampolines.map((t) => t.body))) : null;
    // So the wind can be drawn before anything has moved.
    for (const w of this.winds) this.cast(w);
  }

  makeFox(def: PieceDef, body: Body): Fox {
    return { def, body, dir: foxFacing(def), pause: 0, walked: 0, prey: this.birds, hop: null, minding: false, scare: makeScare(def) };
  }

  /** One more for the fox to be after, fresh from the egg (hatching.ts). */
  hatched(def: PieceDef, body: Body): void {
    this.birds.set(body, def);
  }

  /** See how far the wind goes now, for the painter: once the gates are where they start. */
  look(): void {
    for (const w of this.winds) this.cast(w);
  }

  /** True if anything here keeps moving by itself while an attempt runs. */
  get patrolled(): boolean {
    return this.foxes.some((f) => f.def.patrol && !f.scare?.fled && !f.asleep);
  }

  /** The foxes go to sleep where they are, or wake up and get whoever leans on them (daynight.ts). */
  sleep(asleep: boolean): void {
    for (const f of this.foxes) {
      f.asleep = asleep;
      if (asleep || f.scare?.fled) continue;
      for (let e = f.body.getContactList(); e; e = e.next ?? null) if (e.other && e.contact.isTouching()) this.caught ??= this.birds.get(e.other) ?? null;
    }
  }

  /** Was this a fox, who has run off for good? Nothing is true of him then. */
  hasFled(body: Body): boolean {
    return this.foxes.some((f) => f.body === body && f.scare?.fled);
  }

  /** True while a fox is in the air, flinching or running off. */
  get busy(): boolean {
    return Boolean(this.nerves?.busy) || this.foxes.some((f) => f.hop && !f.scare?.fled);
  }

  /**
   * Ahead of a physics step: walk the foxes and blow the wind. Once the attempt is over (`running`
   * is false) the foxes stop, but the wind keeps up whatever it was holding.
   * `still` means nothing but the foxes is moving.
   */
  before(dt: number, running: boolean, still: boolean): void {
    this.time += dt;
    this.nerves?.before(dt);
    for (const f of this.foxes) {
      if (!f.def.patrol || f.scare?.fled) continue;
      if (f.asleep && !f.hop) lieStill(f.body);
      else if (running && f.round) this.circle(f, f.round, dt);
      else if (running || f.hop) this.walk(f, dt);
      else {
        f.body.setLinearVelocity(new Vec2(0, 0));
        if (f.round) f.body.setAngularVelocity(0);
      }
    }
    // A still board feels the same wind as it did a step ago, unless a fox is walking through it.
    if (this.winds.length && !(still && !this.patrolled)) this.blow();
  }

  /** After a physics step: throw whatever landed on a trampoline. `clump` is what is stuck to a body: null if that can't move. */
  after(clump: (body: Body) => Body[] | null = (body) => [body]): void {
    for (const l of this.landings) this.launch(l, clump(l.body));
    this.landings.length = 0;
    this.nerves?.after();
  }

  // ----------------------------------------------------------------- wind

  /** Send a ray down each row of the stream, noting what it hits first. */
  private cast(w: Wind, hit?: (fixture: Fixture, ray: number, at: Vec2, facing: number) => void): void {
    const [dx, dy] = w.dir;
    if (w.off) return void w.free.fill(0);
    w.from.forEach(([x, y], i) => {
      let near = 1;
      const met: Fixture[] = [];
      let facing = 0;
      const start = w.start?.[i] ?? 0;
      if (start >= w.reach) return void (w.free[i] = 0);
      const a = new Vec2(x + dx * start, y + dy * start);
      const b = new Vec2(x + dx * w.reach, y + dy * w.reach);
      this.world.rayCast(a, b, (f, _point, normal, fraction) => {
        if (f.isSensor() || f.getBody() === w.body || this.lets?.(f.getBody(), w.dir)) return -1;
        near = fraction;
        met[0] = f;
        facing = -(normal.x * dx + normal.y * dy);
        return fraction;
      });
      w.free[i] = start + near * (w.reach - start);
      if (met.length && hit) hit(met[0], i, new Vec2(x + dx * w.free[i], y + dy * w.free[i]), facing);
    });
  }

  /** A piece that has only now come about: half a plank (snaps.ts). */
  join(body: Body): void {
    this.pieces.add(body);
  }

  /** It has another size than it had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    if (this.birds.has(body)) this.birds.set(body, def);
  }

  private blow(): void {
    const total = new Map<Body, { force: number; pushes: Array<{ f: Vec2; at: Vec2 }> }>();
    for (const w of this.winds) {
      const [dx, dy] = w.dir;
      const perRay = (w.gust ?? w.def.wind!.push) * HEN_LOAD * (w.width / w.from.length);
      this.cast(w, (fixture, i, at, facing) => {
        const body = fixture.getBody();
        if (!body.isDynamic()) return;
        // What pushes is the air going past, so a body already moving with the wind feels less of it, and
        // one crossing it is slowed. That is how a hen drifting into an updraft comes to float there.
        const v = body.getLinearVelocity();
        const slip = Math.min(2, Math.max(0, 1 - (v.x * dx + v.y * dy) / WIND_SPEED));
        const across = (v.x * dy - v.y * dx) / WIND_SPEED;
        // Strong for most of its length, then dying away: that is where a hen on an updraft floats.
        const fade = 1 - (w.free[i] / w.reach) ** 2;
        const loose = this.pieces.has(body) ? 1 : LINE_DRAG;
        // Surfaces that slope away catch less. It also makes a ball's force smooth as she crosses the
        // rays, instead of jumping each time one more of them grazes her: without that she never settles.
        const air = perRay * fade * loose * facing;
        const force = air * slip;
        let t = total.get(body);
        if (!t) total.set(body, (t = { force: 0, pushes: [] }));
        t.force += force;
        // Balls are pushed through the middle, so wind rolls them along without spinning them up.
        t.pushes.push({
          f: new Vec2(dx * force - dy * air * across, dy * force + dx * air * across),
          at: isRound(fixture) ? body.getWorldCenter().clone() : at,
        });
      });
    }
    for (const body of new Set([...total.keys(), ...this.felt.keys()])) {
      const t = total.get(body);
      const now = t?.force ?? 0;
      if (!body.isAwake()) {
        // Resting in a steady wind (against a wall, say) counts as at rest. A change of wind does not.
        if (Math.abs(now - (this.felt.get(body) ?? 0)) < WAKE_FORCE) continue;
        body.setAwake(true);
      }
      if (t) this.felt.set(body, now);
      else this.felt.delete(body);
      for (const p of t?.pushes ?? []) body.applyForce(p.f, p.at, false);
    }
  }

  // ----------------------------------------------------------- trampolines

  private onContact(contact: Contact): void {
    const fa = contact.getFixtureA();
    const fb = contact.getFixtureB();
    if (fa.isSensor() || fb.isSensor()) return;
    const a = fa.getBody();
    const b = fb.getBody();
    for (const [me, other] of [[a, b], [b, a]]) {
      if (this.foxes.some((f) => f.body === me && !f.asleep)) this.caught ??= this.birds.get(other) ?? null;
      const tramp = this.trampolines.find((t) => t.body === me);
      if (!tramp || !other.isDynamic()) continue;
      const m = contact.getWorldManifold(null);
      if (!m) continue;
      const [ux, uy] = tramp.up;
      const side = me === a ? 1 : -1;
      // Only the mat is springy; the frame at either end is just solid.
      if ((m.normal.x * ux + m.normal.y * uy) * side < 0.7) continue;
      const n = contact.getManifold().pointCount;
      let l = this.landings.find((x) => x.tramp === tramp && x.body === other);
      if (!l) this.landings.push((l = { tramp, body: other, speed: 0 }));
      for (let i = 0; i < n; i++) {
        const v = other.getLinearVelocityFromWorldPoint(m.points[i]);
        l.speed = Math.max(l.speed, -(v.x * ux + v.y * uy));
      }
    }
  }

  /**
   * A bounce sets the speed instead of multiplying it, so a first bounce always reaches the same
   * height, whatever fell and from wherever. That is what lets a player plan around one.
   */
  private launch({ tramp, body, speed }: Landing, clump: Body[] | null): void {
    const { time } = this;
    const least = SPRING_MIN * paceIn(this.world);
    if (speed < least || !clump) return;
    const past = tramp.bounces.get(body) ?? { count: 0, at: -Infinity };
    if (time - past.at > SPRING_WINDOW) {
      past.count++;
      past.at = time;
      tramp.bounces.set(body, past);
    }
    const height = tramp.def.spring! * SPRING_FADE ** (past.count - 1);
    const { x, y } = tramp.body.getPosition();
    // On a little planet, as high above that.
    const g = pullAt(this.world, x, y);
    const out = Math.sqrt((g ? 2 * Math.hypot(g.x, g.y) : -2 * this.world.getGravity().y) * height);
    if (out < least) return;
    const [ux, uy] = tramp.up;
    const v = body.getLinearVelocity();
    const gain = out - (v.x * ux + v.y * uy);
    if (gain <= 0) return;
    // Thrown as a whole, not by the end that touched: kicking one end only sets a line spinning, and
    // then how high it goes depends on how level it was drawn.
    for (const b of clump) {
      const w = b.getLinearVelocity();
      const j = (b === body ? gain : out - (w.x * ux + w.y * uy)) * b.getMass();
      b.applyLinearImpulse(new Vec2(ux * j, uy * j), b.getWorldCenter(), true);
    }
    tramp.sprungAt = time;
  }

  // ------------------------------------------------------------------ fox

  /** Pace between the two ends, turning back early at anything he bumps into. */
  private walk(f: Fox, dt: number): void {
    const { to, speed = FOX_SPEED } = f.def.patrol!;
    const lo = Math.min(f.def.x, to);
    const hi = Math.max(f.def.x, to);
    const { x } = f.body.getPosition();
    let step = 0;
    if (f.hop) {
      if (hopOn(f, dt)) f.hop = null;
      return;
    }
    if (f.scare && f.scare.since < FLINCH) {
      // Too startled to move.
    } else if (f.pause > 0) {
      f.pause -= dt;
      if (f.pause <= 0) {
        f.pause = 0;
        if (f.minding && this.dodge(f, f.dir === 1 ? hi : lo)) return;
        f.dir = f.dir === 1 ? -1 : 1;
        shapeFox(f.body, f.def, f.dir);
      }
    } else {
      const left = f.dir === 1 ? hi - x : x - lo;
      const dazzled = Boolean(this.shuns?.(noseOf(f), f.dir));
      f.minding = left >= 1e-6 && !dazzled && Boolean(f.def.cunning);
      if (left < 1e-6 || this.blocked(f) || dazzled || (f.minding && noseOn(this.world, f))) f.pause = FOX_PAUSE;
      else step = Math.min(speed * dt, left);
    }
    f.walked += step;
    f.body.setLinearVelocity(new Vec2((f.dir * step) / dt, 0));
  }

  /** The same on a little planet, where there are no ends. */
  private circle(f: Fox, round: Round, dt: number): void {
    let step = 0;
    if (f.scare && f.scare.since < FLINCH) {
      // Too startled to move.
    } else if (f.pause > 0) {
      f.pause -= dt;
      if (f.pause <= 0) {
        f.pause = 0;
        f.dir = f.dir === 1 ? -1 : 1;
        shapeFox(f.body, f.def, f.dir);
      }
    } else if (this.blocked(f)) f.pause = FOX_PAUSE;
    else step = (f.def.patrol!.speed ?? FOX_SPEED) * dt;
    f.walked += step;
    goRound(round, f.body, f.dir * step, dt);
  }

  /** A cunning fox has had a look at what is in his way. True if he doesn't have to turn round for it. */
  private dodge(f: Fox, end: number): boolean {
    f.minding = false;
    // It may be gone by now.
    if (!this.blocked(f) && !noseOn(this.world, f)) return true;
    const hop = planHop(this.world, f, end);
    const [nose, y] = noseOf(f);
    // Nor does he hop into a light that he wouldn't walk into.
    if (!hop || this.shuns?.([nose + hop.to - hop.x, y], f.dir)) return false;
    f.hop = hop;
    this.hops++;
    return true;
  }

  private blocked(f: Fox): boolean {
    const still = this.halted?.(f.body, f.dir);
    if (still) this.caught ??= this.birds.get(still) ?? null;
    if (still) return true;
    const ahead = f.round && f.body.getWorldVector(new Vec2(1, 0));
    for (let e = f.body.getContactList(); e; e = e.next ?? null) {
      if (!e.contact.isTouching()) continue;
      const m = e.contact.getWorldManifold(null);
      const side = e.contact.getFixtureA().getBody() === f.body ? 1 : -1;
      if (m && (ahead ? m.normal.x * ahead.x + m.normal.y * ahead.y : m.normal.x) * side * f.dir > 0.5) return true;
    }
    return this.gates.some((g) => meets(f, g.body));
  }
}

function lieStill(body: Body): void {
  body.setLinearVelocity(new Vec2(0, 0));
  body.setAngularVelocity(0);
}

function noseOf({ def: { shape }, body, dir }: Fox): Vec {
  const { x, y } = body.getPosition();
  return shape.kind === 'fox' ? [x + (dir * shape.w) / 2, y + 0.03 * shape.w] : [x, y];
}

/** Whether his nose, or the tip of his ears above it, is at a gate. */
function meets(f: Fox, gate: Body): boolean {
  if (f.def.shape.kind !== 'fox') return false;
  const box = gate.getFixtureList()!.getAABB(0);
  const { x, y } = f.body.getPosition();
  const { w } = f.def.shape;
  const near = f.dir === 1 ? box.lowerBound.x - x : x - box.upperBound.x;
  return near > 0 && near < w / 2 + 0.03 && box.lowerBound.y < y + 0.33 * w && box.upperBound.y > y - 0.33 * w;
}

export function makeWind(def: PieceDef, body: Body, reach: number, s: { w: number; h: number }): Wind {
  const d = body.getWorldVector(new Vec2(1, 0));
  const n = Math.max(1, Math.round(s.h / RAY_GAP));
  const from: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const p = body.getWorldPoint(new Vec2(s.w / 2, -s.h / 2 + ((i + 0.5) * s.h) / n));
    from.push([p.x, p.y]);
  }
  return { def, body, dir: [d.x, d.y], reach, width: s.h, from, free: from.map(() => reach), ...(def.wired && { off: true }) };
}

function isRound(f: Fixture): boolean {
  if (f.getType() !== 'circle') return false;
  const c = (f.getShape() as unknown as { getCenter(): Vec2 }).getCenter();
  return c.x === 0 && c.y === 0;
}

// ---------------------------------------------------------------- silhouette

/**
 * The fox's outline as convex parts, for a fox one unit long, centred, facing right (he is
 * 0.66 as tall). Physics and paint both use these, so his ears and brush are as solid as they look.
 */
const FOX_PARTS: Vec[][] = [
  // Brush.
  [[-0.24, -0.08], [-0.24, 0.04], [-0.34, 0.22], [-0.43, 0.3], [-0.5, 0.2], [-0.48, 0.03], [-0.38, -0.09]],
  // Body.
  [[-0.31, -0.12], [-0.2, -0.17], [0.16, -0.17], [0.2, 0], [0.12, 0.1], [-0.2, 0.09], [-0.29, 0.03]],
  // Hind and front legs.
  [[-0.31, -0.12], [-0.29, -0.33], [-0.17, -0.33], [-0.13, -0.12]],
  [[0.02, -0.12], [0.04, -0.33], [0.16, -0.33], [0.18, -0.12]],
  // Head, with the muzzle to the right.
  [[0.08, 0.04], [0.16, -0.05], [0.34, -0.07], [0.48, -0.02], [0.5, 0.03], [0.38, 0.15], [0.32, 0.2], [0.16, 0.2], [0.09, 0.14]],
  // Ears.
  [[0.1, 0.14], [0.21, 0.2], [0.13, 0.33]],
  [[0.24, 0.2], [0.36, 0.17], [0.34, 0.33]],
];

/** Which way a fox faces at the start: towards the far end of his patrol, if he has one. */
export function foxFacing(def: PieceDef): 1 | -1 {
  if (def.patrol) return def.patrol.to < def.x ? -1 : 1;
  return def.faces === 'left' ? -1 : 1;
}

export function foxParts(w: number, dir: 1 | -1): Vec[][] {
  return FOX_PARTS.map((part) => {
    const pts = part.map(([x, y]) => [x * w * dir, y * w] as Vec);
    // Mirroring reverses the winding, and the painter needs every part wound the same way.
    return dir === 1 ? pts : pts.reverse();
  });
}

/** (Re)build the fox's fixtures for the way he is facing. */
export function shapeFox(body: Body, def: PieceDef, dir: 1 | -1): void {
  if (def.shape.kind !== 'fox') return;
  for (let f = body.getFixtureList(); f; ) {
    const next = f.getNext();
    body.destroyFixture(f);
    f = next;
  }
  for (const pts of foxParts(def.shape.w, dir)) {
    body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), friction: def.friction ?? 0.5 });
  }
}
