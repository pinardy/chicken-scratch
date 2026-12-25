import { AABB, Vec2, testOverlap } from 'planck';
import type { Body, Contact, ContactImpulse, Fixture, World } from 'planck';
import { HEN } from './crates';
import { closingSpeed, isSpringy, readKnock } from './knocks';
import type { PieceDef } from './types';
import type { Fox } from './yard';

/**
 * What makes a boss of a fox: `cunning` and `nerve`. The Yard, which walks the foxes, asks here.
 *
 * A cunning fox hops over whatever is in his way, if it is no taller and no longer than he is and there is room to
 * land behind it. Anything else turns him round, as it does any fox. So:
 *  - He crouches first, then always goes the same way: straight up, over, and down as close behind it as he fits.
 *  - Something low overhead keeps him down, and so does a second thing where he would land.
 *  - He never hops past the end of his walk.
 *  - Unlike other foxes he looks out for fixed things too, instead of walking through them.
 *
 * A fox with `nerve` runs off for good after so many hard hits. What counts is weight times drop, as with crates:
 * metres of line times metres of fall has to reach about 7, which is a bale from a little over a metre. Then:
 *  - He flinches for a moment, in which nothing else counts, and throws off whatever lies on him.
 *  - Only how fast the thing itself comes matters, not how fast he runs into it. Nor does weight that just lies on him.
 *  - Springy things hit half as hard.
 */

/** How high he hops and how far at the most, in fox lengths. */
const HOP_UP = 0.72;
const HOP_FAR = 2.2;
/** Share of a hop spent going straight up, and again straight down. */
const HOP_RISE = 0.12;
/** A little air under his feet, so that the ground he stands on is not in his way. */
const AIR = 0.03;
/** How far ahead he looks (metres). Enough for him to see what would only just catch his chin. */
const LOOK = 0.16;
/** How many moments of a hop are checked for things in the way. */
const LOOKS = 20;

/** A hit has to be as hard as one that would smash a crate that `breaks` at this many m/s. */
const HARD = 6;
/** Things that come slower than this (m/s) are not hits, whatever they weigh. */
const SET_DOWN = 2;
/** One blow can be spread over this many steps, as something uneven lands one corner after another. */
const BLOW_STEPS = 3;
/** After a hit nothing counts for this long (s), and he stands still. */
export const FLINCH = 1.4;
/** This long after a hit he shakes himself (s), and what lies on him goes this fast (m/s) to the side and up. */
const SHAKE_AT = 0.6;
const SHAKE = [2.6, 3.4];
/** What he carries over in a hop comes down with him. It doesn't count as a hit until this long after (s). */
const LANDED = 0.3;
/** How long he can be seen running (s). */
export const FLIGHT = 1.6;

export interface Hop {
  /** Where he was, and which x he comes down at. */
  x: number;
  y: number;
  to: number;
  /** Seconds since he left the ground, and how many it takes. */
  t: number;
  time: number;
}

/** What a fox with `nerve` has been through. */
export interface Scare {
  /** Hits he can still take. */
  left: number;
  /** Seconds since the last hit. */
  since: number;
  shaken: boolean;
  fled: boolean;
  /** The last few steps, latest first: how hard each thing hit him. */
  recent: Array<Map<Body, number>>;
  /** What he is carrying over, and how long ago he landed. */
  riding: Set<Body>;
  landed: number;
}

export const makeScare = (def: PieceDef): Scare | null =>
  def.nerve ? { left: def.nerve, since: Infinity, shaken: true, fled: false, recent: [], riding: new Set(), landed: Infinity } : null;

/** What lies on his back, and whether something is under his chin, where it would be dragged along. */
function feel(fox: Fox): { load: Set<Body>; chin: boolean } {
  const load = new Set<Body>();
  let chin = false;
  const { x, y } = fox.body.getPosition();
  const w = lengthOf(fox);
  for (let e = fox.body.getContactList(); e; e = e.next ?? null) {
    const m = e.contact.isTouching() && e.contact.getWorldManifold(null);
    if (!m || !e.other?.isDynamic() || fox.prey.has(e.other)) continue;
    const up = m.normal.y * (e.contact.getFixtureA().getBody() === fox.body ? 1 : -1);
    if (up > 0.6) load.add(e.other);
    else if (up < -0.6 && (m.points[0].x - x) * fox.dir > 0 && m.points[0].y > y - 0.3 * w) chin = true;
  }
  return { load, chin };
}

