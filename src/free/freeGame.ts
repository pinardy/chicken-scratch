import { AABB, MouseJoint, Vec2 } from 'planck';
import type { Body } from 'planck';
import { kindOf } from '../editor/catalog';
import { resize } from '../editor/ops';
import { localBox } from '../editor/shapes';
import type { DrawnShape, PieceInstance, Pose } from '../game/engine';
import { DEG, dist, lerp, nearestOnPath } from '../game/geometry';
import { outline } from '../game/fire';
import { MOST, stretchOf } from '../game/elastic';
import { INK_IDS, isChain, isRope } from '../game/inks';
import { dotSize } from '../game/mushrooms';
import type { Pull } from '../game/sling';
import { shapeFox } from '../game/yard';
import { DOT_R, HALF, bodiesOf, buildDot, buildLine, copyBody, moveLike } from '../game/stroke';
import { BOARD_W, type InkChoice, type LevelDef, type PieceDef, type Vec } from '../game/types';
import { Attempt } from '../game/undo';

/**
 * Free play: a board to mess about on. There is nothing to win or lose, and pieces come and go while things move.
 *
 * The engine builds everything on a board together, so nothing can be added to one later. Instead a changed
 * board is a new one, made to stand exactly where the old one stood (`changed`). So every kind of piece can be
 * dropped in at any time without knowing about it, and undo is simply going back to a board that was kept.
 */

/** A line as it was drawn, to draw it again when everything is put back. */
export interface Line {
  id: string;
  ink: InkChoice;
  points: Vec[];
  /** Elastic that was put down again: how many times its own length it was then. Freshly drawn, it is always the same. */
  stretch?: number;
}

/** Where the player put everything, whatever has become of it since. This is what is saved. */
export interface Setup {
  /** Only its pieces, water, mud, upside-down zones and scenery count. */
  level: LevelDef;
  lines: Line[];
}

/** Where a slowed-down board is concerned, this much faster is as fast as ever. */
const SLOWER = 3;
/** Drawn shapes on one board. Enough for a mess, few enough for a cheap phone. Rope counts for more: it has many parts. */
export const MOST_LINES = 20;
export const MOST_ROPES = 4;
/** What is left of an egg stays, but not of all eggs. */
const MOST_MESS = 8;
/** How a hen leaves the ground (m/s) when she is tapped, and when she meets the fox. */
const HOP = 4.5;
const FRIGHT = 7;
/** Corn makes a bird this much bigger, up to a point. */
const GROWTH = 1.15;
const BIGGEST = 0.9;
/** How hard a finger pulls, as an acceleration (m/s^2). It is no match for a wall, but can carry a hen in a basket. */
const PULL = 260;

/** Parts of the engine that keep something about the pieces on them can take it along to the next board. */
interface Adopts {
  /** `heir` also knows what has become of a piece that was turned or made bigger. */
  adopt?(from: unknown, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void;
}

export type News = 'cluck' | 'peck' | 'crack';

export interface Change {
  /** The pieces to go on with. One that is still the very same object as in `now` carries on as it was. */
  now: LevelDef;
  next: LevelDef;
  /** Shapes to leave out. */
  without?: DrawnShape[];
  /** A shape from another board to add, where it is there. */
  plus?: { from: FreeGame; shape: DrawnShape };
  /** Have the new board ready for rope, even if there is none on it yet. */
  roped?: boolean;
  /** Keep what "Again" goes back to, for things that happened by themselves. */
  sameSetup?: boolean;
}

const isBird = (def: PieceDef) => ['hen', 'chick', 'walker'].includes(kindOf(def));

/** The level behind a set-up, with everything the engine wants to know. */
const playable = (level: LevelDef, pieces: PieceDef[], roped: boolean): LevelDef => ({
  id: level.id,
  title: 'Free play',
  difficulty: 'easy',
  goal: 'Free play. There is nothing to win and nothing to lose.',
  hint: '',
  pieces,
  ...(level.water?.length ? { water: level.water } : {}),
  ...(level.mud?.length ? { mud: level.mud } : {}),
  ...(level.upside?.length ? { upside: level.upside } : {}),
  ...(level.moon ? { moon: true } : {}),
  ...(level.storm ? { storm: level.storm } : {}),
  ...(level.daynight ? { daynight: level.daynight } : {}),
  // Rope, elastic and clay are hard work: a board that has them takes three times as long to work out.
  inks: roped ? INK_IDS : INK_IDS.filter((i) => !isChain(i)),
  win: [],
  hold: 0,
  par: { time: 1, shapes: 1 },
  free: true,
});

export class FreeGame extends Attempt {
  slow = false;
  /** Time stands still until the player says otherwise. Without it, the next thing they do sets it going. */
  paused = false;
  /** Told what happens, for the sounds. */
  onNews?: (what: News) => void;
  /** A bird has got to some corn. Only a new board can have that gone and her bigger: see `fed`. */
  onFed?: () => void;
  /** Something has been drawn, or shot off, on a board that was like this just before. */
  onDrawn?: (before: FreeGame) => void;
  /** Which line of the set-up each shape is. */
  readonly lineOf = new Map<DrawnShape, Line>();

