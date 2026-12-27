import { PolygonShape, Vec2 } from 'planck';
import type { Body, Contact, World } from 'planck';
import type { DrawnShape } from './engine';
import type { Fires } from './fire';
import type { Followers } from './followers';
import type { Herd } from './herd';
import { FLIGHT } from './foxes';
import { dist, nearestOnPath } from './geometry';
import { isGrain } from './grain';
import { closingSpeed } from './knocks';
import { paceIn } from './moon';
import type { Pond } from './pond';
import { bodiesOf } from './stroke';
import type { PieceDef, Vec } from './types';
import type { Fox, Yard } from './yard';

/**
 * Bee hives. The engine calls `before` as one of the last things ahead of a physics step; levels without a hive never create a Bees
 * at all.
 *
 * The rules, so that a player can plan around them:
 *  - Whatever knocks against the hive harder than a gentle touch brings the swarm out: a dot, a hen, a bale. So does a knock on what already lies
 *    against it. A moment later it is on its way, and after `bees` seconds it turns back. It can be woken again once it is home, though no more than MOST times in an attempt,
 *    so that every attempt comes to an end. Not so in free play.
 *  - It goes for the nearest hen, chick or fox, whoever did the knocking, and sticks to that one. It flies in a straight line, through everything.
 *  - It comes up behind a bird and pushes her along, to the left or to the right: away from where it came from. That takes her along the
 *    flat and up a slope of 20 degrees, but not over a step, and never faster than SHOVE. It does nobody any other harm.
 *  - Two swarms don't pull at the same bird: the one that gets to her last takes over, and the other goes home.
 *  - A chick on its own feet runs from it. A fox runs off for good, however big he is, and then the swarm looks for somebody else.
 *  - Honey beats everything. As long as there is any on the board, dry and wherever it is, that is where the swarm goes.
 *  - Who is in the water is safe from it. A hive in the water stays shut, and so does one with something burning next to it: smoke makes
 *    bees sleepy.
 */

/** How fast something has to be (m/s) for the bees to mind, and for how long they are stirred before they come out (s). */
const KNOCK = 1.2;
export const STIR = 0.35;
/** Their speed (m/s), and how fast they get there (m/s^2). */
const FLY = 5;
const WING = 18;
/** How hard they push (m/s^2, gravity being 10), and the speed at which they stop pushing (m/s), or nearly. */
const PUSH = 4.2;
export const SHOVE = 2.4;
const EASE = 0.5;
/** They keep this far (m) from her feathers, push from this close to that place, and have lost her when it is as far as this. */
const GAP = 0.32;
const CLOSE = 0.7;
const LOST = 1.8;
/** How close a fire has to be for them to be too sleepy (m). */
const SMOKE = 1;
/** A bird with this much of her under water is out of their reach. */
const UNDER = 0.6;
const MOST = 6;
/** One hum of theirs lasts this long (s), and then comes the next. */
const HUM = 0.5;

export interface Hive {
  def: PieceDef;
  body: Body;
  /** Where the swarm lives. */
  home: Vec;
  /** At home, about to come out, after somebody, or on its way back. */
  mood: 'home' | 'stirred' | 'out' | 'back';
  /** Seconds since it has been in that mood. */
  since: number;
  /** Where the swarm is and was a step ago, and its speed. */
  at: Vec;
  prev: Vec;
  v: Vec;
  /** Whom it is after, or what honey it has smelt. */
  prey: Victim | null;
  lure: Vec | null;
  /** Which way it pushes: 1 = right, -1 = left. And whether it is close enough to. */
  way: 1 | -1;
  there: boolean;
  times: number;
}

interface Victim {
  body: Body;
  /** From its middle to its edge (m). */
  r: number;
  fox?: Fox;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly yard: Yard | null;
  readonly pond: Pond | null;
  readonly fires: Fires | null;
  readonly followers: Followers | null;
  readonly herd: Herd | null;
  readonly bubbles: { holds(body: Body): boolean } | null;
  readonly level: { free?: boolean };
}

