import { PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import { DEG, dist } from './geometry';
import { isMudGrip } from './mud';
import { pullAt } from './planets';
import { ownScale, scaleAt } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * Slingshots. The engine makes one of these only on levels with a `sling`.
 *
 *  - Whatever lies in the pouch when the player lets go flies off: everything whose middle is between the prongs, as long
 *    as nothing holds it to the board. What is stuck to it with honey comes along.
 *  - It goes the other way from where it was pulled to, faster the further that was: at FULL metres as fast as
 *    the level says, and no faster beyond. How heavy it is doesn't matter.
 *  - It can go any way but down through the post. On its way out nothing touches the slingshot.
 *  - It works again whenever there is something in the pouch.
 *
 * The pull itself is only for show: until the player lets go, everything in the pouch still lies there as far as
 * the rest of the board is concerned.
 */

/** This far back is full stretch (metres). About 80 px on a phone. */
export const FULL = 2;
/** Let go closer to the pouch than this and nothing happens. */
export const LEAST = 0.3;
/** The pouch goes this share of the way with the finger, so that it isn't hidden under it. */
const FOLLOWS = 0.55;
/** A press this close to the middle of a loaded pouch takes hold of it. No line can start there. */
export const GRIP = 0.55;
/** Nothing is shot further down than this many degrees away from straight up, as the post is in the way. */
const WIDEST = 120;
/** How long the pouch takes to catch up with what it threw (s), and the bands to calm down. */
const SNAP = 0.07;
const TWANG = 0.45;
/** Landing in soft leather takes this share of the speed off every step, up to this speed (m/s). */
const SOFT = 0.12;
const GENTLE = 2.5;
const STILL = 0.005;
/** The first part of the flight that the player gets to see: this many dots, this many steps apart. */
const DOTS = 6;
const DOT_STEPS = 4;
const STEP = 1 / 60;

/** Where the player has pulled a pouch to. */
export interface Pull {
  /** Which slingshot, by its number on the board. */
  sling: number;
  /** Where the pointer is, which may be off the board. */
  to: Vec;
}

export interface Sling {
  def: PieceDef;
  body: Body;
  /** The middle of the pouch: where a hen in it has hers. Pulls are measured from here. */
  at: Vec;
  pouch: ReturnType<typeof pouchOf>;
  /** How it was last let go: when, by `Slings.time`, and where its pouch was then, measured from `at`. */
  shotAt: number;
  back: Vec;
}

/** What a pull comes to. */
export interface Aim {
  /** 0..1. Zero if the pull is too short to be meant. */
  power: number;
  /** How everything in the pouch will leave (m/s). */
  speed: Vec;
  /** Where the pouch is drawn, measured from its middle. */
  back: Vec;
}

/** Something on its way out. */
interface Shot {
  sling: Sling;
  body: Body;
  /** Unit vector. */
  way: Vec;
  at: number;
  /** It has yet to get clear of the slingshot. */
  leaving: boolean;
}

// ---------------------------------------------------------------- silhouette

/** What everything is measured by. Slingshots come in all sizes, and one that is too low for its width is made narrower. */
const unitOf = (w: number, h: number) => Math.max(0.3, Math.min(w, h * 0.95));

/** Sizes of the pouch in the piece's own frame. */
export function pouchOf(def: PieceDef) {
  const { w, h } = def.shape.kind === 'box' ? def.shape : { w: 1.4, h: 1.6 };
  const u = unitOf(w, h);
  const floor = h / 2 - 0.42 * u;
  return { u, tip: h / 2, floor, arm: 0.11 * u, inside: 0.39 * u, y: floor + 0.32 * u };
}

/** Its solid parts, convex, in the piece's own frame. Physics and paint both use these. The last three are the strap. */
export function slingParts(def: PieceDef): { fork: Vec[][]; strap: Vec[][] } {
  const { u, tip, floor, arm } = pouchOf(def);
  const foot = -(def.shape.kind === 'box' ? def.shape.h : 1.6) / 2;
  const knee = Math.max(foot + 0.12 * u, floor - 0.34 * u);
  const both = (pts: Vec[]): Vec[][] => [pts, pts.map(([x, y]): Vec => [-x, y]).reverse()];
  const half = u / 2;
  const thick = 0.07 * u;
  return {
    fork: [
      [[-0.2 * u, foot], [0.2 * u, foot], [0.1 * u, foot + 0.1 * u], [-0.1 * u, foot + 0.1 * u]],
      [[-0.09 * u, foot], [0.09 * u, foot], [0.09 * u, knee + 0.04 * u], [-0.09 * u, knee + 0.04 * u]],
      ...both([[0, knee - 0.06 * u], [half, floor + 0.02 * u], [half - arm, floor + 0.14 * u], [0, knee + 0.13 * u]]),
      ...both([[half, floor + 0.02 * u], [half, tip], [half - arm, tip], [half - arm, floor + 0.12 * u]]),
    ],
    strap: [
      [[-0.2 * u, floor - thick], [0.2 * u, floor - thick], [0.2 * u, floor], [-0.2 * u, floor]],
      ...both([[0.2 * u, floor - thick], [half - arm, floor + 0.21 * u - thick], [half - arm, floor + 0.21 * u], [0.2 * u, floor]]),
    ],
  };
}

/** What sets slingshots apart from the rest in contacts, for those that stay clear of them (mills.ts). */
export const SLING_BITS = 0x0002;

export function shapeSling(body: Body, def: PieceDef, look: { density: number; friction: number; restitution: number }): void {
  const mat = { ...look, filterCategoryBits: SLING_BITS };
  const { fork, strap } = slingParts(def);
  for (const pts of fork) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
  for (const pts of strap) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat, friction: 0.9 });
}

