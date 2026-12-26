import { Vec2 } from 'planck';
import type { Body, Fixture } from 'planck';
import type { Bees } from './bees';
import type { Bells } from './bells';
import type { Crates } from './crates';
import type { Crows } from './crow';
import type { DrawnShape } from './engine';
import { birdOf, type Bird, type Fires } from './fire';
import { FLIGHT } from './foxes';
import type { Ice } from './melt';
import type { Rockets } from './rockets';
import type { Popcorn } from './popcorn';
import type { Snow } from './snow';
import { bodiesOf } from './stroke';
import { BOARD_H, BOARD_W, type LevelDef, type PieceDef, type Vec } from './types';
import type { Fox, Yard } from './yard';

/**
 * A thunderstorm. The engine calls `after` behind every physics step; levels without a `storm` never create one.
 *
 * The rules, so that a player can plan around them:
 *  - Lightning keeps time from the start of the attempt, whatever else goes on, and strikes the highest point of anything solid, fixed
 *    or loose or drawn. How big or heavy it is, or what it is made of, makes no difference. Of two that are just as high it is the one further left.
 *  - What isn't solid doesn't count: corn, zones, chicken wire, water, mud, the ropes and wheels of lifts. Nor does what has left the board at the top.
 *  - What can burn is alight at once. A drawn line burns from the spot that was struck, like a fuse, and a rocket's fuse is lit. Balloons pop.
 *  - Blocks of ice and snowballs are gone. Crates, panes and thin planks go to pieces.
 *  - A bird that is struck ends the attempt. Foxes, however big, and crows make off for good.
 *  - Everything else shrugs it off: iron, rods, ice ink, wood that is nailed down.
 *  - It goes no further than what it strikes, except that fire spreads as fire does.
 */

/** Things that differ by less than this in height (m) are just as high. */
const LEVEL_WITH = 0.01;
/** It can be heard brewing for this many steps before it strikes. */
export const BREWING = 60;
/** How long the bolt can be seen (steps). */
export const BOLT_STEPS = 30;

/** How big the badge is that counts down to the next strike (m), and how far above the spot it hangs. */
export const BADGE = 0.42;
const ABOVE = 0.95;

/** Where that badge goes. Nothing is higher than the spot, so straight above it is in nobody's way. Close to the top of the screen it is off to the side. */
export function badgeAt([x, y]: Vec, low = 0): Vec {
  const most = low + BOARD_H - BADGE - 0.12;
  const inside = (v: number) => Math.min(BOARD_W - BADGE - 0.08, Math.max(BADGE + 0.08, v));
  if (y + ABOVE <= most) return [inside(x), Math.max(low + BADGE + 0.12, y + ABOVE)];
  return [y < low + BOARD_H + 0.3 ? inside(x + (x < BOARD_W / 2 ? ABOVE : -ABOVE)) : inside(x), most];
}

/** The highest point on the board, and what that is part of. */
export interface Peak {
  at: Vec;
  body: Body;
  fixture: Fixture;
  def?: PieceDef;
  shape?: DrawnShape;
}

export interface Bolt {
  at: Vec;
  /** `Storm.steps` when it struck. */
  step: number;
}

/** What Storm needs of the game. */
interface Board {
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: DrawnShape[];
  readonly height: number;
  readonly fires: Fires | null;
  readonly rockets: Rockets | null;
  readonly ice: Ice | null;
  readonly snow: Snow | null;
  readonly popcorn: Popcorn | null;
  readonly crates: Crates | null;
  readonly crows: Crows | null;
  readonly bees: Bees | null;
  readonly bells: Bells | null;
  readonly yard: Yard | null;
  readonly level: Pick<LevelDef, 'free'>;
}

export class Storm {
  /** In steps: from one strike to the next, from the start to the first, and how long it has been going. */
  readonly every: number;
  readonly first: number;
  age = 0;
  /** Physics steps, which run on after the attempt is over. */
  steps = 0;
  /** The latest strike. */
  bolt: Bolt | null = null;
  /** The first bird to be struck ends the attempt, so there is only ever one. */
  hit: Bird | null = null;
  /** Foxes who have run off because of it, for the painter. */
  readonly runaways: Fox[] = [];
  /** How often each of these has happened, for the sounds. */
  readonly count = { brewed: 0, thunders: 0, dashes: 0 };

