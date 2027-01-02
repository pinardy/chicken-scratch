import { Vec2 } from 'planck';
import type { Body, Fixture, World } from 'planck';
import type { DrawnShape, PieceInstance } from './engine';
import type { Fires } from './fire';
import { DEG, simplify } from './geometry';
import { meltsAway } from './melt';
import type { Snow } from './snow';
import type { InkChoice, PieceDef, Vec } from './types';

/**
 * Spotlights, their beams, and the sunflower buds that open in them. The engine calls `after` behind every physics step; levels
 * without a spotlight or a bud never create a Beams at all.
 *
 * The rules, so that a player can plan around them:
 *  - A beam leaves the top of its spotlight and goes straight on for as many metres as that has, corners and all.
 *  - LINES ARE MIRRORS. Whatever the player draws as a line sends the beam on, by the law of reflection, and so does anything made
 *    of metal. A line that is all but straight is made ruler-straight as it is let go, where there is room for that (`straight`),
 *    and a curve counts as a smooth one, so that a shaky hand does not scatter the light (see `facetsOf`). Both sides reflect.
 *  - GLASS, ICE AND WATER LET IT THROUGH: lines of ice ink, panes, blocks of ice. So does whatever is not solid: corn, chicken wire.
 *  - EVERYTHING ELSE STOPS IT: wood, hay, crates, birds and other animals, dots, rope and elastic, a line that burns or has burnt,
 *    the floor and the walls.
 *  - A bud opens once it has had its seconds of light. They add up, and are never lost: a beam that only sweeps past now and then
 *    gets there as well. Two beams are no quicker than one. An open sunflower stays open.
 *  - Light is a little warm: a block of ice that a beam goes through melts as it would by a fire, and a snowball that one lands on
 *    does too. Nothing ever catches fire from it.
 *  - At night, where a beam lands is lit as by a small lantern (lights.ts).
 *
 * Nothing but the buds is kept from step to step. Where the beams go follows from where everything is at that moment, so they
 * are there before the first shape, too.
 */

/** A beam turns at most this many corners. Two mirrors face to face would keep it for ever. */
export const MOST_TURNS = 16;
/** How far the light reaches round the place where a beam lands, at night (m). */
export const POOL = 1.2;
/** For this long a sunflower can be seen to unfold (s). */
export const UNFOLDS = 0.7;
/** How long the beam is in a picture of a spotlight alone (m). */
const STUB = 0.75;

/** The inks that are mirrors. Ice is clear, and rope and elastic are too thin to send light anywhere. */
const SHINY: Record<InkChoice, boolean> = { normal: true, bouncy: true, balloon: true, honey: true, vanish: true, copper: true, ice: false, rope: false, elastic: false, glider: true, echo: true, magnet: true, sprout: true, portal: false, clay: true, motor: true };
export const isShiny = (ink: InkChoice): boolean => SHINY[ink];

// ------------------------------------------------------------- hand-drawn mirrors

/** The engine's own tolerance for a finished line (m): a line in progress is judged as the shape it would become. */
const SIMPLIFY_EPS = 0.035;
/** A line that strays no further than this from a ruler (m), or than this share of its length, is a flat mirror. */
const FLAT = 0.08;
const BOW = 0.07;
/** A bend sharper than this, looked at over so much line either way (m), stays a corner. Each side of it is a mirror by itself. */
const CORNER = 50 * DEG;
const ARM = 0.35;
/** A curve is made of flat mirrors about this long (m), each the average of the line over so many of them either way. */
const FACET = 0.2;
const SPAN = 2;

/** Where a line is, this far along it (m). */
function along(points: Vec[], far: number): Vec {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (far <= len || i === points.length - 1) {
      const t = len > 1e-9 ? Math.min(1, Math.max(0, far / len)) : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    far -= len;
  }
  return points[0];
}

/** A line drawn straight by hand is no more than this much longer than the ruler along it. */
const LOOSE = 1.2;

