import { BoxShape, Vec2 } from 'planck';
import type { Body, Contact, Fixture, FixtureOpt, World } from 'planck';
import type { DrawnShape } from './engine';
import { Gates } from './gates';
import type { Honey } from './honey';
import { closingSpeed } from './knocks';
import { EARTH } from './moon';
import { fallAt } from './planets';
import { STROKE_W } from './stroke';
import type { PieceDef, Vec } from './types';
import type { Wind, Yard } from './yard';

/**
 * Bellows: a bag of air under a board. The engine calls `before` and `after` around every physics step; levels without any never create a
 * Bellows at all.
 *
 * The rules, so that a player can plan around them:
 *  - What lands on the board presses it down, and all the air goes out of the nozzle in one gust. The board sinks by half its height with that.
 *  - How hard it blows goes by weight times drop, as for crates: `force` times sqrt(metres of line * (metres of drop + HAND) / FULL), and never
 *    more than `force`. A hen (4 m) gets there from 1.75 m up. A gust lasts from half a second to 1.2 s, the stronger the longer.
 *  - What is only set down, or rolls on, counts for its weight and no drop, and for no more than 5 m of line: at most 0.4 of the force.
 *  - Anything lighter than LEAST metres of line doesn't press them, from however high. Several light things do together, once they lie there.
 *  - What stays on them holds them down, and nothing more comes out. Once it has gone they fill again within REFILL seconds. Pressed again before
 *    that they blow for as long as there is air, if they are at least DREGS full.
 *  - Filling, they lift what is lighter than that, and wait for whatever is in the way: something pinned, a shelf, somebody leaning on them.
 *  - The gust is a fan's: it is as strong as a fan with that `push`, dies away towards `reach`, and whatever stands in front shields the rest.
 *    So all that a fan does something to is blown by it as well.
 *  - The board is wood. Eggs break on it as on any other, and a sleeping dog hears a knock on it, but not the air.
 *  - They can be turned any way. On their side they are pressed by what flies into them. On the moon the same drop gives the same gust.
 *
 * The bottom half is a fixed box. The board is a second body, as high as the other half, that goes down into the first: so there is never a gap
 * for anything to get into. It is moved by hand like a gate, and nothing that lies on it can push it, bend it, or be thrown by it.
 */

/** The share of its height that the board goes down by. */
export const SINK = 0.5;
/** Weight times drop, in metres of line times metres, for the strongest gust, and the drop that weight alone counts for (m). */
export const FULL = 8;
export const HAND = 0.25;
/** The least that presses them, in metres of line. */
export const LEAST = 1;
/** How long a gust lasts at least, and how much longer the strongest does (s). */
const SHORT = 0.4;
const LONGER = 0.8;
/** How long they take to fill (s). */
export const REFILL = 2.5;
/** With less air than this in them (0..1) nothing comes out: the first bit only gets the board off the bottom. */
export const DREGS = 0.15;
/** What a metre of line weighs (kg). */
const METRE = STROKE_W;
/** They feel the average weight over this many steps, as a button does, and no step counts for more than this many metres of line. */
const READINGS = 24;
const HARDEST = 5;
/** Shares of `LEAST` that press them, and that keep them down. */
const DOWN_AT = 0.97;
const UP_AT = 0.85;
/** Slower than this (m/s on the farm) things are set down, and don't land. */
const SET_DOWN = 1;
/** Cosine of the steepest angle at which something is on top. */
const ON_TOP = 0.7;
const LOWER = 0.03;
/** How long the wind takes to get up, and to drop (s). */
const RISE = 0.1;
/** Room it takes to go on filling (m). */
const ROOM = 0.04;
/** The wind is felt along rays this far apart, as a fan's is. */
const RAY_GAP = 0.1;

export interface Pair {
  def: PieceDef;
  /** The bottom half, that doesn't move, and the board. */
  body: Body;
  top: Body;
  /** Unit vector out of the board. */
  up: Vec;
  /** How far down it goes (m). */
  sink: number;
  /** How full they are, 0..1, and how full they were before the latest step. */
  air: number;
  was: number;
  /** How strong the gust under way is, as a share of the force. 0 if there is none. */
  power: number;
  /** The same as it is felt: it takes a moment to come and go. */
  blows: number;
  /** Metres of line lying on them, knocks left out. */
  weight: number;
  held: boolean;
  /** Something is in the way of the board. */
  waiting: boolean;
  wind: Wind;
  readonly recent: number[];
}

/** What Bellows needs of the game. */
interface Board {
  readonly world: World;
  readonly pieces: ReadonlyArray<{ def: PieceDef; body: Body }>;
  readonly drawn: readonly DrawnShape[];
  readonly yard: Yard | null;
  readonly honey: Honey | null;
}

/** The share of the force that this much ink (m), falling this far (m), gets out of them. */
export const gustOf = (line: number, drop: number): number => (line < LEAST ? 0 : Math.min(1, Math.sqrt((line * (drop + HAND)) / FULL)));

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1, h: 1 });

