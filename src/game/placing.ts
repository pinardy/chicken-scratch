import { AABB, CircleShape, Transform, Vec2, testOverlap } from 'planck';
import type { Fixture } from 'planck';
import type { Game, PieceInstance } from './engine';
import { dist } from './geometry';
import type { LevelDef, PieceDef, Vec } from './types';

/*
 * Where to start: before anything moves, the player puts one piece anywhere in an area (`placing` in a level), and then lets go.
 *
 *  - Nothing is drawn on such a level. What lines there are have been drawn already (sketch.ts).
 *  - All of the piece stays in the area, and it is never put into anything: with something in the way it goes to the nearest spot
 *    with room for it. Where that is depends on nothing but where it was wanted, so only the last try has to be remembered.
 *  - There are no shapes to be sparing with, so the third star is a real one: it hangs on the board, and the piece has to touch it on
 *    its way. A level without one gives that star away with the first.
 */

/** Whether a piece can be the one that the player puts somewhere. It has to be able to move, not hang from anything, and be all in one. */
export const canPlace = (p: PieceDef): boolean =>
  !p.fixed && !p.pivot && !p.lift && !p.hangs && !p.soars && !p.mushroom && !['star', 'fox', 'mill', 'goat', 'crow', 'tractor'].includes(p.shape.kind);

/** How big the star is, and how close to its middle counts as touching it. */
export const STAR_R = 0.36;

/** Looking for room: this far apart, in this many directions, and no further than this (metres). */
const RING = 0.05;
const WAYS = 24;
const FAR = 4;

interface Extent {
  left: number;
  right: number;
  down: number;
  up: number;
}

export class Placing {
  readonly piece: PieceInstance;
  /** Where the star hangs, if there is one. */
  readonly star: Vec | null;
  /** When it was touched, in seconds on the clock. */
  caughtAt: number | null = null;
  /** For whoever plays the sounds. */
  readonly count = { starsCaught: 0 };
  /** The player has hold of the piece right now. Only for show: where it is only counts once it is put down (`Game.place`). */
  held = false;

  private readonly home: Vec;
  /** How far it reaches from its middle. It is never turned. */
  readonly extent: Extent;

  constructor(
    private readonly board: Game,
    readonly area: NonNullable<LevelDef['placing']>,
  ) {
    const piece = board.pieces.find((p) => p.def.id === area.piece);
    if (!piece) throw new Error(`Level ${board.level.id}: nothing called "${area.piece}" to put anywhere`);
    this.piece = piece;
    this.star = area.star ?? null;
    this.home = this.at;
    this.extent = { left: 0, right: 0, down: 0, up: 0 };
    for (const f of this.solids) {
      for (let i = f.getShape().getChildCount(); i-- > 0; ) {
        const box = new AABB();
        f.getShape().computeAABB(box, piece.body.getTransform(), i);
        this.extent.left = Math.max(this.extent.left, this.home[0] - box.lowerBound.x);
        this.extent.right = Math.max(this.extent.right, box.upperBound.x - this.home[0]);
        this.extent.down = Math.max(this.extent.down, this.home[1] - box.lowerBound.y);
        this.extent.up = Math.max(this.extent.up, box.upperBound.y - this.home[1]);
      }
    }
  }

  /** Where the piece is now. */
  get at(): Vec {
    const { x, y } = this.piece.body.getPosition();
    return [x, y];
  }

  /** Changes whenever there is something new to see of it while nothing moves. */
  get notch(): string {
    return this.board.status === 'ready' ? `${this.at.join(' ')} ${this.held}` : '';
  }

  get caught(): boolean {
    return this.caughtAt !== null;
  }

  /** What the third star goes by, in place of the number of shapes: how many stars were missed. */
  get missed(): number {
    return this.star && !this.caught ? 1 : 0;
  }

  private get solids(): Fixture[] {
    const out: Fixture[] = [];
    for (let f = this.piece.body.getFixtureList(); f; f = f.getNext()) if (!f.isSensor()) out.push(f);
    return out;
  }