/** The middle of the pouch on the board. */
export function pouchAt(def: PieceDef): Vec {
  const a = (def.angle ?? 0) * DEG;
  const { y } = pouchOf(def);
  return [def.x - y * Math.sin(a), def.y + y * Math.cos(a)];
}

/** What a pull on this one comes to. */
export function aimOf(def: PieceDef, to: Vec): Aim {
  const at = pouchAt(def);
  const d = dist(at, to);
  const power = d < LEAST ? 0 : Math.min(1, d / FULL);
  const tilt = (def.angle ?? 0) * DEG;
  // Measured from the slingshot's own "up", clockwise.
  const from = Math.atan2(at[0] - to[0], at[1] - to[1]) + tilt;
  const turned = Math.atan2(Math.sin(from), Math.cos(from));
  const a = Math.max(-WIDEST * DEG, Math.min(WIDEST * DEG, turned)) - tilt;
  const way: Vec = [Math.sin(a), Math.cos(a)];
  const v = def.sling! * power;
  const reach = Math.min(d, FULL) * FOLLOWS;
  return { power, speed: [way[0] * v, way[1] * v], back: [-way[0] * reach, -way[1] * reach] };
}

/** Less than half a metre across, one way or the other. */
export function isSlight(body: Body): boolean {
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const e = f.getAABB(0).getExtents();
    if (Math.min(e.x, e.y) >= 0.25) return false;
  }
  return true;
}

export class Slings {
  readonly slings: Sling[] = [];
  /** How often one of them has been let go. */
  count = 0;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  private readonly bodies: Set<Body>;
  private shots: Shot[] = [];

  constructor(
    private readonly world: World,
    pieces: Array<{ def: PieceDef; body: Body }>,
    /** Everything that goes where a body goes, or null if some of that is held where it is. For honey. */
    private readonly clump: (body: Body) => Body[] | null,
  ) {
    for (const { def, body } of pieces) {
      if (def.sling && def.shape.kind === 'box') this.slings.push({ def, body, at: pouchAt(def), pouch: pouchOf(def), shotAt: -Infinity, back: [0, 0] });
    }
    this.bodies = new Set(this.slings.map((s) => s.body));
    // Leather and rubber: nothing bounces off that.
    world.on('begin-contact', (c) => {
      if (this.bodies.has(c.getFixtureA().getBody()) || this.bodies.has(c.getFixtureB().getBody())) c.setRestitution(0);
    });
    world.on('pre-solve', (c) => {
      if (this.isLeaving(c)) c.setEnabled(false);
    });
  }

  private isLeaving(c: Contact): boolean {
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    return this.shots.some((s) => s.leaving && ((s.sling.body === a && s.body === b) || (s.sling.body === b && s.body === a)));
  }

  // ---------------------------------------------------------- what is in it

