import type { Body, Contact, Fixture } from 'planck';
import { Vec2 } from 'planck';
import { buildPiece } from '../../game/buildPiece';
import { Game, type DrawnShape, type PieceInstance } from '../../game/engine';
import { BOARD_H, type InkChoice, type LevelDef, type PieceDef, type Vec } from '../../game/types';
import { foxFacing, makeWind } from '../../game/yard';
import { Course, HEN_R, toughness, type Stretch } from './course';

/**
 * The endless climb. The hen hops by herself, off whatever she lands on, and the player draws what that is.
 *
 *  - Every hop is as high as the last. Sideways she goes by the slope of what she lands on.
 *  - Lines stay where they are drawn. She goes up through them and lands on top of them.
 *  - A line hangs on nails, and each landing costs it one. With the last one it falls.
 *  - Ink comes back with time, with height and with corn.
 *  - The view goes up with her and never down, and higher up it doesn't wait for her any more.
 *
 * It is a Game that is never finished being built: pieces are added above the view and taken away below it. Like any
 * other, it does the same thing with the same seed and the same inputs. The view is part of that, as she is lost
 * when she drops out of it.
 */

const STEP = 1 / 60;
/** Lighter than in the levels, so that there is time to see where she is going. */
const FLOAT = 0.8;
const GRAVITY = 10 * FLOAT;
/** How high she hops, in metres. */
export const HOP = 3.2;
const speedFor = (height: number) => Math.sqrt(2 * GRAVITY * height);
/** How fast a slope sends her sideways (m/s): this for a slope as steep as they come, less for a gentler one. */
export const SLOPE = 6.5;
/** How much of her way sideways she keeps when she lands on a line, and on something level. */
const KEEPS_LINE = 0.3;
const KEEPS = 0.6;
const FASTEST = 4.5;
const WALL_BOUNCE = 0.8;
/** Landings closer together than this (s) are one. */
const AGAIN = 0.25;

/** What the pot holds, and what goes into it: per second, per metre up, per kernel of corn. All in metres of line. */
export const POT = 6;
export const INK = { second: 0.35, metre: 0.5, corn: 1.5 };
/** At its toughest a metre up is worth this much less. */
const DEARER = 0.3;

/** She has this many metres of screen below her at the top of a hop. */
const EYE = 7.4;
const PACE = 3.5;
/** The view waits while a line is being drawn, but not for longer than this (s). Then the line is done. */
export const PATIENCE = 1.6;
/** Pieces are made this far ahead of the view, and go once they are this far below it. */
const AHEAD = 5;
const BEHIND = 1.5;
/** From here on (metres) a line hangs on one nail only. */
export const ONE_NAIL = 170;

/** How fast the view goes up by itself (m/s) once she has got this far. */
export const creep = (height: number): number => (height < 15 ? 0 : 0.12 + 0.68 * toughness(height - 15));

/** Out of the way, so that the engine gets its parts for these ready. They are gone before anything happens. */
const STAND_INS: PieceDef[] = [
  { id: 'spare-spring', shape: { kind: 'box', w: 1, h: 0.4 }, x: 5, y: -60, fixed: true, spring: 1 },
  { id: 'spare-crate', shape: { kind: 'box', w: 1, h: 1 }, x: 5, y: -70, fixed: true, breaks: 5 },
];

const LEVEL: LevelDef = {
  id: 'endless-climb',
  title: 'Endless climb',
  difficulty: 'medium',
  goal: 'Get the hen as high up as you can.',
  hint: '',
  pieces: [{ id: 'hen', shape: { kind: 'ball', r: HEN_R }, skin: 'hen', x: 5, y: HEN_R }, ...STAND_INS],
  inkLimit: POT,
  // The walls go up as far as the board does, and this is further than anybody gets.
  tall: 200_000,
  win: [{ type: 'above', a: 'hen', y: 1e9 }],
  hold: 1,
  par: { time: 1, shapes: 1 },
};

/** A drawn line as it hangs there. */
export interface Hanging {
  nails: number;
  /** It has come off, and falls. */
  loose: boolean;
}

export class ClimbGame extends Game {
  /** How far up the bottom of the screen is, now and a step ago. */
  low = 0;
  lowBefore = 0;
  /** The furthest up her feet have been, in metres. */
  reached = 0;
  corn = 0;
  steps = 0;
  /** How often things have happened, for the sounds. */
  readonly count = { hops: 0, springs: 0, corn: 0, fallen: 0, lines: 0 };
  /** When she last took off, in steps, and where her last corn was, for the painter. */
  hopAt = -Infinity;
  ate: { at: Vec; step: number } | null = null;
  readonly hen: PieceInstance;
  readonly course: Course;
  readonly lines = new Map<Body, Hanging>();
  /** The stretches on the board, lowest first. */
  readonly stretches: Stretch[] = [];

