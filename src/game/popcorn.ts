import { CircleShape, Vec2 } from 'planck';
import type { Body, Contact, Fixture } from 'planck';
import type { Game, PieceInstance } from './engine';
import { GLOW } from './hatching';
import { paceIn } from './moon';
import { isLoose } from './mushrooms';
import { fallAt } from './planets';
import { giveAt } from './softContact';
import { turnOf } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * Popcorn. The engine calls `after` following every physics step; levels without a kernel never create a Popcorn.
 *
 * The rules, so that a player can plan around them:
 *  - A kernel gets hot where an egg would get warm (hatching.ts): within GLOW metres of anything alight, whatever is in between, and not
 *    under water. The heat adds up, and it never cools down. After `pops` seconds of it, all told, it pops.
 *  - Of several that are due only one pops at a time, TURN apart, those that have waited longest first.
 *  - It swells to twice its width in a moment and is popcorn from then on. It weighs no more than it did, so it is very light for its size:
 *    it floats high. It grips well, and is so soft that an egg can land on it from any height.
 *  - It jumps, always as hard: straight up over a fire, and leaning away from one that is to the side. Up is against its weight.
 *  - Whatever it touches as it swells is pushed away from its middle. All get the same push, so a hen hops and a bale hardly stirs. What
 *    is lighter than a hen gets no faster than SHOVE_MOST, and an egg no faster than half of what would break it on a wall.
 *  - Where there is no room, it gets as big as it can, and goes on once there is some. If there is something breakable around it by then, a
 *    crate, a pane or a thin plank, that goes to pieces, and if there are several the weakest one. Popcorn passes the pressure on, so it takes a
 *    full room to burst a wall, and then whichever wall gives way first.
 *  - Tied to a rope or stuck in honey it is held together, and pops as soon as it is loose.
 *  - Popcorn burns, but a kernel doesn't. The pig (pig.ts) takes popcorn for corn. Lightning pops a kernel at once.
 */

/** Popcorn is this many times as wide as its kernel. */
export const PUFF = 2;
/** It takes this many steps to swell where there is room, and gets wider by no more than so much a step (m) where it has to make some. */
const STEPS = 6;
const NUDGE = 0.02;
/** As deep as this in what is around it (m) it waits for that to give way, and if nothing does it draws in again. Any deeper, and the engine never lets it sleep. */
const EASED = 0.011;
/** While it swells it keeps on pushing, as hard as this (N). It takes about ten hens to hold one down. */
const FORCE = 60;
/** After so many steps without getting anywhere it has come to an end for now. It goes on once it has moved this far (m), and further every time, or a heap would never come to rest. */
const STUCK = 24;
const MOVED = 0.04;
/** As slow as this (m/s), and as deep as this in something (m), it is being crushed. */
const CALM = 0.05;
const CRUSHED = 0.014;
/** Steps between one pop and the next, so that a panful rattles and doesn't blow up. */
const TURN = 6;
/** How fast it jumps (m/s), and how much it is up rather than away from the fire. */
export const JUMP = 4;
const UPRIGHT = 1.5;
/** The push it gives (kg m/s): a hen gets some 2.6 m/s of it, for a hop of a third of a metre. And the fastest that anything gets by it (m/s). */
const SHOVE = 1.7;
const SHOVE_MOST = 4;
/** Popcorn doesn't slip or bounce much, and burns for this long (s). */
const GRIP = 0.9;
const BOUNCE = 0.1;
export const BURNS = 2.5;
/** There is a sizzle to be heard this often (s), as long as something is getting hot. */
const SIZZLE = 0.45;
/** How long the burst can be seen (s). */
export const BURST = 0.5;
export interface Kernel {
  /** As the level has it. */
  def: PieceDef;
  piece: PieceInstance;
  body: Body;
  /** How long it has been hot (s), and how long it takes. */
  heated: number;
  needs: number;
  /** It is getting hotter right now. */
  hot: boolean;
  popped: boolean;
  /** Where it popped, how big it was, and `Popcorn.time` then. Null if it was popcorn from the start. */
  burst: { at: Vec; r: number; time: number } | null;
  /** How many times as wide it still wants to get. */
  togo: number;
  /** What it has pushed since it popped. */
  pushed: Set<Body>;
  /** For how many steps it has got no bigger, for want of room, and where it was when it gave up on that, and how often it has. */
  cramped: number;
  gaveUp: Vec | null;
  tries: number;
  /** For how many steps it has lain still, but not at ease. */
  crushed: number;
}