  /** The nearest spot to p that has all of the piece in the area. In one that is too small for that it is in the middle. */
  within([x, y]: Vec): Vec {
    const { area, extent: e } = this;
    const keep = (v: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, v)));
    return [keep(x, area.x + e.left, area.x + area.w - e.right), keep(y, area.y + e.down, area.y + area.h - e.up)];
  }

  /** The spot in the area that is nearest to p, whether the piece fits there or not. */
  nearest([x, y]: Vec): Vec {
    const { area } = this;
    return [Math.min(area.x + area.w, Math.max(area.x, x)), Math.min(area.y + area.h, Math.max(area.y, y))];
  }

  /** Where the piece goes that is wanted at p: right there, or the nearest spot with room for it. Null if there is none around. */
  settle(p: Vec): Vec | null {
    const want = this.within(p);
    if (this.isClear(want)) return want;
    for (let r = RING; r <= FAR; r += RING) {
      let best: Vec | null = null;
      for (let k = 0; k < WAYS; k++) {
        const a = (k / WAYS) * 2 * Math.PI;
        const spot = this.within([want[0] + r * Math.cos(a), want[1] + r * Math.sin(a)]);
        if ((!best || dist(spot, p) < dist(best, p) - 1e-9) && this.isClear(spot)) best = spot;
      }
      if (best) return best;
    }
    return null;
  }

  private isClear([x, y]: Vec): boolean {
    const { piece, extent: e } = this;
    const there = new Transform(new Vec2(x, y), piece.body.getAngle());
    const { solids } = this;
    let clear = true;
    this.board.world.queryAABB(new AABB(new Vec2(x - e.left, y - e.down), new Vec2(x + e.right, y + e.up)), (f) => {
      if (f.getBody() === piece.body || f.isSensor()) return true;
      const theirs = f.getBody().getTransform();
      for (const mine of solids) {
        for (let i = mine.getShape().getChildCount(); i-- > 0; ) {
          for (let k = f.getShape().getChildCount(); k-- > 0; ) if (testOverlap(mine.getShape(), i, f.getShape(), k, there, theirs)) return (clear = false);
        }
      }
      return true;
    });
    return clear;
  }

  /** Put it as near to p as it can be. False if there is no room. */
  put(p: Vec): boolean {
    const spot = this.settle(p);
    if (spot) this.move(spot);
    return spot !== null;
  }

  /** Back to where the level has it. */
  reset(): void {
    this.move(this.home);
  }

  private move([x, y]: Vec): void {
    const { body, prev } = this.piece;
    body.setTransform(new Vec2(x, y), body.getAngle());
    prev.x = x;
    prev.y = y;
  }

  /** After each step: whether the piece is at the star. */
  after(running: boolean): void {
    const { star, piece } = this;
    if (!running || !star || this.caught || !piece.body.isActive()) return;
    const ring = new CircleShape(new Vec2(...star), STAR_R);
    const [at, mine] = [Transform.identity(), piece.body.getTransform()];
    for (const f of this.solids) {
      for (let i = f.getShape().getChildCount(); i-- > 0; ) {
        if (!testOverlap(f.getShape(), i, ring, 0, mine, at)) continue;
        this.caughtAt = this.board.time;
        this.count.starsCaught++;
        return;
      }
    }
  }
}

const isHen = (p?: PieceDef) => p?.shape.kind === 'ball' && !p.metal && !p.fire && !p.key && !p.firefly && (p.skin ?? 'hen') === 'hen';
/** What to call the piece in the middle of a sentence. */
export const placedAs = ({ pieces, placing }: LevelDef): 'her' | 'it' => (isHen(pieces.find((p) => p.id === placing?.piece)) ? 'her' : 'it');

/** What the note on the board says before letting go. `waiting` is after an undo in the middle of it all. */
export function placingNote(level: LevelDef, moved: boolean, waiting: boolean): string {
  const who = placedAs(level);
  if (waiting) return 'Held still. Press Let\u00a0go to go on.';
  if (!moved) return level.intro ?? `Drag ${who} to where ${who === 'her' ? 'she' : 'it'} should start, then press Let\u00a0go.`;
  return `Ready? Press Let\u00a0go. Or move ${who} again.`;
}

/** For players who can't see the board. */
export function describePlacing({ level, placing }: Game): string {
  const who = placedAs(level);
  const { x, y, w, h } = placing!.area;
  const n = (v: number) => String(Math.round(v * 10) / 10);
  const star = placing!.star && `The star hangs ${n(placing!.star[0])} across and ${n(placing!.star[1])} up, to be touched on the way.`;
  return [
    `Nothing is drawn here. Move ${who === 'her' ? 'the hen' : 'the piece with the arrows around it'} with the arrow keys, or drag ${who}, anywhere from ${n(x)} to ${n(x + w)} across and ${n(y)} to ${n(y + h)} up. Then press Let go.`,
    star,
  ]
    .filter(Boolean)
    .join(' ');
}
