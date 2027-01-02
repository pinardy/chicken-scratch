import { Vec2 } from 'planck';
import type { Body, Contact, ContactImpulse } from 'planck';
import { dogParts, facing, isAsleep, sleeperParts } from './animals';
import type { Game } from './engine';
import { isGrain } from './grain';
import { isSoftClay } from './clay';
import { isRope } from './inks';
import { shapeWalker } from './legs';
import { EARTH, paceIn } from './moon';
import { STROKE_W, bodiesOf } from './stroke';
import type { InkChoice, PieceDef, Vec } from './types';

/**
 * The sleeping dog, and the noise that wakes him. The engine calls `before` and `after` around every physics step; levels without one never
 * create a Hush at all.
 *
 * The rules, so that a player can plan around them:
 *  - A knock makes a ring, as wide as it is loud. If the ring reaches him, he wakes up. If it doesn't, he sleeps on, whatever else may follow:
 *    knocks don't add up.
 *  - What counts is weight times drop, as for crates. For a dog who sleeps as most do (`naps` NORMAL) the ring is sqrt(2 * metres of line * metres
 *    of drop) wide, measured from where it knocked. So twice as far takes four times the drop, or four times the ink.
 *  - The first HAND of any drop is free: what is let down from less than that makes no noise at all, however heavy it is. Nor does what rolls,
 *    slides or leans. Only the speed straight into the other thing counts, so on a slope things land softer.
 *  - Soft things make no noise, whichever of the two it is: hay, snow, honey, rope, elastic, balloons and popcorn. Water and mud slow things down,
 *    and that is all it takes.
 *  - Nothing shields it. On the moon it takes four times the drop, as for everything that breaks.
 *  - He can be touched and leaned on. A real knock on him wakes him, as does being thrown about, or water.
 *  - Some things are loud by themselves, however they came about: see LOUD.
 *  - A deep sleeper (`naps` 10) hears a bit more than half as far, a light one (1) twice as far.
 *
 * Once he is awake he stays awake. He jumps up and barks, and if that was the end of the attempt, the hens take off.
 */

/** Falls of less than this (m) don't count, and neither does that much of a longer one. */
export const HAND = 0.45;
/** The sleep that all these numbers are for. */
export const NORMAL = 4;
/** How far each of these can be heard (m). A bell that is hit hard goes further. */
export const LOUD = { corn: 3, balloon: 3, bell: 3.5, bellHard: 1.5, glass: 4, crate: 4.5, bark: 5, rocket: 6, bang: 8, thunder: 20 };
/** A ring smaller than this (m) is none. */
const LEAST = 0.4;
/** How long a ring takes to get to where it ends, and how long it can be seen altogether (s). */
export const SPREADS = 0.35;
export const RING_TIME = 0.9;
const MOST_RINGS = 12;
/** The share of the way to him at which a ring makes him prick up an ear, and at which he opens an eye. */
export const STIRS = [0.45, 0.75];
/** How long he listens then, and how long it takes until he is fast asleep again (s). */
const LISTENS = 1.1;
const SETTLES = 1.5;
/** Something that gets this much faster in one step (m/s) has been thrown. */
const JOLT = 3;
/** When he barks after waking up (s), and how long it takes until he sits. */
export const BARKS = [0.22, 0.62];
export const GETS_UP = 1.3;
/** How high he jumps (m), and how fast he gets level again (rad/s). */
const JUMP = 0.35;
const RIGHTS = 6;
/** How fast the hens take off, upwards and away from him (m/s). */
const FLUTTER: Vec = [2.2, 4.4];
/** In free play he goes back to sleep after so long (s). */
const DOZES_OFF = 8;
/** He snores this often (s). */
const SNORE = 4.5;
/** A sleeping dog is this high (shares of his length), from this far below his middle. */
const LOW = -0.35;
const HIGH = 0.04;

export interface Sleeper {
  def: PieceDef;
  body: Body;
  w: number;
  dir: 1 | -1;
  /** How far he hears, as a share of what a normal sleeper does. */
  hears: number;
  /** How near the loudest ring of late came, as a share of the way. 0 if he is fast asleep. */
  near: number;
  /** When that was, by `clock`. */
  at: number;
  /** When the ring that wakes him gets to him. */
  due: number;
  /** When he woke up. Null for as long as he is asleep. */
  wokeAt: number | null;
  /** How fast he was going before the step. */
  was: Vec;
}

