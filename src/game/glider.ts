import { Vec2 } from 'planck';
import type { Body, Contact, Fixture, World } from 'planck';
import type { Bubbles } from './bubbles';
import type { DrawnShape, Game } from './engine';
import type { Fires } from './fire';
import { DEG, dist, pathLength, simplify } from './geometry';
import type { Honey } from './honey';
import { isMudGrip } from './mud';
import type { Oneways } from './oneway';
import { fallAt, pullOn } from './planets';
import type { Pond } from './pond';
import { HALF } from './stroke';
import type { Vec } from './types';
import type { Yard } from './yard';

/**
 * Glider ink. The engine makes a Gliders only on levels that offer it, and calls `before` ahead of every physics step.
 *
 * The rules, so that a player can plan around them:
 *  - It flies the way it was drawn: its nose is where the pen came up. That is all there is to steering it.
 *  - In the air it goes GLIDE metres across for every metre that it sinks, and sinks slowly. How long it is makes no difference to that.
 *  - It carries what lies on it or hangs from it, and that brings it down sooner: the metres across are shared out over all the weight. With as
 *    much on it as it weighs itself it gets half as far, and with more than twice that it drops. So a longer one carries more.
 *  - Whoever lands on it sits down for the ride, and doesn't roll about on it until a second after it has landed.
 *  - It keeps the lean it set out with, unless it is loaded too far to one side.
 *  - Bumping its nose into something that is nailed down turns it round. What is loose it pushes, as well as it can.
 *  - Once it lies on something it is plain ink, until that is gone from under it, or drops away faster than it sinks itself.
 *  - Wind can carry it up, and it goes on flying forward. But what is kept from sinking for TIRES seconds in all has had enough, and is plain
 *    ink until it has landed. So every flight comes to an end.
 *  - What isn't more or less a line drops like plain ink from the start: a dot, whatever is curled up so that its ends are less than half its
 *    length apart, and whatever is steeper than STEEP. So does paper that is wet or has been on fire, and what is pinned or tied to something
 *    that can't move, until it is cut loose.
 *
 * The physics is a pull, and a drag that grows with how fast it sinks, so everything else on the board (wind, water, a load, a rope) counts by
 * simply pushing against that. Down is wherever things fall to from where it is.
 */

/** Metres across for a metre down, with nothing on it. */
export const GLIDE = 2;
/** How fast it sinks then (m/s), on the farm. */
const SINK = 1.25;
/** The most that the air bears of it, as a share of its weight. */
const BEARS = 3;
/** How hard it pulls forward at most, and how hard it brakes when it is faster than it wants to be, as shares of its weight. */
const PULL = 0.5;
const COAST = 0.15;
/** How quickly it swings back to its lean, and how much is let through of what turns it: this share of its weight at its full length. */
const STIFF = 60;
const DAMP = 15;
const STEADY = 0.35;

/** For so many steps after landing whoever is on it stays sitting, and this is how firmly. */
const SITS = 60;
const SITTING = 25;

/** Its ends have to be this far apart (m), and that as a share of its length. */
const LEAST = 0.6;
const STRAIGHT = 0.5;
/** Steeper than this, seen from end to end, it drops. */
export const STEEP = 60;
const STEEP_SIN = Math.sin(STEEP * DEG);

/** What pushes it up more than this (the up part of a direction) carries it, and what pushes it back more than that is a wall. */
const CARRIES = 0.35;
const WALL = 0.7;
/** After it has landed it has to be clear of everything for so many steps to fly again. Or it would skip along like a stone on a pond. */
const CLEAR = 6;
/** Not until so many steps after one turn comes the next. */
const TURN_GAP = 20;
/** See above. On the moon it is twice as long, as everything is. */
const TIRES = 8;

/** How one line, or what scissors have left of one, is flying. */
interface Flight {
  flying: boolean;
  /** The angle it keeps, and which way was down for it when it last looked, both in radians. */
  lean: number;
  down: number;
  /** Its nose is at the other end, as it has been turned round. */
  back: boolean;
  sinceTurn: number;
  /** Steps since anything held it up. */
  clear: number;
  /** Steps since it last flew. */
  landed: number;
  /** Seconds in the air without sinking, since it was last held up. */
  afloat: number;
}