const isBird = ({ shape, metal, fire, planet, key, firefly, inkDrop, skin = 'hen' }: PieceDef) => shape.kind === 'ball' && !metal && !fire && !planet && !key && !firefly && !inkDrop && (skin === 'hen' || skin === 'chick');

export class Bees {
  readonly hives: Hive[] = [];
  /** Foxes who have run off, for the painter (see render/fox.ts). */
  readonly runaways: Fox[] = [];
  /** For the sounds: how often a swarm has come out, how much it has hummed, and how often it got to a bird or a fox. */
  readonly count = { swarms: 0, swarmHums: 0, swarmed: 0, foxStung: 0 };

  /** Seconds of simulation. */
  clock = 0;

  /** Hives that have had a knock in the last step. */
  private readonly knocked = new Set<Hive>();
  /** One hum is on until then, by `clock`. */
  private hushed = 0;

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (!def.bees) continue;
      const { x, y } = body.getPosition();
      this.hives.push({ def, body, home: [x, y], mood: 'home', since: Infinity, at: [x, y], prev: [x, y], v: [0, 0], prey: null, lure: null, way: 1, there: false, times: 0 });
    }
    board.world.on('begin-contact', (c) => this.feel(c));
  }

  /** True while a swarm is out, or a fox can be seen running from one. */
  get busy(): boolean {
    return this.hives.some((h) => h.mood !== 'home') || this.runaways.some((f) => f.scare!.since < FLIGHT);
  }

  // --------------------------------------------------------------- choosing

  /** Whom the swarm would go for now, or the honey that would keep it from that. */
  aim(h: Hive): { prey: Victim | null; lure: Vec | null } {
    const lure = this.honeyFor(h.at);
    return { prey: lure ? null : this.nearest(h.at), lure };
  }

  /** Everybody they mind, as of now: an egg may have hatched. */
  private victims(): Victim[] {
    const all: Victim[] = [];
    for (const { def, body } of this.board.pieces) if (isBird(def) && def.shape.kind === 'ball') all.push({ body, r: def.shape.r });
    for (const fox of this.board.yard?.foxes ?? []) all.push({ body: fox.body, r: fox.def.shape.kind === 'fox' ? fox.def.shape.w / 2 : 0, fox });
    for (const { body, w } of [...(this.board.herd?.dogs ?? []), ...(this.board.herd?.sheep ?? [])]) all.push({ body, r: w / 2 });
    return all;
  }

  private nearest(at: Vec): Victim | null {
    let best: Victim | null = null;
    let least = Infinity;
    for (const v of this.victims()) {
      if (!this.isOpen(v)) continue;
      const { x, y } = v.body.getPosition();
      const d = dist(at, [x, y]) - v.r;
      if (d < least) [best, least] = [v, d];
    }
    return best;
  }

  private isOpen({ body, fox }: Victim): boolean {
    return body.isActive() && !fox?.scare?.fled && !this.board.bubbles?.holds(body) && (this.board.pond?.sunk(body) ?? 0) < UNDER;
  }

  /** The nearest spot on any honey that isn't in the water. */
  private honeyFor(at: Vec): Vec | null {
    let best: Vec | null = null;
    for (const d of this.board.drawn) {
      if (d.ink !== 'honey' || d.gone) continue;
      for (const body of bodiesOf(d)) {
        // Burnt in two, its outline is no longer that of the line.
        const l = body.getLocalPoint(new Vec2(...at));
        const w = d.links ? body.getWorldCenter() : body.getWorldPoint(new Vec2(...nearestOnPath([l.x, l.y], d.points)));
        const spot: Vec = [w.x, w.y];
        if (!this.isWet(spot) && (!best || dist(at, spot) < dist(at, best))) best = spot;
      }
    }
    return best;
  }

  private isWet([x, y]: Vec): boolean {
    return Boolean(this.board.pond?.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h));
  }

  /** Which way a chick on its own feet runs, if there is a swarm behind it. */
  private flees(body: Body): 1 | -1 | null {
    return this.hives.find((h) => h.mood === 'out' && h.there && h.prey?.body === body)?.way ?? null;
  }

  // ---------------------------------------------------------------- knocks

  private feel(contact: Contact): void {
    const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
    if (fa.isSensor() || fb.isSensor()) return;
    const [a, b] = [fa.getBody(), fb.getBody()];
    if (isGrain(a) || isGrain(b)) return;
    // What already lies against the hive passes a knock on.
    const hive = this.hives.find((h) => h.mood === 'home' && [a, b].some((x) => x === h.body || (x.isDynamic() && touches(x, h.body))));
    if (!hive || ![a, b].some((x) => x !== hive.body && x.isDynamic())) return;
    if ((closingSpeed(contact) ?? 0) >= KNOCK * paceIn(this.board.world)) this.knocked.add(hive);
  }

  /** Something other than a knock has shaken this hive, if it is one: lightning. */
  shake(body: Body): void {
    const hive = this.hives.find((h) => h.body === body);
    if (hive) this.knocked.add(hive);
  }

  /** Whether they put up with it. */
  private isCalm(h: Hive): boolean {
    return (h.times >= MOST && !this.board.level.free) || this.isWet(h.home) || Boolean(this.board.fires?.warms(h.body, SMOKE));
  }

  // ----------------------------------------------------------------- flying

  /** Ahead of a physics step. Once the attempt is over (`running` is false) they all go home. */
  before(dt: number, running: boolean): void {
    this.clock += dt;
    const { followers } = this.board;
    if (followers) followers.scared ??= (body) => this.flees(body);
    if (this.board.herd) this.board.herd.scared ??= (body) => this.flees(body);
    for (const f of this.runaways) {
      // Not in the step he left in, as the solver still holds on to what touched him then.
      if (f.body.isActive()) leave(f.body);
      f.scare!.since += dt;
    }
    for (const h of this.hives) {
      h.since += dt;
      h.prev = h.at;
      if (h.mood === 'home') {
        if (running && this.knocked.has(h) && !this.isCalm(h)) this.turn(h, 'stirred');
        continue;
      }
      if (!running && h.mood !== 'back') this.turn(h, 'back');
      if (h.mood === 'stirred') {
        if (h.since < STIR) continue;
        this.turn(h, 'out');
        h.times++;
        this.count.swarms++;
      }
      if (this.clock >= this.hushed) {
        this.hushed = this.clock + HUM;
        this.count.swarmHums++;
      }
      if (h.mood === 'out' && (h.since >= h.def.bees! || !this.chase(h, dt))) this.turn(h, 'back');
      if (h.mood === 'back' && this.fly(h, h.home, [0, 0], dt) < 0.1) {
        this.turn(h, 'home');
        h.at = h.home;
      }
    }
    this.knocked.clear();
  }

  private turn(h: Hive, mood: Hive['mood']): void {
    Object.assign(h, { mood, since: 0, prey: null, lure: null, there: false });
    if (mood === 'home') h.v = [0, 0];
  }

  /** One step after whatever they are after. False if there is nothing. */
  private chase(h: Hive, dt: number): boolean {
    h.lure = this.honeyFor(h.at);
    if (h.lure) {
      h.prey = null;
      h.there = false;
      this.fly(h, h.lure, [0, 0], dt);
      return true;
    }
    if (!h.prey || !this.isOpen(h.prey)) {
      h.prey = this.nearest(h.at);
      if (!h.prey) return false;
      h.there = false;
      h.way = h.prey.body.getPosition().x < h.at[0] ? -1 : 1;
    }
    const { body, r, fox } = h.prey;
    const { x, y } = body.getPosition();
    if (fox) {
      if (this.fly(h, [x, y], [0, 0], dt) < r) this.scareOff(fox);
      return true;
    }
    // Only if she is well past them do they push her back the other way.
    if (!h.there && (x - h.at[0]) * h.way < -r) h.way = h.way === 1 ? -1 : 1;
    const v = body.getLinearVelocity();
    const off = this.fly(h, [x - h.way * (r + GAP), y], [v.x, v.y], dt);
    if (off < CLOSE && !h.there) {
      this.count.swarmed++;
      for (const o of this.hives) if (o !== h && o.there && o.prey?.body === body) this.turn(o, 'back');
    }
    h.there = off < (h.there ? LOST : CLOSE);
    if (!h.there) return true;
    const push = PUSH * Math.min(1, Math.max(0, SHOVE - v.x * h.way) / EASE);
    body.applyForceToCenter(new Vec2(h.way * push * body.getMass(), 0), true);
    return true;
  }

  /** One step towards a place that moves this fast itself. Tells how far off it still is. */
  private fly(h: Hive, to: Vec, along: Vec, dt: number): number {
    const [dx, dy] = [to[0] - h.at[0], to[1] - h.at[1]];
    const far = Math.hypot(dx, dy);
    // They slow down in time, and keep up with what they are after once they are there.
    const pace = Math.min(FLY, 5 * far) / Math.max(far, 1e-6);
    let want: Vec = [dx * pace + along[0], dy * pace + along[1]];
    const speed = Math.hypot(...want);
    if (speed > FLY) want = [(want[0] * FLY) / speed, (want[1] * FLY) / speed];
    const [ax, ay] = [want[0] - h.v[0], want[1] - h.v[1]];
    const share = Math.min(1, (WING * dt) / Math.max(Math.hypot(ax, ay), 1e-6));
    h.v = [h.v[0] + ax * share, h.v[1] + ay * share];
    h.at = [h.at[0] + h.v[0] * dt, h.at[1] + h.v[1] * dt];
    return far;
  }

  private scareOff(fox: Fox): void {
    // The same way out as from high water (flood.ts).
    this.count.foxStung++;
    if (fox.scare) Object.assign(fox.scare, { fled: true, since: 0 });
    else {
      fox.scare = { left: 0, since: 0, shaken: true, fled: true, recent: [], riding: new Set(), landed: Infinity };
      this.runaways.push(fox);
    }
  }

  /** For free play: go on from another board, on which the same hives stand. */
  adopt(old: Bees, twin: (body: Body) => Body | undefined): void {
    this.clock = old.clock;
    this.hushed = old.hushed;
    Object.assign(this.count, old.count);
    for (const f of old.runaways) {
      const fox = this.board.yard?.foxes.find((g) => g.body === twin(f.body));
      if (fox) this.runaways.push(fox);
    }
    for (const h of this.hives) {
      const was = old.hives.find((o) => twin(o.body) === h.body);
      if (!was) continue;
      const { mood, since, at, prev, v, lure, way, there, times } = was;
      const body = was.prey && twin(was.prey.body);
      const prey = this.victims().find((o) => o.body === body) ?? null;
      Object.assign(h, { mood, since, at, prev, v, lure, way, there: there && prey !== null, times, prey });
    }
  }
}