  private meal: { corn: string; bird: string } | null = null;
  /** Counts on from board to board, so that no two halves go by the same name. */
  private halves = 0;
  private pulled: { joint: MouseJoint; body: Body } | null = null;
  /** When each bird last took off, in steps, so that one scare is one hop. */
  private readonly hopped = new Map<Body, number>();

  private constructor(
    readonly setup: Setup,
    pieces: PieceDef[],
    roped: boolean,
  ) {
    super(playable(setup.level, pieces, roped));
  }

  /** A set-up as the player left it, waiting to be set going. */
  static from(setup: Setup): FreeGame {
    const game = new FreeGame({ level: setup.level, lines: [...setup.lines] }, setup.level.pieces, setup.lines.some((l) => isChain(l.ink)));
    for (const line of setup.lines) game.drawAgain(line);
    return game;
  }

  // ----------------------------------------------------------------- time

  /** True while nothing moves. */
  get still(): boolean {
    return this.paused || this.waiting || this.status === 'ready';
  }

  go(): void {
    if (this.status === 'ready') this.status = 'running';
    this.waiting = this.paused = false;
  }

  hold(): void {
    this.paused = true;
    this.waiting = this.status !== 'ready';
  }

  override advance(dt: number): void {
    super.advance(this.slow ? dt / SLOWER : dt);
  }

  override step(): void {
    if (this.still) return;
    // A hen on a trampoline keeps at it for as long as there is nobody waiting for her to finish.
    for (const t of this.yard?.trampolines ?? []) t.bounces.clear();
    super.step();
    this.startle();
    this.singe();
    this.feed();
    this.nameHalves();
    if (this.eggs?.carryOn()) {
      if (this.eggs.mess.length > MOST_MESS) this.eggs.mess.shift();
      this.onNews?.('crack');
    }
  }

  /** What scissors have cut off, and an echo, can be picked up like any other line. It isn't part of the set-up, though: "Again" brings back the whole of it. */
  private nameHalves(): void {
    if (!this.snips?.count.snipped && !this.echoes?.count) return;
    for (const d of this.drawn) if (d.half && !this.lineOf.has(d)) this.lineOf.set(d, { id: `half:${this.halves++}`, ink: d.ink, points: d.points });
  }

  // --------------------------------------------------------------- drawing

  override endStroke(): boolean {
    const { stroke, strokeInk: ink } = this;
    if (!stroke) return false;
    const earlier = this.onDrawn && this.copy();
    if (!super.endStroke()) return false;
    if (this.paused) this.waiting = true;
    const shape = this.drawn[this.drawn.length - 1];
    const points = stroke.map(([x, y]): Vec => [x, y]);
    this.note(shape, { id: freshLine(this.setup.lines), ink, points: isDot(shape) ? points.slice(-1) : points });
    if (earlier) this.onDrawn?.(earlier);
    return true;
  }

  override shoot(pull: Pull): boolean {
    const earlier = this.onDrawn && this.copy();
    if (!super.shoot(pull)) return false;
    if (this.paused) this.waiting = true;
    if (earlier) this.onDrawn?.(earlier);
    return true;
  }