  private landed: { body: Body; normal: Vec } | null = null;
  /** Her way sideways, before anything got in it. */
  private drift = 0;
  /** How long the line in progress has taken so far (s). */
  private drawing = 0;

  constructor(readonly seed: number) {
    super(LEVEL);
    this.hen = this.pieces[0];
    for (const p of this.pieces.slice(1)) this.takeAway(p);
    const { body } = this.hen;
    body.setGravityScale(FLOAT);
    body.setFixedRotation(true);
    // Not solid to her until she has landed on it: see onTouch.
    this.world.on('pre-solve', (c) => this.onTouch(c));
    this.course = new Course(seed);
    this.makeMore();
    // She doesn't wait for the first line. Nothing can happen to her on the ground.
    this.status = 'running';
  }

  // ------------------------------------------------------------- the board

  private put(def: PieceDef): void {
    const { body } = buildPiece(this.world, this.body('floor')!, def);
    const { x, y } = body.getPosition();
    this.pieces.push({ def, body, prev: { x, y, a: body.getAngle() } });
    const { shape } = def;
    if (def.wind && shape.kind === 'box') this.yard!.winds.push(makeWind(def, body, def.wind.reach, shape));
    if (def.spring) this.yard!.trampolines.push({ def, body, up: [0, 1], sprungAt: -Infinity, bounces: new Map() });
    if (shape.kind === 'fox') this.yard!.foxes.push({ def, body, dir: foxFacing(def), pause: 0, walked: 0 });
    if (def.breaks) this.crates!.crates.push({ def, body, limit: def.breaks, worst: 0, scar: [0, 0], shove: [0, 0], brokenAt: null });
  }

  private takeAway(piece: PieceInstance): void {
    drop(this.pieces, (p) => p === piece);
    drop(this.yard!.winds, (w) => w.body === piece.body);
    drop(this.yard!.trampolines, (t) => t.body === piece.body);
    drop(this.yard!.foxes, (f) => f.body === piece.body);
    drop(this.crates!.crates, (c) => c.body === piece.body);
    this.world.destroyBody(piece.body);
  }

  private makeMore(): void {
    while (this.course.top < this.low + BOARD_H + AHEAD) {
      const s = this.course.next();
      this.stretches.push(s);
      for (const p of s.pieces) this.put(p);
    }
  }

  /** Whatever is below the view for good goes. */
  private tidy(): void {
    const under = this.low - BEHIND;
    for (const p of this.pieces.filter((p) => p !== this.hen && topOf(p.body) < under)) this.takeAway(p);
    for (const d of this.drawn.filter((d) => topOf(d.body) < under)) {
      drop(this.drawn, (o) => o === d);
      this.lines.delete(d.body);
      this.world.destroyBody(d.body);
    }
    drop(this.stretches, (s) => s.to < under);
  }

  // ------------------------------------------------------------- the lines

  /** She and other lines are no obstacle to a line: there is no time to be careful about them. */
  protected override blocksInk(f: Fixture): boolean {
    return super.blocksInk(f) && f.getBody() !== this.hen.body && !this.lines.has(f.getBody());
  }

  override beginStroke(p: Vec): boolean {
    this.drawing = 0;
    return super.beginStroke(this.onScreen(p));
  }

  override extendStroke(p: Vec): void {
    super.extendStroke(this.onScreen(p));
  }

  private onScreen([x, y]: Vec): Vec {
    return [x, Math.min(this.low + BOARD_H, Math.max(this.low, y))];
  }

  protected override addSolid(solid: { body: Body; points: Vec[] }, half: number, ink: InkChoice): void {
    super.addSolid(solid, half, ink);
    solid.body.setStatic();
    // There is only room for one nail in a dot.
    this.lines.set(solid.body, { nails: this.reached < ONE_NAIL && solid.points.length > 1 ? 2 : 1, loose: false });
    this.count.lines++;
  }

  hanging(d: DrawnShape): Hanging {
    return this.lines.get(d.body)!;
  }

  // --------------------------------------------------------------- the hen

