import { AABB, BoxShape, Vec2, testOverlap } from 'planck';
import type { Body, Shape, World } from 'planck';
import type { Belts } from './belts';
import type { PieceInstance } from './engine';
import type { Fires } from './fire';
import type { LevelDef, PieceDef } from './types';
import type { Yard } from './yard';

/**
 * Day and night, and what goes by them. The engine calls `before` and `after` around every physics step; levels without a
 * `daynight`, a flower or a firefly never create one.
 *
 * The rules, kept to what a player can guess:
 *  - The clock starts with the attempt. Day and night take turns, each for as long as the level says, and everything changes at
 *    the same moment. The sky begins to turn a little earlier, but that is only for show.
 *  - A flower holds things up at its own time of day, and is as solid as a shelf then. Closed it is nothing at all: things fall past
 *    it, and lines can be drawn across it.
 *  - If there is something in its place when it is time to open, it stays shut until that has gone. Then it opens, even in the
 *    middle of the day. So it never pushes anything, and a line drawn across it keeps it shut.
 *  - What is tied or stuck to a flower stays so when it closes: it hangs on to the stalk.
 *  - A firefly glows by night, and then lights whatever can burn, as a flame does. No bird minds touching it. By day it is
 *    nothing. Water puts it out for good.
 *  - Foxes sleep by day, right where they are. Asleep they are in the way, but harm nobody. Whoever touches a fox as night falls is caught.
 *  - Nothing else goes by the clock. Hens close their eyes at night, and that is all.
 *  - Without `daynight` it is always day, and on a `dark` level always night.
 */

export type TimeOfDay = 'day' | 'night';

/** The sky begins to change this many steps before everything else does, and is done this many after. */
export const TWILIGHT = 80;
const LAST_LIGHT = 36;
/** How much of the change can be seen by the time it counts. */
const FIRST_HALF = 0.4;
/** Something that is no further into a flower than this (m) lies on it, and is not in its way. */
const SLACK = 0.05;
/** While nothing else moves, the dial is painted anew every so many steps. */
const DIAL_STEP = 15;

export interface Bloom {
  def: PieceDef;
  body: Body;
  /** It holds things up. */
  open: boolean;
  /** `DayNight.steps` when it last opened or closed. */
  since: number;
}

/** What DayNight needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: PieceInstance[];
  readonly level: LevelDef;
  readonly fires: Fires | null;
  readonly yard: Yard | null;
  readonly belts: Belts | null;
  isMoving(): boolean;
}

/** Whether any of this level goes by the time of day. */
export const goesByTheSun = (level: LevelDef): boolean => Boolean(level.daynight) || level.pieces.some((p) => p.blooms || p.firefly);

export class DayNight {
  readonly blooms: Bloom[] = [];
  /** Steps that the attempt has been going, and all physics steps, which run on after it is over. */
  age = 0;
  steps = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { dawns: 0, dusks: 0 };
  /** For the editor's palette: show everything at its best. */
  pictured = false;

  /** In steps: how long a day and a night are, and how far into the first day the attempt begins. Null where it is always the same time. */
  private readonly spans: { day: number; night: number; ahead: number } | null;
  /** Whether there is anything on the board that the time of day makes a difference to. */
  private readonly matters: boolean;
  /** How many steps nothing else has moved for, and whether that is just being found out. */
  private quiet = 0;
  private asking = false;

  constructor(private readonly board: Board) {
    const { daynight } = board.level;
    if (daynight) {
      const [day, night] = [daynight.day, daynight.night].map((s) => Math.max(1, Math.round(s * 60)));
      this.spans = { day, night, ahead: daynight.from === 'night' ? day : 0 };
    } else this.spans = null;
    for (const { def, body } of board.pieces) if (def.blooms) this.blooms.push({ def, body, open: true, since: -Infinity });
    this.matters = this.blooms.length > 0 || board.pieces.some((p) => p.def.firefly || p.def.shape.kind === 'fox');
    this.set();
    // They were like that all along.
    for (const b of this.blooms) b.since = -Infinity;
  }

  // --------------------------------------------------------------- asking

  /** Whether day and night take turns here. */
  get turns(): boolean {
    return this.spans !== null;
  }

  get now(): TimeOfDay {
    if (!this.spans) return this.board.level.dark ? 'night' : 'day';
    return this.into < this.spans.day ? 'day' : 'night';
  }

  /** Steps from the last dawn. */
  private get into(): number {
    const { day, night, ahead } = this.spans!;
    return (this.age + ahead) % (day + night);
  }

  /** Steps to go until the next change, and how long this day or night is. */
  get wait(): { left: number; of: number } {
    if (!this.spans) return { left: Infinity, of: Infinity };
    const { day, night } = this.spans;
    return this.now === 'day' ? { left: day - this.into, of: day } : { left: day + night - this.into, of: night };
  }

  /** How far the sky is on its way to the time of day that comes next, or from the one before: 0 for not at all, 1 for all the way. */
  get twilight(): number {
    if (!this.spans) return 0;
    const { left, of } = this.wait;
    const since = of - left;
    const coming = left < TWILIGHT ? FIRST_HALF * (1 - left / TWILIGHT) : 0;
    const going = since < LAST_LIGHT && since < this.age ? (1 - FIRST_HALF) * (1 - since / LAST_LIGHT) : 0;
    return Math.max(coming, going);
  }