/** The half that stays where it is. A bit lower than the board gets, so that it never takes any weight off that. */
export function shapeBellows(body: Body, def: PieceDef, mat: FixtureOpt): void {
  const { w, h } = sizeOf(def);
  body.createFixture({ ...mat, shape: new BoxShape(w / 2, (h * (1 - SINK) - LOWER) / 2, new Vec2(0, (-h * SINK - LOWER) / 2)) });
}

export class Bellows {
  readonly pairs: Pair[] = [];
  /** How often each of these has happened, for the sounds: a strong gust, a weak one, and being full again. */
  readonly count = { gusts: 0, sighs: 0, refills: 0 };
  /** It knows how to tell what is in the way of something that slides. */
  private readonly slider: Gates;
  private readonly landings = new Map<Pair, number>();

  constructor(private readonly board: Board) {
    const { world, pieces } = board;
    this.slider = new Gates(world, []);
    for (const { def, body } of pieces) if (def.bellows && def.shape.kind === 'box') this.pairs.push(this.build(def, body));
    // It is the yard that blows the wind.
    for (const p of this.pairs) board.yard?.winds.push(p.wind);
    world.on('begin-contact', (c) => this.land(c));
  }

  private build(def: PieceDef, body: Body): Pair {
    const { w, h } = sizeOf(def);
    const { reach, left } = def.bellows!;
    const base = body.getFixtureList()!;
    const sink = h * SINK;
    const top = this.board.world.createBody({ type: 'kinematic', position: body.getPosition(), angle: body.getAngle() });
    top.createFixture({ shape: new BoxShape(w / 2, sink / 2, new Vec2(0, (h - sink) / 2)), friction: base.getFriction(), restitution: base.getRestitution() });
    const side = left ? -1 : 1;
    const up = body.getWorldVector(new Vec2(0, 1));
    const dir = body.getWorldVector(new Vec2(side, 0));
    const n = Math.max(1, Math.round(h / RAY_GAP));
    // From the right of the stream to its left, whichever way it goes, as a fan's are.
    const from = Array.from({ length: n }, (_, i): Vec => {
      const p = body.getWorldPoint(new Vec2((side * w) / 2, side * (((i + 0.5) * h) / n - h / 2)));
      return [p.x, p.y];
    });
    const wind: Wind = { def, body: top, dir: [dir.x, dir.y], reach, width: h, from, free: from.map(() => 0), gust: 0, off: true };
    return { def, body, top, up: [up.x, up.y], sink, air: 1, was: 1, power: 0, blows: 0, weight: 0, held: false, waiting: false, wind, recent: Array.from({ length: READINGS }, () => 0) };
  }

  /** The board of the bellows with this body. */
  topOf(body: Body): Body | undefined {
    return this.pairs.find((p) => p.body === body)?.top;
  }