  private readonly struck = new Set<Body>();
  /** Worked out at most once a step. While the board is held still shapes can come and go without one. */
  private seen: { step: number; shapes: number; peak: Peak | null } = { step: -1, shapes: -1, peak: null };

  constructor(
    private readonly board: Board,
    { every, first = every }: NonNullable<LevelDef['storm']>,
  ) {
    this.every = inSteps(every);
    this.first = inSteps(first);
  }

  // --------------------------------------------------------------- asking

  /** Steps to go until the next strike, and how many there were to begin with. */
  get wait(): { left: number; of: number } {
    const { age, first, every } = this;
    return age < first ? { left: first - age, of: first } : { left: every - ((age - first) % every), of: every };
  }

  /** What would be struck right now. Null if there is nothing solid on the board. */
  get peak(): Peak | null {
    const { seen, steps, board } = this;
    const shapes = board.drawn.filter((d) => !d.gone).length;
    if (seen.step !== steps || seen.shapes !== shapes) this.seen = { step: steps, shapes, peak: this.look() };
    return this.seen.peak;
  }

  wasStruck(body: Body): boolean {
    return this.struck.has(body);
  }

  /** True while the next strike will still change something, or a fox can be seen running, so the board has not settled yet. What has shrugged it off once does so again. */
  get busy(): boolean {
    const { peak } = this;
    return (peak !== null && !this.struck.has(peak.body)) || this.runaways.some((f) => f.scare!.since < FLIGHT);
  }

  /** How long ago the last bolt came down, 0..1. Null once it is gone. */
  get flash(): number | null {
    const t = this.bolt ? (this.steps - this.bolt.step) / BOLT_STEPS : 1;
    return t < 1 ? t : null;
  }

  private look(): Peak | null {
    const { pieces, drawn, height } = this.board;
    const all: Peak[] = [];
    let top = -Infinity;
    const add = (body: Body, of: Pick<Peak, 'def' | 'shape'>) => {
      if (!body.isActive()) return;
      const tops: Peak[] = [];
      let low = Infinity;
      for (let f = body.getFixtureList(); f; f = f.getNext()) {
        if (f.isSensor()) continue;
        // Most of a full board is well below the highest thing so far, and its box says so without any sums.
        const { lowerBound, upperBound } = f.getAABB(0);
        if (upperBound.y < top - LEVEL_WITH) {
          low = Math.min(low, lowerBound.y);
          continue;
        }
        const { at, bottom } = extent(f, body);
        low = Math.min(low, bottom);
        tops.push({ at, body, fixture: f, ...of });
      }
      if (low >= height) return;
      for (const p of tops) top = Math.max(top, p.at[1]);
      all.push(...tops);
    };
    // The latest shapes first, which tend to lie on top of the others.
    for (let i = drawn.length - 1; i >= 0; i--) if (!drawn[i].gone) for (const body of bodiesOf(drawn[i])) add(body, { shape: drawn[i] });
    for (const { def, body } of pieces) add(body, { def });
    return all.reduce<Peak | null>((best, p) => (p.at[1] >= top - LEVEL_WITH && (!best || p.at[0] < best.at[0]) ? p : best), null);
  }

  // ----------------------------------------------------------- simulation

  /** After a physics step. Once the attempt is over (`running` is false) no more bolts come down. */
  after(dt: number, running: boolean): void {
    this.steps++;
    for (const f of this.runaways) {
      if (f.body.isActive()) leave(f.body);
      f.scare!.since += dt;
    }
    if (!running) return;
    this.age++;
    const { left, of } = this.wait;
    if (left === Math.min(BREWING, of - 1)) this.count.brewed++;
    if (this.age >= this.first && (this.age - this.first) % this.every === 0) this.strike();
  }