/** What Gliders needs of the game. */
interface Board {
  readonly world: World;
  readonly drawn: DrawnShape[];
  readonly pond: Pond | null;
  readonly fires: Fires | null;
  readonly honey: Honey | null;
  readonly bubbles: Bubbles | null;
}

/** Whether a line in this ink flies at all, going by its two ends. `down` is a direction. */
function flies(a: Vec, b: Vec, length: number, down: { x: number; y: number }): boolean {
  const far = dist(a, b);
  if (far < LEAST || far < STRAIGHT * length) return false;
  return Math.abs((b[0] - a[0]) * down.x + (b[1] - a[1]) * down.y) <= STEEP_SIN * far;
}

export class Gliders {
  /** For the sounds: how many have taken off, and how many were turned round. */
  readonly count = { takeOffs: 0, abouts: 0 };
  private readonly flights = new WeakMap<Body, Flight>();
  private readonly lengths = new WeakMap<Vec[], number>();

  constructor(private readonly board: Board) {}

  /** Is it in the air, and flying? */
  isFlying(body: Body): boolean {
    return this.flights.get(body)?.flying ?? false;
  }

  /** Which end of its line is the nose: the first point or the last. */
  noseOf({ body, points }: Pick<DrawnShape, 'body' | 'points'>): number {
    return this.flights.get(body)?.back ? 0 : points.length - 1;
  }

  /** Ahead of a physics step, after whatever settles which way things fall. */
  before(dt: number): void {
    for (const d of this.board.drawn) {
      if (d.ink !== 'glider' || d.gone || d.points.length < 2 || !d.body.isActive() || !d.body.isDynamic()) continue;
      const f = this.flightOf(d.body);
      if (!d.body.isAwake()) {
        f.flying = false;
        continue;
      }
      this.fly(d, f, dt);
    }
  }

  private flightOf(body: Body): Flight {
    let f = this.flights.get(body);
    if (!f) this.flights.set(body, (f = { flying: false, lean: 0, down: -Math.PI / 2, back: false, sinceTurn: TURN_GAP, clear: CLEAR, landed: Infinity, afloat: 0 }));
    return f;
  }