/** The ruler that lies best along a line, as its two ends, if the line keeps close enough to it. */
function ruled(points: Vec[]): [Vec, Vec] | null {
  let [length, cx, cy] = [0, 0, 0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    length += len;
    cx += ((a[0] + b[0]) / 2) * len;
    cy += ((a[1] + b[1]) / 2) * len;
  }
  if (length < 1e-6) return null;
  cx /= length;
  cy /= length;
  // The spread of the ink about its middle, every stretch of the line counting for its length.
  let [sxx, sxy, syy] = [0, 0, 0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(ex, ey);
    const [mx, my] = [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy];
    sxx += len * (mx * mx + (ex * ex) / 12);
    sxy += len * (mx * my + (ex * ey) / 12);
    syy += len * (my * my + (ey * ey) / 12);
  }
  const turn = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  let [from, to, off] = [Infinity, -Infinity, 0];
  for (const [x, y] of points) {
    const t = (x - cx) * ux + (y - cy) * uy;
    from = Math.min(from, t);
    to = Math.max(to, t);
    off = Math.max(off, Math.abs((x - cx) * uy - (y - cy) * ux));
  }
  if (off > Math.max(FLAT, BOW * (to - from))) return null;
  return [[cx + ux * from, cy + uy * from], [cx + ux * to, cy + uy * to]];
}

/**
 * The mirror that a drawn line is: flat stretches end to end, as `[ax, ay, bx, by]` each, in the frame of the line.
 *
 * A hand never draws a straight line, and the engine makes a line out of short straight pieces with round joints. Light that went
 * by those would scatter all over the board. So the light sees a tidied line instead: a ruler where the line is all but straight,
 * and a smoothed curve where it isn't, with corners left as they are. It has no thickness: light turns in the middle of the ink.
 */
export function facetsOf(points: Vec[]): number[] {
  if (points.length < 2) return [];
  const whole = ruled(points);
  if (whole) return [whole[0][0], whole[0][1], whole[1][0], whole[1][1]];
  // Where it has corners, each stretch between two of them is a mirror of its own.
  const marks = [0];
  let far = 0;
  const lengths = points.map((p, i) => (i ? (far += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1])) : 0));
  const bends = points.map((v, i) => {
    if (i === 0 || i === points.length - 1) return 0;
    const [a, b] = [along(points, Math.max(0, lengths[i] - ARM)), along(points, Math.min(far, lengths[i] + ARM))];
    const [ix, iy, ox, oy] = [v[0] - a[0], v[1] - a[1], b[0] - v[0], b[1] - v[1]];
    return Math.abs(Math.atan2(ix * oy - iy * ox, ix * ox + iy * oy));
  });
  // The points next to a corner look bent as well. Of those that are close together only the sharpest is the corner.
  for (let i = 1; i < points.length - 1; i++) {
    if (bends[i] <= CORNER) continue;
    let sharpest = true;
    for (let j = 1; j < points.length - 1 && sharpest; j++) {
      if (j !== i && Math.abs(lengths[j] - lengths[i]) < ARM && (bends[j] > bends[i] || (bends[j] === bends[i] && j < i))) sharpest = false;
    }
    if (sharpest) marks.push(i);
  }
  marks.push(points.length - 1);
  const facets: number[] = [];
  const add = (a: Vec, b: Vec) => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) facets.push(a[0], a[1], b[0], b[1]);
  };
  for (let m = 1; m < marks.length; m++) {
    const part = points.slice(marks[m - 1], marks[m] + 1);
    // Its ends stay where they are, so that no light slips through a corner.
    if (part.length === 2 || ruled(part)) {
      add(part[0], part[part.length - 1]);
      continue;
    }
    const length = lengths[marks[m]] - lengths[marks[m - 1]];
    const n = Math.max(2, Math.ceil(length / FACET));
    const even = Array.from({ length: n + 1 }, (_, i) => along(part, (length * i) / n));
    const smooth = even.map((_, i): Vec => {
      const k = Math.min(SPAN, i, n - i);
      let [x, y] = [0, 0];
      for (let j = i - k; j <= i + k; j++) [x, y] = [x + even[j][0], y + even[j][1]];
      return [x / (2 * k + 1), y / (2 * k + 1)];
    });
    for (let i = 1; i <= n; i++) add(smooth[i - 1], smooth[i]);
  }
  return facets;
}

/** A mirror, where the light looks for it: its facets, and a circle that all of them are in. */
interface Glass {
  /** The line it was made from. A shape that has been cut or resized has another one. */
  of: Vec[];
  facets: number[];
  cx: number;
  cy: number;
  r: number;
}

function glassOf(points: Vec[]): Glass {
  const facets = facetsOf(points);
  let [cx, cy, r] = [0, 0, 0];
  for (let i = 0; i < facets.length; i += 2) [cx, cy] = [cx + facets[i], cy + facets[i + 1]];
  if (facets.length) [cx, cy] = [(cx * 2) / facets.length, (cy * 2) / facets.length];
  for (let i = 0; i < facets.length; i += 2) r = Math.max(r, Math.hypot(facets[i] - cx, facets[i + 1] - cy));
  return { of: points, facets, cx, cy, r };
}