  private note(shape: DrawnShape, line: Line): void {
    this.lineOf.set(shape, line);
    this.setup.lines.push(line);
    // Ink that vanishes makes room for more and more of it, but "Again" brings back all there is in the set-up.
    const { lines } = this.setup;
    const here = new Set([...this.lineOf].flatMap(([d, l]) => (d.gone ? [] : l)));
    for (let i = 0; lines.length > MOST_LINES && i < lines.length; ) if (here.has(lines[i])) i++; else lines.splice(i, 1);
  }

  /** Why nothing more can be drawn, if that is so. */
  get crowded(): boolean {
    const here = this.shapes.filter((d) => !d.gone);
    // What has been cut up is hardly more to work out than it was. Still, there is an end to it.
    return here.length >= MOST_LINES || this.drawn.filter((d) => !d.gone).length >= 2 * MOST_LINES || (isChain(this.inkPick) && here.filter((d) => d.rope).length >= MOST_ROPES);
  }

  /** Put a line of the set-up on the board. Unlike one that is being drawn, nothing can be in its way. */
  private drawAgain(line: Line): void {
    if (isRope(line.ink) && line.points.length > 1) {
      this.stroke = line.points;
      this.strokeInk = line.ink;
      // This knots it to whatever its ends are next to.
      const { status, waiting, laid } = this;
      this.laid = line.stretch ?? laid;
      if (super.endStroke()) this.lineOf.set(this.drawn[this.drawn.length - 1], line);
      this.laid = laid;
      this.status = status;
      this.waiting = waiting;
      return;
    }
    const dot = line.points.length === 1;
    this.addSolid(dot ? buildDot(this.world, line.points[0], line.ink) : buildLine(this.world, line.points, line.ink), dot ? DOT_R : HALF, line.ink);
    this.lineOf.set(this.drawn[this.drawn.length - 1], line);
    this.echoes?.hear(line.points, line.ink);
    this.herd?.order(line.points[line.points.length - 1]);
  }

  // ---------------------------------------------------------------- pieces

  /** The board as a level: every piece that is still there, where it is now. */
  board(): LevelDef {
    const pieces = this.pieces.filter((p) => p.body.isActive()).map((p) => whereItIs({ ...p, def: this.snow?.asItIs(p.body) ?? this.ice?.asItIs(p.body) ?? p.def }, this.crows?.carries(p.body) || this.cannons?.holds(p.body)));
    return { ...this.setup.level, pieces };
  }

  /** A copy of the board at this very moment, for undo to go back to. */
  copy(): FreeGame {
    const now = this.board();
    return this.changed({ now, next: now });
  }

