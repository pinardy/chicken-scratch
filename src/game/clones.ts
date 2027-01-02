import { CircleShape, Vec2 } from 'planck';
import type { Body, Shape } from 'planck';
import type { DrawnShape, Game, PieceInstance } from './engine';
import { birdOf } from './fire';
import { DEG, dist, lerp, pathLength } from './geometry';
import { isMudGrip } from './mud';
import { halfOf } from './nibs';
import type { Part } from './parts';
import { fallAt } from './planets';
import { copyBody } from './stroke';
import { Swaps, gapTo, middleOf, reachAlong, reachOf } from './swap';
import { type InkChoice, type PieceDef, type Vec } from './types';

/**
 * Doubling. The engine makes a Clones only on levels with `clones`, which is how often it can be done.
 *
 * The rules, so that a player can plan around them:
 *  - A tap on something loose makes a second one just like it: as big, turned the same way, just as fast and with the same spin. A falling
 *    ball gets a twin that falls beside it.
 *  - It appears right next to the first, on the side that was tapped: left, right or below, and on top for a tap in the middle. What has sides
 *    of its own goes by those, however it is turned: bales face to face, and a line that is about straight end to end. It never takes the
 *    place of anything. Where it doesn't quite fit it goes to the nearest spot with room, up to half a metre away, and with no room
 *    that near nothing happens and nothing is used up.
 *  - Things of hay, wood, glass, ice, snow, iron and jelly can be doubled, keys as well, and whatever has been drawn but rope and elastic. A copy
 *    can be doubled again. What is alive can't, nor an egg, nor what would do something by itself (a rocket, a battery, a watering can) or is
 *    a home (a basket, a cart): there is only one of each of those.
 *  - Nor what isn't by itself: nailed down, hinged, pinned, tied, stuck on with honey, held by something, on fire, or in a cage that is shut.
 *  - To a goal a copy is as good as the first. Whatever is asked of a piece counts if either of them does it.
 *  - A copied line costs no ink, and isn't one more shape on the count.
 *  - It can be done before the first shape, and sets nothing going: two bales can be stacked while all the rest holds still.
 *  - It makes no noise, and a whistle that holds the first has no hold on the second.
 */

/** A tap this far beside something is still meant for it (m). */
export const REACH = 0.6;
/** How long the pop is to be seen (s). */
export const POP_TIME = 0.5;
/** They come to be this far apart (m), which is as close as two things lie that rest on each other. */
const GAP = 0.012;
/** How much further out than towards the top a tap has to be, in half widths, before another side than the upper one is meant. */
const LEAN = 0.25;
/** No side is less than this far from the middle (m), as far as tapping goes: a finger can't tell above a line from below it. */
const FINGER = 0.45;
/** What is turned by less than this (radians) still has a side that faces right. */
const TURNED = 40 * DEG;
/** A line that strays from straight by less than this share of its length has ends, and is doubled end to end. */
const STRAIGHT = 0.12;
/** Down that is no further off than this is straight down (radians): a board that is tipped a little still has a left and a right. */
const PLUMB = 30 * DEG;
/** A line is felt for about this often (m), and no oftener than so many times. */
const FEEL = 0.1;
const MOST_FELT = 80;

/** On which side of the first the second is to be. `up` is away from where things fall. */
export type Side = 'up' | 'right' | 'left' | 'down';
export const SIDES: readonly Side[] = ['up', 'right', 'left', 'down'];

/** One thing on the board: a piece, or something that was drawn. */
export interface Thing {
  body: Body;
  piece?: PieceInstance;
  shape?: DrawnShape;
}

/** What a tap would do: what it is meant for, on which side, and where the second one would be, if there is room. */
export interface Plan {
  thing: Thing;
  side: Side;
  /** Where its body would be, and where it would have been best. */
  at: Vec2 | null;
  want: Vec2;
}

/** A copy that has been made. */
export interface Copy extends Thing {
  /** `Clones.time` when it was. */
  time: number;
  r: number;
}

/** Why not: it is alive or an egg, there can only be one of it, it is not by itself, or it is on fire. */
export type Reason = 'alive' | 'single' | 'held' | 'burning';