/** A ball of corn, popped or not. */
export const isCorn = (def: PieceDef): boolean => def.shape.kind === 'ball' && def.skin === 'kernel' && !def.metal && !def.fire;
/** And one that is popcorn already. */
export const isPopcorn = (def: PieceDef): boolean => isCorn(def) && !def.pops;

/** Neither is as round as it seems: how soon it stops rolling, as angular damping. */
export const rollOf = (def: PieceDef): number => (def.pops ? 1 : 3);

export class Popcorn {
  readonly kernels: Kernel[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { sizzles: 0, corns: 0 };
  /** Whether to show how far it is hot around a fire. As in hatching.ts. */
  ring = true;

  private readonly byBody = new Map<Body, Kernel>();
  /** Steps until the next may pop. */
  private wait = 0;
  private sizzling = 0;

  constructor(private readonly game: Game) {
    for (const piece of game.pieces) {
      const { def, body } = piece;
      if (!isCorn(def)) continue;
      const k: Kernel = { def, piece, body, heated: 0, needs: def.pops ?? 0, hot: false, popped: !def.pops, burst: null, togo: 1, pushed: new Set(), cramped: 0, gaveUp: null, tries: 0, crushed: 0 };
      this.kernels.push(k);
      this.byBody.set(body, k);
      if (k.popped) this.soften(k);
    }
  }

  // --------------------------------------------------------------- asking

  kernelOf(body: Body): Kernel | undefined {
    return this.byBody.get(body);
  }

  isPopped(body: Body): boolean {
    return this.byBody.get(body)?.popped ?? false;
  }

  /** Which way a kernel would jump, if it popped where it is now. Null out of the warmth. */
  aim({ body, popped }: Kernel): Vec | null {
    return !popped && body.isActive() && this.isHot(body) ? this.wayOut(body) : null;
  }

  /** True while one is getting hot or swelling, so the board has not settled yet. */
  get busy(): boolean {
    return this.kernels.some((k) => k.hot || this.isDue(k) || (k.togo > 1 && !k.gaveUp && k.body.isActive()));
  }

  /** True while there are crumbs in the air. */
  get bursting(): boolean {
    return this.kernels.some((k) => k.burst && this.time - k.burst.time < BURST);
  }

  /** Hot enough, and nothing holds it together. */
  private isDue(k: Kernel): boolean {
    return !k.popped && k.heated >= k.needs - 1e-9 && k.body.isActive() && k.body.isDynamic() && !this.isHeld(k.body);
  }

  /** Hot enough, but there is honey or rope around it. */
  isBound(k: Kernel): boolean {
    return !k.popped && k.heated >= k.needs - 1e-9 && k.body.isActive() && this.isHeld(k.body);
  }

  private isHeld(body: Body): boolean {
    return !isLoose(body) || Boolean(this.game.crows?.carries(body));
  }

  // ----------------------------------------------------------- simulation

  after(dt: number, running: boolean): void {
    this.time += dt;
    if (this.wait > 0) this.wait--;
    let sizzles = false;
    let next: Kernel | null = null;
    for (const k of this.kernels) {
      if (k.popped) continue;
      k.hot = running && k.heated < k.needs - 1e-9 && k.body.isActive() && this.isHot(k.body);
      if (k.hot) {
        k.heated += dt;
        sizzles = true;
      }
      if (this.isDue(k) && (!next || k.heated - k.needs > next.heated - next.needs)) next = k;
    }
    // Whoever is kept waiting is next in line.
    if (running) for (const k of this.kernels) if (k !== next && this.isDue(k)) k.heated += dt;
    if (running && next && !this.wait) this.pop(next);
    if (!sizzles) this.sizzling = 0;
    else if ((this.sizzling += dt) >= SIZZLE) {
      this.sizzling = 0;
      this.count.sizzles++;
    }
    for (const k of this.kernels) {
      if (k.togo > 1 && k.body.isActive()) this.swell(k, dt);
      if (k.popped) {
        this.settle(k);
        this.grip(k);
      }
    }
  }

  private isHot(body: Body): boolean {
    const { fires, rockets, pond } = this.game;
    return !pond?.isWet(body) && Boolean(fires?.warms(body, GLOW) || rockets?.warms(body, GLOW));
  }

  /** Lightning has struck this (storm.ts). A kernel has had all the heat it needs then. */
  strike(body: Body): void {
    const k = this.byBody.get(body);
    if (k && !k.popped) k.heated = Math.max(k.heated, k.needs);
  }

  private pop(k: Kernel): void {
    const { body, piece } = k;
    const { x, y } = body.getPosition();
    const r = radiusOf(body);
    const [ux, uy] = this.wayOut(body);
    k.popped = true;
    k.hot = false;
    k.togo = PUFF;
    k.burst = { at: [x, y], r, time: this.time };
    this.wait = TURN;
    this.count.corns++;
    const def: PieceDef = { ...piece.def, density: (piece.def.density ?? 1) / PUFF ** 2, friction: GRIP, bounce: BOUNCE };
    delete def.pops;
    piece.def = def;
    this.soften(k);
    const v = body.getLinearVelocity();
    // As fast that way as it jumps, and across that way as it was.
    const along = Math.max(0, JUMP - (v.x * ux + v.y * uy));
    body.setLinearVelocity(new Vec2(v.x + ux * along, v.y + uy * along));
    body.setAngularVelocity(0);
    body.setAwake(true);
  }

  /** From here on it is popcorn, for everything on the board. */
  private soften({ body, piece }: Kernel): void {
    // A piece that is as it should be stays the very same object, by which free play knows it again.
    const def = piece.def.burns ? piece.def : (piece.def = { ...piece.def, burns: BURNS });
    const f = body.getFixtureList()!;
    f.setDensity(def.density ?? 1);
    f.setRestitution(def.bounce ?? BOUNCE);
    body.setAngularDamping(rollOf(def) * paceIn(this.game.world));
    body.resetMassData();
    this.game.fires?.fuel(piece, BURNS);
    this.game.pigs?.smell(piece);
  }

  /** While it swells it slips past everything, or a panful would jam. */
  private grip({ body, piece, togo, gaveUp }: Kernel): void {
    const f = body.getFixtureList()!;
    const now = togo > 1 && !gaveUp ? 0 : (piece.def.friction ?? GRIP);
    if (f.getFriction() === now) return;
    f.setFriction(now);
    for (let e = body.getContactList(); e; e = e.next ?? null) e.contact.resetFriction();
  }

  /** Which way it jumps. */
  private wayOut(body: Body): Vec {
    const { x, y } = body.getPosition();
    const g = fallAt(this.game.world, x, y);
    const down = Math.hypot(g.x, g.y) || 1;
    const turn = turnOf(body) < 0 ? -1 : 1;
    const up: Vec = [(-g.x / down) * turn, (-g.y / down) * turn];
    const heat = [this.game.fires?.heatNear([x, y]), this.game.rockets?.heatNear([x, y])].flatMap((p): Vec[] => (p ? [[x - p[0], y - p[1]]] : []));
    const [dx, dy] = heat.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? up;
    const far = Math.hypot(dx, dy) || 1;
    const way: Vec = [up[0] * UPRIGHT + dx / far, up[1] * UPRIGHT + dy / far];
    const long = Math.hypot(...way);
    return [way[0] / long, way[1] / long];
  }

  private swell(k: Kernel, dt: number): void {
    const { body, pushed } = k;
    if (!body.isAwake() || !isLoose(body)) return;
    const { x, y } = body.getPosition();
    if (k.gaveUp) {
      if (Math.hypot(x - k.gaveUp[0], y - k.gaveUp[1]) < MOVED * (1 + k.tries) ** 2) return;
      k.gaveUp = null;
      k.cramped = 0;
      k.tries++;
    }
    const all = [...touches(body)];
    // What doesn't move has a load on it, and gets pushed harder.
    const effort = Math.min(SHOVE_MOST, (NUDGE / dt) * (1 + k.cramped / 5));
    for (const { other, out } of all) {
      if (!other.isDynamic()) continue;
      const most = Math.min(SHOVE_MOST, (this.game.eggs?.eggs.find((e) => e.body === other)?.limit ?? Infinity) / 2);
      // The pop itself, and then it goes on making room.
      if (!pushed.has(other)) push(other, out, Math.min(most, SHOVE / other.getMass()), Infinity);
      else push(other, out, Math.min(most, effort), (FORCE * dt) / other.getMass());
      pushed.add(other);
    }
    const r = radiusOf(body);
    const deep = Math.max(0, ...all.map((t) => t.deep));
    const room = all.length ? Math.min(NUDGE, EASED - deep) : k.cramped ? NUDGE : Infinity;
    if (room > 0.002 && k.cramped < STUCK) {
      this.resize(k, Math.min(r * PUFF ** (1 / STEPS), r * k.togo, r + room));
      k.cramped = room < NUDGE / 2 ? k.cramped + 1 : 0;
      return;
    }
    if (++k.cramped < STUCK) return;
    if (k.cramped === STUCK && this.burst(body)) k.cramped = 0;
    else if (deep > EASED && k.cramped < 2 * STUCK && k.togo < PUFF) this.resize(k, Math.max((r * k.togo) / PUFF, r - (deep - EASED) / 2));
    else k.gaveUp = [x, y];
  }

  /** Popcorn that is being crushed, by what comes after it for one, gives way until that lets it lie still. The biggest piece around does. */
  private settle(k: Kernel): void {
    const { body } = k;
    if ((k.togo > 1 && !k.gaveUp) || !body.isActive() || !body.isAwake() || body.getLinearVelocity().length() > CALM) {
      k.crushed = 0;
      return;
    }
    if (++k.crushed < STUCK) return;
    const all = [...touches(body)];
    const deep = Math.max(0, ...all.map((t) => t.deep));
    const [big] = [k, ...all.flatMap((t) => this.byBody.get(t.other) ?? [])].filter((c) => c.popped && c.togo < PUFF - 1e-6).sort((a, b) => a.togo - b.togo);
    if (deep < CRUSHED || !big) {
      k.crushed = 0;
      return;
    }
    const r = radiusOf(big.body);
    const { x, y } = big.body.getPosition();
    this.resize(big, Math.max((r * big.togo) / PUFF, r - (deep - EASED) / 2));
    if (big.togo > 1) big.gaveUp ??= [x, y];
  }

  private resize(k: Kernel, r: number): void {
    const { game } = this;
    const { body, piece } = k;
    const was = radiusOf(body);
    k.togo = Math.max(1, (k.togo * was) / r);
    if (k.togo < 1 + 1e-9) k.togo = 1;
    // A new shape rather than a changed one: in free play a copy of the board can have the old one as well.
    (body.getFixtureList() as unknown as { m_shape: CircleShape }).m_shape = new CircleShape(r);
    const [v, spin] = [body.getLinearVelocity().clone(), body.getAngularVelocity()];
    body.resetMassData();
    body.setTransform(body.getPosition(), body.getAngle());
    body.setLinearVelocity(v);
    body.setAngularVelocity((spin * was) / r);
    const def = (piece.def = { ...piece.def, shape: { kind: 'ball' as const, r } });
    game.burrows?.resized(body);
    game.mud?.resized(body);
    game.pond?.resize(body, r);
    game.fires?.resized(body, def);
  }

  /** Out of room: the weakest of all that is breakable around it, and around whatever it presses against, goes to pieces. */
  private burst(body: Body): boolean {
    const { crates } = this.game;
    if (!crates) return false;
    const seen = new Set([body]);
    let weakest: { body: Body; at: Vec; limit: number } | null = null;
    for (const b of seen) {
      for (let e = b.getContactList(); e; e = e.next ?? null) {
        const { contact, other } = e;
        if (!other || seen.has(other) || !isSolid(contact)) continue;
        const crate = crates.crates.find((c) => c.body === other && c.brokenAt === null);
        const at = crate && contact.getWorldManifold(null)?.points[0];
        if (crate && at && (!weakest || crate.limit < weakest.limit)) weakest = { body: other, at: [at.x, at.y], limit: crate.limit };
        if (other.isDynamic() && !crate) seen.add(other);
      }
    }
    if (weakest) crates.strike(weakest.body, weakest.at);
    return weakest !== null;
  }

  /** Free play goes on with another board, where `heir` stands in for a body of this one. What has popped there is popcorn here from the start. */
  adopt(old: Popcorn, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.time = old.time;
    this.wait = old.wait;
    Object.assign(this.count, old.count);
    for (const was of old.kernels) {
      const k = this.byBody.get(heir(was.body)!);
      if (!k) continue;
      if (!k.popped) k.heated = Math.min(was.heated, k.needs);
      Object.assign(k, { burst: was.burst, togo: was.togo, cramped: was.cramped, gaveUp: was.gaveUp, tries: was.tries, crushed: was.crushed });
      for (const b of was.pushed) if (heir(b)) k.pushed.add(heir(b)!);
    }
  }
}

const radiusOf = (body: Body): number => body.getFixtureList()!.getShape().getRadius();

/** Everything solid that it touches, how deep it is in that (m), and the way from its middle to there. */
function* touches(body: Body): Generator<{ other: Body; deep: number; out: Vec }> {
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    const { contact, other } = e;
    const m = other && isSolid(contact) && contact.getWorldManifold(null);
    if (!m) continue;
    const way = contact.getFixtureA().getBody() === body ? 1 : -1;
    yield { other, deep: -Math.min(...m.separations.slice(0, contact.getManifold().pointCount)) - giveAt(contact), out: [m.normal.x * way, m.normal.y * way] };
  }
}

