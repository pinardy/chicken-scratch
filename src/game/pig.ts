import type { Body, World } from 'planck';
import { facing, pigParts } from './animals';
import type { DrawnShape } from './engine';
import { Legs, TWIG, isOnFeet, shapeWalker, type Build, type Walker } from './legs';
import { weightIn } from './moon';
import type { Oneways } from './oneway';
import type { Cond, PieceDef } from './types';

/**
 * The pig. The engine calls `before` and `after` around every physics step; levels without a pig never create a Pigs at all.
 *
 * The rules, so that a player can plan around them:
 *  - He smells all the corn there is, and goes for the nearest that he can walk to. If there is none he can get to, he goes for the one that
 *    he gets closest to, under it if it hangs too high, and waits there for as long as it takes.
 *  - He walks up slopes and steps no higher than his knee, and over a line that lies flat. Whatever stands higher is in his way, and so is a
 *    gap that he couldn't step across, or a drop deeper than his knee. He never jumps.
 *  - He is polite: he stops short of anything in his way that weighs as much as TWIG metres of line, birds included, and never pushes it. So
 *    a fence only has to stand up by itself. What is lighter he walks into, and mostly over.
 *  - Corn that his snout gets to is gone half a second later, and then he chews for a moment before he goes on.
 *  - He is as solid as a shelf, always stays on his feet, and has a hollow back: what lies there rides along. He hurts nobody.
 *  - He walks on his own four feet. On ice and in the air he goes wherever he is taken. Water he walks through, however deep it is.
 *
 * How his legs work is in legs.ts.
 */

const TALL = 0.57;
const NOSE = 0.5;
const SOLE = 0.3;
const BUILD: Build = { knee: 0.15, tall: TALL, stride: 0.3, foot: 0.22, toe: 0.34, nose: NOSE, sole: SOLE };

/** How often he looks where he can go (steps), and how far (m). */
const LOOK = 6;
const FAR = 12;
/** He has arrived when he is this close to where he wants to be (m). */
const NEAR = 0.03;
/** Another corn has to be nearer by this much (m) before he changes his mind. */
const FICKLE = 0.4;

/** How sharply he sets off and stops (m/s^2): gently enough for a hen on his back. */
const PULL = 2;
const BRAKE = 2.5;
const CREEP = 0.15;
/** How long he takes to turn round (s), to bite, and to chew. */
export const TURN = 0.25;
export const BITE = 0.5;
const CHEW = 0.7;
/** He is used up after so many turns without a bite, so that every attempt comes to an end. */
const MOST_TURNS = 12;
/** Getting less far than this (m) in this time (s) he is stuck, and gives up until something changes. That often at the most. */
const STUCK = 0.03;
const STUCK_TIME = 0.6;
const MOST_TRIES = 8;

export interface Pig extends Walker {
  def: PieceDef;
  /** Metres walked, for his step. */
  walked: number;
  /** The corn he has his mind on, whether he can get there, and where he wants his snout to be. */
  corn: PieceDef | null;
  able: boolean;
  to: number;
  /** Seconds left of turning round, how long he has been biting, and seconds left of chewing. */
  turning: number;
  biting: number;
  chewing: number;
  turns: number;
  tries: number;
  /** Where he was a while ago, and when. */
  mark: { x: number; at: number };
  /** What it looked like when he gave up. */
  stuck: string | null;
}

interface Corn {
  def: PieceDef;
  body: Body;
  readonly r: number;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly honey: { clump(body: Body): Body[] | null } | null;
  readonly oneways: Oneways | null;
  readonly level: { win: Cond[]; free?: boolean };
}

/** What there is to one side of him. */
interface Way {
  /** How far his snout can get, and all the corn on the way there, with where his snout meets it. */
  end: number;
  corn: Array<{ corn: Corn; at: number }>;
}

/** (Re)build him for the way he is facing. */
export function shapePig(body: Body, def: PieceDef, dir: 1 | -1 = facing(def)): void {
  if (def.shape.kind === 'pig') shapeWalker(body, def, def.shape.w, pigParts(def.shape.w, dir));
}