  /** Whether this body lies in that pouch. Its middle has to be between the prongs, or not far above them. */
  private isIn({ pouch, body }: Sling, other: Body): boolean {
    if (!other.isDynamic() || !other.isActive()) return false;
    const { u, tip, floor, inside } = pouch;
    const { x, y } = body.getLocalPoint(other.getWorldCenter());
    if (Math.abs(x) > inside || y < floor || y > tip + 0.47 * u) return false;
    // Pinned to the board, or on a pivot.
    for (let j = other.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!)) return false;
    return true;
  }

  /** Everything that would fly off if that one was let go now. */
  load(sling: number): Body[] {
    const s = this.slings[sling];
    const all = new Set<Body>();
    if (!s) return [];
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      if (!all.has(b) && this.isIn(s, b)) for (const x of this.clump(b) ?? []) all.add(x);
    }
    return [...all];
  }

  /** Whether any of them could be used now. */
  get loaded(): boolean {
    return this.slings.some((_, i) => this.load(i).length > 0);
  }

  /** Whether what is in it has come to rest there, near enough. */
  isCalm(sling: number): boolean {
    const load = this.load(sling);
    return load.length > 0 && load.every((b) => b.getLinearVelocity().length() < 0.3);
  }

  /** The loaded slingshot that a press at p takes hold of, by its number, or -1. */
  gripAt(p: Vec, reach = GRIP): number {
    let best = -1;
    let near = Math.max(reach, GRIP);
    this.slings.forEach((s, i) => {
      const d = dist(s.at, p);
      if (d <= near && this.load(i).length) [best, near] = [i, d];
    });
    return best;
  }

  // --------------------------------------------------------------- shooting

  aim({ sling, to }: Pull): Aim | null {
    const s = this.slings[sling];
    return s ? aimOf(s.def, to) : null;
  }

  /** Let go. False if there is nothing in the pouch, or it was hardly pulled. */
  shoot(pull: Pull): boolean {
    const aim = this.aim(pull);
    const load = this.load(pull.sling);
    if (!aim?.power || !load.length) return false;
    const s = this.slings[pull.sling];
    const [vx, vy] = aim.speed;
    const v = Math.hypot(vx, vy);
    this.shots = this.shots.filter((x) => !load.includes(x.body));
    for (const body of load) {
      body.setLinearVelocity(new Vec2(vx, vy));
      body.setAngularVelocity(0);
      body.setAwake(true);
      // A small thing at this speed could skip a thin line, so that has to be looked out for. Anything bigger can't, and is
      // better off without: planck now and then swallows the bounce of a bullet off something that can move.
      body.setBullet(isSlight(body));
      this.shots.push({ sling: s, body, way: [vx / v, vy / v], at: this.time, leaving: true });
    }
    s.shotAt = this.time;
    s.back = aim.back;
    this.count++;
    return true;
  }

  /** The first part of the way that what is in the pouch would go, as far as nothing is in the way. */
  dots(pull: Pull): Vec[] {
    const aim = this.aim(pull);
    const load = this.load(pull.sling);
    if (!aim?.power || !load.length) return [];
    const [lead] = [...load].sort((a, b) => b.getMass() - a.getMass());
    const from = lead.getWorldCenter();
    const g = this.world.getGravity();
    let [x, y] = [from.x, from.y];
    let vx = aim.speed[0];
    let vy = aim.speed[1];
    const out: Vec[] = [];
    for (let i = 0; i < DOTS; i++) {
      const was = new Vec2(x, y);
      for (let k = 0; k < DOT_STEPS; k++) {
        const scale = scaleAt(lead, [x, y]);
        vx += g.x * scale * STEP;
        vy += g.y * scale * STEP;
        const planet = pullAt(this.world, x, y);
        if (planet) [vx, vy] = [vx + planet.x * ownScale(lead) * STEP, vy + planet.y * ownScale(lead) * STEP];
        x += vx * STEP;
        y += vy * STEP;
      }
      let hit = false;
      this.world.rayCast(was, new Vec2(x, y), (f) => {
        if (f.isSensor() || load.includes(f.getBody()) || this.bodies.has(f.getBody())) return -1;
        hit = true;
        return 0;
      });
      if (hit) break;
      out.push([x, y]);
    }
    return out;
  }

  // ------------------------------------------------------------------ steps

  /** After a physics step. */
  after(dt: number): void {
    this.time += dt;
    for (const s of this.shots) if (s.leaving && this.isOut(s)) s.leaving = false;
    this.shots = this.shots.filter((s) => s.leaving || this.time - s.at < SNAP);
    // Whatever comes to lie in the pouch stays in it.
    for (const s of this.slings) {
      for (let e = s.body.getContactList(); e; e = e.next ?? null) {
        const b = e.other!;
        if (!e.contact.isTouching() || !b.isAwake() || !this.isIn(s, b) || this.shots.some((x) => x.body === b)) continue;
        const v = b.getLinearVelocity();
        // Setting a speed keeps a body awake, so what has all but stopped is left alone.
        if (v.length() > GENTLE || (v.length() < STILL && Math.abs(b.getAngularVelocity()) < STILL)) continue;
        b.setLinearVelocity(new Vec2(v.x * (1 - SOFT), v.y * (1 - SOFT)));
        b.setAngularVelocity(b.getAngularVelocity() * (1 - SOFT));
      }
    }
  }

  /** Clear of the slingshot, or on the way back into it. */
  private isOut({ sling, body, way }: Shot): boolean {
    if (!body.isActive()) return true;
    const v = body.getLinearVelocity();
    if (v.x * way[0] + v.y * way[1] <= 0.05) return true;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      const a = f.getAABB(0);
      for (let g = sling.body.getFixtureList(); g; g = g.getNext()) {
        const b = g.getAABB(0);
        if (a.lowerBound.x < b.upperBound.x && b.lowerBound.x < a.upperBound.x && a.lowerBound.y < b.upperBound.y && b.lowerBound.y < a.upperBound.y) return false;
      }
    }
    return true;
  }

  // ------------------------------------------------------------ for painters

  /** True while the bands are still quivering. */
  get twanging(): boolean {
    return this.slings.some((s) => this.time - s.shotAt < TWANG);
  }

  /**
   * How far from where it lies a body is seen, or null: pulled back along with the pouch, or just let go and catching up.
   * `late` is how far (s) what is on screen is behind the last step.
   */
  seenOff(body: Body, pull: Pull | null, late: number): Vec | null {
    if (pull && this.slings[pull.sling] && this.isPulled(pull.sling, body)) return this.aim(pull)?.back ?? null;
    const s = this.shots.find((x) => x.body === body);
    if (!s) return null;
    const left = 1 - Math.max(0, this.time - late - s.at) / SNAP;
    return left > 0 ? [s.sling.back[0] * left, s.sling.back[1] * left] : null;
  }

  private isPulled(sling: number, body: Body): boolean {
    return (this.clump(body) ?? []).some((b) => this.isIn(this.slings[sling], b));
  }

  /** Where the pouch is, measured from its place: pulled back, snapping forward or quivering. */
  pouch(sling: number, pull: Pull | null, calm: boolean): Vec {
    if (pull?.sling === sling) return this.aim(pull)?.back ?? [0, 0];
    const { shotAt, back } = this.slings[sling];
    const t = this.time - shotAt;
    if (t >= TWANG || (calm && t >= SNAP)) return [0, 0];
    const k = t < SNAP ? 1 - t / SNAP : -0.3 * Math.sin(((t - SNAP) / (TWANG - SNAP)) * Math.PI * 5) * (1 - t / TWANG);
    return [back[0] * k, back[1] * k];
  }

  /** For free play: go on from another board on which the same slingshots stand. */
  adopt(from: Slings, twin: (body: Body) => Body | undefined): void {
    this.time = from.time;
    this.count = from.count;
    for (const s of this.slings) {
      const was = from.slings.find((o) => twin(o.body) === s.body);
      if (was) Object.assign(s, { shotAt: was.shotAt, back: was.back });
    }
    for (const shot of from.shots) {
      const body = twin(shot.body);
      const sling = this.slings.find((s) => s.body === twin(shot.sling.body));
      if (body && sling) this.shots.push({ ...shot, body, sling });
    }
  }
}

/** In words, for players who can't see them. */
export function describeSlings({ slings }: Slings): string {
  const at = (v: number) => String(Math.round(v * 10) / 10);
  const places = slings.map((s) => `${at(s.at[0])} metres across and ${at(s.at[1])} up`).join(', and at ');
  const one = slings.length === 1;
  return `${one ? 'A slingshot' : 'Slingshots'} with ${one ? 'its pouch' : 'their pouches'} at ${places}. Press on ${one ? 'the pouch' : 'a pouch'} with something in it, pull back and let go.`;
}
