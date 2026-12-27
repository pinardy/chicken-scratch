import { AABB, BoxShape, Vec2, testOverlap } from 'planck';
import type { Body, Contact, World } from 'planck';
import { facing } from './animals';
import { HEN } from './crates';
import type { Eggs } from './eggs';
import type { Flood } from './flood';
import { isGrain } from './grain';
import { isMudGrip } from './mud';
import type { PieceDef, Vec } from './types';
import { isTrolley } from './zip';

/**
 * The goat. The engine calls `after` once a physics step is done; levels without a goat never create a Goats at all.
 *
 * The rules, so that a player can plan around them:
 *  - He stands where he stands and is as solid as a shelf. All he minds is what is right in front of him, from his feet to
 *    the top of his head. What is on his back or behind him doesn't bother him, so he makes a good step.
 *  - When something comes there he lowers his horns first, and a moment later butts it, and whatever else has come there by then.
 *    He jumps forward for that, so it has to be quick to get away. After that he needs a breather.
 *  - It flies off the way he faces, halfway between level and straight up: a full-size hen, and all that is lighter, at `butts`
 *    m/s, something four times as heavy half as fast. More than MOST_HENS hens in weight he doesn't bother with. Nor
 *    does he with rope, or what is pinned, pivoted or stuck to the board, or behind something solid.
 *  - He does it once each time a thing comes up to him. What can't get away is left alone after that.
 *  - Up to his belly in a flood he stays where he is, but has other things on his mind.
 *  - One thing gets MOST butts and no more, so every attempt comes to an end. Not so in free play.
 *  - A butt is a knock to an egg, as hard as it makes the egg fly. He harms nobody else.
 */

/** How long the horns are down before he butts (s), and how long he gets his breath back. */
export const TELL = 0.4;
const BREATHER = 1;
/** For how long he can be seen to lunge (s), as part of that. */
export const LUNGE = 0.24;
/** How far in front of his nose things bother him, and how far he gets when he butts, as shares of his length. So what bumps into him doesn't get away. */
const NEAR = 0.2;
const LUNGES = 0.55;
/** Gone for this long (s), a thing that comes back is a new one to him. */
const AWAY = 0.3;
const MOST_HENS = 5;
const MOST = 8;
/** What he butts passes through him for this long at the most (s), so that his own nose is not in the way. */
const PASSING = 0.6;
/** From his middle to his belly, as a share of his length. */
const BELLY = 0.15;
/** For the painter: how much of a hen's flight is shown while nothing moves yet. */
const DOTS = 7;
const DOT_GAP = 0.085;

export interface Goat {
  def: PieceDef;
  body: Body;
  w: number;
  dir: 1 | -1;
  /** What he is up to, and for how long already (s). */
  mood: 'calm' | 'horns' | 'rest';
  since: number;
  /** What he has dealt with, and how long each has been out of his way since (s). */
  done: Map<Body, number>;
  /** The two places that he guards, in his own frame: before his nose, and under his chin. And where he gets at things. */
  guards: BoxShape[];
  reach: BoxShape[];
  /** What has come near while his horns are down. */
  marked: Set<Body>;
}

/** Something on its way out from in front of him. */
interface Shot {
  goat: Goat;
  body: Body;
  left: number;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: Array<{ rope?: unknown; links?: Body[] }>;
  readonly eggs: Eggs | null;
  readonly flood: Flood | null;
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly level: { free?: boolean };
}

/** Which way a thing leaves, in the frame of a goat who faces right. */
const WAY = Math.SQRT1_2;

export class Goats {
  readonly goats: Goat[] = [];
  /** How often one of them has lowered his horns, and has hit something, for the sounds. */
  readonly count = { grumbles: 0, butts: 0 };