/** All that a piece may have to be one that can be doubled. Whatever else there is, and whatever will be thought of, is one of a kind until it is in here. */
const PLAIN: ReadonlySet<string> = new Set<keyof PieceDef>([
  'id', 'shape', 'x', 'y', 'angle', 'skin', 'density', 'friction', 'bounce', 'metal', 'breaks', 'snaps', 'burns', 'melts', 'jelly', 'key', 'faces', 'half', 'fixed',
]);
const SHAPES = ['box', 'ball', 'poly', 'plank'];
/** Inks that are nothing but what they weigh and how they slide, and those whose modules go by what there is. */
const INKS: ReadonlySet<InkChoice> = new Set<InkChoice>(['normal', 'bouncy', 'ice', 'balloon', 'honey', 'vanish', 'copper', 'glider', 'echo', 'magnet', 'sprout']);

/** Whether there could ever be two of this. */
export function canDouble(def: PieceDef): boolean {
  return !def.fixed && SHAPES.includes(def.shape.kind) && !birdOf(def) && def.skin !== 'kernel' && !def.half?.hangs && Object.entries(def).every(([key, value]) => value === undefined || PLAIN.has(key));
}

const ALIVE = ['fox', 'goat', 'crow', 'pig', 'dog', 'sheep'];
const isAlive = (def: PieceDef): boolean => ALIVE.includes(def.shape.kind) || birdOf(def) !== null || def.rival !== undefined;

export class Clones implements Part {
  /** How many are left. */
  left: number;
  /** Seconds since the level was put up, for the pops. It runs before the attempt begins and after it is over. */
  time = 0;
  /** Every copy there has been. */
  readonly copies: Copy[] = [];
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { doubled: 0 };
  /**
   * Only for show, and no part of the attempt, so nothing in here goes by them: whether the player has it in hand, and what they are about to
   * double. Whoever sets these takes them back as well (components/Clone.tsx).
   */
  inHand = false;
  aim: { thing: Thing; side: Side } | null = null;

  /** Knows where there is room for something. */
  private readonly room: Swaps;
  /** The names of the copies of each piece of the level. */
  private readonly names = new Map<string, string[]>();
  /** The piece of the level that a copy goes back to. */
  private readonly root = new Map<string, string>();

  constructor(
    protected readonly game: Game,
    total: number,
    /** Puts one more piece on the board. */
    private readonly addPiece: (def: PieceDef) => PieceInstance,
    /** And one more line, which doesn't stick to anything by being put there. */
    private readonly addLine: (solid: { body: Body; points: Vec[] }, half: number, ink: InkChoice) => void,
  ) {
    this.left = total;
    this.room = new Swaps(game, 0);
  }

  // --------------------------------------------------------------- asking

  /** Why there can't be a second one of this right now, or null if there can. */
  whyNot({ body, piece, shape }: Thing): Reason | null {
    const { bubbles, cannons, crows, whirls, keys, fires } = this.game;
    if (piece && !canDouble(piece.def)) return isAlive(piece.def) ? 'alive' : body.isDynamic() ? 'single' : 'held';
    if (shape && !INKS.has(shape.ink)) return 'single';
    if (!body.isDynamic()) return 'held';
    for (let j = body.getJointList(); j; j = j.next ?? null) if (!isMudGrip(j.joint!)) return 'held';
    if (bubbles?.holds(body) || cannons?.holds(body) || crows?.carries(body) || whirls?.holds(body)) return 'held';
    const { x, y } = body.getWorldCenter();
    if (keys?.shuts([x, y])) return 'held';
    return fires?.isBurning(body) || (shape && fires?.fuseOf(shape)) ? 'burning' : null;
  }

  /** Everything loose on the board, whether it can be doubled or not. */
  private *things(): Generator<Thing> {
    for (const piece of this.game.pieces) if (piece.body.isActive() && !piece.body.isStatic()) yield { body: piece.body, piece };
    for (const shape of this.game.drawn) if (!shape.gone && !shape.links && shape.body.isActive()) yield { body: shape.body, shape };
  }