export class Pigs {
  readonly pigs: Pig[] = [];
  /** For the sounds: how often one has set off for some corn, taken a bite, and swallowed. */
  readonly count = { oinks: 0, bites: 0, meals: 0 };
  /** Corn that a goal is about, and that a pig has eaten. */
  robbed: PieceDef | null = null;

  private readonly corn: Corn[] = [];
  private readonly eaten = new Set<Body>();
  /** What the goals want to be touched. */
  private readonly wanted: Set<string>;
  private readonly weight: number;
  /** Physics steps, and seconds. */
  private steps = 0;
  private time = 0;
  private readonly legs: Legs;

  constructor(private readonly board: Board) {
    const { world, pieces, level } = board;
    this.weight = weightIn(world);
    this.wanted = new Set(level.win.flatMap((c) => (c.type === 'not' || c.type === 'eaten' || c.type === 'popped' ? [] : 'b' in c ? [c.a, c.b] : [c.a])));
    for (const { def, body } of pieces) {
      if (def.shape.kind === 'star') this.corn.push({ def, body, r: def.shape.r });
      if (def.shape.kind !== 'pig') continue;
      this.pigs.push({
        def, body, w: def.shape.w, dir: facing(def), pace: 0, stands: true, walked: 0, corn: null, able: false, to: def.x, turning: 0,
        biting: 0, chewing: 0, turns: 0, tries: 0, mark: { x: def.x, at: 0 }, stuck: null,
      });
    }
    this.legs = new Legs(board, this.pigs, () => BUILD);
  }

  /** Popcorn is corn to him (popcorn.ts). It can be on the move, and get bigger. */
  smell({ def, body }: { def: PieceDef; body: Body }): void {
    this.corn.push({ def, body, get r() { return body.getFixtureList()!.getShape().getRadius(); } });
  }

  isEaten(body: Body): boolean {
    return this.eaten.has(body);
  }

  /** How much of it is left, 0..1. For the painter. */
  leftOf(body: Body): number {
    if (this.eaten.has(body)) return 0;
    const bites = this.pigs.filter((p) => p.biting && this.corn.some((c) => c.body === body && c.def === p.corn));
    return bites.length ? 1 - Math.max(...bites.map((p) => p.biting)) / BITE : 1;
  }

  /** True while one of them is up to something, also if nothing moves just now. */
  get busy(): boolean {
    return this.pigs.some((p) => p.turning || p.biting || p.chewing || p.pace);
  }

  /** Ahead of a physics step: make up their minds. Once the attempt is over they stop where they are. */
  before(dt: number, running: boolean): void {
    this.time += dt;
    const look = this.steps++ % LOOK === 0 && this.legs.stirs(this.busy);
    for (const p of this.pigs) {
      if (!p.body.isActive()) continue;
      p.stands = !p.body.isAwake() ? p.stands : isOnFeet(p);
      this.legs.tilt(p, dt);
      if (!running) {
        p.pace = p.turning = p.biting = p.chewing = 0;
        continue;
      }
      if (p.chewing) p.chewing = Math.max(0, p.chewing - dt);
      this.munch(p, dt);
      if (look && !p.biting && !p.turning) this.think(p);
      this.go(p, dt);
    }
  }

  after(dt: number): void {
    for (const p of this.pigs) if (p.stands && p.pace) p.walked += Math.abs(p.body.getLinearVelocity().x) * dt;
  }

  // --------------------------------------------------------------- walking