const lengthOf = ({ def }: Fox): number => (def.shape.kind === 'fox' ? def.shape.w : 0);

/** Whether he would be inside something with his middle at this place, not counting his load. */
function inTheWay(world: World, fox: Fox, x: number, y: number, load: ReadonlySet<Body>): boolean {
  const xf = fox.body.getTransform();
  const moved = { p: new Vec2(x, y + AIR), q: xf.q };
  const w = lengthOf(fox);
  let hit = false;
  world.queryAABB(new AABB(new Vec2(x - w / 2, y + AIR - w / 3), new Vec2(x + w / 2, y + AIR + w / 3)), (f) => {
    const b = f.getBody();
    // Birds are what he is after.
    if (b === fox.body || f.isSensor() || fox.prey.has(b) || load.has(b)) return true;
    for (let mine: Fixture | null = fox.body.getFixtureList(); mine && !hit; mine = mine.getNext()) {
      hit = testOverlap(mine.getShape(), 0, f.getShape(), 0, moved, b.getTransform());
    }
    return !hit;
  });
  return hit;
}

/** Is there something right in front of him, fixed things included? */
export function noseOn(world: World, fox: Fox): boolean {
  const { x, y } = fox.body.getPosition();
  const { load, chin } = feel(fox);
  return chin || inTheWay(world, fox, x + LOOK * fox.dir, y, load);
}

/** Where he is, `s` of the way through a hop (0..1). */
function along(hop: Hop, up: number, s: number): Vec2 {
  const u = Math.min(1, Math.max(0, (s - HOP_RISE) / (1 - 2 * HOP_RISE)));
  return new Vec2(hop.x + (hop.to - hop.x) * u * u * (3 - 2 * u), hop.y + 4 * up * s * (1 - s));
}

/** The shortest hop that takes him over what is in front of him, without going past `end`. Null if there is none. */
export function planHop(world: World, fox: Fox, end: number): Hop | null {
  const w = lengthOf(fox);
  const { load } = feel(fox);
  const { x, y } = fox.body.getPosition();
  const room = Math.min(HOP_FAR * w, (end - x) * fox.dir);
  const time = Math.sqrt((8 * HOP_UP * w) / -world.getGravity().y);
  for (let far = 0.6 * w; far <= room + 1e-6; far += 0.1 * w) {
    const hop: Hop = { x, y, to: x + far * fox.dir, t: 0, time };
    if (inTheWay(world, fox, hop.to, y, load)) continue;
    let clear = true;
    for (let i = 1; i < LOOKS && clear; i++) {
      const p = along(hop, HOP_UP * w, i / LOOKS);
      clear = !inTheWay(world, fox, p.x, p.y, load);
    }
    if (!clear) continue;
    for (const b of load) fox.scare?.riding.add(b);
    return hop;
  }
  return null;
}

/** One step of a hop. True when he is back on the ground. */
export function hopOn(fox: Fox, dt: number): boolean {
  const { hop } = fox;
  if (!hop) return true;
  const was = fox.body.getPosition();
  hop.t = Math.min(hop.time, hop.t + dt);
  const p = along(hop, HOP_UP * lengthOf(fox), hop.t / hop.time);
  fox.body.setLinearVelocity(new Vec2((p.x - was.x) / dt, (p.y - was.y) / dt));
  return hop.t >= hop.time;
}

/** Everything that touches him and can move. */
function* touching(body: Body): Generator<Body> {
  for (let e = body.getContactList(); e; e = e.next ?? null) {
    if (e.other?.isDynamic() && e.contact.isTouching()) yield e.other;
  }
}

/** For screen readers. Empty if there is nothing out of the ordinary about them. */
export const describeFoxes = (foxes: Fox[]): string =>
  foxes
    .filter(({ def }) => def.nerve || def.cunning)
    .map(({ def }) => {
      const hops = def.cunning && 'hops over whatever is no bigger than he is';
      const runs = def.nerve && `runs off for good after ${def.nerve === 1 ? 'one hard hit' : `${def.nerve} hard hits`}`;
      return `The ${def.nerve ? 'big' : 'cunning'} fox ${[hops, runs].filter(Boolean).join(', and ')}.`;
    })
    .join(' ');