  /** Everything there could be a second one of right now. */
  *candidates(): Generator<Thing> {
    for (const t of this.things()) if (!this.whyNot(t)) yield t;
  }

  /**
   * What a tap at p is meant for, if anything is within reach: the nearest thing there can be two of, unless p is right on one there can't.
   */
  at(p: Vec, reach = REACH): { thing: Thing; no: Reason | null } | null {
    let best: { thing: Thing; no: Reason | null } | null = null;
    let [least, middle] = [Infinity, Infinity];
    for (const thing of this.things()) {
      const far = gapTo(thing.body, p);
      if (far > reach || far > least) continue;
      const no = this.whyNot(thing);
      if (no && far > 0) continue;
      const { x, y } = thing.body.getWorldCenter();
      const mid = Math.hypot(x - p[0], y - p[1]);
      // Inside two at once, or as far from both: the one whose middle is nearer.
      if (far === least && mid >= middle) continue;
      [best, least, middle] = [{ thing, no }, far, mid];
    }
    return best;
  }

  /** On which side of it a tap is that is this far from its middle: where it is furthest out, and on top if that is all the same. */
  sideOf(thing: Thing, [dx, dy]: Vec): Side {
    const { body } = thing;
    let best: Side = 'up';
    let most = -Infinity;
    for (const side of SIDES) {
      const way = this.wayTo(thing, side);
      const half = (reachAlong(body, way) + reachAlong(body, [-way[0], -way[1]])) / 2;
      const out = (dx * way[0] + dy * way[1]) / Math.max(half, FINGER) + (side === 'up' ? LEAN : 0);
      if (out > most + 1e-9) [best, most] = [side, out];
    }
    return best;
  }