  private readonly times = new Map<Body, number>();
  private shots: Shot[] = [];

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (def.shape.kind !== 'goat') continue;
      const { w } = def.shape;
      const dir = facing(def);
      const box = (x0: number, x1: number, y0: number, y1: number) =>
        new BoxShape(((x1 - x0) / 2) * w, ((y1 - y0) / 2) * w, new Vec2(((dir * (x0 + x1)) / 2) * w, ((y0 + y1) / 2) * w));
      const chin = box(0.24, 0.5, -0.42, -0.08);
      const guards = [box(0.5, 0.5 + NEAR, -0.42, 0.3), chin];
      const reach = [box(0.5, 0.5 + LUNGES, -0.42, 0.42), chin];
      this.goats.push({ def, body, w, dir, mood: 'calm', since: 0, done: new Map(), guards, reach, marked: new Set() });
    }
    board.world.on('pre-solve', (c) => {
      if (this.isLeaving(c)) c.setEnabled(false);
    });
  }

  /** True while one of them is in the middle of something. */
  get busy(): boolean {
    return this.goats.some((g) => g.mood !== 'calm');
  }

  /** After a physics step. Once the attempt is over he finishes what he has begun, and starts nothing new. */
  after(dt: number, running: boolean): void {
    this.shots = this.shots.filter((s) => (s.left -= dt) > 0 && s.body.isActive() && this.isNear(s));
    for (const g of this.goats) {
      const front = this.inFront(g);
      for (const [body, away] of g.done) {
        if (front.has(body)) g.done.set(body, 0);
        else if (away + dt > AWAY) g.done.delete(body);
        else g.done.set(body, away + dt);
      }
      g.since += dt;
      if (g.mood === 'horns') for (const body of front.keys()) g.marked.add(body);
      if (g.mood === 'horns' && g.since >= TELL) {
        // What only lies there, out of his way, stays where it is.
        this.butt(g, new Map([...this.inFront(g, g.reach)].filter(([body]) => g.marked.has(body))));
        g.marked.clear();
        this.turn(g, 'rest');
      } else if (g.mood === 'rest' && g.since >= BREATHER) this.turn(g, 'calm');
      if (g.mood === 'calm' && running && !this.isWading(g) && [...front.keys()].some((b) => !g.done.has(b) && this.minds(b))) {
        this.turn(g, 'horns');
        this.count.grumbles++;
      }
    }
  }

  private turn(g: Goat, mood: Goat['mood']): void {
    g.mood = mood;
    g.since = 0;
  }

  private isWading({ body, w }: Goat): boolean {
    return (this.board.flood?.deep ?? 0) > body.getPosition().y - BELLY * w;
  }

  private minds(body: Body): boolean {
    return this.board.level.free || (this.times.get(body) ?? 0) < MOST;
  }

  /** Everything in front of him that he can shift, and all that goes along with it. */
  private inFront(g: Goat, places = g.guards): Map<Body, Body[]> {
    const found = new Map<Body, Body[]>();
    const { world } = this.board;
    const xf = g.body.getTransform();
    const seen = new Set<Body>();
    for (const guard of places) {
      const box = new AABB();
      guard.computeAABB(box, xf, 0);
      world.queryAABB(box, (f) => {
        const b = f.getBody();
        if (!b.isDynamic() || !b.isActive() || f.isSensor() || found.has(b) || !testOverlap(guard, 0, f.getShape(), 0, xf, b.getTransform())) return true;
        if (!this.isOpen(g, b, box, f.getAABB(0))) return true;
        if (seen.has(b)) return true;
        seen.add(b);
        const load = this.loadOf(b);
        if (load) found.set(b, load);
        return true;
      });
    }
    return found;
  }

  /** Is there nothing solid between his chest and the part of it that is in front of him? */
  private isOpen(g: Goat, body: Body, guard: AABB, part: AABB): boolean {
    const mid = (a: number, b: number, c: number, d: number) => (Math.max(a, b) + Math.min(c, d)) / 2;
    const to = new Vec2(
      mid(guard.lowerBound.x, part.lowerBound.x, guard.upperBound.x, part.upperBound.x),
      mid(guard.lowerBound.y, part.lowerBound.y, guard.upperBound.y, part.upperBound.y),
    );
    const from = g.body.getWorldPoint(new Vec2(g.dir * 0.2 * g.w, Math.max(-0.38 * g.w, Math.min(0.25 * g.w, g.body.getLocalPoint(to).y))));
    let open = true;
    if (Vec2.distance(from, to) < 1e-3) return true;
    this.board.world.rayCast(from, to, (f) => {
      const b = f.getBody();
      if (b === g.body || b === body || b.isDynamic() || f.isSensor()) return -1;
      open = false;
      return 0;
    });
    return open;
  }

  /** What has to move for this to move. Null if he can't, or won't, shift it. */
  private loadOf(body: Body): Body[] | null {
    if (isGrain(body)) return null;
    const { honey, drawn } = this.board;
    const all = honey ? honey.clump(body) : [body];
    if (!all) return null;
    let mass = 0;
    for (const b of all) {
      mass += b.getMass();
      if (drawn.some((d) => d.rope && d.links?.includes(b))) return null;
      for (let j = b.getJointList(); j; j = j.next ?? null) if (j.other && !j.other.isDynamic() && !isMudGrip(j.joint!) && !isTrolley(j.joint!)) return null;
    }
    return mass <= MOST_HENS * HEN ? all : null;
  }

  private butt(g: Goat, front: Map<Body, Body[]>): void {
    const gone = new Set<Body>();
    for (const [body, load] of front) {
      g.done.set(body, 0);
      if (gone.has(body) || !this.minds(body)) continue;
      this.times.set(body, (this.times.get(body) ?? 0) + 1);
      const mass = load.reduce((sum, b) => sum + b.getMass(), 0);
      const v = speedFor(g.def, mass) * WAY;
      const out = g.body.getWorldVector(new Vec2(g.dir * v, v));
      for (const b of load) {
        const was = b.getLinearVelocity();
        this.board.eggs?.jolt(b, g.body, [out.x - was.x, out.y - was.y]);
        b.setLinearVelocity(out);
        b.setAngularVelocity(0);
        b.setAwake(true);
        gone.add(b);
        this.shots.push({ goat: g, body: b, left: PASSING });
      }
    }
    if (gone.size) this.count.butts++;
  }

  private isLeaving(c: Contact): boolean {
    if (!this.shots.length) return false;
    const a = c.getFixtureA().getBody();
    const b = c.getFixtureB().getBody();
    return this.shots.some((s) => (s.goat.body === a && s.body === b) || (s.goat.body === b && s.body === a));
  }

  /** Whether it has yet to get clear of him. */
  private isNear({ goat, body }: Shot): boolean {
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      for (let g = goat.body.getFixtureList(); g; g = g.getNext()) if (AABB.testOverlap(f.getAABB(0), g.getAABB(0))) return true;
    }
    return false;
  }

  /** For free play: go on from another board on which the same goats stand. */
  adopt(old: Goats, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const g of this.goats) {
      const was = old.goats.find((o) => twin(o.body) === g.body);
      if (!was) continue;
      Object.assign(g, { mood: was.mood, since: was.since });
      for (const [body, away] of was.done) {
        const now = twin(body);
        if (now) g.done.set(now, away);
      }
      for (const body of was.marked) if (twin(body)) g.marked.add(twin(body)!);
      for (const s of old.shots) {
        const body = s.goat === was && twin(s.body);
        if (body) this.shots.push({ goat: g, body, left: s.left });
      }
    }
  }
}

/** How fast he sends something of this weight off. */
const speedFor = (def: PieceDef, mass: number): number => (def.butts ?? 8) * Math.min(1, Math.sqrt(HEN / mass));

/** The first bit of the way that a hen on level ground in front of him would go. */
export function goatDots({ def, body, dir, w }: Goat, gravity: number, aside = 0): Vec[] {
  const v = speedFor(def, HEN) * WAY;
  const from = body.getWorldPoint(new Vec2(dir * 0.62 * w, -0.05 * w));
  const out = body.getWorldVector(new Vec2(dir * v, v));
  return Array.from({ length: DOTS }, (_, i): Vec => {
    const t = (i + 1) * DOT_GAP;
    return [from.x + out.x * t + (aside * t * t) / 2, from.y + out.y * t + (gravity * t * t) / 2];
  });
}

/** What a screen reader is told about them. */
export function describeGoats({ goats }: Goats): string {
  return goats.map((g) => `A goat facing ${g.dir < 0 ? 'left' : 'right'} butts what comes close in front of him up and away.`).join(' ');
}