  private strike(): void {
    const { peak } = this;
    if (!peak) return;
    const { body, fixture, at, def } = peak;
    const { fires, rockets, ice, snow, crates, crows, bees, bells, yard } = this.board;
    this.bolt = { at, step: this.steps };
    this.count.thunders++;
    this.struck.add(body);
    this.seen.step = -1;
    const bird = def && birdOf(def);
    if (bird) {
      if (!this.board.level.free) this.hit ??= bird;
      // Fire has a word for what becomes of a bird.
      if (!this.board.level.free || bird !== 'egg') fires!.scorched ??= { def, bird, body, at: fires!.time };
      return;
    }
    const fox = yard?.foxes.find((f) => f.body === body);
    if (fox) this.chase(fox);
    crows?.shoo(body);
    bees?.shake(body);
    bells?.strike(body);
    fires!.strike(body, fixture, at);
    rockets?.light(body);
    ice?.strike(body);
    snow?.strike(body);
    this.board.popcorn?.strike(body);
    crates?.strike(body, at);
  }

  /** As with high water (flood.ts), nothing keeps him here. */
  private chase(f: Fox): void {
    if (f.scare) Object.assign(f.scare, { fled: true, since: 0 });
    else {
      f.scare = { left: 0, since: 0, shaken: true, fled: true, recent: [], riding: new Set(), landed: Infinity };
      this.runaways.push(f);
    }
    this.count.dashes++;
  }

  /** Free play goes on with another board, where `heir` stands in for a body of this one. */
  adopt(old: Storm, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.age = old.age;
    this.steps = old.steps;
    this.bolt = old.bolt;
    Object.assign(this.count, old.count);
    for (const b of old.struck) if (heir(b)) this.struck.add(heir(b)!);
  }
}

const inSteps = (seconds: number): number => Math.max(1, Math.round(seconds * 60));

/** The highest spot of a fixture, the middle of it if it is flat on top, and how far down the fixture goes. */
function extent(f: Fixture, body: Body): { at: Vec; bottom: number } {
  const s = f.getShape() as unknown as { m_p?: Vec2; m_radius: number; m_vertices?: Vec2[] };
  if (s.m_p) {
    const { x, y } = body.getWorldPoint(s.m_p);
    return { at: [x, y + s.m_radius], bottom: y - s.m_radius };
  }
  const corners = (s.m_vertices ?? []).map((v) => body.getWorldPoint(v));
  const top = Math.max(...corners.map((c) => c.y));
  const flat = corners.filter((c) => c.y >= top - LEVEL_WITH);
  return { at: [flat.reduce((sum, c) => sum + c.x, 0) / flat.length, top], bottom: Math.min(...corners.map((c) => c.y)) };
}

/** Whatever lay on him has nothing under it any more. */
function leave(body: Body): void {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.other?.isDynamic()) e.other.setAwake(true);
  body.setActive(false);
}

const secs = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'second' : 'seconds'}`;

function nameOf({ def, shape }: Peak): string {
  if (shape) return 'something that you have drawn';
  const bird = birdOf(def!);
  if (bird) return `the ${bird}`;
  if (def!.rod) return 'a lightning rod';
  return def!.shape.kind === 'fox' ? 'the fox' : 'one of the pieces that are there already';
}

/** What a screen reader is told about it. */
export function describeStorm(storm: Storm): string {
  const { every, first, peak } = storm;
  const when = first === every ? `every ${secs(every / 60)}` : `after ${secs(first / 60)}, and then every ${secs(every / 60)}`;
  return `There is a thunderstorm: ${when} lightning strikes whatever is highest on the board, and sets it alight if it can burn.${peak ? ` At the moment that is ${nameOf(peak)}.` : ''}`;
}

/** For the opening note of a level that has none of its own. */
export const warnOfStorm = ({ every, first = every }: NonNullable<LevelDef['storm']>): string =>
  `Nothing moves until your first shape lands. ${first === 1 ? 'A second' : `${Number(first.toFixed(1))} seconds`} later lightning strikes whatever is highest.`;