  /** Which way that side is, one metre long. */
  private wayTo({ body, piece, shape }: Thing, side: Side): Vec {
    const { x, y } = body.getWorldCenter();
    const g = fallAt(this.game.world, x, y);
    // In a zone where things fall up the engine turns their weight round, and not the fall.
    const turn = this.game.upside?.zones.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) ? -1 : 1;
    let down = Math.hypot(g.x, g.y) > 1e-9 ? Math.atan2(turn * g.y, turn * g.x) : -Math.PI / 2;
    const square = (Math.round(down / (Math.PI / 2)) * Math.PI) / 2;
    if (Math.abs(down - square) < PLUMB) down = square;
    // What has sides of its own goes by those: a bale on a slope has its left further up the slope.
    const own = shape ? axisOf(shape.points) : piece && ['box', 'plank'].includes(piece.def.shape.kind) ? 0 : null;
    if (own !== null) {
      const off = down - own - body.getAngle();
      const turn = off - (Math.round(off / (Math.PI / 2)) * Math.PI) / 2;
      if (Math.abs(turn) < TURNED) down -= turn;
    }
    const way = down + { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 }[side];
    const clean = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);
    return [clean(Math.cos(way)), clean(Math.sin(way))];
  }

  /** Where the second one of this would be on that side. */
  plan(thing: Thing, side: Side): Plan {
    const { body } = thing;
    const way = this.wayTo(thing, side);
    const far = this.spanOf(thing, way) + GAP;
    const { x, y } = body.getPosition();
    const want = new Vec2(x + way[0] * far, y + way[1] * far);
    // The first is in its way like anything else.
    return { thing, side, want, at: this.room.settle(body, want, [], { body, at: body.getPosition().clone() }) };
  }

  /** What a tap at this place would do. Null if there is nothing there that can be doubled. */
  planAt(p: Vec): Plan | null {
    const met = this.at(p);
    if (!met || met.no) return null;
    const [x, y] = middleOf(met.thing.body);
    return this.plan(met.thing, this.sideOf(met.thing, [p[0] - x, p[1] - y]));
  }

  /** A spot that is meant for this thing and that side of it, and for nothing else: what to hand to `Game.clone`. */
  spotFor(thing: Thing, side: Side): Vec | null {
    const { body } = thing;
    const [mx, my] = middleOf(body);
    const way = this.wayTo(thing, side);
    const edge = (reachAlong(body, way) + reachAlong(body, [-way[0], -way[1]])) / 2;
    const wide = (reachAlong(body, [-way[1], way[0]]) + reachAlong(body, [way[1], -way[0]])) / 2;
    const fits = (p: Vec): boolean => {
      const met = this.at(p);
      return met?.thing.body === body && !met.no && this.sideOf(met.thing, [p[0] - mx, p[1] - my]) === side;
    };
    // Well inside it first, then along its edge and a little beyond.
    for (const out of [edge - Math.min(0.15, edge / 2), edge - 0.04, edge + 0.05, edge + 0.15, edge + 0.3]) {
      for (const k of [0, 0.3, -0.3, 0.6, -0.6, 0.85, -0.85]) {
        const p: Vec = [mx + way[0] * out - way[1] * k * wide, my + way[1] * out + way[0] * k * wide];
        if (fits(p)) return p;
      }
    }
    return null;
  }

  /** The names of the copies of this piece. To a goal they are as good as itself (conditions.ts). */
  namesOf(id: string): readonly string[] {
    return this.names.get(id) ?? [];
  }

  // --------------------------------------------------------------- doing

  /** Make a second one of what is at this place. False if that can’t be done, or none are left. */
  double(p: Vec): boolean {
    const { game } = this;
    // What still has to be given its place has to be there first.
    if (this.left <= 0 || (game.status === 'ready' && game.placing)) return false;
    const plan = this.planAt(p);
    if (!plan?.at) return false;
    const { thing, at } = plan;
    const made = thing.piece ? this.second(thing.piece, at) : this.redrawn(thing.shape!, at);
    const { body } = made;
    body.setLinearVelocity(thing.body.getLinearVelocity());
    body.setAngularVelocity(thing.body.getAngularVelocity());
    game.mushrooms?.parted(thing.body, body);
    game.paint?.parted(thing.body, body);
    // The physics would only notice what it touches at the end of its next step, and until then it would sink in.
    (game.world as unknown as { findNewContacts(): void }).findNewContacts();
    this.copies.push({ ...made, time: this.time, r: reachOf(body) });
    this.left--;
    this.count.doubled++;
    this.aim = null;
    return true;
  }

  private second(from: PieceInstance, at: Vec2): Thing {
    const { game } = this;
    const { angle: _, ...now } = game.snow?.asItIs(from.body) ?? game.ice?.asItIs(from.body) ?? from.def;
    const first = this.root.get(from.def.id) ?? from.def.id;
    const names = this.names.get(first) ?? [];
    // No piece of a level can have a name like this one.
    const def: PieceDef = { ...now, id: `${first}~twin${names.length + 1}`, x: at.x, y: at.y };
    const angle = from.body.getAngle();
    if (angle) def.angle = angle / DEG;
    const piece = this.addPiece(def);
    const { body } = piece;
    // Degrees and back again is not quite the same.
    body.setTransform(at, angle);
    piece.prev.a = angle;
    this.root.set(def.id, first);
    this.names.set(first, [...names, def.id]);
    game.pond?.join(def, body);
    game.yard?.join(body);
    if (def.shape.kind === 'ball') game.belts?.addDrawn(body, [[0, 0]]);
    game.magnets?.doubled(from.body, body);
    game.crates?.doubled(from.body, def, body);
    game.snow?.doubled(from.body, def, body);
    game.ice?.doubled(from.body, def, body);
    game.jellies?.doubled(from.body, def, body);
    game.fires?.doubled(from.body, piece);
    game.keys?.doubled(from.body, body);
    return { body, piece };
  }

  private redrawn(from: DrawnShape, at: Vec2): Thing {
    const { game } = this;
    const body = copyBody(game.world, from.body);
    body.setTransform(at, from.body.getAngle());
    body.setAwake(true);
    const points = from.points.map((p): Vec => [...p]);
    this.addLine({ body, points }, points.length > 1 ? halfOf(from) : from.body.getFixtureList()!.getShape().getRadius(), from.ink);
    const shape = game.drawn[game.drawn.length - 1];
    // No shape on the count, and gone when the first is.
    Object.assign(shape, { half: true, goes: from.goes, ...(from.pen && { pen: from.pen }) });
    game.gliders?.parted(from.body, body);
    return { body, shape };
  }

  /** How far it has to be moved that way until it is clear of where it was. */
  private spanOf({ body, shape }: Thing, way: Vec): number {
    const { x, y } = body.getLocalVector(new Vec2(way[0], way[1]));
    const fixture = body.getFixtureList()!;
    if (shape && shape.points.length > 1) return lineSpan(shape.points, [x, y], 2 * halfOf(shape));
    if (!fixture.getNext()) return fixture.getShape() instanceof CircleShape ? 2 * fixture.getShape().getRadius() : chord(fixture.getShape(), [x, y]);
    return reachAlong(body, way) + reachAlong(body, [-way[0], -way[1]]);
  }

  // ----------------------------------------------------------- simulation

  before(_dt: number, _running: boolean): void {}

  /** The engine calls this before anything moves as well. */
  after(dt: number, _running: boolean): void {
    this.time += dt;
  }

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  /** True while there is a pop to be seen. */
  get stirring(): boolean {
    const last = this.copies.at(-1);
    return last !== undefined && this.time - last.time < POP_TIME;
  }

  get notch(): string | number {
    return `${this.count.doubled} ${this.inHand} ${this.aim ? `${this.aim.side} ${this.game.pieces.indexOf(this.aim.thing.piece!)} ${this.game.drawn.indexOf(this.aim.thing.shape!)}` : ''}`;
  }
}

