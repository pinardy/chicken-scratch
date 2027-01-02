import { Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import { DEG } from './geometry';
import { HALF } from './stroke';
import { weightIn } from './moon';
import { upOn, wayTo } from './planets';
import { turnOf } from './turns';
import { upright } from './tilt';
import type { PieceDef } from './types';

/**
 * Chicks that follow the hen. The engine calls `before` and `after` around every physics step; levels without a
 * chick that `follows` never create a Followers at all.
 *
 * The rules, so that a player can plan around them:
 *  - It goes to the nearest hen, and always knows where she is. It only knows left and right: it walks until it is
 *    beside her, or right above or below her, and off any edge on the way.
 *  - It needs its feet on something. In the air, or bobbing in the water, it goes wherever it is taken.
 *  - It walks up anything a bit less steep than 60 degrees, and over a line that lies flat. Whatever is taller is in its way.
 *  - It is no stronger than its grip: it pushes along what is lighter than itself, and on ice it gets nowhere.
 *  - It stands on its own two feet. Unlike other balls it never rolls, and it stays put where there is no hen.
 *
 * The legs are nothing but the friction under its feet, which works like a belt: it drives the chick along what it
 * stands on, and that thing the other way. So slopes, seesaws, loose planks and slippery ground need no rules of their own.
 */

/** From this close (m, to the left or right) it is right above or below her... */
const UNDER = 0.1;
/** ...and it stays there until she is this far off. The same goes for a hen it was beside who is still rolling. */
const LEAVE = 0.35;
/** Slower than this (m/s) she has stopped. */
const AMBLE = 0.01;
/** It slows down at this rate (m/s^2) to arrive at this speed (m/s), so that it never sends her rolling. */
const BRAKE = 2.5;
const CREEP = 0.12;
/** Arriving slower than this it stops dead against her. Faster, it was thrown there, and that is a knock. */
const GENTLE = 0.4;
/** Another hen has to be nearer by this much (m) before it changes its mind. */
const FICKLE = 0.3;
/**
 * It leans into a slope: grip grows by this much with the slope's gradient. Enough to carry it up, so that what is
 * left over to push with is the same everywhere. As it multiplies the grip there is, ice stays ice.
 */
const LEAN = 2.2;
/** A line lying flat is a step as steep as this at first, for a chick of a certain size. A bit more is the most it can climb... */
const stepAngle = (r: number) => Math.acos(Math.max(0, (r - HALF) / (r + HALF)));
const SPARE = 9 * DEG;
/** ...and over the last of that it slows down, so that at the foot of a wall it comes to rest instead of slipping back. */
const TIRING = 6 * DEG;

/** With bees behind it it runs, this many times as fast. */
const RUN = 1.6;

/** It peeps once it has really set off, this far (m) after standing this long (s), or when it arrives after walking a while... */
const PEEP_REST = 1;
const PEEP_START = 0.1;
const PEEP_WALK = 0.6;
/** ...and all of them together at most this often (s). */
const PEEP_GAP = 1.2;

export interface Follower {
  def: PieceDef;
  body: Body;
  r: number;
  hen: Bird | null;
  /** Which way it faces: 1 = right, -1 = left. */
  dir: 1 | -1;
  /** How fast it wants to walk, in m/s. */
  pace: number;
  /** As near as it can get: beside her, under or over her, or in line behind another chick that is. */
  there: boolean;
  /** Close enough to her for a heart. */
  happy: boolean;
  /** Its feet are on something. */
  stands: boolean;
  /** Metres walked, for its step. */
  walked: number;
  /** Seconds since it last wanted to walk, metres since it last stood for a while, and metres since it was last with her. */
  rested: number;
  out: number;
  since: number;
  /** The steepest it can climb, in radians. */
  climbs: number;
}

interface Bird {
  body: Body;
  r: number;
}

/** A chick that walks by itself. They are painted by render/follower.ts. */
export function isFollower(def: PieceDef): boolean {
  return Boolean(def.follows) && def.shape.kind === 'ball' && def.skin === 'chick' && !def.metal && !def.fixed;
}

export function isHen(def: PieceDef): boolean {
  return def.shape.kind === 'ball' && !def.metal && !def.fire && !def.planet && !def.key && !def.firefly && !def.inkDrop && !def.rival && (def.skin ?? 'hen') === 'hen';
}

export class Followers {
  readonly followers: Follower[] = [];
  /** How many times one has set off and arrived so far, for the peeps. */
  setOffs = 0;
  arrivals = 0;

  /** Which way one runs from the bees, if they are after it (see bees.ts). */
  scared: ((body: Body) => 1 | -1 | null) | null = null;

  private readonly hens: Bird[] = [];
  /** Seconds of simulation. */
  private time = 0;
  private peeped = -Infinity;
  /** Those that have come from another board and know best for one more step: nothing touches anything yet on a new one. */
  private readonly sure = new Set<Follower>();
  /** What contacts were like before the legs got to work on them: others may have a say in them as well. */
  private readonly borrowed = new Map<Contact, { speed: number; friction: number }>();

  /** Grip goes by weight, and so does how soon it can stop. */
  private readonly weight: number;

  constructor(private readonly world: World, pieces: Array<{ def: PieceDef; body: Body }>) {
    this.weight = weightIn(world);
    for (const { def, body } of pieces) {
      if (def.shape.kind !== 'ball') continue;
      const { r } = def.shape;
      if (isHen(def)) this.hens.push({ body, r });
      if (!isFollower(def)) continue;
      this.add(def, body, r);
    }
    // So that they can be painted looking the right way before anything has moved.
    for (const f of this.followers) this.look(f);
    world.on('begin-contact', (c) => this.meet(c));
    world.on('pre-solve', (c) => this.tread(c));
    world.on('post-solve', (c) => this.giveBack(c));
    world.on('end-contact', (c) => this.borrowed.delete(c));
  }

  private add(def: PieceDef, body: Body, r: number): void {
    this.followers.push({
      def, body, r, hen: null, dir: 1, pace: 0, there: false, happy: false, stands: true,
      walked: 0, rested: 0, out: 0, since: 0, climbs: stepAngle(r) + SPARE,
    });
  }

  /** One more, fresh from the egg (hatching.ts). */
  hatched(def: PieceDef, body: Body): void {
    if (def.shape.kind === 'ball') this.add(def, body, def.shape.r);
  }

  /** Carry on for the chicks of another board that this one is made after. `twin` is what stands in for a body here. */
  adopt(old: Followers, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    this.peeped = old.peeped;
    this.setOffs = old.setOffs;
    this.arrivals = old.arrivals;
    for (const f of this.followers) {
      const was = old.followers.find((g) => twin(g.body) === f.body);
      if (!was) continue;
      const { dir, pace, there, happy, stands, walked, rested, out, since } = was;
      const to = was.hen && twin(was.hen.body);
      const hen = this.hens.find((h) => h.body === to) ?? null;
      Object.assign(f, { dir, pace, stands, walked, rested, out, since });
      // If she has been moved or taken away, it has to look again.
      if (was.hen && !hen) continue;
      Object.assign(f, { hen, there, happy });
      this.sure.add(f);
    }
  }

  /** One of the birds has another size than it had (mushrooms.ts). */
  resized(body: Body, def: PieceDef): void {
    if (def.shape.kind !== 'ball') return;
    const { r } = def.shape;
    for (const bird of [...this.hens, ...this.followers]) if (bird.body === body) bird.r = r;
    const f = this.followers.find((x) => x.body === body);
    if (f) Object.assign(f, { def, climbs: stepAngle(r) + SPARE });
  }

  /** Ahead of a physics step: make up their minds. */
  before(dt: number): void {
    this.time += dt;
    for (const f of this.followers) {
      if (!f.body.isActive()) continue;
      const { dir, pace } = f;
      if (!this.sure.delete(f)) this.look(f);
      f.pace = f.hen && !f.there ? this.paceOf(f) : 0;
      const away = this.scared?.(f.body);
      if (away) Object.assign(f, { dir: away, pace: RUN * f.def.follows!, there: false, happy: false });
      // One that is stuck may sleep, still wanting to go the same way. If what is in its way moves, that wakes it.
      if (f.pace > 0 && (pace === 0 || f.dir !== dir)) f.body.setAwake(true);
      f.rested = f.pace > 0 ? 0 : f.rested + dt;
      if (f.rested > PEEP_REST) f.out = 0;
      f.stands = !f.body.isAwake() && f.stands;
    }
  }

  after(dt: number): void {
    for (const f of this.followers) {
      if (f.stands && f.pace > 0) {
        const v = f.body.getLinearVelocity();
        const step = Math.abs(upOn(f.body) ? v.length() : v.x) * dt;
        f.walked += step;
        f.since += step;
        if (f.out < PEEP_START && f.out + step >= PEEP_START && this.peep()) this.setOffs++;
        f.out += step;
      }
      if (f.happy && f.there) {
        if (f.since >= PEEP_WALK && this.peep()) this.arrivals++;
        f.since = 0;
      }
    }
  }

  private peep(): boolean {
    if (this.time - this.peeped < PEEP_GAP) return false;
    this.peeped = this.time;
    return true;
  }

  // -------------------------------------------------------------- deciding

  private look(f: Follower): void {
    f.hen = this.nearest(f);
    f.happy = false;
    if (!f.hen) {
      f.there = false;
      return;
    }
    const gap = apart(f, f.hen);
    const [dx] = wayTo(f.body, f.hen.body);
    f.happy = gap < LEAVE;
    // It never dithers: once there it stays until she is well away. But if she has only stopped a little way off, it closes up.
    f.there =
      touches(f.body, f.hen.body) ||
      Math.abs(dx) < (f.there ? LEAVE : UNDER) ||
      (f.there && f.happy && f.hen.body.getLinearVelocity().length() > AMBLE);
    if (!f.there || Math.abs(dx) > UNDER) f.dir = dx < 0 ? -1 : 1;
    f.there ||= this.followers.some((g) => g.there && isAhead(f, g) && touches(f.body, g.body));
  }

  private nearest(f: Follower): Bird | null {
    let best: Bird | null = null;
    let least = Infinity;
    for (const hen of this.hens) {
      if (!hen.body.isActive()) continue;
      const d = apart(f, hen) - (hen === f.hen ? FICKLE : 0);
      if (d < least) [best, least] = [hen, d];
    }
    return best;
  }

  private paceOf(f: Follower): number {
    const slowTo = (room: number, speed: number) => Math.sqrt(Math.max(CREEP, speed) ** 2 + 2 * BRAKE * this.weight * Math.max(0, room));
    let pace = Math.min(f.def.follows!, slowTo(roomTo(f, f.hen!), 0));
    // Nor does it run into the one in front, who may stop at any moment.
    for (const g of this.followers) {
      if (isAhead(f, g)) pace = Math.min(pace, slowTo(roomTo(f, g), alongOf(f.body, g.body.getLinearVelocity()) * f.dir));
    }
    return pace;
  }

  // --------------------------------------------------------------- walking

  /** Coming up beside a hen, or a chick that is with her, it stops as they touch, and nobody is pushed. */
  private meet(contact: Contact): void {
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    for (const [me, other] of [[a, b], [b, a]]) {
      const f = this.followers.find((x) => x.body === me);
      if (!f || f.pace === 0) continue;
      if (other !== f.hen?.body && !this.followers.some((g) => g.body === other && g.there)) continue;
      const v = other.getLinearVelocity();
      const vx = v.x;
      if (upOn(me)) {
        if (Math.hypot(me.getLinearVelocity().x - vx, me.getLinearVelocity().y - v.y) < GENTLE) this.halt(f, vx, v.y);
      } else if (Math.abs(me.getLinearVelocity().x - vx) < GENTLE) this.halt(f, vx);
    }
  }

  /** Stop, and whoever is right behind it as well, before they walk it into her. */
  private halt(f: Follower, vx: number, vy?: number): void {
    f.pace = 0;
    f.body.setLinearVelocity(new Vec2(vx, vy ?? f.body.getLinearVelocity().y));
    for (const g of this.followers) if (g.pace > 0 && isAhead(g, f) && touches(g.body, f.body)) this.halt(g, vx, vy);
  }

  /** What is under its feet gets to work like a belt. */
  private tread(contact: Contact): void {
    // It is on its way through that.
    if (!contact.isEnabled()) return;
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    const fa = this.followers.find((f) => f.body === a);
    const fb = this.followers.find((f) => f.body === b);
    if (!fa && !fb) return;
    const normal = contact.getWorldManifold(null)?.normal;
    if (!normal) return;
    // On a board that is tipped, everything is a slope.
    const level = upright(this.world, normal);
    // And on a little planet, up is away from that.
    const seenBy = (body: Body) => {
      const up = upOn(body);
      return up ? { x: normal.x * up[1] - normal.y * up[0], y: normal.x * up[0] + normal.y * up[1] } : level;
    };
    const wayOf = (body: Body) => (upOn(body) ? 1 : turnOf(body));
    // Points from A to B, so up is towards whoever stands on the other. Where things fall up it is down, and the ceiling is the ground.
    const f = fb && seenBy(b).y * wayOf(b) > 0 ? fb : fa && seenBy(a).y * wayOf(a) < 0 ? fa : null;
    if (!f) return;
    const n = seenBy(f.body);
    const over = Math.sign(wayOf(f.body));
    const slope = Math.atan2(Math.abs(n.x), Math.abs(n.y));
    if (slope > f.climbs) return;
    f.stands = true;
    // Kept by whoever changed it first, should this be asked again before the contact has been solved.
    const was = this.borrowed.get(contact) ?? { speed: contact.getTangentSpeed(), friction: contact.getFriction() };
    this.borrowed.set(contact, was);
    const uphill = (f === fb ? n.x : -n.x) * f.dir < 0;
    const vigour = uphill ? Math.min(1, (f.climbs - slope) / TIRING) : 1;
    contact.setFriction(was.friction * (1 + LEAN * Math.tan(slope)));
    contact.setTangentSpeed(was.speed + f.dir * f.pace * vigour * over);
  }

  private giveBack(contact: Contact): void {
    const was = this.borrowed.get(contact);
    if (!was) return;
    contact.setFriction(was.friction);
    contact.setTangentSpeed(was.speed);
    this.borrowed.delete(contact);
  }
}

/** How fast that goes to the right, as seen by this chick. */
function alongOf(body: Body, v: Vec2): number {
  const up = upOn(body);
  return up ? v.x * up[1] - v.y * up[0] : v.x;
}

/** How far apart two birds are, feather to feather. */
function apart(f: Bird, g: Bird): number {
  const p = f.body.getPosition();
  const q = g.body.getPosition();
  return Math.hypot(q.x - p.x, q.y - p.y) - f.r - g.r;
}

/** How far it can walk before it bumps into the other, or is right above or below it. */
function roomTo(f: Bird, g: Bird): number {
  const [dx, dy] = wayTo(f.body, g.body);
  const beside = (f.r + g.r) ** 2 - dy ** 2;
  return Math.abs(dx) - (beside > 0 ? Math.sqrt(beside) : 0);
}

/** Is g on f's way, at about the same height? */
function isAhead(f: Follower, g: Follower): boolean {
  if (g === f) return false;
  const [dx, dy] = wayTo(f.body, g.body);
  return dx * f.dir > 0 && Math.abs(dy) < (f.r + g.r) * 0.8;
}

function touches(a: Body, b: Body): boolean {
  for (let e = a.getContactList(); e; e = e.next ?? null) if (e.other === b && e.contact.isTouching()) return true;
  return false;
}
