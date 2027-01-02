import { Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import type { DrawnShape, PieceInstance } from './engine';
import { isFollower, isHen } from './followers';
import { DEG } from './geometry';
import { isMill } from './mills';
import { paceIn } from './moon';
import { upOn } from './planets';
import { HALF, STROKE_W, bodiesOf } from './stroke';
import { upright } from './tilt';
import { turnOf } from './turns';
import type { PieceDef } from './types';

/**
 * Hens that walk in their sleep. The engine calls `before` and `after` around every physics step; levels without one never create a
 * Walkers at all.
 *
 * The rules, so that a player can plan around them:
 *  - She sets off with everything else and walks straight on, at her own steady pace, whatever is there. She falls off every edge, lands,
 *    and walks on the way she was going. In the air and in the water she goes wherever she is taken.
 *  - She walks up anything less steep than 55 degrees, over a line that lies flat, and up a step of a fifth of a metre.
 *  - What is steeper turns her round, as soon as she touches it: a wall, a gate, another bird, or a line that stands up. She never
 *    gives it a push, so that a line only has to stand by itself. It takes her a third of a second to turn.
 *  - What rushes past or falls on her gives her a knock, and only stops her once it has come to rest.
 *  - What is loose and lighter than TWIG metres of line, such as a dot, she pushes along.
 *  - If she gets nowhere for half a second, whatever the reason, she turns round as well: a twig that is stuck, a belt that runs the
 *    other way and faster, a slope of ice.
 *  - Where there is no room to walk she stops after two turns, and sleeps on her feet until something around her moves.
 *
 * The legs are the friction under her feet, which works like a belt, as for the chicks (followers.ts).
 */

/** Loose things that are lighter than this many metres of line don't stop her. */
export const TWIG = 1;
const TWIG_MASS = TWIG * STROKE_W;
/** The steepest she gets up at all, a small hen at least a bit steeper than the side of a line that lies flat, and over how much of that she gets slower. */
const STEEPEST = 62 * DEG;
const SPARE = 9 * DEG;
const TIRING = 6 * DEG;
/** What comes along faster than this (m/s), such as a line that is still falling, knocks into her and doesn't count as in her way until it has come to rest. */
const RUSH = 0.4;
/** A twig as steep as this where she meets it is something to push, not to walk on. A line that lies flat isn't. */
const ROUND = 50 * DEG;
/** What touches her higher up than this, measured from straight down, is over her head and not in her way. */
const OVERHEAD = 120 * DEG;
/** See LEAN in followers.ts. */
const LEAN = 2.2;
/** How long it takes her to turn round (s). */
export const TURN_TIME = 0.35;
/** Every so often (s) she sees how far she has got. Less than this share of her pace, or than this speed (m/s), is nowhere, and she turns. */
const PATIENCE = 0.45;
const SLOW = 0.25;
const CRAWL = 0.12;
/** She still has her feet on the ground this long (s) after they last touched it, or every bump on the way would count as a jump. */
const HOP = 0.1;
/** Two turns within this distance (m) and there is no room to walk. */
const ROOM = 0.25;
/** Has it moved? In metres and radians. */
const BUDGED = 0.08;
/** To tell whether she only goes round and round, she remembers where she was this often (s), and this many times. */
const MARK_EVERY = 3;
const MARKS = 30;
const NEAR = 0.04;
const ALIKE = 0.05;

export interface Walker {
  def: PieceDef;
  body: Body;
  r: number;
  /** Which way she goes: 1 = right, -1 = left. */
  dir: 1 | -1;
  /** Seconds until she has turned round. 0 while she walks. */
  turning: number;
  /** There is no room to walk, so she sleeps on her feet. */
  stuck: boolean;
  /** Seconds since her feet were last on something. */
  aloft: number;
  /** Metres walked, for her step. */
  walked: number;
}

/** What she keeps to herself. */
interface Mind {
  /** Seconds since she last looked how far she has got, and metres since then. */
  since: number;
  got: number;
  /** Something steep is in her way. */
  bumped: boolean;
  /** Where she last turned, and how many times in a row that was right next to the time before. */
  turnedAt: Vec2 | null;
  tight: number;
  /** What was around her when she gave up. */
  around: Array<{ body: Body; x: number; y: number; a: number }>;
  marks: Mark[];
  /** By the clock: when to remember the next spot, and until when she is taken to be going round and round. */
  nextMark: number;
  loops: number;
}

interface Mark {
  x: number;
  y: number;
  dir: 1 | -1;
  at: number;
  /** Where everything else was by then. */
  rest: number[];
}

/** What there is on the board, as far as it matters here. */
interface Board {
  readonly world: World;
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly pins: readonly unknown[];
}

export function isWalker(def: PieceDef): boolean {
  return Boolean(def.walks) && isHen(def) && !def.fixed && !def.pivot;
}

/** Birds that stand on their own two feet, and so never roll. */
export const isOnFeet = (def: PieceDef): boolean => isFollower(def) || isWalker(def) || Boolean(def.rival);

export class Walkers {
  readonly walkers: Walker[] = [];
  /** How many times one has turned round so far, for the sound. */
  turns = 0;
  /** Seconds of simulation. */
  time = 0;

  /** Who can't help standing still for now: she clings to something (talents.ts). */
  held: ((body: Body) => boolean) | null = null;

  private readonly minds = new Map<Walker, Mind>();
  private readonly borrowed = new Map<Contact, { speed: number; friction: number }>();
  /** How much there was on the board when it was last looked at. */
  private there = 0;
  /** How soon things get going here: slower on the moon. */
  private readonly quick: number;

  constructor(private readonly board: Board) {
    const { world } = board;
    this.quick = paceIn(world);
    for (const { def, body } of board.pieces) {
      if (!isWalker(def) || def.shape.kind !== 'ball') continue;
      const w: Walker = { def, body, r: def.shape.r, dir: def.walks! < 0 ? -1 : 1, turning: 0, stuck: false, aloft: 0, walked: 0 };
      this.walkers.push(w);
      this.minds.set(w, { since: 0, got: 0, bumped: false, turnedAt: null, tight: 0, around: [], marks: [], nextMark: 0, loops: 0 });
    }
    world.on('pre-solve', (c) => this.tread(c));
    world.on('post-solve', (c) => this.giveBack(c));
    world.on('end-contact', (c) => this.borrowed.delete(c));
  }

  /** The one with this body, if it is one. */
  of(body: Body): Walker | undefined {
    return this.walkers.find((w) => w.body === body);
  }

  /** True while the only thing that still goes on is one of them walking to and fro, or round and round. */
  get idle(): boolean {
    let loops = false;
    for (const w of this.walkers) {
      if (!w.body.isActive() || w.stuck) continue;
      if (this.minds.get(w)!.loops < this.time) return false;
      loops = true;
    }
    return loops;
  }

  /** Carry on for the hens of another board that this one is made after. `twin` is what stands in for a body here. */
  adopt(old: Walkers, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    this.turns = old.turns;
    for (const w of this.walkers) {
      const was = old.walkers.find((o) => twin(o.body) === w.body);
      // Turned round by hand she goes the way she has been turned.
      if (was && was.def.walks === w.def.walks) Object.assign(w, { dir: was.dir, turning: was.turning, aloft: was.aloft, walked: was.walked });
    }
  }

  /** She has another size than she had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    const w = this.of(body);
    if (w && def.shape.kind === 'ball') Object.assign(w, { def, r: def.shape.r });
  }

  /** Ahead of a physics step. */
  before(dt: number): void {
    this.time += dt;
    const { drawn, pins, pieces } = this.board;
    // Whatever the player does may change where she can go.
    const there = pieces.filter((p) => p.body.isActive()).length + drawn.filter((d) => !d.gone).length * 100 + pins.length * 10000;
    if (there !== this.there) for (const m of this.minds.values()) Object.assign(m, { marks: [], nextMark: 0, loops: 0 });
    this.there = there;
    for (const w of this.walkers) {
      const m = this.minds.get(w)!;
      m.bumped = false;
      if (w.stuck && m.around.some(hasMoved)) {
        w.stuck = false;
        m.tight = 0;
        w.body.setAwake(true);
      }
      if (w.body.isAwake()) w.aloft += dt;
    }
  }

  after(dt: number): void {
    for (const w of this.walkers) {
      const { body } = w;
      const m = this.minds.get(w)!;
      if (!body.isActive() || w.stuck || w.aloft > HOP || this.held?.(body)) {
        m.since = m.got = 0;
        // One who turns round has time to finish that in the air.
        w.turning = Math.max(0, w.turning - dt);
        continue;
      }
      if (w.turning > 0) {
        w.turning = Math.max(0, w.turning - dt);
        if (w.turning === 0) body.setAwake(true);
        continue;
      }
      const along = alongOf(body) * w.dir;
      w.walked += Math.max(0, along) * dt;
      m.got += along * dt;
      m.since += dt;
      const looks = m.since * this.quick >= PATIENCE;
      const nowhere = looks && m.got < Math.min(CRAWL, SLOW * paceOf(w)) * m.since;
      if (looks) m.since = m.got = 0;
      if (m.bumped || nowhere) this.turn(w, m);
      else this.remember(w, m);
    }
  }

  private turn(w: Walker, m: Mind): void {
    const at = w.body.getPosition();
    m.tight = m.turnedAt && Vec2.distance(at, m.turnedAt) < ROOM ? m.tight + 1 : 0;
    m.turnedAt = Vec2.clone(at);
    m.since = m.got = 0;
    if (m.tight >= 2) {
      w.stuck = true;
      m.turnedAt = null;
      m.around = [w.body, ...touching(w.body)].map((body) => ({ body, x: body.getPosition().x, y: body.getPosition().y, a: body.getAngle() }));
      return;
    }
    w.dir = w.dir === 1 ? -1 : 1;
    w.turning = TURN_TIME;
    this.turns++;
  }

  // -------------------------------------------------------- round and round

  /** Has she been here before, on her way to the same side and with everything else in the same place? Then nothing new will come of it. */
  private remember(w: Walker, m: Mind): void {
    const { x, y } = w.body.getPosition();
    let rest: number[] | null = null;
    for (const mark of m.marks) {
      if (mark.dir !== w.dir || this.time - mark.at < 1 || Math.abs(mark.x - x) > NEAR || Math.abs(mark.y - y) > NEAR) continue;
      rest ??= this.poses(w);
      if (rest.length === mark.rest.length && rest.every((v, i) => Math.abs(v - mark.rest[i]) < ALIKE)) {
        // There is another mark to come before that is over.
        m.loops = this.time + MARK_EVERY + 1;
        mark.at = this.time;
      }
    }
    if (this.time < m.nextMark || m.loops > this.time) return;
    m.nextMark = this.time + MARK_EVERY;
    m.marks.push({ x, y, dir: w.dir, at: this.time, rest: rest ?? this.poses(w) });
    if (m.marks.length > MARKS) m.marks.shift();
  }

  private poses(me: Walker): number[] {
    const out: number[] = [];
    const note = (b: Body) => {
      if (b === me.body || b.isStatic() || !b.isActive()) return;
      const { x, y } = b.getPosition();
      out.push(x, y, Math.cos(b.getAngle()), Math.sin(b.getAngle()));
    };
    // Mills turn all the time. The other sleepwalkers speak for themselves.
    for (const p of this.board.pieces) if (!isMill(p.def) && !this.of(p.body)) note(p.body);
    for (const d of this.board.drawn) if (!d.gone) bodiesOf(d).forEach(note);
    return out;
  }

  // --------------------------------------------------------------- walking

  private tread(contact: Contact): void {
    if (!contact.isEnabled()) return;
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const wa = this.of(a);
    const wb = this.of(b);
    if (!wa && !wb) return;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return;
    // Points from A to B, so for A that is where the other one is.
    if (wa) this.feel(wa, b, contact, normal.x, normal.y);
    if (wb) this.feel(wb, a, contact, -normal.x, -normal.y);
  }

  /** Something touches her there: is it the ground, or is it in her way? */
  private feel(w: Walker, other: Body, contact: Contact, x: number, y: number): void {
    const { body } = w;
    const up = upOn(body);
    // On a planet up is away from it, and on a board that is tipped everything is a slope.
    const seen = up ? { x: x * up[1] - y * up[0], y: x * up[0] + y * up[1] } : upright(this.board.world, new Vec2(x, y));
    const over = up || turnOf(body) >= 0 ? 1 : -1;
    const climbs = Math.max(STEEPEST, Math.acos(Math.max(0, (w.r - HALF) / (w.r + HALF))) + SPARE);
    const angle = Math.atan2(Math.abs(seen.x), -seen.y * over);
    const ahead = seen.x * w.dir > 0;
    if (angle > climbs) {
      if (!ahead || angle > OVERHEAD || w.aloft > HOP || w.turning || w.stuck || !this.stops(other)) return;
      this.minds.get(w)!.bumped = true;
      this.halt(w, other);
      return;
    }
    // Up the side of a dot is no way to go. She pushes it instead.
    const pushes = ahead && angle > ROUND && this.isTwig(other);
    if (!pushes) w.aloft = 0;
    // Kept by whoever changed it first, should this be asked again before the contact has been solved.
    const was = this.borrowed.get(contact) ?? { speed: contact.getTangentSpeed(), friction: contact.getFriction() };
    this.borrowed.set(contact, was);
    if (pushes) {
      contact.setFriction(0);
      return;
    }
    const vigour = ahead ? Math.min(1, (climbs - angle) / TIRING) : 1;
    contact.setFriction(was.friction * (1 + LEAN * Math.tan(angle)));
    if (!w.turning && !w.stuck) contact.setTangentSpeed(was.speed + w.dir * paceOf(w) * vigour * over);
  }

  /** A line that stands up stops her, and so does what is nailed down. A twig doesn't. */
  private stops(other: Body): boolean {
    return !other.isDynamic() || (!this.isTwig(other) && other.getLinearVelocity().length() < RUSH * this.quick);
  }

  private isTwig(other: Body): boolean {
    return other.isDynamic() && other.getMass() < TWIG_MASS;
  }

  /** She stops right there, before the engine can make a push of it. */
  private halt({ body, dir }: Walker, other: Body): void {
    const v = body.getLinearVelocity();
    const up = upOn(body);
    const [tx, ty] = up ? [up[1], -up[0]] : [1, 0];
    const speed = (v.x * tx + v.y * ty) * dir;
    const u = other.getLinearVelocity();
    const most = Math.max(0, other.isDynamic() ? (u.x * tx + u.y * ty) * dir : 0);
    if (speed > most) body.setLinearVelocity(new Vec2(v.x - (speed - most) * dir * tx, v.y - (speed - most) * dir * ty));
  }

  private giveBack(contact: Contact): void {
    const was = this.borrowed.get(contact);
    if (!was) return;
    contact.setFriction(was.friction);
    contact.setTangentSpeed(was.speed);
    this.borrowed.delete(contact);
  }
}

const paceOf = (w: Walker): number => Math.abs(w.def.walks!);

/** How fast she gets on to the right, as she sees it. */
function alongOf(body: Body): number {
  const v = body.getLinearVelocity();
  const up = upOn(body);
  return up ? v.x * up[1] - v.y * up[0] : v.x;
}

function hasMoved({ body, x, y, a }: { body: Body; x: number; y: number; a: number }): boolean {
  const p = body.getPosition();
  return !body.isActive() || Math.hypot(p.x - x, p.y - y) > BUDGED || Math.abs(body.getAngle() - a) > BUDGED;
}

function touching(body: Body): Body[] {
  const all: Body[] = [];
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching()) all.push(e.other!);
  return all;
}

/** What a screen reader is told about them. */
export function describeWalkers({ walkers }: Walkers): string {
  const rest = 'fast asleep, and off every edge. What is too steep turns';
  if (walkers.length === 1) return `A hen walks to the ${walkers[0].def.walks! < 0 ? 'left' : 'right'}, ${rest} her round.`;
  const left = walkers.filter((w) => w.def.walks! < 0).length;
  const right = walkers.length - left;
  const ways = [left && `${left} to the left`, right && `${right} to the right`].filter(Boolean).join(' and ');
  return `${walkers.length} hens walk, ${ways}, ${rest} them round.`;
}