  /** The board with something changed about it, going on from this moment. */
  changed({ now, next, without = [], plus, roped, sameSetup }: Change): FreeGame {
    const setup = sameSetup ? this.setup : this.newSetup(now, next, without);
    const shapes = this.drawn.filter((d) => !d.gone && !without.includes(d));
    const rope = roped || isChain(this.inkPick) || plus?.shape.rope !== undefined || shapes.some((d) => d.rope);
    const game = new FreeGame({ level: setup.level, lines: [...setup.lines] }, next.pieces, rope);
    game.status = this.status;
    game.waiting = this.waiting;
    game.paused = this.paused;
    game.slow = this.slow;
    game.inkPick = this.inkPick;
    game.time = this.time;
    game.halves = this.halves;

    const bodies = new Map<Body, Body>();
    for (const id of ['floor', 'leftWall', 'rightWall']) bodies.set(this.body(id)!, game.body(id)!);
    for (const piece of game.pieces) {
      const was = now.pieces.includes(piece.def) && this.pieces.find((p) => p.def.id === piece.def.id);
      if (!was) continue;
      bodies.set(was.body, piece.body);
      if (!piece.body.isStatic()) moveLike(piece.body, was.body);
      piece.prev = before(was, piece.body);
    }
    const twin = (body: Body) => bodies.get(body);
    // A knot also holds on to something that was turned or made bigger, if it is still where the knot is.
    const knots = (body: Body, [x, y]: Vec) => {
      const id = this.pieces.find((p) => p.body === body)?.def.id;
      const now = twin(body) ? undefined : game.pieces.find((p) => p.def.id === id);
      const b = now && localBox(now.def.shape);
      return b && x > b.x0 - HALF && x < b.x1 + HALF && y > b.y0 - HALF && y < b.y1 + HALF ? now.body : twin(body);
    };
    // Ropes last, as they may be tied to anything else.
    for (const d of [...shapes.filter((d) => !d.rope), ...shapes.filter((d) => d.rope)]) {
      const line = this.lineOf.get(d);
      const copy = game.addCopy(d, knots);
      if (line) game.lineOf.set(copy, line);
      copy.half = d.half;
      bodiesOf(d).forEach((b, i) => bodies.set(b, bodiesOf(copy)[i]));
    }
    game.takeOver(this, twin, (body) => {
      const id = this.pieces.find((p) => p.body === body)?.def.id;
      return twin(body) ?? game.pieces.find((p) => p.def.id === id)?.body;
    });
    // Put down next to honey, it sticks, like a line that is drawn there.
    if (plus) {
      const line = plus.from.lineNow(plus.shape, freshLine(game.setup.lines));
      game.setup.lines.push(line);
      if (plus.shape.rope) game.drawAgain(line);
      else game.lineOf.set(game.addCopy(plus.shape, twin, false), line);
    }
    // What rested on something that has gone may have been fast asleep.
    if (without.length || next.moon !== now.moon || next.upside !== now.upside || this.pieces.some((p) => p.body.isActive() && !twin(p.body))) {
      for (const b of bodies.values()) if (b.isDynamic()) b.setAwake(true);
    }
    if (this.pull && game.slings?.slings[this.pull.sling]?.def === this.slings!.slings[this.pull.sling].def) game.pull = this.pull;
    // A line that is being drawn meanwhile. Rope, honey or copper that has yet to leave the piece it was begun on can't come along.
    if (this.stroke && !(isRope(this.strokeInk) && this.ropes?.waiting) && !(this.strokeInk === 'honey' && this.honey?.waiting) && !(this.strokeInk === 'copper' && this.circuits?.waiting)) {
      game.stroke = this.stroke;
      game.strokeInk = this.strokeInk;
      game.ink = this.ink;
    }
    return game;
  }

  /** What "Again" goes back to after a change: what has been touched is where it is now, the rest where it was put. */
  private newSetup(now: LevelDef, next: LevelDef, without: DrawnShape[]): Setup {
    const { level, lines } = this.setup;
    const before = new Set(now.pieces.map((p) => p.id));
    const after = new Map(next.pieces.map((p) => [p.id, p]));
    // Broken things come back as well, so they stay in the set-up even though they are nowhere on the board.
    const pieces = level.pieces.flatMap((p) => {
      const n = after.get(p.id);
      return n ? (now.pieces.includes(n) ? p : n) : before.has(p.id) ? [] : p;
    });
    // Half a plank is no such thing: "Again" brings back the whole of it.
    pieces.push(...next.pieces.filter((p) => !p.half && !level.pieces.some((q) => q.id === p.id)));
    const left = without.map((d) => this.lineOf.get(d));
    return { level: { ...level, water: next.water, mud: next.mud, upside: next.upside, moon: next.moon, storm: next.storm, daynight: next.daynight, pieces }, lines: lines.filter((l) => !left.includes(l)) };
  }

  private addCopy(d: DrawnShape, twin: (body: Body, at: Vec) => Body | undefined, copied = true, whole = true): DrawnShape {
    if (!d.rope) {
      // Burnt in two, it has more than one body.
      const parts = whole ? bodiesOf(d) : [d.body];
      const bodies = parts.map((b) => copyBody(this.world, b));
      this.addSolid({ body: bodies[parts.indexOf(d.body)], points: d.points }, isDot(d) ? DOT_R * dotSize(d) : HALF, d.ink, copied, false);
      const shape = this.drawn[this.drawn.length - 1];
      if (bodies.length > 1) shape.links = bodies;
      for (const b of bodies) if (b !== shape.body) this.honey?.know(b, d.ink);
      shape.prev = before(d, shape.body);
      return shape;
    }
    const all = whole && d.ropes ? d.ropes : [d.rope];
    const ropes = all.map((r) => this.ropes!.copy(r, twin));
    const rope = ropes[all.indexOf(d.rope)];
    const middle = rope.links[rope.links.length >> 1].body;
    const links = ropes.flatMap((r) => r.links.map((l) => l.body));
    // As the engine does for a new one.
    for (const { body, a, b } of ropes.flatMap((r) => r.links)) this.pond?.addDrawn(body, [lerp(a, b, 0.3), lerp(a, b, 0.7)], HALF, d.ink);
    const shape: DrawnShape = { body: middle, points: d.points, ink: d.ink, prev: before(d, middle), links, rope };
    if (ropes.length > 1) shape.ropes = ropes;
    this.drawn.push(shape);
    return shape;
  }

