import { BoxShape, Vec2 } from 'planck';
import type { Body, Joint } from 'planck';
import type { DrawnShape, Game, Pin } from './engine';
import { dist, lerp, nearestOnPath } from './geometry';
import type { Part } from './parts';
import { DRAWN_DAMPING, HALF } from './stroke';
import { BOARD_H, BOARD_W, type Boundary, type LevelDef, type Vec } from './types';

/**
 * Triplets, on levels with `panels`: the board is cut into two or three small ones, and one line lands in the same place on each.
 * The rules, so that a player can plan around them:
 *  - A frame stands between the boards, as solid as the walls. Two boards side by side are 4.9 m wide each, three are 3.2 m. Two boards one
 *    above the other are 6.9 m high each, three are 4.5 m, and each has the frame under it for a floor.
 *  - Whatever is drawn on one board appears on the others at the same moment, in the same place. All of them count as one shape, and the
 *    ink is paid for once.
 *  - The pen can't leave the board it began on. And the line has to fit on every board: where something solid or chicken wire is in its
 *    way on any of them, it stops on all. So the copies are always alike.
 *  - A pin goes through every copy in the same spot, and comes out of all of them. It is one pin.
 *  - Once they are on the board each copy goes its own way. The eraser, the knife, scissors and fire only ever get the one that they get at.
 *  - `floor`, `leftWall` and `rightWall` in a condition mean those of any of the boards.
 *  - Not together with a mirror, ready-made shapes, a piece to put somewhere or a tall board: there the board stays whole.
 */

/** This much stays free between a line and the frame (m), as at the mirror. */
const GAP = 0.02;
const EDGE = HALF + GAP;
/** A pointer no further past the frame than this (m) has only slipped, and the line goes on along it. */
const SLIP = 0.35;
/** A pin only goes through a copy that still has ink this close to the spot (m): scissors may have taken that end of it. */
const ON_LINE = 0.3;

/** How a board is cut up. Everything is measured along the one axis that the cut goes across: x, or y for boards one above the other. */
export interface Cut {
  n: 2 | 3;
  /** 0 for boards side by side, 1 for boards one above the other. */
  axis: 0 | 1;
  /** How thick the frame between two of them is. */
  frame: number;
  /** How wide one board is, or how high. */
  room: number;
  /** From one board to the same place on the next. */
  step: number;
}

/** How this level is cut up, or null if its board is whole. */
export function cutOf(level: LevelDef): Cut | null {
  const { panels } = level;
  if (!panels || level.mirror || level.stamps?.length || level.placing || level.tall) return null;
  const axis = panels.stacked ? 1 : 0;
  // Three boards one above the other get a thicker floor, so that each is 4.5 m high and the next is 4.75 m on.
  const frame = panels.stacked && panels.n === 3 ? 0.25 : 0.2;
  // In whole millimetres, which is what a level is written in.
  const mm = (metres: number) => Math.round(metres * 1000) / 1000;
  const room = mm(((axis ? BOARD_H : BOARD_W) - (panels.n - 1) * frame) / panels.n);
  return { n: panels.n, axis, frame, room, step: mm(room + frame) };
}

/** Which of the boards a place is on, counted from the left or from the bottom. In the frame, it is the nearer one. */
export const boardAt = ({ n, frame, step }: Cut, at: number): number => Math.max(0, Math.min(n - 1, Math.floor((at + frame / 2) / step)));

const moved = (axis: 0 | 1, [x, y]: Vec, by: number): Vec => (axis ? [x, y + by] : [x + by, y]);

/** The same line on each of the other boards, from the first board to the last. */
export function copiesOn(cut: Cut, line: Vec[]): Vec[][] {
  if (!line.length) return [];
  const own = boardAt(cut, line[0][cut.axis]);
  return Array.from({ length: cut.n }, (_, i) => i)
    .filter((i) => i !== own)
    .map((i) => line.map((p) => moved(cut.axis, p, (i - own) * cut.step)));
}

/** The same for whoever has only the level: nothing where the board is whole. */
export const copiesOf = (level: LevelDef, line: Vec[]): Vec[][] => {
  const cut = cutOf(level);
  return cut ? copiesOn(cut, line) : [];
};

/** How far apart two places are for somebody who doesn't care on which of the boards they are. */
export const apart = (level: LevelDef, a: Vec, b: Vec): number => Math.min(dist(a, b), ...copiesOf(level, [b]).map(([c]) => dist(a, c)));