/** A knock, for the painter and the sounds. */
export interface Ring {
  at: Vec;
  /** How far it can be heard by a normal sleeper (m). */
  loud: number;
  /** `Hush.clock` when it was. */
  time: number;
  /** Whom it wakes. */
  woke: Sleeper[];
}

/** How far away he hears a sound of this loudness (m). */
export const carries = (loud: number, naps: number): number => loud * Math.sqrt(NORMAL / naps);
/** How loud it is when so many metres of line come down from so high. */
export const loudness = (line: number, drop: number): number => Math.sqrt(2 * line * Math.max(0, drop - HAND));

/** (Re)build him, lying down or on his feet. Asleep he can tip over like anything else. */
export function shapeSleeper(body: Body, def: PieceDef, awake = false): void {
  if (def.shape.kind !== 'dog') return;
  const { w } = def.shape;
  shapeWalker(body, def, w, (awake ? dogParts : sleeperParts)(w, facing(def)));
  if (awake) return;
  const mass = body.getMass();
  body.setFixedRotation(false);
  body.setMassData({ mass, center: new Vec2(0, -0.16 * w), I: mass * w * w * 0.12 });
}

export class Hush {
  readonly sleepers: Sleeper[] = [];
  /** The latest rings, oldest first. */
  readonly rings: Ring[] = [];
  /** For the sounds. */
  readonly count = { snores: 0, stirs: 0, woofs: 0, knocks: 0 };
  /** Seconds of simulation, which runs on after the attempt is over. */
  clock = 0;

  /** Slower than this nothing makes a noise (m/s on the farm). */
  private readonly quiet = Math.sqrt(2 * EARTH * HAND);
  private readonly closing = new Map<Contact, number[]>();
  /** The knocks of this step, by the two that met: energy, and where, times that. */
  private readonly knocks: Array<{ a: Body; b: Body; work: number; at: Vec }> = [];
  /** How often each of the things that are loud by themselves had happened, last time. */
  private heard = { popped: 0, barks: 0, booms: 0 };
  private flew = new Set<Body>();

  constructor(private readonly game: Game) {
    for (const { def, body } of game.pieces) {
      if (!isAsleep(def) || def.shape.kind !== 'dog') continue;
      this.sleepers.push({ def, body, w: def.shape.w, dir: facing(def), hears: carries(1, def.naps!), near: 0, at: -Infinity, due: Infinity, wokeAt: null, was: [0, 0] });
    }
    game.world.on('pre-solve', (c) => this.meet(c));
    game.world.on('post-solve', (c, impulse) => this.knock(c, impulse));
  }

  // --------------------------------------------------------------- asking

  /** The condition `woken`. */
  isAwake(body: Body): boolean {
    return this.sleepers.some((s) => s.body === body && s.wokeAt !== null);
  }

  /** How awake he is: 0 fast asleep, 1 with an ear up, 2 with an eye open, 3 on his feet. */
  stage(s: Sleeper): 0 | 1 | 2 | 3 {
    if (s.wokeAt !== null) return 3;
    const now = s.near - Math.max(0, this.clock - s.at - LISTENS) / SETTLES;
    return now >= STIRS[1] ? 2 : now >= STIRS[0] ? 1 : 0;
  }

  /** Somebody is asleep, and can be seen to breathe. */
  get dozing(): boolean {
    return this.sleepers.some((s) => s.wokeAt === null && s.body.isActive());
  }

  /** True while there is a ring to be seen, or he is anything but fast asleep or awake for good. */
  get busy(): boolean {
    const { clock } = this;
    return this.rings.some((r) => clock - r.time < RING_TIME) || this.sleepers.some((s) => (s.wokeAt === null ? this.stage(s) > 0 : clock - s.wokeAt < GETS_UP));
  }

  // ------------------------------------------------------------ listening