/** A mirror where it is at this moment: its place and turn, and the middle of its circle on the board. */
interface Pane {
  glass: Glass;
  px: number;
  py: number;
  c: number;
  s: number;
  wx: number;
  wy: number;
}

const still = (glass: Glass): Pane => ({ glass, px: 0, py: 0, c: 1, s: 0, wx: glass.cx, wy: glass.cy });

// ----------------------------------------------------------------------- beams

export interface Ray {
  /** Where it goes: from the spotlight, by way of every mirror, to where it ends. */
  points: Vec[];
  /** What it lands on. Null if it has run out of metres, or of corners. */
  on: Body | null;
  /** Which way it is going where it ends. */
  dir: Vec;
}

export interface Lamp {
  def: PieceDef;
  body: Body;
}

export interface Bud {
  def: PieceDef;
  body: Body;
  /** The seconds of light it needs, and has had. */
  needs: number;
  light: number;
  /** There is a beam on it right now. */
  lit: boolean;
  open: boolean;
  /** `Beams.time` when it opened. */
  openedAt: number | null;
  /** Where its light last came from: the way the beam was going. */
  from: Vec;
}

interface Board {
  readonly world: World;
  readonly pieces: PieceInstance[];
  readonly drawn: DrawnShape[];
  readonly fires: Fires | null;
  readonly snow: Snow | null;
  readonly levers?: { readonly count: { leverFlips: number } } | null;
}

const PASS = 0;
const STOP = 1;
const SHINE = 2;

export class Beams {
  readonly lamps: Lamp[] = [];
  readonly buds: Bud[] = [];
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often a bud has begun to get light, and how many have opened, for the sounds. */
  readonly count = { shimmers: 0, sunflowers: 0 };
  /** For a picture of the pieces by themselves: every beam is a stub, and nothing is in its way. */
  pictured = false;

  private traced: Ray[] = [];
  /** What `traced` is good for while nothing has moved yet: so many lines drawn, and so many of them still there. */
  private tracedFor = -1;
  private stepped = false;
  /** What light went through or landed on in the last step. */
  private readonly warm = new Set<Body>();
  private readonly glass = new WeakMap<DrawnShape, Glass>();
  private readonly pieceOf = new Map<Body, PieceDef>();
  private readonly shapeOf = new Map<Body, DrawnShape>();
  /** The drawn shapes that are mirrors just now, each where it is. */
  private mirrors: Pane[] = [];
  private known = 0;

  constructor(private readonly board: Board) {
    for (const { def, body } of board.pieces) {
      if (def.beam) this.lamps.push({ def, body });
      if (def.bud) this.buds.push({ def, body, needs: def.bud, light: 0, lit: false, open: false, openedAt: null, from: [0, -1] });
    }
  }

  /** Where the beams go at this moment, one for every spotlight. */
  get rays(): readonly Ray[] {
    // Before the first step nothing moves, but lines come and go.
    if (!this.stepped) {
      let lines = this.board.drawn.length * 4096 + (this.board.levers?.count.leverFlips ?? 0) * 2 ** 24;
      for (const d of this.board.drawn) if (!d.gone) lines++;
      if (this.tracedFor !== lines) this.trace();
      this.tracedFor = lines;
    }
    return this.traced;
  }

  /** True while a bud is taking in light or unfolding, so the board has not settled yet. */
  get busy(): boolean {
    return this.buds.some((b) => (b.lit && !b.open) || (b.openedAt !== null && this.time - b.openedAt < UNFOLDS));
  }

  /** The condition `bloomed`. */
  hasBloomed(body: Body): boolean {
    return this.buds.some((b) => b.body === body && b.open);
  }

  /** Whether light is on this, or going through it: what melts ice. */
  warms(body: Body): boolean {
    return this.warm.has(body);
  }

  /** After a physics step. Light only counts while the attempt is on (`running`). */
  after(dt: number, running: boolean): void {
    this.time += dt;
    this.stepped = true;
    this.trace(true);
    for (const body of this.warm) this.board.snow?.heat(body);
    for (const b of this.buds) {
      const ray = this.traced.find((r) => r.on === b.body);
      const was = b.lit;
      b.lit = running && ray !== undefined && !b.open;
      if (ray) b.from = ray.dir;
      if (!b.lit) continue;
      if (!was) this.count.shimmers++;
      b.light += dt;
      if (b.light < b.needs - 1e-9) continue;
      Object.assign(b, { open: true, lit: false, openedAt: this.time });
      this.count.sunflowers++;
    }
  }