  private fly(d: DrawnShape, f: Flight, dt: number): void {
    const { body, points } = d;
    const { world } = this.board;
    const at = body.getWorldCenter();
    // As it would be without upside-down zones. Those only turn it round, or take it away at their edge.
    const fall = fallAt(world, at.x, at.y);
    const full = Math.hypot(fall.x, fall.y);
    if (!full) return;
    const pull = pullOn(body);
    const g = world.getGravity();
    const share = body.getGravityScale();
    let [dx, dy] = [g.x * share + (pull?.x ?? 0), g.y * share + (pull?.y ?? 0)];
    const felt = Math.hypot(dx, dy);
    if (felt > 0.05 * full) [dx, dy] = [dx / felt, dy / felt];
    else [dx, dy] = [fall.x / full, fall.y / full];

    const slow = Math.sqrt(full / 10);
    const sink = SINK * slow;
    const met = this.feel(d, [dx, dy], sink);
    f.sinceTurn++;
    f.clear = met.carried ? 0 : f.clear + 1;
    f.landed = f.flying ? 0 : f.landed + 1;
    if (f.landed < SITS) for (const b of met.riders) b.applyTorque((body.getAngularVelocity() - b.getAngularVelocity()) * b.getInertia() * SITTING, false);
    if (met.carried) f.afloat = 0;
    const ends = [points[0], points[points.length - 1]].map(([x, y]): Vec => {
      const w = body.getWorldPoint(new Vec2(x, y));
      return [w.x, w.y];
    });
    let length = this.lengths.get(points);
    if (length === undefined) this.lengths.set(points, (length = pathLength(points)));
    const [tail, nose] = f.back ? [ends[1], ends[0]] : ends;
    if (f.clear < CLEAR || f.afloat * slow > TIRES || !flies(tail, nose, length, { x: dx, y: dy }) || !this.isLoose(d)) {
      f.flying = false;
      return;
    }

    const v = body.getLinearVelocity();
    const angle = body.getAngle();
    const down = Math.atan2(dy, dx);
    if (!f.flying) {
      Object.assign(f, { flying: true, lean: angle, down });
      this.count.takeOffs++;
    }
    // Around a planet, the lean goes round with it. Where down becomes up it doesn't turn over: what was its top is its underside from then on.
    let swing = Math.atan2(Math.sin(down - f.down), Math.cos(down - f.down));
    if (Math.abs(swing) > Math.PI / 2) swing -= Math.PI * Math.sign(swing);
    f.lean += swing;
    f.down = down;

    // Across: the way the nose points.
    const [ax, ay] = (nose[0] - tail[0]) * -dy + (nose[1] - tail[1]) * dx >= 0 ? [-dy, dx] : [dy, -dx];
    if (f.sinceTurn > TURN_GAP && met.walls.some((n) => n[0] * ax + n[1] * ay < -WALL)) {
      f.back = !f.back;
      f.sinceTurn = 0;
      this.count.abouts++;
      return;
    }

    const mass = body.getMass();
    const grip = full / sink;
    const falling = v.x * dx + v.y * dy;
    if (falling < sink / 2) f.afloat += dt;
    // Thrown or blown up it goes on rising by itself, and only sinking is slowed.
    const lift = Math.min(BEARS * full, Math.max(0, falling) * grip);
    const pace = GLIDE * sink - (v.x * ax + v.y * ay);
    const push = Math.max(-COAST * full, Math.min(PULL * full, pace * grip));
    body.applyForceToCenter(new Vec2(mass * (ax * push - dx * lift), mass * (ay * push - dy * lift)), false);

    const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared();
    const off = Math.atan2(Math.sin(angle - f.lean), Math.cos(angle - f.lean));
    const most = STEADY * mass * full * dist(tail, nose);
    body.applyTorque(Math.max(-most, Math.min(most, -inertia * (STIFF * off + DAMP * body.getAngularVelocity()))), false);
  }

  /** What it touches: whether anything holds it up, itself or what it is stuck to, which way walls push it, and what could roll about on it. */
  private feel({ body }: DrawnShape, [dx, dy]: Vec, sink: number): { carried: boolean; walls: Vec[]; riders: Set<Body> } {
    const { pond, honey } = this.board;
    const walls: Vec[] = [];
    const riders = new Set<Body>();
    let carried = pond?.isWet(body) ?? false;
    const all = honey?.clump(body) ?? [body];
    for (const b of all) {
      for (let e = b.getContactList(); e; e = e.next ?? null) {
        if (!e.other || all.includes(e.other)) continue;
        const n = pushOn(e.contact, b);
        if (!n) continue;
        const load = n[0] * dx + n[1] * dy;
        if (-load > CARRIES) carried ||= e.other.getLinearVelocity().x * dx + e.other.getLinearVelocity().y * dy < sink && !this.isAdrift(e.other, body);
        else if (b !== body) continue;
        else if (!e.other.isDynamic()) walls.push(n);
        else if (load > CARRIES && e.other.getFixtureList()?.getType() === 'circle' && !e.other.getFixtureList()!.getNext()) riders.add(e.other);
      }
    }
    return { carried, walls, riders };
  }

  /** A bit of rope or another glider that is in the air itself bears nothing. */
  private isAdrift(other: Body, from: Body): boolean {
    if (this.isFlying(other)) return true;
    if (!this.board.drawn.some((d) => d.rope && d.links?.includes(other))) return false;
    for (let e = other.getContactList(); e; e = e.next ?? null) if (e.other && e.other !== from && e.contact.isTouching() && !e.other.isDynamic()) return false;
    return true;
  }