/** Make it go at least this fast that way, by no more of a change than `most`. */
function push(body: Body, [x, y]: Vec, speed: number, most: number): void {
  const v = body.getLinearVelocity();
  const more = Math.min(most, speed - (v.x * x + v.y * y));
  if (more <= 0) return;
  body.setLinearVelocity(new Vec2(v.x + x * more, v.y + y * more));
  body.setAwake(true);
}

const isSolid = (c: Contact): boolean => c.isTouching() && c.isEnabled() && !(c.getFixtureA() as Fixture).isSensor() && !(c.getFixtureB() as Fixture).isSensor();

/** What a screen reader is told about them. */
export function describePopcorn({ kernels }: Popcorn): string {
  const raw = kernels.filter((k) => !k.popped);
  const n = kernels.length - raw.length;
  const secs = [...new Set(raw.map((k) => k.needs))].sort((a, b) => a - b).map((v) => Number(v.toFixed(1)));
  const time = secs.length > 1 ? `${secs[0]} to ${secs[secs.length - 1]} seconds` : `${secs[0]} ${secs[0] === 1 ? 'second' : 'seconds'}`;
  return [
    raw.length > 0 && `${raw.length === 1 ? 'There is a kernel of popcorn. It pops' : `There are ${raw.length} kernels of popcorn. They pop`} after ${time} within ${GLOW} metre of a fire, jumping up and pushing away what is around.`,
    n > 0 && `${n === 1 ? 'There is a piece of popcorn' : `There are ${n} pieces of popcorn`} on the board, light and soft.`,
  ]
    .filter(Boolean)
    .join(' ');
}
