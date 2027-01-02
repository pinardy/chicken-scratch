import type { Body } from 'planck';
import { birdOf, type Bird } from './fire';
import { FLIGHT } from './foxes';
import type { Pond } from './pond';
import { BOARD_W, type LevelDef, type PieceDef, type Rect } from './types';
import type { Fox, Yard } from './yard';

/**
 * High water: a pond as wide as the board that comes up from the floor. The engine calls `before` ahead of the pond in every
 * physics step; levels without a `flood` never create one. What floats and what sinks is up to the pond (pond.ts), which only
 * has a surface here that moves.
 *
 * The rules, so that a player can plan around them:
 *  - It starts so many seconds after the first shape, comes up steadily, and stops at its mark. It gets everywhere: walls don't hold it back.
 *  - What floats goes up with it. What doesn't stays where it is, as in any pond, and nothing is carried sideways.
 *  - Hens can't swim. One who is all the way under for longer than she can hold her breath ends the attempt. So does a chick, or an egg.
 *  - Water weighs nothing on a button, and it doesn't go down burrows.
 *  - A boat keeps its inside dry as long as some of it is out of the water. Held all the way under, it holds no air.
 *  - It puts out fires, as ponds do, and lanterns, for good. What is dry in a boat stays alight.
 *  - Foxes hate it. Once it is up to his belly, a fox runs off for good, however big he is.
 *  - Crows fly off when it gets to their perch, and a goat who stands in it up to his belly butts nothing any more.
 *  - Ponds that are there already disappear in it.
 */

/** How long a bird can hold its breath (s). */
export const BREATH = 2;
/** This much of it has to be in the water before it has to (share of its outline). A ball stands in for a bird here, so not quite all. */
const UNDER = 0.97;
/** How deep a fox can stand, as a share of his length. */
const BELLY = 0.2;
/** The water can be heard this often (s) while it rises, and ticks off the last few seconds before that. */
const GURGLE = 2.6;
export const DRIPS = 3;

const STEPS = 60;

interface Lungs {
  body: Body;
  bird: Bird;
  /** Seconds under water. */
  held: number;
}

export class Flood {
  /** How deep it is now (m), and how deep it was a step ago, for smooth painting. */
  deep = 0;
  was = 0;
  readonly to: number;
  readonly speed: number;
  /** Seconds from the first shape to when it starts to rise. */
  readonly after: number;
  /** Everything that has to breathe. */
  readonly lungs: Lungs[] = [];
  /** The first to run out of breath ends the attempt, so there is only ever one. */
  drowned: Lungs | null = null;
  /** Foxes who have run off, other than those who lose their nerve (foxes.ts), for the painter. */
  readonly runaways: Fox[] = [];
  /** How often each of these has happened, for the sounds. */
  readonly count = { ticks: 0, gurgles: 0, gulps: 0, bolts: 0, snuffed: 0 };

  private steps = 0;
  private readonly rect: Rect = { x: 0, y: 0, w: BOARD_W, h: 0 };
  private readonly ponds: Rect[];
  private readonly lamps: Array<{ body: Body; out: boolean }>;

  constructor(
    { to, speed, after = 0 }: NonNullable<LevelDef['flood']>,
    private readonly pond: Pond,
    pieces: Array<{ def: PieceDef; body: Body }>,
    private readonly yard: Yard | null,
    free = false,
  ) {
    this.to = to;
    this.speed = speed;
    this.after = after;
    this.ponds = [...pond.water];
    this.lamps = pieces.filter((p) => p.def.lamp).map(({ body }) => ({ body, out: false }));
    if (free) return;
    for (const { def, body } of pieces) {
      const bird = birdOf(def);
      if (bird && body.isDynamic()) this.lungs.push({ body, bird, held: 0 });
    }
  }

  // --------------------------------------------------------------- asking

  /** Seconds until it starts to rise. */
  get wait(): number {
    return Math.max(0, this.after - this.steps / STEPS);
  }

  get state(): 'coming' | 'rising' | 'full' {
    return this.wait > 0 || this.steps === 0 ? 'coming' : this.deep < this.to ? 'rising' : 'full';
  }

  /** True while there is more to come, or a bird is holding its breath. */
  get busy(): boolean {
    return this.deep < this.to || this.lungs.some((l) => l.held > 0);
  }

  /** True while a fox can be seen running. */
  get fleeing(): boolean {
    return this.runaways.some((f) => f.scare!.since < FLIGHT);
  }

  /** An egg is a chick from now on (hatching.ts). */
  hatched(body: Body): void {
    for (const l of this.lungs) if (l.body === body) l.bird = 'chick';
  }