  /** Something can be heard that far away. For whatever is loud by itself. */
  hear(at: Vec, loud: number): void {
    if (loud < LEAST || !this.dozing) return;
    const ring: Ring = { at, loud, time: this.clock, woke: [] };
    let near = 0;
    for (const s of this.sleepers) {
      if (s.wokeAt !== null || !s.body.isActive()) continue;
      const reach = loud * s.hears;
      near = Math.max(near, reach);
      const far = distanceTo(s, at);
      if (far < reach) {
        ring.woke.push(s);
        // It gets slower towards the end, as it does in the picture.
        s.due = Math.min(s.due, this.clock + SPREADS * (1 - Math.sqrt(1 - far / reach)));
      }
      const share = Math.min(1, reach / Math.max(far, 1e-6));
      const before = this.stage(s);
      if (share < STIRS[0] || share < s.near - Math.max(0, this.clock - s.at - LISTENS) / SETTLES) continue;
      Object.assign(s, { near: share, at: this.clock });
      if (this.stage(s) > before && share < 1) this.count.stirs++;
    }
    // Too small for the dogs there are.
    if (near < LEAST) return;
    this.rings.push(ring);
    this.count.knocks++;
    if (this.rings.length > MOST_RINGS) this.rings.shift();
  }

  /** Somebody has given him a poke. */
  nudge(body: Body): void {
    const s = this.sleepers.find((o) => o.body === body);
    if (s && s.wokeAt === null) this.wake(s);
  }

  private meet(contact: Contact): void {
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    if (isGrain(a) || isGrain(b)) return;
    // Most of what touches is at rest, and that is quickly told.
    if (speedOf(a) + speedOf(b) < this.quiet) return;
    const m = contact.getWorldManifold(null);
    if (!m) return;
    // Each end for itself: when a line lands on one and then slaps down on the other, that is two knocks.
    const speeds = m.points.slice(0, contact.getManifold().pointCount).map((p) => {
      const [va, vb] = [a.getLinearVelocityFromWorldPoint(p), b.getLinearVelocityFromWorldPoint(p)];
      return (va.x - vb.x) * m.normal.x + (va.y - vb.y) * m.normal.y;
    });
    if (speeds.some((v) => v > this.quiet)) this.closing.set(contact, speeds);
  }

  private knock(contact: Contact, { normalImpulses }: ContactImpulse): void {
    const speeds = this.closing.get(contact);
    const m = speeds && contact.getWorldManifold(null);
    if (!speeds || !m) return;
    this.closing.delete(contact);
    const [a, b] = [contact.getFixtureA().getBody(), contact.getFixtureB().getBody()];
    // A bounce adds to the push, and not to the noise.
    const bounce = 1 + contact.getRestitution();
    speeds.forEach((v, i) => {
      const push = normalImpulses[i];
      if (v <= this.quiet || !(push > 0)) return;
      // Half of push times speed is the weight times the drop, less what is free of it.
      const work = (0.5 * push * v * (1 - (this.quiet / v) ** 2)) / bounce;
      let all = this.knocks.find((x) => x.a === a && x.b === b);
      if (!all) this.knocks.push((all = { a, b, work: 0, at: [0, 0] }));
      all.work += work;
      all.at[0] += m.points[i].x * work;
      all.at[1] += m.points[i].y * work;
    });
  }

  /** Is that hay, or honey, or anything else that makes no noise? */
  private isSoft(body: Body): boolean {
    const { game } = this;
    const def = game.pieces.find((p) => p.body === body)?.def;
    if (def) return isSoftPiece(def) || Boolean(game.popcorn?.isPopped(body));
    const line = game.drawn.find((d) => bodiesOf(d).includes(body));
    return line !== undefined && (isSoftInk(line.ink) || isSoftClay(line));
  }