  private go(p: Pig, dt: number): void {
    const was = p.pace;
    let wish = 0;
    const room = (p.to - this.snout(p)) * p.dir;
    if (p.turning) {
      p.turning = Math.max(0, p.turning - dt);
      if (!p.turning) {
        p.dir = p.dir === 1 ? -1 : 1;
        shapePig(p.body, p.def, p.dir);
        p.body.setAwake(true);
        this.think(p);
      }
    } else if (p.corn && !p.biting && !p.chewing && p.stuck === null && (p.turns < MOST_TURNS || this.board.level.free) && room > NEAR) {
      wish = Math.min(p.def.trots ?? 1.2, Math.max(CREEP, Math.sqrt(2 * BRAKE * this.weight * room)));
    }
    if (p.stands) p.pace = wish > was ? Math.min(wish, was + PULL * this.weight * dt) : Math.max(wish, was - 2 * BRAKE * dt);
    else p.pace = 0;
    if (!p.pace) {
      p.mark = { x: p.body.getPosition().x, at: this.time };
      return;
    }
    p.body.setAwake(true);
    const { x } = p.body.getPosition();
    if (Math.abs(x - p.mark.x) > STUCK) p.mark = { x, at: this.time };
    else if (this.time - p.mark.at > STUCK_TIME) {
      p.stuck = this.mood(p);
      p.tries++;
      p.pace = 0;
    }
  }

  private snout({ body, dir, w }: Pig): number {
    return body.getPosition().x + dir * NOSE * w;
  }

  /** What he has his mind on, and what he is up against. */
  private mood(p: Pig): string {
    return this.legs.around(p, `${p.corn?.id} ${p.dir} ${Math.round(p.to * 6)}`);
  }

  // -------------------------------------------------------------- deciding

  /** Before anything moves: where he would go as things are now, whether there is corn at the end of it, and where his snout is. */
  plan(p: Pig): { from: number; to: number; able: boolean } | null {
    const was = { ...p };
    this.think(p);
    const { corn, to, able, turning } = p;
    Object.assign(p, was);
    const dir = turning ? -p.dir : p.dir;
    const from = p.body.getPosition().x + dir * NOSE * p.w;
    return corn && (to - from) * dir > 0.3 ? { from, to, able } : null;
  }

  /** Which corn he wants, and how near he gets to it. */
  private think(p: Pig): void {
    if (!p.stands || (p.turns >= MOST_TURNS && !this.board.level.free)) return;
    const all = this.corn.filter((c) => !this.eaten.has(c.body) && c.body.isActive());
    const { x } = p.body.getPosition();
    const had = p.corn;
    p.corn = null;
    if (!all.length) return;
    const ways = { 1: this.scout(p, 1, all), [-1]: this.scout(p, -1, all) } as Record<1 | -1, Way>;
    let best = Infinity;
    let dir: 1 | -1 = p.dir;
    const likes = (corn: Corn) => (corn.def === had ? FICKLE : 0);
    for (const d of [p.dir, -p.dir as 1 | -1]) {
      for (const { corn, at } of ways[d].corn) {
        const far = Math.max(0, (at - x) * d - NOSE * p.w) + (d === p.dir ? 0 : 0.01) - likes(corn);
        if (far < best) [best, p.corn, p.able, p.to, dir] = [far, corn.def, true, at, d];
      }
    }
    if (!p.corn) {
      p.able = false;
      for (const corn of all) {
        const cx = corn.body.getPosition().x;
        // Right above him, there is nothing in turning round.
        const d = Math.abs(cx - x) < 0.3 * p.w ? p.dir : cx < x ? -1 : 1;
        // Right under it, or as near as that.
        const under = cx + d * NOSE * p.w;
        const to = d === 1 ? Math.min(ways[1].end, under) : Math.max(ways[-1].end, under);
        // How near he would get, and only then how far it is.
        const far = Math.max(0, (cx - to) * d) + 0.01 * Math.abs(cx - x) - likes(corn);
        if (far < best) [best, p.corn, p.to, dir] = [far, corn.def, to, d];
      }
    }
    if (dir !== p.dir) {
      if ((p.to - x) * dir - NOSE * p.w <= NEAR && !p.able && had === p.corn) return;
      p.turning = TURN;
      p.turns++;
    }
    if (p.stuck !== null && p.tries < MOST_TRIES && p.stuck !== this.mood(p)) p.stuck = null;
    // So that he can be heard once he goes, and not while his plan is looked at.
    if (p.corn !== had && p.able && this.time) this.count.oinks++;
  }

