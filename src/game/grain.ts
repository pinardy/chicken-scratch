import { AABB, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import type { Body, World } from 'planck';
import type { Belts } from './belts';
import type { Pose } from './engine';
import type { Button, Gates } from './gates';
import { paceIn } from './moon';
import type { Pond } from './pond';
import { STROKE_W } from './stroke';
import type { Cond, LevelDef, PieceDef, Vec, ZoneDef } from './types';

/**
 * Silos and their grain. The engine calls `before` ahead of every physics step and `after` following it; levels without a silo never create
 * a Silos at all.
 *
 * The rules, so that a player can plan around them:
 *  - A silo lets its grains go one by one from its lower end, from the first shape on, until it is empty. One with a button only pours while
 *    that is down. It waits as long as its mouth is stopped up, by a line or by the heap below.
 *  - Four grains weigh as much as a metre of plain line, and sixteen as much as a hen.
 *  - Grain runs off whatever is steeper than about 20 degrees and stays on what is flatter. It heaps up, fills hollows and goes through any gap
 *    that is wider than three grains. Through a narrower one it goes until it jams.
 *  - The pen goes right through it, and it makes way for what has been drawn. Nothing can be tied to grain, and it sticks to no honey.
 *  - It is soft. It breaks no egg, crate or pane, rings no bell, and wakes neither dog nor bees, and what lands on a heap of it lands softly.
 *  - It is never faster than 10 m/s, and in water it sinks slowly.
 *  - It doesn't burn, no magnet pulls it, and nobody eats it. Fans, belts, mills, geysers, trampolines, burrows and moles move it like anything
 *    else that is loose, and buttons and scales feel its weight.
 *  - A basket or a zone is full once so many grains have come to lie in it.
 *
 * Grains are small balls that don't turn. So they need no rolling to be stopped, a heap of them keeps its slopes, and it soon falls asleep. They
 * are no pieces: whatever goes through all pieces at every step would have more than a hundred of them to go through.
 */

/** Half as wide as a grain is (m). Nearly as big as a dot. */
export const GRAIN_R = 0.12;
/** So many of them weigh as much as a metre of plain line. */
export const TO_THE_METRE = 4;
const DENSITY = STROKE_W / TO_THE_METRE / (Math.PI * GRAIN_R ** 2);
/** With a drawn line that makes a grip of 0.35. */
const GRIP = 0.25;

/** Never faster than this (m/s), or it would go right through a thin line. */
const FASTEST = 10;
/** And in the water (m/s), where so much of what is too fast is left after a step. */
const SINKS = 1.4;
const SOAKS = 0.8;
/** Slower than this (m/s) it is as good as at rest, and held back that much (1/s), or a full basket would go on trembling. */
const SLOW = 0.08;
const RESTS = 4;
/** How fast a grain leaves the silo (m/s). */
const LEAVES = 1.5;
/** Slower than this (m/s) in a basket, it lies there. */
const LIES = 1;
/** With less time between two grains than this (s), they come in two rows, and then in three. */
const ROWS = [0.16, 0.09];
/** From one row to the next, and what is left free beside them (m). */
const ROW = 2 * GRAIN_R + 0.02;
const LIP = 0.05;

/** There are never more on a board than this. Only in free play can it come to that, and then the oldest go. */
const MOST = 120;
/** Grain that is still being tossed about so long after the last shape and the last grain (steps) will be for ever, over a fan for instance. */
const FOR_EVER = 1200;
/** Grain that is faster than this (m/s) can be heard, so many of them as loud as it gets, and once in so many steps. */
const RUNS = 1;
const MANY = 30;
const HISS = 14;
/** What gets this far above the board (m) has fallen up, and is gone. */
const OUT = 1;

export interface Silo {
  def: PieceDef;
  body: Body;
  /** Grains it still has. */
  left: number;
  /** In steps: from one grain to the next, and how long until the next one. */
  every: number;
  due: number;
  /** The buttons that let it pour, and the sign they share with it. */
  buttons: Button[];
  sign: number | null;
  /** Something is in front of its mouth. */
  stopped: boolean;
  /** Its lever has shut it (levers.ts). */
  off?: boolean;
}

export interface Grain {
  body: Body;
  /** Pose before the latest physics step, for smooth rendering between steps. */
  prev: Pose;
}

/** How full something is that a win or lose condition asks about. */
export interface Fill {
  a: string;
  /** In the frame of `on`, if it is there. */
  zone: ZoneDef;
  on?: Body;
  /** How many grains it takes, and whether that is a win or what has to be kept from happening. */
  wanted: number;
  spare: boolean;
}

interface Board {
  readonly level: LevelDef;
  readonly world: World;
  readonly height: number;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly drawn: readonly unknown[];
  readonly zones: ReadonlyMap<string, ZoneDef>;
  readonly gates: Gates | null;
  readonly belts: Belts | null;
  readonly pond: Pond | null;
  body(id: string): Body | undefined;
}

const all = new WeakSet<Body>();
/** Is this a grain? For the parts of the engine that take no notice of grain. */
export const isGrain = (body: Body): boolean => all.has(body);

const inSteps = (s: number): number => Math.max(1, Math.round(s * 60));

/** How many rows of grains leave this silo side by side. */
export function rowsOf({ shape, silo }: PieceDef): number {
  const room = Math.floor(((shape.kind === 'box' ? shape.w : 1) - 2 * LIP + 0.02) / ROW);
  return Math.max(1, Math.min(room, 1 + ROWS.filter((t) => silo!.every < t).length));
}

/** Half as wide as its mouth is. */
export const mouthOf = (def: PieceDef): number => (rowsOf(def) * ROW) / 2 + LIP;

export class Silos {
  readonly silos: Silo[] = [];
  readonly grains: Grain[] = [];
  /** What the goal, or the end of it, asks to be filled. */
  readonly fills: Fill[] = [];
  /** Goes up every now and then for as long as grain runs, for the sound, and how much of it there is, 0..1. */
  readonly count = { grainRuns: 0 };
  stream = 0;
  private hushed = 0;

  private readonly shape = new CircleShape(GRAIN_R);
  private over = false;
  private shapes = 0;
  /** Steps since the last shape or grain. */
  private since = 0;

  constructor(private readonly board: Board) {
    const { gates, belts, level } = board;
    for (const { def, body } of board.pieces) {
      if (!def.silo) continue;
      const buttons = gates?.buttons.filter((b) => b.def.button!.opens === def.id) ?? [];
      // Gates have the first signs, and then belts.
      const signed = (list: ReadonlyArray<{ sign: number | null }>) => list.filter((x) => x.sign !== null).length;
      const sign = buttons.length ? gates!.gates.length + signed(belts?.belts ?? []) + signed(this.silos) : null;
      for (const b of buttons) b.sign = sign;
      const { grains, every, first = 0 } = def.silo;
      this.silos.push({ def, body, left: grains, every: inSteps(every), due: inSteps(first), buttons, sign, stopped: false });
    }
    const ask = (c: Cond, spare: boolean): void => {
      if (c.type === 'not') return ask(c.cond, !spare);
      if (c.type !== 'filled') return;
      const zone = board.zones.get(`${c.a}.inside`) ?? board.zones.get(c.a);
      if (zone && !this.fills.some((f) => f.zone === zone && f.wanted === c.grains)) this.fills.push({ a: c.a, zone, on: zone.on ? board.body(zone.on) : undefined, wanted: c.grains, spare });
    };
    for (const c of level.win) ask(c, false);
    for (const c of level.lose ?? []) ask(c, true);
  }

  // --------------------------------------------------------------- asking

  /** Would it pour, if there was room? */
  isOpen({ left, buttons, off }: Silo): boolean {
    return !this.over && !off && left > 0 && (!buttons.length || buttons.some((b) => b.down));
  }

  /** True while there are grains on their way out. One that is stopped up has to wait for something else to happen. */
  get busy(): boolean {
    return this.silos.some((s) => this.isOpen(s) && !s.stopped);
  }

  /** True while grain is on the move, and gets anywhere. */
  get running(): boolean {
    return this.since < FOR_EVER && this.grains.some((g) => g.body.isAwake());
  }

  /** How many grains lie in there. */
  grainsIn(zone: ZoneDef, on?: Body): number {
    let n = 0;
    for (const { body } of this.grains) {
      const w = body.getPosition();
      const p = on ? on.getLocalPoint(w) : w;
      if (Math.abs(p.x - zone.x) > zone.w / 2 || Math.abs(p.y - zone.y) > zone.h / 2) continue;
      const v = body.getLinearVelocity();
      const u = on?.getLinearVelocityFromWorldPoint(w);
      if (Math.hypot(v.x - (u?.x ?? 0), v.y - (u?.y ?? 0)) < LIES) n++;
    }
    return n;
  }

  /** The condition `filled`. */
  isFilled(a: string, grains: number): boolean {
    const fill = this.fills.find((f) => f.a === a);
    const zone = fill?.zone ?? this.board.zones.get(`${a}.inside`) ?? this.board.zones.get(a);
    return zone !== undefined && this.grainsIn(zone, fill?.on ?? (zone.on ? this.board.body(zone.on) : undefined)) >= grains;
  }

  // ----------------------------------------------------------- simulation

  /** Ahead of a physics step, once the engine has noted where things are. Once the attempt is over (`running` is false) nothing more comes out. */
  before(running: boolean): void {
    this.over = !running;
    this.since = this.board.drawn.length === this.shapes ? this.since + 1 : 0;
    this.shapes = this.board.drawn.length;
    for (const { body, prev } of this.grains) {
      const { x, y } = body.getPosition();
      [prev.x, prev.y] = [x, y];
      if (body.isAwake()) this.slow(body, x, y);
    }
    for (const s of this.silos) this.pour(s);
  }

  private slow(body: Body, x: number, y: number): void {
    const v = body.getLinearVelocity();
    const wet = this.board.pond?.water.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
    const most = wet ? SINKS * paceIn(this.board.world) : FASTEST;
    const speed = v.length();
    body.setLinearDamping(speed < SLOW ? RESTS : 0);
    if (speed <= most) return;
    const k = wet ? Math.max(SOAKS, most / speed) : most / speed;
    body.setLinearVelocity(new Vec2(v.x * k, v.y * k));
  }

  private pour(s: Silo): void {
    if (!this.isOpen(s) || --s.due > 0) return;
    const { shape } = s.def;
    const rows = rowsOf(s.def);
    const n = s.def.silo!.grains - s.left;
    // Row by row, and never quite in the same spot, or they would balance on top of each other.
    const x = ((n % rows) - (rows - 1) / 2) * ROW + (((n * 7) % 5) - 2) * 0.008;
    const at = s.body.getWorldPoint(new Vec2(x, -(shape.kind === 'box' ? shape.h / 2 : 0.5) - GRAIN_R - 0.01));
    s.stopped = !this.hasRoom(at, s.body);
    if (s.stopped) {
      s.due = 1;
      return;
    }
    const down = s.body.getWorldVector(new Vec2(0, -LEAVES));
    this.add([at.x, at.y], [down.x, down.y]);
    s.left--;
    s.due = s.every;
    this.since = 0;
  }

  private hasRoom(at: Vec2, silo: Body): boolean {
    const place = new Transform(at, 0);
    const box = new AABB();
    this.shape.computeAABB(box, place, 0);
    let free = true;
    this.board.world.queryAABB(box, (f) => {
      const b = f.getBody();
      if (b === silo || f.isSensor() || !b.isActive()) return true;
      free = !testOverlap(this.shape, 0, f.getShape(), 0, place, b.getTransform());
      return free;
    });
    return free;
  }

  private add([x, y]: Vec, [vx, vy]: Vec): Body {
    const { world } = this.board;
    if (this.grains.length >= MOST) this.grains.shift()!.body.setActive(false);
    const body = world.createBody({ type: 'dynamic', position: new Vec2(x, y), linearVelocity: new Vec2(vx, vy), fixedRotation: true });
    body.createFixture({ shape: this.shape, density: DENSITY, friction: GRIP, restitution: 0 });
    all.add(body);
    this.grains.push({ body, prev: { x, y, a: 0 } });
    return body;
  }

  /** After a physics step. */
  after(): void {
    const { height } = this.board;
    // However many there are, they are one sound.
    const loose = this.grains.filter((g) => g.body.isAwake() && g.body.getLinearVelocity().length() > RUNS).length;
    this.hushed = Math.max(0, this.hushed - 1);
    if (loose && !this.hushed) {
      this.stream = Math.min(1, loose / MANY);
      this.count.grainRuns++;
      this.hushed = HISS;
    }
    for (let i = this.grains.length - 1; i >= 0; i--) {
      const { body } = this.grains[i];
      if (body.getPosition().y > height + OUT && body.getLinearVelocity().y > 0) {
        body.setActive(false);
        body.setAwake(false);
        this.grains.splice(i, 1);
      }
    }
  }

  /** For free play: the grain of another board lies here as it did there. `heir` stands in for a silo that was turned or stretched. */
  adopt(old: Silos, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    for (const s of this.silos) {
      const was = old.silos.find((o) => heir(o.body) === s.body);
      if (was) Object.assign(s, { left: was.left, due: was.due, stopped: was.stopped });
    }
    for (const { body, prev } of old.grains) {
      const { x, y } = body.getPosition();
      const v = body.getLinearVelocity();
      const now = this.add([x, y], [v.x, v.y]);
      now.setAwake(body.isAwake());
      Object.assign(this.grains.at(-1)!.prev, prev);
    }
    Object.assign(this.count, old.count);
  }
}

const many = (n: number): string => `${n} ${n === 1 ? 'grain' : 'grains'}`;

/** What a screen reader is told about them. */
export function describeSilos({ silos }: Silos): string {
  const wired = silos.some((s) => s.buttons.length);
  const [what, pours] = silos.length === 1 ? [`A silo with ${many(silos[0].left)} in it`, 'pours'] : [`${silos.length} silos with ${silos.map((s) => s.left).join(' and ')} grains in them`, 'pour'];
  return `${what} ${pours} from the lower end.${wired ? ' One with a button only does so while something presses that.' : ''} Four grains weigh as much as a metre of line, sixteen as much as a hen.`;
}

/** And once the board has come to rest: how full things are now. */
export function readGrain(all: Silos | null): string {
  return (all?.fills ?? []).map((f) => `${f.on ? 'The basket' : 'The marked zone'} holds ${many(all!.grainsIn(f.zone, f.on))}${f.spare ? `, and must stay under ${f.wanted}` : ` of ${f.wanted}`}.`).join(' ');
}