  /** What was loud during this step without anything having knocked. */
  private listen(): void {
    const { bells, popcorn, crates, rockets, storm, herd, fires, cannons } = this.game;
    for (const b of bells?.bells ?? []) if (b.since === 0) this.hear(spotOf(b.body), LOUD.bell + LOUD.bellHard * b.hard);
    for (const { burst } of popcorn?.kernels ?? []) if (burst && burst.time === popcorn!.time) this.hear(burst.at, LOUD.corn);
    for (const c of crates?.crates ?? []) if (c.brokenAt !== null && c.brokenAt === crates!.time) this.hear(spotOf(c.body), c.def.skin === 'glass' || c.def.snaps ? LOUD.glass : LOUD.crate);
    for (const r of rockets?.rockets ?? []) {
      if (r.flying && !this.flew.has(r.body)) {
        this.flew.add(r.body);
        this.hear(spotOf(r.body), LOUD.rocket);
      }
      if (r.burst && r.burst.time === rockets!.time) this.hear(r.burst.at, LOUD.bang);
    }
    if (storm?.bolt?.step === storm?.steps && storm?.bolt) this.hear(storm.bolt.at, LOUD.thunder);
    const popped = fires?.count.popped ?? 0;
    if (popped > this.heard.popped) this.hear(fires!.puffs.findLast((p) => p.kind === 'pop')?.at ?? [0, 0], LOUD.balloon);
    const barks = herd?.count.barks ?? 0;
    if (barks > this.heard.barks) for (const d of herd!.dogs) if (d.body.isActive()) this.hear(spotOf(d.body), LOUD.bark);
    const booms = cannons?.count.booms ?? 0;
    // Whichever went off last.
    if (booms > this.heard.booms) this.hear(spotOf(cannons!.cannons.reduce((a, b) => (b.firedAt > a.firedAt ? b : a)).body), LOUD.bang);
    Object.assign(this.heard, { popped, barks, booms });
  }

  // ----------------------------------------------------------- simulation

  before(): void {
    this.closing.clear();
    this.knocks.length = 0;
    for (const s of this.sleepers) {
      const { x, y } = s.body.getLinearVelocity();
      s.was = [x, y];
    }
  }

  /** After a physics step. Once the attempt is over (`running` is false) nobody wakes up any more, but who has goes on barking. */
  after(dt: number, running: boolean): void {
    this.clock += dt;
    if (running) {
      for (const { a, b, work, at } of this.knocks) {
        if (this.isSoft(a) || this.isSoft(b)) continue;
        this.hear([at[0] / work, at[1] / work], Math.sqrt((2 * work) / (STROKE_W * EARTH)));
      }
      this.listen();
      if (this.dozing && Math.floor(this.clock / SNORE) > Math.floor((this.clock - dt) / SNORE)) this.count.snores++;
    }
    for (const s of this.sleepers) {
      if (!s.body.isActive()) continue;
      if (s.wokeAt === null) {
        if (running && (this.clock >= s.due || this.isShaken(s))) this.wake(s);
        continue;
      }
      this.stand(s, dt);
      const since = this.clock - s.wokeAt;
      const passed = (t: number) => since >= t && since - dt < t;
      if (BARKS.some(passed)) this.count.woofs++;
      if (passed(BARKS[0]) && (this.game.level.free || (!running && this.game.status === 'lost'))) this.scatter(s);
      if (this.game.level.free && since > DOZES_OFF && s.body.getLinearVelocity().length() < 0.1 && !this.isWet(s.body)) this.nodOff(s);
    }
  }

  private isWet(body: Body): boolean {
    // He doesn't float, so the pond doesn't keep count of him.
    const [x, y] = spotOf(body);
    return Boolean(this.game.pond?.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) || this.game.geysers?.wets(body));
  }

  private isShaken({ body, was }: Sleeper): boolean {
    const v = body.getLinearVelocity();
    return Math.hypot(v.x - was[0], v.y - was[1]) > JOLT || this.isWet(body);
  }

  private wake(s: Sleeper): void {
    s.wokeAt = this.clock;
    s.due = Infinity;
    shapeSleeper(s.body, s.def, true);
    const v = s.body.getLinearVelocity();
    const g = this.game.world.getGravity();
    const up = Math.sqrt(2 * Math.hypot(g.x, g.y) * JUMP);
    s.body.setLinearVelocity(new Vec2(v.x, Math.max(v.y, up)));
    s.body.setAwake(true);
  }

  /** He gets back on his feet, whichever way up he was. */
  private stand({ body }: Sleeper, dt: number): void {
    if (!body.isAwake()) return;
    const a = Math.atan2(Math.sin(body.getAngle()), Math.cos(body.getAngle()));
    body.setAngularVelocity(Math.abs(a) < 0.01 ? 0 : Math.max(-RIGHTS, Math.min(RIGHTS, -a / (4 * dt))));
  }

  private nodOff(s: Sleeper): void {
    Object.assign(s, { wokeAt: null, near: 0, at: -Infinity, due: Infinity });
    shapeSleeper(s.body, s.def);
    s.body.setAwake(true);
  }

  /** Every hen that is still on the board takes off, away from him. */
  private scatter(s: Sleeper): void {
    const pace = paceIn(this.game.world);
    const { x } = s.body.getPosition();
    this.game.pieces.forEach(({ def, body }, i) => {
      if (!isHen(def) || !body.isDynamic() || !body.isActive()) return;
      const away = body.getPosition().x < x ? -1 : 1;
      // No two of them quite alike.
      const zest = pace * (0.8 + 0.12 * (i % 4));
      body.setLinearVelocity(new Vec2(away * FLUTTER[0] * zest, FLUTTER[1] * zest));
      body.setAwake(true);
    });
  }

  /** For free play: go on from another board, on which the same dogs lie. */
  adopt(old: Hush, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.clock = old.clock;
    Object.assign(this.count, old.count);
    const now = (s: Sleeper) => this.sleepers.filter((o) => heir(s.body) === o.body);
    this.rings.push(...old.rings.map((r) => ({ ...r, woke: r.woke.flatMap(now) })));
    this.heard = { ...old.heard };
    for (const b of old.flew) if (heir(b)) this.flew.add(heir(b)!);
    for (const s of this.sleepers) {
      const was = old.sleepers.find((o) => heir(o.body) === s.body);
      if (!was) continue;
      const { near, at, due, wokeAt } = was;
      Object.assign(s, { near, at, due, wokeAt });
      if (wokeAt !== null) shapeSleeper(s.body, s.def, true);
    }
  }
}