  /** How far he gets that way, and what he smells on it. */
  private scout(p: Pig, dir: 1 | -1, all: Corn[]): Way {
    const { w, body } = p;
    const nose = body.getPosition().x + dir * NOSE * w;
    const corn: Way['corn'] = [];
    const found = new Set<Corn>();
    // What he stands over already, and then all the way along.
    const { end, stop } = this.legs.scout(p, dir, FAR, (from, to, y) => {
      for (const c of all) {
        if (found.has(c)) continue;
        const q = c.body.getPosition();
        const dx = Math.max(Math.min(from, to) - q.x, 0, q.x - Math.max(from, to));
        const dy = Math.max(y - q.y, 0, q.y - (y + TALL * w));
        if (dx * dx + dy * dy > c.r * c.r) continue;
        found.add(c);
        // In front of him his snout gets to the edge of it. What he stands over is for him to turn to.
        const edge = q.x - dir * Math.sqrt(c.r * c.r - dy * dy) * 0.6;
        corn.push({ corn: c, at: dir === 1 ? Math.max(nose, edge) : Math.min(nose, edge) });
      }
    });
    return { end, corn: stop === 'drop' ? corn.filter((c) => (c.at - end) * dir <= 0) : corn };
  }

  // ---------------------------------------------------------------- eating

  private munch(p: Pig, dt: number): void {
    const corn = !p.turning && !p.chewing && this.corn.find((c) => !this.eaten.has(c.body) && c.body.isActive() && this.reaches(p, c));
    if (!corn) {
      p.biting = 0;
      return;
    }
    if (!p.biting) this.count.bites++;
    p.corn = corn.def;
    p.able = true;
    p.stuck = null;
    p.biting += dt;
    if (p.biting < BITE) return;
    this.eaten.add(corn.body);
    corn.body.setActive(false);
    if (this.wanted.has(corn.def.id)) this.robbed ??= corn.def;
    this.count.meals++;
    Object.assign(p, { biting: 0, chewing: CHEW, corn: null, turns: 0 });
  }

  /** Is it at his snout? He gets at what is before his feet as well. */
  private reaches({ body, w, dir }: Pig, { body: corn, r }: Corn): boolean {
    const { x, y } = body.getLocalPoint(corn.getPosition());
    const along = x * dir;
    const dx = Math.max(0.15 * w - along, 0, along - (NOSE * w + 0.02));
    const dy = Math.max(-SOLE * w - y, 0, y - (TALL - SOLE) * w);
    return dx * dx + dy * dy < r * r;
  }

  /** For free play: go on from another board on which the same pigs stand. */
  adopt(old: Pigs, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    this.time = old.time;
    for (const p of this.pigs) {
      const was = old.pigs.find((o) => twin(o.body) === p.body);
      if (!was) continue;
      const { pace, stands, walked, biting, chewing, turning, dir } = was;
      const corn = old.corn.find((c) => c.def === was.corn);
      const now = corn && heir(corn.body);
      Object.assign(p, { pace, stands, walked, chewing, corn: this.corn.find((c) => c.body === now)?.def ?? null, mark: { x: p.body.getPosition().x, at: this.time } });
      if (p.corn) Object.assign(p, { biting, turning, able: was.able, to: was.to });
      if (dir !== p.dir) shapePig(p.body, p.def, (p.dir = dir));
    }
  }
}

/** What a screen reader is told about them. */
export function describePigs({ pigs }: Pigs): string {
  const [who, does] = pigs.length === 1 ? ['A pig', 'trots to the nearest corn he can walk to and eats it. He'] : [`${pigs.length} pigs`, 'trot to the nearest corn they can walk to and eat it. They'];
  return `${who} ${does} won\u2019t climb over anything higher than a knee, nor push away anything heavier than ${TWIG} metres of line.`;
}