/** The frames between the boards, as rectangles from their bottom left corner. For the painters as well. */
export function framesOf(cut: Cut, height = BOARD_H): Array<{ x: number; y: number; w: number; h: number }> {
  return Array.from({ length: cut.n - 1 }, (_, i) => {
    const at = (i + 1) * cut.step - cut.frame;
    return cut.axis ? { x: 0, y: at, w: BOARD_W, h: cut.frame } : { x: at, y: 0, w: cut.frame, h: height };
  });
}

/** What the engine lends it to look at the board with: whether a line could be at this spot, or go from here to there. */
interface Probe {
  spot(p: Vec): boolean;
  way(a: Vec, b: Vec): boolean;
}

export class Panels implements Part {
  /** What has happened so far that can be heard: numbers that only go up, under names of their own (see gameSounds.ts). */
  readonly count = { copied: 0 };
  /** The two faces of every frame, each a body of its own: a floor and a ceiling, or the walls of the boards on either side. */
  private readonly faces: Partial<Record<Boundary | 'ceiling', Body>> = {};

  constructor(
    private readonly game: Game,
    readonly cut: Cut,
    private readonly free: Probe,
  ) {
    const [low, high] = cut.axis ? (['ceiling', 'floor'] as const) : (['rightWall', 'leftWall'] as const);
    // Like the walls, they go on far above the board and well into what is on either side of it.
    const long = cut.axis ? BOARD_W : 40;
    for (const [name, quarter] of [[low, 1], [high, 3]] as const) {
      // Three boards have two frames. Their faces of a kind are one body, which is all that a condition can name.
      const body = game.world.createBody({ type: 'static' });
      for (const { x, y } of framesOf(cut)) {
        const at = (cut.axis ? y : x) + (quarter * cut.frame) / 4;
        const shape = cut.axis ? new BoxShape(long, cut.frame / 4, new Vec2(BOARD_W / 2, at), 0) : new BoxShape(cut.frame / 4, long, new Vec2(at, long - 2), 0);
        body.createFixture({ shape, friction: 0.6 });
      }
      this.faces[name] = body;
    }
  }

  before(_dt: number, _running: boolean): void {}

  after(_dt: number, _running: boolean): void {}

  get busy(): boolean {
    return false;
  }

  get lost(): string | null {
    return null;
  }

  get stirring(): boolean {
    return false;
  }

  get notch(): string | number {
    return '';
  }

  /** What a condition means by the floor or a wall, besides that of the whole board: the faces of the frames that are one to a small board. */
  edge(name: string): Body | undefined {
    return name === 'floor' || name === 'leftWall' || name === 'rightWall' ? this.faces[name] : undefined;
  }

  // ------------------------------------------------------------------ the pen

  /** Between which two places the middle of a line can be on the board that this place is on, along the axis of the cut. */
  private span(at: number): [number, number] {
    const { step, room } = this.cut;
    const from = boardAt(this.cut, at) * step;
    return [from + EDGE, from + room - EDGE];
  }

  private others(p: Vec): Vec[] {
    return copiesOn(this.cut, [p]).map(([q]) => q);
  }

  /** Where a line can begin for a press at p: on the board, and not in the frame. */
  aside(p: Vec): Vec {
    const { axis } = this.cut;
    const [lo, hi] = this.span(p[axis]);
    return moved(axis, p, Math.min(hi, Math.max(lo, p[axis])) - p[axis]);
  }

  /** How far a line that has got to `from` can go on towards p, and whether the pointer has left it behind at the frame. */
  hold(from: Vec, p: Vec): { to: Vec; left: boolean } {
    const { axis } = this.cut;
    const [lo, hi] = this.span(from[axis]);
    if (p[axis] >= lo && p[axis] <= hi) return { to: p, left: false };
    const edge = p[axis] < lo ? lo : hi;
    const [here, there] = [Math.abs(from[axis] - edge), Math.abs(p[axis] - edge)];
    const onEdge = (q: Vec) => moved(axis, q, edge - q[axis]);
    if (there < SLIP + EDGE) return { to: onEdge(p), left: false };
    return { to: onEdge(lerp(from, p, here / (here + there))), left: true };
  }

  /** Whether the same spot is free on every other board. */
  fits(p: Vec): boolean {
    return this.others(p).every((q) => this.free.spot(q));
  }

  /** And whether the same way is. */
  clear(a: Vec, b: Vec): boolean {
    return copiesOn(this.cut, [a, b]).every(([p, q]) => this.free.way(p, q));
  }