/** Counts the hits. Only made on levels with a fox that has `nerve`. */
export class Nerves {
  readonly foxes: Fox[];
  /** How many hits there have been, and how many foxes have run off, for the sounds. */
  hits = 0;
  flights = 0;

  private readonly closing = new Map<Contact, number>();

  constructor(
    world: World,
    foxes: Fox[],
    private readonly springs: Set<Body>,
  ) {
    this.foxes = foxes.filter((f) => f.scare);
    world.on('pre-solve', (c) => {
      const speed = this.party(c) && closingSpeed(c);
      if (speed) this.closing.set(c, speed);
    });
    world.on('post-solve', (c, impulse) => this.onSolved(c, impulse));
  }

  /** True while there is something to see: he flinches, or is on his way out. */
  get busy(): boolean {
    return this.foxes.some(({ scare }) => scare!.since < (scare!.fled ? FLIGHT : FLINCH));
  }

  before(dt: number): void {
    this.closing.clear();
    for (const { scare, hop, body } of this.foxes) {
      // Not in the step he fled in, as the solver still holds on to what touched him then.
      if (scare!.fled && body.isActive()) {
        for (const b of touching(body)) b.setAwake(true);
        body.setActive(false);
      }
      scare!.since += dt;
      scare!.landed = hop ? 0 : scare!.landed + dt;
      if (scare!.landed > LANDED) scare!.riding.clear();
      scare!.recent.unshift(new Map());
      if (scare!.recent.length > BLOW_STEPS) scare!.recent.pop();
    }
  }

  after(): void {
    for (const fox of this.foxes) {
      const s = fox.scare!;
      if (s.fled) continue;
      if (s.since < FLINCH) {
        if (!s.shaken && s.since >= SHAKE_AT) this.shake(fox);
        continue;
      }
      const hit = [...s.recent[0].keys()].some((b) => s.recent.reduce((sum, step) => sum + (step.get(b) ?? 0), 0) > HEN * HARD * HARD);
      if (!hit) continue;
      s.since = 0;
      s.shaken = false;
      s.recent.length = 0;
      s.left--;
      this.hits++;
      if (s.left <= 0) this.flee(fox);
    }
  }

  private shake(fox: Fox): void {
    const { x } = fox.body.getPosition();
    for (const b of new Set(touching(fox.body))) {
      if (fox.prey.has(b)) continue;
      // Only now: what hit him may still be in the air when he starts, and come to rest on him later.
      fox.scare!.shaken = true;
      const side = Math.sign(b.getWorldCenter().x - x) || -fox.dir;
      const v = b.getLinearVelocity();
      b.setLinearVelocity(new Vec2(v.x + side * SHAKE[0], Math.max(v.y, SHAKE[1])));
      b.setAwake(true);
    }
  }

  private flee(fox: Fox): void {
    fox.scare!.fled = true;
    this.flights++;
  }

  /** The fox in this contact, if one of them is. */
  private party(c: Contact): Fox | undefined {
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    return this.foxes.find((f) => f.body === a || f.body === b);
  }

  private onSolved(contact: Contact, impulse: ContactImpulse): void {
    const closing = this.closing.get(contact);
    const fox = closing && this.party(contact);
    if (!closing || !fox) return;
    const isA = contact.getFixtureA().getBody() === fox.body;
    const other = (isA ? contact.getFixtureB() : contact.getFixtureA()).getBody();
    if (fox.scare!.riding.has(other)) return;
    const k = readKnock(contact, impulse, closing, isSpringy(contact, other, this.springs));
    if (!k) return;
    // His own speed is no part of it.
    const v = fox.body.getLinearVelocity();
    const own = (v.x * k.normal.x + v.y * k.normal.y) * (isA ? 1 : -1);
    const share = Math.min(1, Math.max(0, 1 - own / closing));
    if (k.speed * share < SET_DOWN) return;
    const step = fox.scare!.recent[0];
    step?.set(other, (step.get(other) ?? 0) + (k.push / k.bounce) * k.speed * share * share);
  }
}
