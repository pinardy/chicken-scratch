import { BoxShape, PolygonShape, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { DrawnShape, PieceInstance } from './engine';
import { LINE_FLAME, flameOf, type Fires } from './fire';
import type { Geysers } from './geyser';
import { fallAt, pullOn, upOn } from './planets';
import type { Pond } from './pond';
import type { Rockets } from './rockets';
import { STROKE_W, bodiesOf } from './stroke';
import { turnOf } from './turns';
import type { PieceDef, Vec } from './types';

/**
 * Hot-air balloons. The engine calls `before` ahead of every physics step; levels without one never create an Airships at all.
 *
 * A balloon is one piece: the basket, a fire tray over the heads of whoever is in it, and the cloth on top. The tray and the cloth are as solid
 * as the basket; the ropes in between are only for show.
 *
 * The rules, so that a player can plan around them:
 *  - Fire heats it: in the tray, or anywhere under the cloth down to TOUCH below the basket. How big the fire is makes no difference, only how
 *    long it burns. What lies in the tray flies along, so more line is a longer flight.
 *  - Something solid between a fire and the basket keeps the heat away.
 *  - Hot, it carries itself and `lift` metres of plain line, and the less there is in it the faster it goes up. A hen weighs about 4. With more
 *    than that it stays where it is.
 *  - It stays hot for `cools` seconds after the last flame. Then it sinks, gently enough for an egg.
 *  - A fire further down, as far as HOVER, no longer heats it, but holds it up. So does one that has sent it up before: back over a campfire it
 *    comes to hang still, instead of going up and down for ever. Once it has stood somewhere else that fire can send it up again.
 *  - Water on the cloth or the tray cools it at once.
 *  - It always stands up straight, away from where things fall, and swings a little. Wind takes it along.
 *  - Neither basket nor cloth burns. A bird in the basket has a floor under her and a tray above, but fire that gets to her is the end as anywhere.
 */

/** A fire this far (m) under the basket heats it as well as one in the tray does. Up to there and no further it at least holds it up. */
export const TOUCH = 0.8;
export const HOVER = 2;
/** Seconds in a flame until it is as hot as it gets. */
const HEATS = 1;
/** Below this share of its heat it begins to lose its lift. */
const FADES = 0.25;
/** How long it takes to feel that it is getting hot or cold (s). */
const LAG = 0.35;
/** Hanging over a fire it loses this share of its speed each second. */
const HANGS = 4;
/** After so many seconds on something solid, no fire has sent it up before. */
const RESTED = 1;

/** With this many metres of line to spare it goes up at 1 m/s, and with four times as many twice as fast. */
const RISE_DRAG = 1;
/** Coming down, the cloth catches the air. */
const FALL_DRAG = 3;
/** Share of its speed to the side it loses each second. */
const SIDE_DRAG = 0.45;
/** How it swings back up straight: so many times a second, and how quickly that is over. */
const SWINGS = 0.9;
const SWING_DAMPING = 0.45;
/** There is straw in the basket: whoever rolls about in it loses this share of their spin each second. */
const STRAW = 3;
/** A sleeping one is woken when its lift changes by more than this (N). */
const WAKE_FORCE = 0.05;

/** From the rim to the bottom of the tray (m): a hen gets in between. */
const ROOM = 1;
const TRAY = 0.12;
const LIP = 0.16;
/** From the tray to the mouth of the cloth. */
const GAP = 1;
/** What the cloth weighs per square metre, and the tray. */
const CLOTH = 0.08;
const IRON = 0.5;
/** Each drop of a watering can takes this many seconds of heat with it. */
const DROP = 0.4;

/** Where everything is, in the frame of the basket. */
export interface AirshipPlan {
  w: number;
  h: number;
  t: number;
  tray: { half: number; bottom: number; top: number; lip: number };
  mouth: { y: number; half: number };
  /** The cloth is convex, and at its widest `half` to either side. */
  cloth: Vec[];
  half: number;
  top: number;
}

/** The right-hand side of the cloth, from its mouth up: across in shares of half its width, up in shares of its height. */
const SIDE: Vec[] = [[0.42, 0], [0.8, 0.24], [0.98, 0.48], [0.96, 0.7], [0.74, 0.9], [0.32, 1]];

export const isAirship = (def: PieceDef): boolean => Boolean(def.soars) && def.shape.kind === 'cup';

export function airshipPlan(def: PieceDef): AirshipPlan {
  const { w, h, t } = def.shape.kind === 'cup' ? def.shape : { w: 1.6, h: 1, t: 0.16 };
  // A small one is small all over.
  const k = Math.min(1, w / 1.6);
  const half = Math.min(1.8, w * 0.72);
  const tall = half * 1.5;
  const bottom = h / 2 + ROOM * k;
  const top = bottom + TRAY * k;
  const mouth = top + GAP * k;
  const right = SIDE.map(([x, y]): Vec => [x * half, mouth + y * tall]);
  return {
    w, h, t, half, top: mouth + tall,
    tray: { half: w / 2 + 0.08 * k, bottom, top, lip: LIP * k },
    mouth: { y: mouth, half: SIDE[0][0] * half },
    cloth: [...right, ...right.map(([x, y]): Vec => [-x, y]).reverse()],
  };
}

/** The tray and the cloth once more, as outlines, for the workshop (editor/shapes.ts). */
export function airshipParts(def: PieceDef): Vec[][] {
  const { tray: { half, bottom, top, lip }, cloth } = airshipPlan(def);
  return [[[-half, bottom], [half, bottom], [half, top + lip], [-half, top + lip]], cloth];
}

/** The tray and the cloth. The basket is a cup like any other (buildPiece.ts). */
export function shapeAirship(body: Body, def: PieceDef): void {
  const { tray, cloth } = airshipPlan(def);
  const mat = { friction: 0.4, restitution: 0.05 };
  const box = (hw: number, hh: number, x: number, y: number) => body.createFixture({ shape: new BoxShape(hw, hh, new Vec2(x, y)), ...mat, density: IRON });
  box(tray.half, (tray.top - tray.bottom) / 2, 0, (tray.top + tray.bottom) / 2);
  for (const side of [-1, 1]) box(tray.lip / 5, tray.lip / 2, side * (tray.half - tray.lip / 5), tray.top + tray.lip / 2);
  body.createFixture({ shape: new PolygonShape(cloth.map(([x, y]) => new Vec2(x, y))), friction: 0.2, restitution: 0.05, density: CLOTH });
}

export interface Airship {
  def: PieceDef;
  body: Body;
  plan: AirshipPlan;
  /** How hot it is: 1 is as hot as it gets, 0 is cold. */
  heat: number;
  /** How much of what it can carry it does right now, 0..1. */
  drive: number;
  /** 1 while a fire is heating it, or else 0. */
  fired: number;
  /** The same as `drive`, for a fire that only holds it up. 0 if it has more than that anyway. */
  held: number;
  /** Seconds of simulation since it last began to heat up, for the sound and the picture. */
  litAt: number;
  /** The fires that have sent it up. */
  spent: Set<Body>;
  /** How long it has been standing on something (s). */
  stood: number;
  /** Something about it is changing by itself. */
  changing: boolean;
  /** Its lift when it was last awake (N). */
  felt: number;
}

interface Board {
  readonly world: World;
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly fires: Fires | null;
  readonly rockets: Rockets | null;
  readonly vines: { readonly burning: Fixture[] } | null;
  readonly pond: Pond | null;
  readonly geysers: Geysers | null;
}

/** Something alight: the box it is in, how high its flame stands, and the bodies that are part of it. */
interface Flame {
  /** What burns, to know it again. Left out for whatever is gone before long. */
  of?: Body;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  high: number;
  own: () => Body[];
}

export class Airships {
  readonly ships: Airship[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often one has begun to heat up, and gone cold in the air, for the sounds. */
  readonly count = { heatUps: 0, coolDowns: 0 };

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (isAirship(def)) this.ships.push({ def, body, plan: airshipPlan(def), heat: 0, drive: 0, fired: 0, held: 0, litAt: -Infinity, spent: new Set(), stood: 0, changing: false, felt: 0 });
    }
  }

  /** True while one is warming up or cooling down, so that it isn't going to stay where it is. */
  get busy(): boolean {
    return this.ships.some((s) => s.changing);
  }

  /** Ahead of a physics step, with the fires as the last one left them. */
  before(dt: number): void {
    this.time += dt;
    const flames = this.flames();
    for (const s of this.ships) {
      if (!s.body.isActive()) continue;
      const up = this.upFor(s.body);
      this.warm(s, up.dir, flames, dt);
      this.fly(s, up, dt);
    }
  }

  /** Which way is up for it, and how hard things are pulled the other way there. */
  private upFor(body: Body): { dir: Vec; pull: number } {
    const { x, y } = body.getPosition();
    const own = upOn(body);
    if (own) return { dir: own, pull: Math.hypot(pullOn(body)!.x, pullOn(body)!.y) };
    const g = fallAt(this.board.world, x, y);
    const size = Math.hypot(g.x, g.y);
    const turn = turnOf(body);
    const way = turn < 0 ? 1 : -1;
    return { dir: size ? [(g.x / size) * way, (g.y / size) * way] : [0, 1], pull: size * Math.abs(turn) };
  }

  // ---------------------------------------------------------------- heat

  private flames(): Flame[] {
    const { fires, vines, rockets } = this.board;
    const all: Flame[] = [];
    const add = (f: Fixture, high: number, own: () => Body[], of?: Body) => {
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      all.push({ x0: lo.x, x1: hi.x, y0: lo.y, y1: hi.y, high, own, of });
    };
    for (const k of fires?.kindling ?? []) if (k.litAt !== null && k.body.isActive()) add(k.body.getFixtureList()!, flameOf(k.def), () => [k.body], k.forever ? k.body : undefined);
    for (const { shape, bits } of fires?.fuses ?? []) for (const b of bits) if (b.litAt !== null) add(b.fixtures[0], LINE_FLAME, () => bodiesOf(shape));
    for (const f of vines?.burning ?? []) add(f, LINE_FLAME, () => [f.getBody()]);
    for (const r of rockets?.rockets ?? []) {
      if (!r.flying || !r.body.isActive()) continue;
      const { x, y } = r.body.getWorldPoint(new Vec2(0, -r.h / 2 - 0.2));
      all.push({ x0: x, x1: x, y0: y, y1: y, high: 0, own: () => [r.body] });
    }
    return all;
  }

  /** How well it feels this fire, 0..1. No more than `least` counts for nothing. */
  private reach({ body, plan }: Airship, [ux, uy]: Vec, { x0, x1, y0, y1, high: tall, own }: Flame, least: number): number {
    const { x, y } = body.getPosition();
    // Wherever along it is nearest. Flames stand up, so for a balloon that is upside down it is the other end.
    const at: Vec = [Math.max(x0, Math.min(x1, x)), uy < 0 ? y0 : y1 + tall / 2];
    const [dx, dy] = [at[0] - x, at[1] - y];
    const across = dx * uy - dy * ux;
    const high = dx * ux + dy * uy;
    if (Math.abs(across) > plan.half || high > plan.mouth.y + 0.2) return 0;
    const below = -plan.h / 2 - high;
    if (below <= 0) return 1;
    const share = below <= TOUCH ? 1 : 1 - (below - TOUCH) / (HOVER - TOUCH);
    if (share <= least) return 0;
    const mine = own();
    let open = true;
    // Straight up to where the floor of the basket is, from the heart of the fire: a lid can lie right on top of it.
    const deep = Math.abs(at[1] - (y0 + y1) / 2);
    this.board.world.rayCast(new Vec2(at[0] - ux * deep, at[1] - uy * deep), new Vec2(at[0] + ux * (below + 0.02), at[1] + uy * (below + 0.02)), (f) => {
      if (f.isSensor() || f.getBody() === body || mine.includes(f.getBody())) return -1;
      open = false;
      return 0;
    });
    return open ? share : 0;
  }

  private warm(s: Airship, up: Vec, flames: Flame[], dt: number): void {
    const { heat, drive, spent } = s;
    const { cools } = s.def.soars!;
    const was = s.fired;
    s.fired = 0;
    let hold = 0;
    if (this.isSoaked(s)) s.heat = s.drive = 0;
    else {
      for (const f of flames) {
        if (s.fired === 1) break;
        const share = this.reach(s, up, f, hold);
        if (share === 1 && !(f.of && spent.has(f.of))) s.fired = 1;
        else {
          hold = Math.max(hold, share);
          // It is on its way up from this one.
          if (f.of && share > 0 && share < 1 && was === 1) spent.add(f.of);
        }
      }
    }
    s.stood = spent.size && !hold && isStanding(s.body) ? s.stood + dt : 0;
    if (s.stood > RESTED) spent.clear();
    if (s.fired === 1) s.heat = Math.min(1, heat + dt / HEATS);
    else s.heat = cools > 0 ? Math.max(0, heat - dt / cools) : 0;
    const goal = Math.min(1, s.heat / FADES);
    s.drive += (goal - drive) * Math.min(1, dt / LAG);
    if (Math.abs(goal - s.drive) < 1e-3) s.drive = goal;
    s.held = hold > s.drive ? hold : 0;
    s.changing = s.heat !== heat || s.drive !== drive;
    if (s.fired && !was && this.time - s.litAt > 2) {
      s.litAt = this.time;
      this.count.heatUps++;
    }
    if (heat > 0 && s.heat === 0) this.count.coolDowns++;
  }

  /** Is there water where the hot air should be? */
  private isSoaked({ body, plan }: Airship): boolean {
    const { pond, geysers } = this.board;
    if (!pond && !geysers) return false;
    const p = body.getWorldPoint(new Vec2(0, plan.mouth.y));
    if (geysers?.reaches([p.x, p.y])) return true;
    return (pond?.water ?? []).some((r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h);
  }

  /** A drop from a watering can has fallen on this (cans.ts). */
  sprinkle(body: Body): void {
    const s = this.ships.find((o) => o.body === body);
    if (s) s.heat = Math.max(0, s.heat - DROP / Math.max(DROP, s.def.soars!.cools));
  }

  // -------------------------------------------------------------- flying

  private fly(s: Airship, { dir: [ux, uy], pull }: { dir: Vec; pull: number }, dt: number): void {
    const { body, def, drive, held } = s;
    const mass = body.getMass();
    const metre = STROKE_W * pull;
    const lift = Math.max(drive, held) * (mass * pull + def.soars!.lift * metre);
    if (!body.isAwake()) {
      if (Math.abs(lift - s.felt) < WAKE_FORCE) return;
      body.setAwake(true);
    }
    s.felt = lift;
    const v = body.getLinearVelocity();
    const rise = v.x * ux + v.y * uy;
    const side = v.x * uy - v.y * ux;
    // Never so much that it would throw it back.
    const drag = Math.min((rise > 0 ? RISE_DRAG : FALL_DRAG) * metre * Math.abs(rise) + (held ? HANGS * mass : 0), (0.5 * mass) / dt) * rise;
    const slow = SIDE_DRAG * mass * side;
    const along = lift - drag;
    body.applyForceToCenter(new Vec2(ux * along - uy * slow, uy * along + ux * slow), false);

    this.bed(s);
    // Upright, as a spring that is worked out ahead of the step, so that it can be as stiff as it likes.
    const a = body.getAngle();
    const lean = Math.atan2(Math.sin(a) * uy + Math.cos(a) * ux, Math.cos(a) * uy - Math.sin(a) * ux);
    const spin = body.getAngularVelocity();
    const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared();
    const w = 2 * Math.PI * SWINGS;
    const [k, c] = [w * w, 2 * SWING_DAMPING * w];
    body.applyTorque((-inertia * (k * lean + (c + k * dt) * spin)) / (1 + c * dt + k * dt * dt), false);
  }

  /** Whoever is in the basket comes to rest before long. */
  private bed({ body, plan }: Airship): void {
    for (let e = body.getContactList(); e; e = e.next ?? null) {
      const o = e.other;
      if (!o?.isDynamic() || !o.isAwake() || !e.contact.isTouching()) continue;
      const p = body.getLocalPoint(o.getWorldCenter());
      if (Math.abs(p.x) > plan.w / 2 || Math.abs(p.y) > plan.h / 2 + 0.2) continue;
      const own = o.getInertia() - o.getMass() * o.getLocalCenter().lengthSquared();
      o.applyTorque(-STRAW * own * (o.getAngularVelocity() - body.getAngularVelocity()), false);
    }
  }

  /** Free play goes on with another board, where `twin` stands in for a body of this one. */
  adopt(old: Airships, twin: (body: Body) => Body | undefined): void {
    this.time = old.time;
    Object.assign(this.count, old.count);
    for (const s of this.ships) {
      const was = old.ships.find((o) => twin(o.body) === s.body);
      if (was) Object.assign(s, { heat: was.heat, drive: was.drive, fired: was.fired, litAt: was.litAt, felt: was.felt, stood: was.stood, spent: new Set([...was.spent].flatMap((b) => twin(b) ?? [])) });
    }
  }
}

/** Is it standing on something, or leaning on it? What is in the basket doesn't count. */
function isStanding(body: Body): boolean {
  for (let e = body.getContactList(); e; e = e.next ?? null) if (e.contact.isTouching() && e.other?.isStatic()) return true;
  return false;
}

const count = (n: number) => `${n} ${n === 1 ? 'metre' : 'metres'}`;

/** What a screen reader is told about them. */
export function describeAirships({ ships }: Airships): string {
  const one = ships.length === 1;
  const each = ships.map(({ def }) => count(def.soars!.lift)).join(' and ');
  return `${one ? 'A hot-air balloon goes' : `${ships.length} hot-air balloons go`} up while there is fire in the tray under the cloth, or right below the basket, and ${one ? 'sinks' : 'sink'} once it has gone cold. It can carry what ${each} of line ${one ? 'weighs' : 'weigh'}. A hen weighs about 4.`;
}