  /**
   * A line that has just been drawn, as it goes onto a board with light: straight, if it is all but straight and there is room
   * for that. A mirror with bumps would lie on them, and send the light somewhere else every time. Null if it stays as it is.
   */
  straight(points: Vec[], ink: InkChoice): Vec[] | null {
    const ends = isShiny(ink) && points.length > 2 ? ruled(points) : null;
    if (!ends) return null;
    // A flat loop or a tight zigzag was not meant as a straight line.
    let length = 0;
    for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    if (length > LOOSE * Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1])) return null;
    const [a, b] = ends.map(([x, y]) => new Vec2(x, y));
    let free = true;
    const look = (f: Fixture) => (f.isSensor() ? -1 : ((free = false), 0));
    this.board.world.rayCast(a, b, look);
    this.board.world.rayCast(b, a, look);
    return free ? ends : null;
  }

  /**
   * Where the beams would go if these lines were on the board as well, as they are being drawn. Null if that ink is no mirror.
   * It changes nothing.
   */
  preview(lines: Vec[][], ink: InkChoice): Ray[] | null {
    if (!isShiny(ink) || !this.lamps.length) return null;
    const extra = lines.map((line) => simplify(line, SIMPLIFY_EPS)).filter((line) => line.length > 1).map(glassOf);
    if (!extra.length) return null;
    // What is on the board has to be known as it is by now.
    void this.rays;
    return this.lamps.map((lamp) => this.cast(lamp, [...this.mirrors, ...extra.map(still)], null));
  }

  private trace(warming = false): void {
    const { pieces, drawn, fires } = this.board;
    // Planks can break in two, and then there are more pieces.
    if (this.known !== pieces.length) {
      this.pieceOf.clear();
      for (const { def, body } of pieces) this.pieceOf.set(body, def);
      this.known = pieces.length;
    }
    this.shapeOf.clear();
    this.mirrors = [];
    for (const d of drawn) {
      if (d.gone) continue;
      // A mirror is found by its facets (see `cast`), so what it is made of is left out. Dots, rope and whatever has been alight are solid.
      if (isShiny(d.ink) && d.points.length > 1 && !d.links && !fires?.fuseOf(d)) this.mirrors.push(this.pane(d));
      else if (d.ink !== 'ice') continue;
      for (const body of d.links ?? [d.body]) this.shapeOf.set(body, d);
    }
    if (warming) this.warm.clear();
    this.traced = this.lamps.map((lamp) => this.cast(lamp, this.mirrors, warming ? this.warm : null));
  }

  /** What a beam does at this: go through it, stop, or be sent on. */
  private meets(f: Fixture, lamp: Lamp): number {
    if (f.isSensor()) return PASS;
    const body = f.getBody();
    if (body === lamp.body) return PASS;
    const def = this.pieceOf.get(body);
    if (def) return def.skin === 'glass' || def.melts || def.jelly ? PASS : def.metal || def.key ? SHINE : STOP;
    // Of the drawn shapes only those are in there that light goes through as far as this is concerned.
    return this.shapeOf.has(body) ? PASS : STOP;
  }

  private cast(lamp: Lamp, mirrors: Pane[], warm: Set<Body> | null): Ray {
    const { world } = this.board;
    const { x, y } = lamp.body.getPosition();
    const turn = lamp.body.getAngle();
    let [dx, dy] = [-Math.sin(turn), Math.cos(turn)];
    const half = lamp.def.shape.kind === 'box' ? lamp.def.shape.h / 2 : 0;
    let [ox, oy] = [x + dx * half, y + dy * half];
    const points: Vec[] = [[ox, oy]];
    if (this.pictured) return { points: [...points, [ox + dx * STUB, oy + dy * STUB]], on: null, dir: [dx, dy] };
    let left = lamp.def.beam ?? 0;
    const through: Array<{ body: Body; at: number }> = [];
    for (let turns = 0; left > 1e-6; turns++) {
      let [near, nx, ny] = [left, 0, 0];
      let hit: Body | null = null;
      let shines = false;
      through.length = 0;
      // The nearest mirror first: they are found by their facets, which is cheap.
      for (const m of mirrors) {
        const { glass } = m;
        const mx = m.wx - ox;
        const my = m.wy - oy;
        const ahead = mx * dx + my * dy;
        if (ahead < -glass.r || ahead > near + glass.r || Math.abs(mx * dy - my * dx) > glass.r) continue;
        // In the frame of the line, as its facets are.
        const lx = (ox - m.px) * m.c + (oy - m.py) * m.s;
        const ly = -(ox - m.px) * m.s + (oy - m.py) * m.c;
        const ex = dx * m.c + dy * m.s;
        const ey = -dx * m.s + dy * m.c;
        const { facets } = glass;
        for (let i = 0; i < facets.length; i += 4) {
          const ax = facets[i] - lx;
          const ay = facets[i + 1] - ly;
          const sx = facets[i + 2] - facets[i];
          const sy = facets[i + 3] - facets[i + 1];
          const cross = ex * sy - ey * sx;
          if (Math.abs(cross) < 1e-12) continue;
          const t = (ax * sy - ay * sx) / cross;
          if (t <= 1e-9 || t >= near) continue;
          const u = (ax * ey - ay * ex) / cross;
          if (u < -1e-9 || u > 1 + 1e-9) continue;
          // Its normal, on the side that the light comes from, and back in the frame of the board.
          const side = (cross > 0 ? 1 : -1) / Math.hypot(sx, sy);
          const fx = -side * sy;
          const fy = side * sx;
          near = t;
          nx = fx * m.c - fy * m.s;
          ny = fx * m.s + fy * m.c;
          hit = null;
          shines = true;
        }
      }
      // Then whatever is solid to light and nearer still. The world is only asked about the way up to that mirror, which in a pile
      // of lines is not far.
      const reach = near;
      world.rayCast(new Vec2(ox, oy), new Vec2(ox + dx * reach, oy + dy * reach), (f, _point, normal, fraction) => {
        const what = this.meets(f, lamp);
        if (what === PASS) {
          if (warm && meltsAway(this.pieceOf.get(f.getBody()))) through.push({ body: f.getBody(), at: fraction * reach });
          return -1;
        }
        [near, nx, ny, hit, shines] = [fraction * reach, normal.x, normal.y, f.getBody(), what === SHINE];
        return fraction;
      });
      if (warm) for (const t of through) if (t.at < near) warm.add(t.body);
      [ox, oy] = [ox + dx * near, oy + dy * near];
      points.push([ox, oy]);
      left -= near;
      if (!shines) {
        if (hit && warm) warm.add(hit);
        return { points, on: hit, dir: [dx, dy] };
      }
      if (turns + 1 >= MOST_TURNS) break;
      const dot = dx * nx + dy * ny;
      [dx, dy] = [dx - 2 * dot * nx, dy - 2 * dot * ny];
      // Off the mirror by a hair, so that it is not met again right where the beam leaves it.
      [ox, oy] = [ox + nx * 1e-4, oy + ny * 1e-4];
    }
    return { points, on: null, dir: [dx, dy] };
  }

  private pane(d: DrawnShape): Pane {
    let glass = this.glass.get(d);
    if (glass?.of !== d.points) this.glass.set(d, (glass = glassOf(d.points)));
    const { p, q } = d.body.getTransform();
    return { glass, px: p.x, py: p.y, c: q.c, s: q.s, wx: p.x + glass.cx * q.c - glass.cy * q.s, wy: p.y + glass.cx * q.s + glass.cy * q.c };
  }

  /** For free play: go on from another board. What a bud has had of the light it keeps. */
  adopt(from: unknown, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    const old = from as Beams;
    this.time = old.time;
    Object.assign(this.count, old.count);
    for (const was of old.buds) {
      const b = this.buds.find((x) => x.body === heir(was.body));
      if (!b) continue;
      const { light, lit, open, openedAt, from: way } = was;
      // One that has been given more seconds since has that much further to go.
      Object.assign(b, { light: Math.min(light, open ? Infinity : b.needs), lit, open, openedAt, from: way });
    }
  }
}

// ------------------------------------------------------------------- words

/** What a screen reader is told about them. */
export function describeBeams({ lamps, buds }: Beams): string {
  const where = ({ def: { x, y } }: { def: PieceDef }) => `${Math.round(x * 10) / 10} across and ${Math.round(y * 10) / 10} up`;
  const list = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
  const light = lamps.length ? `${lamps.length === 1 ? 'A spotlight shines' : `${lamps.length} spotlights shine`} from ${list(lamps.map(where))}. Light bounces off the lines you draw and off metal, goes through glass and ice, and stops at everything else.` : '';
  const flowers = buds.length ? `${buds.length === 1 ? 'There is a sunflower bud' : `There are ${buds.length} sunflower buds`} at ${list(buds.map(where))}. A bud opens once it has had enough light.` : '';
  return [light, flowers].filter(Boolean).join(' ');
}
