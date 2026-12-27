import { PolygonShape, Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { Fires } from './fire';
import type { Airships } from './hotair';
import type { Paint } from './paint';
import { DEG } from './geometry';
import { fallAt, pullAt } from './planets';
import { turnOf } from './turns';
import type { LevelDef, PieceDef, Rect, Vec } from './types';
import type { Vines } from './vines';

/**
 * Watering cans. The engine calls `after` behind every physics step; levels without any `pours` never create a Cans at all.
 *
 * The rules, so that a player can plan around them:
 *  - A can that is tipped towards its spout by more than TIPPED degrees pours, up to all the way round. Tipped the other way it keeps its water in.
 *  - It pours for so many seconds in all, and goes on where it left off if it is stood up in between.
 *  - The water leaves the end of the spout and falls straight down. The first solid thing it meets stops it: a line is as good a roof as a shelf.
 *  - It wakes the seed in a pot (vines.ts), puts out whatever is alight and gets some, and washes paint off (paint.ts). Nothing else minds a bit of water.
 *  - In an upside-down zone it falls up, as everything does there.
 */

/** Degrees from upright, towards the spout, and how far past upside down still counts. */
export const TIPPED = 38;
const OVER = 210;
/** From one drop to the next (steps). */
const DRIP = 4;
/** How fast it leaves the spout (m/s). */
const LEAVES = 0.8;
/** A drop that has got nowhere for this long is gone (s). */
const LIFE = 4;
/** How long the splash of a drop can be seen (steps). */
export const SPLASHES = 16;
/** Pouring can be heard this often (steps). */
const TRICKLE = 14;

export interface Drop {
  at: Vec;
  prev: Vec;
  v: Vec;
  age: number;
  from: Body;
}

export interface Can {
  piece: { readonly def: PieceDef; readonly body: Body };
  /** Steps of pouring left in it, and how many there were. */
  left: number;
  readonly of: number;
  pouring: boolean;
  /** Steps it has poured in all. */
  poured: number;
}

/** What Cans needs of the game. */
interface Board {
  readonly world: World;
  readonly level: Pick<LevelDef, 'upside'>;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly pond: { readonly water: Rect[] } | null;
  readonly fires: Fires | null;
  readonly paint: Paint | null;
  readonly vines: Vines | null;
  readonly airships: Airships | null;
}

const inside = ([x, y]: Vec, r: Rect) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1.1, h: 0.8 });

/** The can and its spout, as shares of its width and height. The spout widens into a rose, and is on the right, unless it `faces` left. */
const BODY: Vec[] = [[-0.5, -0.5], [0.16, -0.5], [0.1, 0.5], [-0.44, 0.5]];
const SPOUT: Vec[] = [[0.143, -0.22], [0.5, 0.2], [0.36, 0.5], [0.125, 0.08]];

const sideOf = (def: PieceDef): 1 | -1 => (def.faces === 'left' ? -1 : 1);

/** Its outline, which the picture goes by as well. */
export function canOutline(def: PieceDef): Vec[] {
  const { w, h } = sizeOf(def);
  return [BODY[0], BODY[1], ...SPOUT, BODY[2], BODY[3]].map(([x, y]) => [x * w * sideOf(def), y * h]);
}

/** Give a body that shape. */
export function shapeCan(body: Body, def: PieceDef, mat: { density: number; friction: number; restitution: number }): void {
  const { w, h } = sizeOf(def);
  for (const part of [BODY, SPOUT]) body.createFixture({ shape: new PolygonShape(part.map(([x, y]) => new Vec2(x * w * sideOf(def), y * h))), ...mat });
}

/** Where the water comes out, in the frame of the can. */
export function spoutOf(def: PieceDef): Vec {
  const { w, h } = sizeOf(def);
  return [0.43 * w * sideOf(def), 0.35 * h];
}

export class Cans {
  readonly cans: Can[] = [];
  readonly drops: Drop[] = [];
  readonly splashes: Array<{ at: Vec; step: number }> = [];
  steps = 0;
  /** How often pouring is to be heard. */
  readonly count = { trickles: 0 };

  constructor(private readonly board: Board) {
    for (const piece of board.pieces) {
      if (!piece.def.pours) continue;
      const of = Math.max(1, Math.round(piece.def.pours * 60));
      this.cans.push({ piece, left: of, of, pouring: false, poured: 0 });
    }
  }

  /** True while there is water on its way, so the board has not settled yet. */
  get busy(): boolean {
    return this.drops.length > 0 || this.cans.some((c) => c.pouring);
  }

  get splashing(): boolean {
    return this.splashes.some((s) => this.steps - s.step < SPLASHES);
  }

  /** How full it is, 0..1. */
  leftIn(body: Body): number {
    const c = this.cans.find((x) => x.piece.body === body);
    return c ? c.left / c.of : 1;
  }