  /**
   * True until everything else has kept still for one whole day and night: only then has whatever goes by the clock had its say, and
   * it would only do the same again.
   */
  get busy(): boolean {
    if (this.asking || !this.spans || !this.matters) return false;
    return this.quiet <= this.spans.day + this.spans.night;
  }

  /** Changes whenever the dial has moved on enough to be painted again. */
  get notch(): number {
    return this.twilight > 0 ? this.age : -Math.floor(this.age / DIAL_STEP);
  }

  isShut(body: Body): boolean {
    return this.blooms.some((b) => b.body === body && !b.open);
  }

  isGlowing(body: Body): boolean {
    return this.pictured || Boolean(this.board.fires?.isBurning(body));
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step. Once the attempt is over (`running` is false) time stands still. */
  before(running: boolean): void {
    this.steps++;
    if (!running) return;
    const was = this.now;
    this.age++;
    if (this.now !== was) {
      this.count[was === 'day' ? 'dusks' : 'dawns']++;
      this.set();
    } else for (const b of this.blooms) if (!b.open && b.def.blooms === was) this.open(b);
  }

  /** After a physics step: has anything else moved? */
  after(running: boolean): void {
    if (!running || !this.spans) return;
    this.asking = true;
    this.quiet = this.board.isMoving() && !this.board.belts?.idle ? 0 : this.quiet + 1;
    this.asking = false;
  }

  /** See to it that everything is as it should be at this time of day. */
  private set(): void {
    const { now } = this;
    const { fires, yard } = this.board;
    for (const b of this.blooms) {
      if (b.def.blooms === now) this.open(b);
      else if (b.open) this.shut(b);
    }
    fires?.glow(now === 'night');
    if (this.spans) yard?.sleep(now === 'day');
  }

  private open(b: Bloom): void {
    if (b.open || !this.hasRoom(b)) return;
    refit(b.body, false);
    b.open = true;
    b.since = this.steps;
  }

  private shut(b: Bloom): void {
    refit(b.body, true);
    b.open = false;
    b.since = this.steps;
  }

  /** What is nailed down was there first, and what is tied to the stalk is where it was. */
  private hasRoom({ def, body }: Bloom): boolean {
    if (def.shape.kind !== 'box') return true;
    const own = new Set<Body>([body]);
    for (let j = body.getJointList(); j; j = j.next ?? null) if (j.other) own.add(j.other);
    const [hw, hh] = [def.shape.w, def.shape.h].map((v) => Math.max(0.02, v / 2 - SLACK));
    const place: Shape = new BoxShape(hw, hh);
    const xf = body.getTransform();
    const box = new AABB();
    place.computeAABB(box, xf, 0);
    let room = true;
    this.board.world.queryAABB(new AABB(new Vec2(box.lowerBound.x, box.lowerBound.y), new Vec2(box.upperBound.x, box.upperBound.y)), (f) => {
      const other = f.getBody();
      if (f.isSensor() || other.isStatic() || !other.isActive() || own.has(other)) return true;
      room = !testOverlap(place, 0, f.getShape(), 0, xf, other.getTransform());
      return room;
    });
    return room;
  }

  /** Free play goes on with another board. Where a flower was open, it is so there. */
  adopt(from: DayNight, twin: (body: Body) => Body | undefined): void {
    this.steps = from.steps;
    Object.assign(this.count, from.count);
    // The first day begins when somebody turns it on.
    if (from.turns) [this.age, this.quiet] = [from.age, from.quiet];
    for (const b of this.blooms) {
      const was = from.blooms.find((o) => twin(o.body) === b.body);
      if (was && was.open !== b.open) {
        refit(b.body, !was.open);
        b.open = was.open;
      }
      b.since = was?.since ?? b.since;
    }
    this.set();
  }
}

/** Its fixtures are made anew rather than changed, so that every contact is a fresh one that all the others hear of, and whatever lay on it wakes up. */
function refit(body: Body, hollow: boolean): void {
  for (let f = body.getFixtureList(); f; ) {
    const next = f.getNext();
    if (f.isSensor() !== hollow) {
      const more = { friction: f.getFriction(), restitution: f.getRestitution(), density: f.getDensity(), isSensor: hollow };
      const shape = f.getShape();
      body.destroyFixture(f);
      body.createFixture({ shape, ...more });
    }
    f = next;
  }
}

const secs = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'second' : 'seconds'}`;

/** What a screen reader is told about it. */
export function describeDayNight(sun: DayNight, { daynight, pieces }: LevelDef): string {
  const { now, blooms } = sun;
  const flowers = (['day', 'night'] as const).flatMap((when) => {
    const n = blooms.filter((b) => b.def.blooms === when).length;
    return n ? `${n === 1 ? 'One flower is' : `${n} flowers are`} open by ${when}, and ${n === 1 ? 'holds' : 'hold'} things up then.` : [];
  });
  return [
    daynight ? `A day lasts ${secs(daynight.day)} and a night ${secs(daynight.night)}. Now it is ${now}.` : '',
    ...flowers,
    pieces.some((p) => p.firefly) && 'Fireflies glow by night, and light what can burn.',
    daynight && pieces.some((p) => p.shape.kind === 'fox') && 'The fox sleeps by day and is awake by night.',
  ].filter(Boolean).join(' ');
}

/** For the opening note of a level that has none of its own. */
export const warnOfNight = ({ day, night, from = 'day' }: NonNullable<LevelDef['daynight']>): string =>
  `Nothing moves until your first shape lands. ${secs(from === 'day' ? day : night)} later ${from === 'day' ? 'night falls' : 'the sun comes up'}.`;