  private onTouch(contact: Contact): void {
    const { body } = this.hen;
    const a = contact.getFixtureA().getBody();
    const b = contact.getFixtureB().getBody();
    if (a !== body && b !== body) return;
    const other = a === body ? b : a;
    const m = contact.getWorldManifold(null);
    if (!m) return;
    const side = a === body ? -1 : 1;
    const nx = m.normal.x * side;
    const ny = m.normal.y * side;
    const falling = body.getLinearVelocity().y <= 0.5;
    const line = this.lines.get(other);
    contact.setFriction(0);
    // A line only ever holds her from below. Otherwise every line would be in the way of the next hop.
    if (line && (line.loose || !falling || ny < 0.3)) contact.setEnabled(false);
    else if (falling && ny >= (line ? 0.3 : 0.5)) {
      if (!this.landed || ny > this.landed.normal[1]) this.landed = { body: other, normal: [nx, ny] };
    } else if (Math.abs(nx) > 0.7) contact.setRestitution(WALL_BOUNCE);
  }

  private hop(): void {
    const { landed, hen } = this;
    this.landed = null;
    if (!landed) return;
    const { body, normal } = landed;
    const line = this.lines.get(body);
    const tramp = this.yard!.trampolines.find((t) => t.body === body);
    const keeps = line ? KEEPS_LINE : KEEPS;
    const vx = Math.min(FASTEST, Math.max(-FASTEST, keeps * this.drift + SLOPE * normal[0]));
    hen.body.setLinearVelocity(new Vec2(vx, speedFor(tramp ? tramp.def.spring! : HOP)));
    // With something low over her head she is down again at once. That is still the same landing.
    const same = this.steps - this.hopAt < AGAIN / STEP;
    this.hopAt = this.steps;
    if (same) return;
    if (tramp) {
      tramp.sprungAt = this.yard!.time;
      this.count.springs++;
    } else this.count.hops++;
    if (!line) return;
    if (--line.nails > 0) return;
    line.loose = true;
    this.count.fallen++;
    body.setDynamic();
    // It tips over the way she pushed it.
    body.setAngularVelocity(normal[0] > 0 ? 1.2 : -1.2);
    for (let f = body.getFixtureList(); f; f = f.getNext()) f.setSensor(true);
  }

  private eat(): void {
    const { x, y } = this.hen.body.getPosition();
    for (const p of this.pieces) {
      if (p.def.shape.kind !== 'star' || Math.hypot(p.def.x - x, p.def.y - y) > p.def.shape.r + HEN_R) continue;
      this.corn++;
      this.count.corn++;
      this.pot!.refill(INK.corn);
      this.ate = { at: [p.def.x, p.def.y], step: this.steps };
      this.takeAway(p);
      return;
    }
  }

  // -------------------------------------------------------------- the view

  private follow(): void {
    this.lowBefore = this.low;
    if (this.stroke) {
      this.drawing += STEP;
      // Neither the view nor the pot has to wait for a finger that has gone to sleep.
      if (this.drawing < PATIENCE) return;
      this.endStroke();
    }
    const gap = this.hen.body.getPosition().y - EYE - this.low;
    this.low += Math.max(creep(this.reached) * STEP, gap * (1 - Math.exp(-PACE * STEP)));
  }

  override step(): void {
    this.drift = this.hen.body.getLinearVelocity().x;
    super.step();
    this.steps++;
    if (this.status !== 'running') {
      this.lowBefore = this.low;
      return;
    }
    this.hop();
    this.eat();
    const { y } = this.hen.body.getPosition();
    const up = Math.max(0, y - HEN_R - this.reached);
    this.reached += up;
    this.pot!.refill(INK.second * STEP + INK.metre * up * (1 - DEARER * toughness(y)));
    this.follow();
    if (y < this.low - HEN_R) {
      this.cancelStroke();
      this.status = 'lost';
      return;
    }
    this.makeMore();
    this.tidy();
  }

  /** Where the bottom of the screen is this very frame. */
  get lowNow(): number {
    return this.lowBefore + (this.low - this.lowBefore) * this.alpha;
  }

  /** Whole metres climbed. */
  get metres(): number {
    return Math.floor(this.reached);
  }

  override get lostMessage(): string {
    return this.yard?.caught ? 'The fox got the hen.' : 'She missed her step.';
  }
}

function drop<T>(from: T[], which: (t: T) => boolean): void {
  for (let i = from.length - 1; i >= 0; i--) if (which(from[i])) from.splice(i, 1);
}

function topOf(body: Body): number {
  let top = -Infinity;
  for (let f = body.getFixtureList(); f; f = f.getNext()) top = Math.max(top, f.getAABB(0)?.upperBound.y ?? -Infinity);
  return top;
}