  /** What the parts of the engine know about things that have carried on: how far a gate is, which way a fox goes. */
  private takeOver(old: FreeGame, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    for (const fox of this.yard?.foxes ?? []) {
      const was = old.yard?.foxes.find((f) => twin(f.body) === fox.body);
      if (!was) continue;
      if (was.dir !== fox.dir) shapeFox(fox.body, fox.def, was.dir);
      Object.assign(fox, { dir: was.dir, pause: was.pause, walked: was.walked, hop: was.hop, minding: was.minding, scare: was.scare });
      if (was.scare?.fled) fox.body.setActive(false);
    }
    for (const gate of this.gates?.gates ?? []) {
      const was = old.gates?.gates.find((g) => twin(g.body) === gate.body);
      if (was) Object.assign(gate, { out: was.out, speed: was.speed, open: was.open, waiting: was.waiting });
    }
    for (const button of this.gates?.buttons ?? []) {
      const was = old.gates?.buttons.find((b) => twin(b.body) === button.body);
      if (was) Object.assign(button, { weight: was.weight, down: was.down, sunk: was.sunk, gauge: was.gauge, recent: [...was.recent] });
    }
    for (const crate of this.crates?.crates ?? []) {
      const was = old.crates?.crates.find((c) => twin(c.body) === crate.body);
      if (was) Object.assign(crate, { worst: was.worst, scar: was.scar, shove: was.shove });
    }
    if (this.pond && old.pond) this.pond.time = old.pond.time;
    if (this.eggs && old.eggs) {
      this.eggs.time = old.eggs.time;
      for (const egg of this.eggs.eggs) {
        const was = old.eggs.eggs.find((e) => twin(e.body) === egg.body);
        if (was) Object.assign(egg, { worst: was.worst, scar: was.scar });
      }
      for (const mess of old.eggs.mess) {
        const on = twin(mess.on);
        if (on) this.eggs.mess.push({ ...mess, on });
      }
    }
    // Anything that has been added to the engine since can see to itself.
    const parts = this as unknown as Record<string, Adopts | null | undefined>;
    const theirs = old as unknown as Record<string, unknown>;
    for (const key of Object.keys(parts)) {
      if (theirs[key] && typeof parts[key]?.adopt === 'function') parts[key].adopt(theirs[key], twin, heir);
    }
  }

  // ------------------------------------------------------ taking hold of things

  /** The drawn shape a press at p is on. Pieces are picked as in the editor. */
  shapeAt(p: Vec, reach: number): DrawnShape | null {
    let found: DrawnShape | null = null;
    let nearest = HALF + reach;
    for (const d of this.drawn) {
      if (d.gone) continue;
      const parts = d.rope
        ? (d.ropes ?? [d.rope]).flatMap((r) => r.links.map((l) => ({ body: l.body, points: [l.a, l.b] })))
        : (this.fires?.fuseOf(d)?.parts.map((p) => ({ body: p.body, points: outline(p.bits) })) ?? [d]);
      for (const { body, points } of parts) {
        const l = body.getLocalPoint(new Vec2(p[0], p[1]));
        const away = dist([l.x, l.y], nearestOnPath([l.x, l.y], points));
        if (away <= nearest) [found, nearest] = [d, away];
      }
    }
    return found;
  }

  /** The line a shape is now, on the board, under a name of its own. */
  lineNow(d: DrawnShape, id: string): Line {
    const at = (body: Body, [x, y]: Vec): Vec => {
      const w = body.getWorldPoint(new Vec2(x, y));
      return [w.x, w.y];
    };
    const points = d.rope
      ? [at(d.rope.links[0].body, d.rope.links[0].a), ...d.rope.links.map((l) => at(l.body, l.b))]
      : d.points.map((p) => at(d.body, p));
    if (d.rope?.band?.ring) points.push(points[0]);
    return { id, ink: d.ink, points, ...(d.rope?.band && { stretch: Math.min(MOST, stretchOf(d.rope)) }) };
  }