  /** True while there is a gust, or a board on its way. */
  get busy(): boolean {
    return this.pairs.some((p) => p.power > 0 || p.blows > 0 || !p.wind.off || (p.held ? p.air >= DREGS : p.air < 1 && !p.waiting));
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step, and of the yard, which blows the wind: move the boards. */
  before(dt: number): void {
    for (const p of this.pairs) {
      p.was = p.air;
      if (p.power > 0) {
        p.air = Math.max(0, p.air - dt / (SHORT + LONGER * p.power));
      } else if (p.air < 1 && !p.held) {
        p.waiting = this.isBlocked(p);
        if (!p.waiting) {
          p.air = Math.min(1, p.air + dt / REFILL);
          if (p.air === 1) this.count.refills++;
        }
      }
      if (p.air === 0) p.power = 0;
      // One more step without any lets go of whatever leant on the wind.
      p.wind.off = p.blows === 0 && p.power === 0;
      const gap = (Math.max(p.power, p.blows) * dt) / RISE;
      p.blows = p.blows < p.power ? Math.min(p.power, p.blows + gap) : Math.max(p.power, p.blows - Math.max(gap, 0.02));
      p.wind.gust = p.blows * p.def.bellows!.force;
      // Set by where it should end up, so that it can't creep.
      const { x, y } = p.top.getPosition();
      const from = p.body.getPosition();
      const down = p.sink * (1 - p.air);
      const [dx, dy] = [from.x - p.up[0] * down - x, from.y - p.up[1] * down - y];
      p.top.setLinearVelocity(Math.abs(dx) + Math.abs(dy) < 1e-9 ? new Vec2(0, 0) : new Vec2(dx / dt, dy / dt));
    }
  }

  /** After a physics step. Pushes are per round of solving, so if the step was made in several, `round` is how long each of them was. */
  after(dt: number, round = dt): void {
    const { honey } = this.board;
    for (const p of this.pairs) {
      const { x, y } = p.body.getPosition();
      const metre = METRE * Math.max(0.1, fallSize(this.board.world, x, y));
      const reading = Math.max(0, this.press(p, round) + (honey?.bearing(p.top, p.up, round) ?? 0)) / metre;
      p.recent.push(Math.min(HARDEST, reading));
      p.recent.shift();
      p.weight = p.recent.reduce((sum, r) => sum + r, 0) / READINGS;
      p.held = p.weight >= LEAST * (p.held ? UP_AT : DOWN_AT);
      const share = Math.max(this.landings.get(p) ?? 0, p.held ? gustOf(Math.max(LEAST, p.weight), 0) : 0);
      if (share <= p.power || (p.power === 0 && p.air < DREGS)) continue;
      if (p.power === 0) this.count[share > 0.5 ? 'gusts' : 'sighs']++;
      p.power = share;
    }
    this.landings.clear();
  }

  /** How hard the board is being pressed at this moment (N). */
  private press({ top, up }: Pair, dt: number): number {
    let sum = 0;
    // Things asleep on it aren't pushed about any more, but their contacts still hold the last push.
    for (let e = top.getContactList(); e; e = e.next ?? null) {
      const along = e.contact.isTouching() ? onTop(e.contact, top, up) : 0;
      if (along < ON_TOP) continue;
      const { points, pointCount } = e.contact.getManifold();
      for (let i = 0; i < pointCount; i++) sum += points[i].normalImpulse * along;
    }
    return sum / dt;
  }

  private land(contact: Contact): void {
    const [fa, fb] = [contact.getFixtureA(), contact.getFixtureB()];
    if (fa.isSensor() || fb.isSensor()) return;
    const [a, b] = [fa.getBody(), fb.getBody()];
    const p = this.pairs.find((q) => q.top === a || q.top === b);
    if (!p) return;
    const other = p.top === a ? b : a;
    if (!other.isDynamic() || onTop(contact, p.top, p.up) < ON_TOP) return;
    const { x, y } = p.body.getPosition();
    const g = Math.max(0.1, fallSize(this.board.world, x, y));
    const speed = closingSpeed(contact) ?? 0;
    if (speed < SET_DOWN * Math.sqrt(g / EARTH)) return;
    // What is stuck to it lands with it.
    const all = this.board.honey?.clump(other) ?? [other];
    const share = gustOf(all.reduce((sum, o) => sum + o.getMass(), 0) / METRE, speed ** 2 / (2 * g));
    if (share > (this.landings.get(p) ?? 0)) this.landings.set(p, share);
  }

  private isBlocked(p: Pair): boolean {
    const { honey } = this.board;
    return this.slider.blocked(p.top, p.up, ROOM, () => false, honey ? (b) => honey.clump(b) : (b) => [b], new Set([p.top]));
  }

  /** In free play, a changed board goes on where the old one was. */
  adopt(old: Bellows, twin: (body: Body) => Body | undefined): void {
    Object.assign(this.count, old.count);
    for (const p of this.pairs) {
      const was = old.pairs.find((o) => twin(o.body) === p.body);
      if (!was) continue;
      Object.assign(p, { air: was.air, was: was.was, power: was.power, blows: was.blows, weight: was.weight, held: was.held, waiting: was.waiting });
      p.recent.splice(0, READINGS, ...was.recent);
      Object.assign(p.wind, { off: was.wind.off, gust: was.wind.gust });
      p.top.setTransform(was.top.getPosition(), was.top.getAngle());
    }
  }
}

/** How squarely what touches the board does so from above: the cosine. */
function onTop(contact: Contact, top: Body, up: Vec): number {
  const m = contact.getWorldManifold(null);
  if (!m) return 0;
  const side = contact.getFixtureA().getBody() === top ? 1 : -1;
  return side * (m.normal.x * up[0] + m.normal.y * up[1]);
}

function fallSize(world: World, x: number, y: number): number {
  const g = fallAt(world, x, y);
  return Math.hypot(g.x, g.y);
}

/** How far the wind gets along each of its rays before something that is nailed down stops it, for showing that ahead of time. */
export function plannedReach({ wind: { from, dir, reach } }: Pair, world: World): number[] {
  return from.map(([x, y]) => {
    let near = 1;
    world.rayCast(new Vec2(x, y), new Vec2(x + dir[0] * reach, y + dir[1] * reach), (f: Fixture, _at, _normal, fraction) => {
      if (f.isSensor() || f.getBody().isDynamic()) return -1;
      near = fraction;
      return fraction;
    });
    return near * reach;
  });
}

/** What a screen reader is told about them. */
export function describeBellows({ pairs }: Bellows): string {
  if (!pairs.length) return '';
  const ways = pairs.map(({ wind: { dir: [x, y] } }) => (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down'));
  const what = pairs.length === 1 ? `A pair of bellows blows to the ${ways[0]}`.replace('to the up', 'upwards').replace('to the down', 'downwards') : `${pairs.length} pairs of bellows blow ${ways.join(', ')}`;
  return `${what} when something lands on top. The heavier it is and the further it falls, the stronger the gust. Once it is gone they fill again.`;
}