function touches(a: Body, b: Body): boolean {
  for (let e = a.getContactList(); e; e = e.next ?? null) if (e.other === b && e.contact.isTouching()) return true;
  return false;
}

/** Whatever lay on him has nothing under it any more. */
function leave(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  body.setActive(false);
}

// ------------------------------------------------------------------- shape

/** A straw skep on its board, for a hive one unit wide and one tall, centred: what it looks like and what things bump into. */
const SKEP: Vec[] = [[-0.42, -0.4], [0.42, -0.4], [0.44, -0.12], [0.37, 0.16], [0.23, 0.38], [0.07, 0.48], [0, 0.5], [-0.07, 0.48], [-0.23, 0.38], [-0.37, 0.16], [-0.44, -0.12]];
const STAND: Vec[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, -0.39], [-0.5, -0.39]];

export function hiveParts({ shape }: PieceDef): { skep: Vec[]; stand: Vec[] } {
  const [w, h] = shape.kind === 'box' ? [shape.w, shape.h] : [1, 1];
  const sized = (pts: Vec[]) => pts.map(([x, y]): Vec => [x * w, y * h]);
  return { skep: sized(SKEP), stand: sized(STAND) };
}

export function shapeHive(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  for (const pts of Object.values(hiveParts(def))) body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), ...mat });
}

/** What a screen reader is told about them. */
export function describeBees({ hives }: Bees): string {
  return hives.map(({ def }) => `Bump into the bee hive, and for ${def.bees} ${def.bees === 1 ? 'second' : 'seconds'} the bees push the nearest bird along, away from them. They would rather have honey.`).join(' ');
}
