import { AABB, Vec2 } from 'planck';
import type { Body } from 'planck';
import type { Game } from './engine';
import type { Part } from './parts';
import type { Vec } from './types';
import type { Wind } from './yard';

/**
 * The gust, on levels with `gusts`: a swipe, and the wind blows that way for a moment. The one that bellows blow is in bellows.ts.
 *
 *  - It blows along a lane, WIDTH wide, from where the swipe began to REACH further on. Only the direction of the swipe counts, in steps
 *    of 15 degrees, and not how long or how quick it was: a shaky thumb gets the same wind as a steady one.
 *  - It is the wind of a fan that pushes with PUSH and is on for LASTS seconds: the yard blows it (yard.ts), so that it moves, shelters,
 *    lifts and knocks over just what a fan does.
 *  - People put their finger on what they want to have blown. So the lane begins a little behind that, or behind the whole of the thing if
 *    it is a big one, but never on the other side of anything that is nailed down. Nor does it blow on the far side of a wall or a shelf
 *    beside it: every ray of it has to be seen from where the finger came down.
 *  - It blows whether there is anything in the lane or not, as something may be on its way there. Inside a wall there is no room for it.
 */
export const WIDTH = 1.4;
export const REACH = 4.5;
export const PUSH = 24;
/** From the first breath to the last (s), and how much of that it takes to get up and to drop. */
export const LASTS = 0.8;
const RISE = 0.1;
const DROP = 0.2;
/** The step that directions are rounded to. */
const NOTCH = Math.PI / 12;
/** Swipes shorter than this say nothing (m). */
const LEAST = 0.05;
/** How far behind the finger it begins, how far at most if something big is there, and the steps in which room is looked for. */
const BEHIND = 0.5;
const FAR_BEHIND = 1.6;
const PACE = 0.1;
/** The wind gets in between two things that touch, by as much as this (m). */
const CRACK = 0.05;
/** The wind is felt along rays this far apart, as a fan's is. */
const RAY_GAP = 0.1;
/** The painter shows where it came from for this long after it is over (s). */
export const FADES = 0.25;

export interface Puff {
  /** Where the finger came down. */
  at: Vec;
  wind: Wind;
  /** How long it has been blowing (s). */
  age: number;
  /** For the painter: how far each ray of it gets past whatever is loose. That goes along with the wind, and behind it there is sky. */
  open: number[];
}

/** What a swipe would do: the lane, how far each ray of it gets past whatever is loose, and the loose things that it finds first. */
export interface Lane {
  wind: Wind;
  open: number[];
  met: Body[];
}

/** The way of a swipe, to the nearest 15 degrees (radians). */
export const turnOfSwipe = (at: Vec, to: Vec): number => Math.round(Math.atan2(to[1] - at[1], to[0] - at[0]) / NOTCH) * NOTCH;

/** How strong it is so long after it began, as a share of PUSH. */
export const strengthAt = (age: number): number => Math.max(0, Math.min(1, age / RISE, (LASTS - age) / DROP));

export class Gusts implements Part {
  /** How many are left. */
  left: number;
  /** For the painter only: the swipe under way while the player holds the finger down. */
  aim: { at: Vec; to: Vec } | null = null;
  /** Those that blow, and for the painter those that did until a moment ago. */
  readonly puffs: Puff[] = [];
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { swipedWinds: 0 };

  /** The yard wants to know which body a wind comes out of. This one has nothing to bump into. */
  private readonly nobody: Body;

  constructor(
    protected readonly game: Game,
    total: number,
  ) {
    this.left = total;
    this.nobody = game.world.createBody({ type: 'static' });
  }

  /** Have the wind blow from `at` towards `to`. False if that is no direction, there is no room for it, or none are left. */
  blow(at: Vec, to: Vec): boolean {
    if (this.left <= 0) return false;
    const wind = this.windFor(at, to);
    if (!wind) return false;
    this.left--;
    this.count.swipedWinds++;
    wind.gust = PUSH * strengthAt(1 / 60);
    this.game.yard!.winds.push(wind);
    this.puffs.push({ at: [...at], wind, age: 0, open: wind.from.map((_, i) => this.openTo(wind, i)) });
    return true;
  }

  /** What that swipe would do at this moment, without doing it. */
  lane(at: Vec, to: Vec): Lane | null {
    const wind = this.windFor(at, to);
    if (!wind) return null;
    const met = new Set<Body>();
    const open = wind.from.map((_, i) => {
      const far = this.openTo(wind, i);
      const body = this.firstOn(wind, i, far);
      if (body) met.add(body);
      return far;
    });
    return { wind, open, met: [...met] };
  }

  /** How far ray i gets before something that is nailed down. */
  private openTo({ from, dir, start, reach }: Wind, i: number): number {
    const s = start![i];
    let share = 1;
    if (s < reach)
      this.game.world.rayCast(along(from[i], dir, s), along(from[i], dir, reach), (f, _at, _normal, fraction) =>
        f.isSensor() || f.getBody().isDynamic() || this.game.yard?.lets?.(f.getBody(), dir) ? -1 : (share = fraction),
      );
    return s + share * (reach - s);
  }