  /** Free to go: neither held to anything that can't move, by whatever is in between, nor scorched, stuck in mud or in a bubble. */
  private isLoose(d: DrawnShape): boolean {
    const { fires, bubbles } = this.board;
    if (fires?.fuseOf(d) || bubbles?.holds(d.body)) return false;
    if (!d.body.getJointList()) return true;
    const seen = new Set([d.body]);
    for (const b of seen) {
      for (let j = b.getJointList(); j; j = j.next ?? null) {
        if (!j.other || !j.joint) continue;
        if (isMudGrip(j.joint)) {
          if (b === d.body) return false;
        } else if (!j.other.isDynamic()) return false;
        else seen.add(j.other);
      }
    }
    return true;
  }

  /** Scissors have cut this off that. It flies on the same way. */
  parted(from: Body, bit: Body): void {
    const f = this.flights.get(from);
    if (f) this.flights.set(bit, { ...f });
  }

  /** Free play goes on with another board, of which `twin` finds the bodies. */
  adopt(from: unknown, twin: (body: Body) => Body | undefined): void {
    const old = from as Gliders;
    Object.assign(this.count, old.count);
    for (const { body } of old.board.drawn) {
      const [f, now] = [old.flights.get(body), twin(body)];
      if (f && now) this.flights.set(now, { ...f });
    }
  }
}

/** Which way a contact pushes this body, if there is anything to it. */
function pushOn(contact: Contact, body: Body): Vec | null {
  if (!contact.isTouching() || !contact.isEnabled() || contact.getFixtureA().isSensor() || contact.getFixtureB().isSensor()) return null;
  const n = contact.getWorldManifold(null)?.normal;
  if (!n) return null;
  return contact.getFixtureA().getBody() === body ? [-n.x, -n.y] : [n.x, n.y];
}

// ------------------------------------------------------------ ahead of time

/** Where a line is going to fly, for showing that before it does. */
export interface Course {
  /** Where its nose comes by, at even distances. */
  nose: Vec[];
  /** How far it has gone in the end, from where it was drawn. */
  end: Vec;
  /** Whether it lands there. Otherwise that is only as far as can be told: there is wind, or something loose in the way. */
  lands: boolean;
}

const AHEAD = 1 / 30;
const DOTS = 0.35;

type Sky = Pick<Game, 'world' | 'level' | 'height'> & { readonly pond: Pond | null; readonly yard: Yard | null; readonly oneways: Oneways | null };

/** The course of a line with nothing on it, as the board is right now. Null if it won't fly, or lies on something already. */
export function courseOf(game: Sky, line: Vec[], self?: Body): Course | null {
  const { world } = game;
  const points = simplify(line, 0.1);
  if (points.length < 2) return null;
  const [tail, tip] = [points[0], points[points.length - 1]];
  const mid: Vec = [(tail[0] + tip[0]) / 2, (tail[1] + tip[1]) / 2];
  const fallHere = ([x, y]: Vec) => {
    const f = fallAt(world, x, y);
    const up = game.level.upside?.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) ? -1 : 1;
    return { x: f.x * up, y: f.y * up };
  };
  const start = fallHere(mid);
  const g0 = Math.hypot(start.x, start.y);
  if (!g0 || !flies(tail, tip, pathLength(line), { x: start.x / g0, y: start.y / g0 })) return null;
  const feelers = probes(points);
  let [ox, oy, vx, vy, way, turns, since] = [0, 0, 0, 0, 1, 0, 100];
  let side = Math.sign((tip[0] - tail[0]) * -start.y + (tip[1] - tail[1]) * start.x) || 1;
  const nose: Vec[] = [];
  let gone = DOTS;
  for (let i = 0; i < 900; i++) {
    const down = fallHere([mid[0] + ox, mid[1] + oy]);
    const g = Math.hypot(down.x, down.y);
    const [dx, dy] = [down.x / g, down.y / g];
    // The far side of an upside-down zone is on its other hand, but the nose points where it did.
    side = Math.sign((tip[0] - tail[0]) * -dy + (tip[1] - tail[1]) * dx) || side;
    const [ax, ay] = [-dy * side * way, dx * side * way];
    const sink = SINK * Math.sqrt(g / 10);
    const grip = g / sink;
    const lift = Math.min(BEARS * g, Math.max(0, vx * dx + vy * dy) * grip);
    const push = Math.max(-COAST * g, Math.min(PULL * g, (GLIDE * sink - (vx * ax + vy * ay)) * grip));
    vx += (dx * (g - lift) + ax * push) * AHEAD;
    vy += (dy * (g - lift) + ay * push) * AHEAD;
    since++;
    const [sx, sy] = [vx * AHEAD, vy * AHEAD];
    const step = Math.hypot(sx, sy);
    const hit = firstHit(game, feelers, [ox, oy], [sx, sy], self);
    const share = hit?.share ?? 1;
    ox += sx * share;
    oy += sy * share;
    gone += step * share;
    const [px, py] = way > 0 ? tip : tail;
    if (gone >= DOTS) {
      nose.push([px + ox, py + oy]);
      gone -= DOTS;
    }
    if (inWind(game, points, [ox, oy])) return { nose, end: [ox, oy], lands: false };
    if (!hit) {
      if (oy + mid[1] > game.height + 1) break;
      continue;
    }
    const [nx, ny] = hit.normal;
    if (!hit.fixed || hit.wet || -(nx * dx + ny * dy) > CARRIES) return nose.length > 1 ? { nose, end: [ox, oy], lands: hit.fixed || hit.wet } : null;
    const into = vx * nx + vy * ny;
    vx -= into * nx;
    vy -= into * ny;
    if (nx * ax + ny * ay < -WALL && since > TURN_GAP / 2) {
      way = -way;
      since = 0;
      if (++turns > 4) break;
    }
  }
  return { nose, end: [ox, oy], lands: false };
}