  /** A board with nothing on it but one of the shapes from this one, for carrying it about. */
  justThis(d: DrawnShape): { game: FreeGame; shape: DrawnShape } {
    const game = new FreeGame({ level: { ...this.setup.level, pieces: [], water: undefined, mud: undefined, upside: undefined }, lines: [] }, [], d.rope !== undefined);
    return { game, shape: game.addCopy(d, () => undefined, true, false) };
  }

  /** Move a whole shape without anything getting in the way. */
  static shift(d: DrawnShape, dx: number, dy: number): void {
    for (const { body, prev } of d.rope?.links ?? [d]) {
      const { x, y } = body.getPosition();
      body.setTransform(new Vec2(x + dx, y + dy), body.getAngle());
      Object.assign(prev, { x: x + dx, y: y + dy, a: body.getAngle() });
    }
  }

  /** The loose thing with this body follows the pointer from now on. False if it is nailed down, or stuck to what is. */
  grab(body: Body, p: Vec): boolean {
    this.letGo();
    // A mill turns, but its hub is nailed down. A wheel that was drawn on one can be turned by hand, though.
    if (this.still || !body.isDynamic() || !body.isActive() || this.mills?.has(body) || this.turnstiles?.has(body) || this.honey?.isFast(body)) return false;
    const joint = new MouseJoint(
      { maxForce: PULL * Math.max(body.getMass(), 0.3), frequencyHz: 6, dampingRatio: 0.8 },
      this.body('floor')!,
      body,
      new Vec2(p[0], p[1]),
    );
    this.world.createJoint(joint);
    body.setAwake(true);
    this.pulled = { joint, body };
    return true;
  }

  drag(p: Vec): void {
    if (this.holding()) this.pulled!.joint.setTarget(new Vec2(p[0], p[1]));
  }

  /** What is pulled at can burn up in the hand, and the joint with it. */
  private holding(): boolean {
    for (let j = this.pulled?.body.getJointList(); j; j = j.next ?? null) if (j.joint === this.pulled!.joint) return true;
    return false;
  }

  letGo(): void {
    if (this.pulled && this.holding()) this.world.destroyJoint(this.pulled.joint);
    this.pulled = null;
  }

  /** The body of a drawn shape that is closest to p. */
  static partAt(d: DrawnShape, p: Vec): Body {
    const away = (b: Body) => Vec2.distance(b.getWorldCenter(), new Vec2(p[0], p[1]));
    return bodiesOf(d).reduce((a, b) => (away(b) < away(a) ? b : a));
  }

  piece(id: string): PieceInstance | undefined {
    return this.pieces.find((p) => p.def.id === id && p.body.isActive());
  }

  // ----------------------------------------------------------------- birds

  /** A tap makes a bird hop, if there is anything for her to push off from. And it rings a bell, and wakes a dog. */
  poke(id: string): void {
    const piece = this.piece(id);
    if (piece && isBird(piece.def) && !this.still) this.hopUp(piece.body, HOP, 0);
    if (piece?.def.bell && !this.still) this.bells?.strike(piece.body);
    if (piece && !this.still) this.hush?.nudge(piece.body);
  }

  /** False if she only just did. */
  private hopUp(body: Body, speed: number, side: number): boolean {
    if (this.steps - (this.hopped.get(body) ?? -Infinity) < 30) return false;
    this.hopped.set(body, this.steps);
    const v = body.getLinearVelocity();
    body.setLinearVelocity(new Vec2(v.x + side, Math.max(v.y, speed)));
    body.setAwake(true);
    this.onNews?.('cluck');
    return true;
  }

  /** Nobody gets caught here. She just gets away as fast as she can. */
  private startle(): void {
    const { yard } = this;
    if (!yard?.caught) return;
    const bird = this.pieces.find((p) => p.def === yard.caught);
    yard.caught = null;
    if (!bird?.body.isDynamic()) return;
    const { x } = bird.body.getPosition();
    const near = [...yard.foxes].sort((a, b) => Math.abs(a.body.getPosition().x - x) - Math.abs(b.body.getPosition().x - x))[0];
    this.hopUp(bird.body, FRIGHT, x < near.body.getPosition().x ? -2 : 2);
  }