/** Ink that makes no noise. */
export const isSoftInk = (ink: InkChoice): boolean => isRope(ink) || ink === 'honey' || ink === 'balloon';
/** And pieces: hay, which is also what a loose box is made of unless it says otherwise, jelly, and snow. */
export function isSoftPiece({ shape, skin, coat, metal, fixed, breaks, snaps, melts, rocket, lift, pours, bees, lamp, key }: PieceDef): boolean {
  if (metal) return false;
  if (coat === 'snow' || skin === 'snow') return true;
  if (skin) return skin === 'hay';
  return shape.kind === 'box' && !fixed && !breaks && !snaps && !melts && !rocket && !lift && !pours && !bees && !lamp && !key;
}

const isHen = ({ shape, metal, fire, planet, key, firefly, inkDrop, skin }: PieceDef): boolean => shape.kind === 'ball' && !metal && !fire && !planet && !key && !firefly && !inkDrop && (!skin || skin === 'hen' || skin === 'chick');

/** The fastest any part of it can be going: nothing on the board is longer than this from its middle. */
const speedOf = (b: Body): number => (b.isStatic() ? 0 : b.getLinearVelocity().length() + 7 * Math.abs(b.getAngularVelocity()));

const spotOf = (body: Body): Vec => {
  const { x, y } = body.getWorldCenter();
  return [x, y];
};

/** From a spot to the nearest part of him (m), as he lies there. */
function distanceTo({ body, w }: Sleeper, [x, y]: Vec): number {
  const l = body.getLocalPoint(new Vec2(x, y));
  return Math.hypot(Math.max(0, Math.abs(l.x) - w / 2), Math.max(0, LOW * w - l.y, l.y - HIGH * w));
}

// ------------------------------------------------------------------- words

/** How deep he sleeps. */
export const describeNap = (naps: number): string => (naps <= 2 ? 'light sleeper' : naps < 6 ? 'asleep' : naps < 9 ? 'fast asleep' : 'dead to the world');

/** What a screen reader is told about him. */
export function describeHush({ sleepers }: Hush): string {
  const how = ({ def }: Sleeper) => describeNap(def.naps ?? NORMAL).replace('light', 'asleep, a light');
  const where = ({ def: { x, y } }: Sleeper) => `${Math.round(x * 10) / 10} across and ${Math.max(0, Math.round(y * 10) / 10)} up`;
  const who = sleepers.length === 1 ? `A dog is ${how(sleepers[0])}, ${where(sleepers[0])}.` : `${sleepers.length} dogs are asleep: ${sleepers.map((s) => `${where(s)}, ${how(s)}`).join('; and ')}.`;
  return `${who} A knock near him wakes him, and the harder it is, the further off he hears it. Let things down gently, or land them on something soft.`;
}