  /** The line without what has got in the way of any of its copies since it was drawn, as `cutShort` finds it. Null if nothing is left. */
  trim(line: Vec[], cutShort: (line: Vec[]) => Vec[] | null): Vec[] | null {
    const { axis, n } = this.cut;
    let whole: Vec[] | null = line;
    for (let i = 0; whole && i < n - 1; i++) {
      const copy: Vec[] = copiesOn(this.cut, whole)[i];
      const short = cutShort(copy);
      if (short === copy) continue;
      // What is cut off one copy comes off the line, and so off them all.
      const back: number = whole[0][axis] - copy[0][axis];
      whole = short && short.length ? short.map((p) => moved(axis, p, back)) : null;
    }
    return whole;
  }

  /**
   * The line has landed: put its copies on the other boards. `rope` is for a line that may begin right on the edge of a piece, which on
   * another board can be the inside of something.
   */
  copy(line: Vec[], land: (line: Vec[]) => void, rope: boolean): void {
    const { drawn } = this.game;
    const first = drawn[drawn.length - 1];
    for (const twin of copiesOn(this.cut, line)) {
      if (rope && twin.length > 1) {
        const [from, to] = twin;
        const n = Math.ceil(dist(from, to) / 0.02);
        for (let k = 1; k < n && !this.free.spot(twin[0]); k++) twin[0] = lerp(from, to, k / n);
      }
      land(twin);
      Object.assign(drawn[drawn.length - 1], { half: true, twin: first });
    }
    this.count.copied++;
  }

  // ------------------------------------------------------------------ pins

  /** A shape with its copies on the other boards, whichever of them this one is. */
  private setOf(shape: DrawnShape): DrawnShape[] {
    const first = shape.twin ?? shape;
    return [first, ...this.game.drawn.filter((d) => d.twin === first)];
  }

  /** A pin has gone through a shape: put one through each of its copies in the same spot. They are no pins on the count. */
  pin(first: Pin, local: Vec, link: Body | undefined, nail: (body: Body, local: Vec2) => Joint): void {
    const { shape } = first;
    const at = shape.rope?.links.findIndex((l) => l.body === link) ?? -1;
    for (const copy of this.setOf(shape)) {
      if (copy === shape || copy.gone) continue;
      const body = link ? copy.rope?.links[Math.min(at, copy.rope.links.length - 1)]?.body : copy.rope ? undefined : copy.body;
      if (!body || (!link && dist(local, nearestOnPath(local, copy.points)) > ON_LINE)) continue;
      const w = body.getWorldPoint(new Vec2(local[0], local[1]));
      if (!link) body.setAngularDamping(shape.body.getAngularDamping());
      this.game.pins.push({ at: [w.x, w.y], shape: copy, joint: nail(body, new Vec2(local[0], local[1])), of: first });
      body.setAwake(true);
    }
  }

  /** A pin has been taken out: the others of its set come out with it. */
  unpin(pin: Pin): void {
    const { pins, world } = this.game;
    const first = pin.of ?? pin;
    for (const other of pins.filter((q) => q === first || q.of === first)) {
      pins.splice(pins.indexOf(other), 1);
      world.destroyJoint(other.joint);
      const body = other.joint.getBodyB();
      if (!other.shape.rope && !pins.some((q) => q.shape === other.shape)) body.setAngularDamping(DRAWN_DAMPING);
      body.setAwake(true);
    }
  }

  // ------------------------------------------------------------------ for the painter

  /** Where on the other boards a line can't begin, for a press at p that is free on its own board. */
  taken(p: Vec): Vec[] {
    const q = this.aside(p);
    return this.free.spot(q) ? this.others(q).filter((c) => !this.free.spot(c)) : [];
  }

  /** The line in hand has stopped at `tip` on its way to `wanted`: where on the other boards something is in the way of that, if anything is. */
  stops(tip: Vec, wanted: Vec): Vec[] {
    if (!this.free.way(tip, wanted)) return [];
    return copiesOn(this.cut, [tip, wanted]).filter(([a, b]) => !this.free.way(a, b)).map(([a]) => a);
  }
}

/** What a screen reader is told about it. */
export function describePanels({ n, axis }: Cut): string {
  const boards = n === 2 ? 'two' : 'three';
  return `The board is cut into ${boards} small ones, ${axis ? 'one above the other' : 'side by side'}. Whatever you draw on one of them appears in the same place on ${n === 2 ? 'the other' : 'the others'} as well.`;
}