  /** Nor does fire do worse than send her flying. */
  private singe(): void {
    const body = this.fires?.carryOn();
    if (!body?.isDynamic()) return;
    const x = body.getPosition().x;
    if (this.hopUp(body, FRIGHT, x < 1 ? 2 : x > BOARD_W - 1 || this.steps % 2 ? -2 : 2)) this.fires!.singe(body);
  }

  /** Birds eat the corn. */
  private feed(): void {
    if (this.meal) return;
    for (const corn of this.pieces) {
      if (corn.def.shape.kind !== 'star') continue;
      for (let e = corn.body.getContactList(); e; e = e.next ?? null) {
        const bird = e.contact.isTouching() && this.pieces.find((p) => p.body === e.other && isBird(p.def));
        if (!bird) continue;
        this.meal = { corn: corn.def.id, bird: bird.def.id };
        this.onNews?.('peck');
        this.onFed?.();
        return;
      }
    }
  }

  /** The board once she has eaten. */
  fed(): FreeGame | null {
    const { meal } = this;
    if (!meal) return null;
    const now = this.board();
    const pieces = now.pieces.filter((p) => p.id !== meal.corn).map((p) => (p.id === meal.bird ? grown(p) : p));
    const game = this.changed({ now, next: { ...now, pieces }, sameSetup: true });
    // She is a new piece now, but she was on her way somewhere. She is in the right place already, and may be stuck there.
    const was = this.piece(meal.bird);
    const is = game.piece(meal.bird);
    if (was && is && !is.body.isStatic()) {
      is.body.setLinearVelocity(was.body.getLinearVelocity());
      is.body.setAngularVelocity(was.body.getAngularVelocity());
    }
    return game;
  }

  /** Whether there is anything solid here, for putting something down. */
  occupied(x0: number, y0: number, x1: number, y1: number): boolean {
    let found = false;
    this.world.queryAABB(new AABB(new Vec2(x0, y0), new Vec2(x1, y1)), () => {
      found = true;
      return false;
    });
    return found;
  }
}

/** Where a thing was a step ago. The engine counts turns afresh for its copy, which must not be seen to spin round. */
const before = ({ body, prev }: { body: Body; prev: Pose }, copy: Body): Pose => ({ ...prev, a: prev.a + copy.getAngle() - body.getAngle() });

const isDot = (d: DrawnShape) => d.points.length === 1;

function freshLine(lines: Line[]): string {
  const last = lines.reduce((n, l) => Math.max(n, Number(l.id.slice(5)) || 0), 0);
  return `line:${last + 1}`;
}

/**
 * A piece as it is on the board now. What is nailed down or turns on a pivot, or goes to and fro, keeps the place
 * it was given: that is where its nail is, or where it goes back to.
 */
function whereItIs({ def, body }: PieceInstance, carried = false): PieceDef {
  if (!(body.isDynamic() || carried) || def.pivot) return def;
  const { x, y } = body.getPosition();
  const turns = (body.getAngle() / DEG) % 360;
  const angle = turns > 180 ? turns - 360 : turns <= -180 ? turns + 360 : turns;
  // A lift goes straight up and down, and hangs still when it is by itself. The rest is not worth a mention, unless it has come down.
  if (def.lift && Math.abs(x - def.x) + Math.abs(angle) / 60 < 0.01 && (def.lift.to || Math.abs(y - def.y) < 0.01)) return def.lift.to && y !== def.y ? { ...def, y } : def;
  // A mill turns, but its hub stays put.
  if (def.shape.kind === 'mill') return { ...def, angle };
  if (def.x === x && def.y === y && (def.angle ?? 0) === angle) return def;
  return { ...def, x, y, angle };
}

function grown(p: PieceDef): PieceDef {
  if (p.shape.kind !== 'ball' || p.shape.r >= BIGGEST) return p;
  return resize(p, { w: 2 * Math.min(BIGGEST, p.shape.r * GROWTH) });
}