  /** Where the surface is, `t` of the way from the last step to this one. */
  surface(t: number): number {
    return this.was + (this.deep - this.was) * t;
  }

  /** Has the water put out this lantern? */
  isOut(body: Body): boolean {
    return this.lamps.some((l) => l.out && l.body === body);
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step, and of the pond. Once the attempt is over (`running` is false) the water stays as it is. */
  before(dt: number, running: boolean): void {
    this.was = this.deep;
    if (this.pond.rising) this.pond.rising.speed = 0;
    for (const f of this.runaways) {
      // Not in the step he left in, as the solver still holds on to what touched him then.
      if (f.body.isActive()) leave(f.body);
      f.scare!.since += dt;
    }
    if (!running) return;
    // Frozen over (frost.ts) it waits, and makes up for none of that time. Whoever is under the ice still has to breathe.
    if (this.deep > 0 && this.pond.ice?.covers(this.rect)) return this.breathe(dt);
    this.steps++;
    this.tell();
    // Worked out anew every time, so that it is as deep at a certain moment however many steps it took to get there.
    const deep = Math.min(this.to, Math.max(0, (this.steps / STEPS - this.after) * this.speed));
    if (deep > this.deep) this.rise(deep);
    this.breathe(dt);
  }

  private tell(): void {
    const { steps } = this;
    const start = Math.round(this.after * STEPS);
    if (steps < start && start - steps <= DRIPS * STEPS && (start - steps) % STEPS === 0) this.count.ticks++;
    if (this.deep < this.to && steps > start && (steps - start) % Math.round(GURGLE * STEPS) === 1) this.count.gurgles++;
  }

  private rise(deep: number): void {
    const { pond, rect } = this;
    // Splashes stay on the surface that they are on.
    for (const s of pond.splashes) if (s.at[1] === this.deep) s.at[1] = deep;
    this.deep = rect.h = deep;
    pond.rising = { water: rect, speed: this.speed };
    // What is left of a pond is what stands above the flood, or things in both would be lifted twice.
    const above = this.ponds.flatMap((p) => (p.y >= deep ? p : p.y + p.h > deep ? { ...p, y: deep, h: p.y + p.h - deep } : []));
    pond.water.splice(0, Infinity, ...above, rect);
    for (const l of this.lamps) {
      if (l.out || !this.douses(l.body)) continue;
      l.out = true;
      this.count.snuffed++;
    }
    for (const f of this.yard?.foxes ?? []) if (!f.scare?.fled && deep > feetOf(f) + BELLY * lengthOf(f)) this.chase(f);
  }

  /** Is its middle in the water, and not dry inside a boat? */
  private douses(body: Body): boolean {
    return body.getPosition().y < this.deep && (!body.isDynamic() || this.pond.sunk(body) > 0.4);
  }

  private chase(f: Fox): void {
    this.count.bolts++;
    if (f.scare) {
      Object.assign(f.scare, { fled: true, since: 0 });
      return;
    }
    f.scare = { left: 0, since: 0, shaken: true, fled: true, recent: [], riding: new Set(), landed: Infinity };
    this.runaways.push(f);
  }

  private breathe(dt: number): void {
    for (const l of this.lungs) {
      if (!l.body.isActive() || this.pond.sunk(l.body) < UNDER) {
        l.held = 0;
        continue;
      }
      if (l.held === 0) this.count.gulps++;
      l.held += dt;
      if (l.held > BREATH) this.drowned ??= l;
    }
  }
}

/** Whatever lay on him has nothing under it any more. */
function leave(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  body.setActive(false);
}

const lengthOf = ({ def }: Fox): number => (def.shape.kind === 'fox' ? def.shape.w : 0);
const feetOf = (f: Fox): number => f.body.getPosition().y - 0.33 * lengthOf(f);

const secs = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'second' : 'seconds'}`;
const metres = (v: number) => `${Number(v.toFixed(2))} ${v === 1 ? 'metre' : 'metres'}`;

/** What a screen reader is told about it. */
export const describeFlood = ({ after, to, speed }: Flood): string =>
  `High water: ${after ? `${secs(after)} after the start` : 'from the start'} water comes up from the floor, ${metres(speed)} a second, until it is ${metres(to)} deep. Birds can\u2019t swim, and hold their breath for ${secs(BREATH)}.`;

/** For the opening note of a level that has none of its own. */
export const warnOfFlood = ({ after = 0 }: NonNullable<LevelDef['flood']>): string =>
  after ? `Nothing moves until your first shape lands. ${after === 1 ? 'A second' : `${Number(after.toFixed(1))} seconds`} later the water comes up.` : 'Nothing moves until your first shape lands. Then the water comes up.';