  /** After a physics step. Once the attempt is over (`running` is false) no more water comes out. */
  after(dt: number, running: boolean): void {
    this.steps++;
    for (const c of this.cans) {
      c.pouring = running && c.left > 0 && this.isTipped(c.piece);
      if (!c.pouring) continue;
      if (c.poured % DRIP === 0) this.drip(c);
      if (c.poured % TRICKLE === 0) this.count.trickles++;
      c.poured++;
      c.left--;
    }
    for (const d of this.drops) this.fall(d, dt);
    for (let i = this.drops.length - 1; i >= 0; i--) if (this.drops[i].age > LIFE) this.drops.splice(i, 1);
  }

  /** Which way is down for water at a spot: with the board, or against it in an upside-down zone. */
  private pull(at: Vec): Vec {
    const g = this.board.world.getGravity();
    const planet = pullAt(this.board.world, ...at);
    if (planet) return [planet.x, planet.y];
    const way = (this.board.level.upside ?? []).some((r) => inside(at, r)) ? -1 : 1;
    return [g.x * way, g.y * way];
  }

  private isTipped({ def, body }: Can['piece']): boolean {
    if (!body.isActive()) return false;
    const { x, y } = body.getPosition();
    const g = fallAt(this.board.world, x, y);
    const way = turnOf(body) < 0 ? -1 : 1;
    const l = body.getLocalVector(new Vec2(g.x * way, g.y * way));
    const a = Math.atan2(l.x * sideOf(def), -l.y) / DEG;
    return (a < 0 ? a + 360 : a) > TIPPED && (a < 0 ? a + 360 : a) < OVER;
  }

  private drip({ piece: { def, body }, poured }: Can): void {
    const p = body.getWorldPoint(new Vec2(...spoutOf(def)));
    // Not all in the very same spot.
    const at: Vec = [p.x + 0.025 * ((((poured / DRIP) * 2) % 5) - 2), p.y];
    const g = this.pull(at);
    const size = Math.hypot(...g) || 1;
    this.drops.push({ at, prev: at, v: [(g[0] / size) * LEAVES, (g[1] / size) * LEAVES], age: 0, from: body });
  }

  private fall(d: Drop, dt: number): void {
    const g = this.pull(d.at);
    d.age += dt;
    d.prev = d.at;
    d.v = [d.v[0] + g[0] * dt, d.v[1] + g[1] * dt];
    const to: Vec = [d.at[0] + d.v[0] * dt, d.at[1] + d.v[1] * dt];
    let hit: Fixture | null = null;
    let at = to;
    if (Math.hypot(to[0] - d.at[0], to[1] - d.at[1]) > 1e-6) {
      this.board.world.rayCast(new Vec2(...d.at), new Vec2(...to), (f, point, _normal, fraction) => {
        // It starts out a little inside of the can.
        if (f.isSensor() || (f.getBody() === d.from && d.age < 0.2)) return -1;
        hit = f;
        at = [point.x, point.y];
        return fraction;
      });
    }
    d.at = at;
    if (!hit && !(this.board.pond?.water ?? []).some((r) => inside(at, r))) return;
    d.age = Infinity;
    this.splashes.push({ at, step: this.steps });
    if (this.splashes.length > 8) this.splashes.shift();
    if (!hit) return;
    this.board.vines?.wet(hit);
    this.board.fires?.sprinkle(hit);
    this.board.paint?.wash((hit as Fixture).getBody());
    this.board.airships?.sprinkle((hit as Fixture).getBody());
  }

  /** Free play goes on with another board, where `heir` stands in for a body of this one. */
  adopt(old: Cans, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.steps = old.steps;
    Object.assign(this.count, old.count);
    this.splashes.push(...old.splashes);
    for (const c of this.cans) {
      const was = old.cans.find((o) => heir(o.piece.body) === c.piece.body);
      if (was) Object.assign(c, { left: Math.min(c.of, was.left), pouring: was.pouring, poured: was.poured });
    }
    for (const d of old.drops) this.drops.push({ ...d, from: heir(d.from) ?? d.from });
  }
}

/** What a screen reader is told about them. */
export function describeCans({ cans }: Cans): string {
  const secs = (n: number) => `${Number((n / 60).toFixed(1))} ${n === 60 ? 'second' : 'seconds'}`;
  if (cans.length === 1) return `A watering can pours out of its spout for ${secs(cans[0].of)} once it is tipped far enough. The water falls straight down, and wets the first thing below.`;
  return `${cans.length} watering cans pour out of their spouts for ${cans.map((c) => secs(c.of)).join(' and ')} once they are tipped far enough. The water falls straight down, and wets the first thing below.`;
}