/** Which way a line goes that is as good as straight (radians), or null. */
function axisOf(points: Vec[]): number | null {
  const [a, b] = [points[0], points[points.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  const straight = long > FINGER && points.every((p) => Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) < STRAIGHT * long * long);
  return straight ? Math.atan2(dy, dx) : null;
}

/** The longest way through a polygon in that direction: as far as it has to go to be out of itself. */
function chord(shape: Shape, [dx, dy]: Vec): number {
  const points = (shape as unknown as { m_vertices: Vec2[] }).m_vertices.map((v): Vec => [v.x * dx + v.y * dy, v.y * dx - v.x * dy]);
  let most = 0;
  for (const [, across] of points) {
    let [lo, hi] = [Infinity, -Infinity];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      if (Math.min(a[1], b[1]) > across + 1e-9 || Math.max(a[1], b[1]) < across - 1e-9) return;
      const level = Math.abs(a[1] - b[1]) < 1e-9;
      for (const s of level ? [a[0], b[0]] : [a[0] + ((b[0] - a[0]) * (across - a[1])) / (b[1] - a[1])]) [lo, hi] = [Math.min(lo, s), Math.max(hi, s)];
    });
    most = Math.max(most, hi - lo);
  }
  return most;
}

/** The same for a line that is this wide, by feeling along it. */
function lineSpan(points: Vec[], [dx, dy]: Vec, wide: number): number {
  const step = Math.max(FEEL, pathLength(points) / MOST_FELT);
  const spots: Vec[] = [];
  points.forEach((a, i) => {
    const b = points[Math.min(i + 1, points.length - 1)];
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = 0; k < n; k++) {
      const [x, y] = lerp(a, b, k / n);
      spots.push([x * dx + y * dy, y * dx - x * dy]);
    }
  });
  let most = wide;
  for (const a of spots) {
    for (const b of spots) {
      const across = Math.abs(a[1] - b[1]);
      if (across < wide) most = Math.max(most, a[0] - b[0] + Math.sqrt(wide * wide - across * across));
    }
  }
  return most;
}

/** What a screen reader is told about it. */
export const describeClones = (times: number): string =>
  `You can make a second one of something loose, ${times === 1 ? 'once' : `${times} times`}: take the double in hand with the D key or its button, and tap. It appears on the side you tap, and on top for a tap in the middle, moving as the first one does. Lines you have drawn can be doubled too, but nothing that is alive.`;