  /** The first loose thing on ray i, up to `far`. */
  private firstOn({ from, dir, start }: Wind, i: number, far: number): Body | null {
    const s = start![i];
    let first: Body | null = null;
    if (s < far)
      this.game.world.rayCast(along(from[i], dir, s), along(from[i], dir, far), (f, _at, _normal, fraction) => {
        if (f.isSensor() || !f.getBody().isDynamic()) return -1;
        first = f.getBody();
        return fraction;
      });
    return first;
  }

  /** The lane of a swipe, with every ray begun where there is room for it. */
  private windFor(at: Vec, to: Vec): Wind | null {
    if (![...at, ...to].every(Number.isFinite) || Math.hypot(to[0] - at[0], to[1] - at[1]) < LEAST) return null;
    const a = turnOfSwipe(at, to);
    const dir: Vec = [Math.cos(a), Math.sin(a)];
    const n = Math.round(WIDTH / RAY_GAP);
    // From the right of the stream to its left, as a fan's are.
    const beside = Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * WIDTH);
    const behind = beside.map((u) => this.roomBehind(at, [at[0] - dir[1] * u, at[1] + dir[0] * u], dir));
    if (behind.every((b) => b === null)) return null;
    const back = Math.max(BEHIND, ...behind.map((b) => b ?? 0));
    const reach = back + REACH;
    const from = beside.map((u): Vec => [at[0] - dir[0] * back - dir[1] * u, at[1] - dir[1] * back + dir[0] * u]);
    return {
      def: { id: 'swiped', shape: { kind: 'box', w: 0.1, h: WIDTH }, x: at[0], y: at[1], fixed: true, wind: { reach, push: PUSH } },
      body: this.nobody,
      dir,
      reach,
      width: WIDTH,
      from,
      free: from.map(() => 0),
      start: behind.map((b) => (b === null ? reach : back - b)),
      gust: 0,
      swiped: true,
    };
  }

  /** How far behind p the ray through it can begin. Null if p can't be seen from the finger, or is inside of something that is nailed down. */
  private roomBehind(finger: Vec, p: Vec, dir: Vec): number | null {
    if (this.hides(finger, p) < 1 || this.isIn(p, (b) => !b.isDynamic())) return null;
    const far = FAR_BEHIND * this.hides(p, [p[0] - dir[0] * FAR_BEHIND, p[1] - dir[1] * FAR_BEHIND]);
    const isClear = (d: number) => !this.isIn([p[0] - dir[0] * d, p[1] - dir[1] * d], (b) => b.isDynamic() || d < far);
    for (let d = Math.min(BEHIND, far - CRACK); d > 0; d -= PACE) if (isClear(d)) return d;
    if (isClear(0)) return 0;
    for (let d = PACE; d < far; d += PACE) if (isClear(d)) return d;
    // It stands with its back to the wall, or on the ground if the wind is to lift it: then that gets in through the crack.
    return far < FAR_BEHIND && isClear(far + CRACK) ? far + CRACK : 0;
  }

  /** How much of the way from p to q there is before something that is nailed down, 0..1. */
  private hides(p: Vec, q: Vec): number {
    let near = 1;
    this.game.world.rayCast(new Vec2(...p), new Vec2(...q), (f, _at, _normal, fraction) => (f.isSensor() || f.getBody().isDynamic() ? -1 : (near = fraction)));
    return near;
  }

  private isIn(p: Vec, which: (body: Body) => boolean): boolean {
    const at = new Vec2(...p);
    let found = false;
    this.game.world.queryAABB(new AABB(at, at), (f) => {
      found = !f.isSensor() && which(f.getBody()) && f.testPoint(at);
      return !found;
    });
    return found;
  }

  /** The yard has blown for this step already, so this is how hard it will in the next. */
  before(dt: number, _running: boolean): void {
    const { winds } = this.game.yard!;
    for (const p of this.puffs) {
      p.age += dt;
      // One step at nothing before it goes, which lets go of whatever leant on it.
      if (p.wind.off && winds.includes(p.wind)) winds.splice(winds.indexOf(p.wind), 1);
      p.wind.gust = PUSH * strengthAt(p.age + dt);
      p.wind.off = p.age >= LASTS;
    }
    while (this.puffs.length && this.puffs[0].age > LASTS + FADES) this.puffs.shift();
  }

  after(_dt: number, _running: boolean): void {}

  get busy(): boolean {
    return this.puffs.some((p) => p.age < LASTS + 0.05);
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return this.puffs.length > 0;
  }

  get notch(): string | number {
    return this.aim ? [...this.aim.at, ...this.aim.to].join(' ') : '';
  }
}

const along = ([x, y]: Vec, [dx, dy]: Vec, d: number): Vec2 => new Vec2(x + dx * d, y + dy * d);

/** What a screen reader is told about the one under way. */
export const COMPASS = ['right', 'up and to the right', 'up', 'up and to the left', 'left', 'down and to the left', 'down', 'down and to the right'];
export const wayOf = (at: Vec, to: Vec): string => COMPASS[(Math.round(turnOfSwipe(at, to) / (Math.PI / 4)) + 8) % 8];