/** A few points of the line, close enough together that little fits in between. */
function probes(points: Vec[]): Vec[] {
  const gap = Math.max(0.35, pathLength(points) / 14);
  const out: Vec[] = [];
  points.forEach((p, i) => {
    if (i) {
      const q = points[i - 1];
      const n = Math.ceil(dist(p, q) / gap);
      for (let k = 1; k < n; k++) out.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]);
    }
    out.push(p);
  });
  return out;
}

interface Hit {
  share: number;
  normal: Vec;
  fixed: boolean;
  wet: boolean;
}

function firstHit(game: Sky, feelers: Vec[], [ox, oy]: Vec, [sx, sy]: Vec, self?: Body): Hit | null {
  const step = Math.hypot(sx, sy);
  if (step < 1e-6) return null;
  const far = (step + HALF) / step;
  let hit: Hit | null = null;
  for (const [x, y] of feelers) {
    const from: Vec = [x + ox, y + oy];
    const to = new Vec2(from[0] + sx * far, from[1] + sy * far);
    if (game.pond?.water.some((w) => to.x > w.x && to.x < w.x + w.w && to.y > w.y && to.y < w.y + w.h)) return { share: 1, normal: [0, 1], fixed: false, wet: true };
    game.world.rayCast(new Vec2(...from), to, (f: Fixture, _at, n, fraction) => {
      const body = f.getBody();
      if (f.isSensor() || body === self || game.oneways?.isOpenTo(body, [sx / step, sy / step])) return -1;
      const share = Math.max(0, fraction * far - HALF / step);
      if (!hit || share < hit.share) hit = { share, normal: [n.x, n.y], fixed: !body.isDynamic(), wet: false };
      return fraction;
    });
  }
  return hit;
}

/** Whether any of it has got into the stream of a fan. What that does to it nobody can tell from here. */
function inWind(game: Sky, points: Vec[], [ox, oy]: Vec): boolean {
  return Boolean(game.yard?.winds.some((w) => {
    if (w.off) return false;
    const [fx, fy] = w.from[w.from.length >> 1];
    const reach = Math.max(...w.free);
    return points.some(([x, y]) => {
      const [rx, ry] = [x + ox - fx, y + oy - fy];
      const along = rx * w.dir[0] + ry * w.dir[1];
      return along > 0 && along < reach && Math.abs(rx * w.dir[1] - ry * w.dir[0]) < w.width / 2;
    });
  }));
}

/** For whoever can't see the board. */
export const describeGliders = (): string =>
  `A line in glider ink sails the way you draw it, ${GLIDE} metres across for every metre down, or less with something on it, and a wall turns it round. Dots, and lines that are curled up or steep, just drop.`;
