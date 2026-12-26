import type { Body, World } from 'planck';
import { ROW, type Cond, type LevelDef, type PieceDef } from './types';

/**
 * Dominoes: keeps count of the tiles that have fallen over. The engine calls `after` behind every physics step; levels without a domino
 * never create a Dominoes at all. A tile is a plain block to everything else on the board, and what makes a row topple is only its shape:
 * nothing here pushes, holds or steadies one.
 *
 * The rules, so that a player can plan around them:
 *  - A tile has fallen once it leans over by more than half a right angle, whichever way. In a row the tiles come to rest on each other and
 *    never lie flat, all but the last. Any row that can topple at all leans over further than that.
 *  - Fallen is fallen: it stays counted, whatever becomes of the tile.
 *  - A tile that lies down from the start is a plank. It isn't counted, and isn't waited for.
 *  - "All the dominoes" is every tile that stands at the start, but for those that a lose rule says must not fall (`kept`).
 *
 * How far apart they can stand: from about twice their thickness to nearly their height, from middle to middle. Closer together they have
 * no room to pick up speed and hold each other up, and further apart the next one is out of reach.
 */

/** How far it has to lean (radians). */
const FALLEN = Math.PI / 4;
/** In free play a tile that has been stood up again can fall once more. It stands if it leans less than this. */
const STANDS = Math.PI / 12;

export interface Tile {
  def: PieceDef;
  body: Body;
  /** Which way it lies when it is at rest upright, as an angle of the body. */
  up: number;
  /** One that has to stay up. */
  kept: boolean;
  /** Lying down from the start. */
  flat: boolean;
  /** How many had fallen when it did, itself included. 0 while it stands. */
  fell: number;
}

interface Board {
  readonly world: World;
  readonly pieces: Array<{ def: PieceDef; body: Body }>;
  readonly level: Pick<LevelDef, 'lose' | 'free'>;
}

export const isDomino = (def: PieceDef): boolean => def.skin === 'domino' && def.shape.kind === 'box';

export class Dominoes {
  readonly tiles: Tile[] = [];
  /** How many have ever fallen, for the sounds. */
  count = 0;

  constructor(private readonly board: Board) {
    const { lose = [], free } = board.level;
    const kept = new Set(lose.flatMap((c) => (c.type === 'toppled' || c.type === 'tilted' ? c.a : [])));
    for (const { def, body } of board.pieces) {
      if (!isDomino(def) || def.shape.kind !== 'box') continue;
      const tile: Tile = { def, body, up: def.shape.h >= def.shape.w ? 0 : Math.PI / 2, kept: kept.has(def.id), flat: false, fell: 0 };
      // Around a little planet up is where the tile points, so there each goes by how it stands.
      if (board.pieces.some((p) => p.def.planet)) tile.up = body.getAngle();
      tile.flat = !free && leanOf(tile) > FALLEN;
      this.tiles.push(tile);
    }
  }

  /** Those that are to fall. */
  get wanted(): Tile[] {
    return this.tiles.filter((t) => !t.kept && !t.flat);
  }

  /** How many of those have. */
  get down(): number {
    return this.tiles.reduce((n, t) => n + (t.fell && !t.kept ? 1 : 0), 0);
  }

  /** The condition `toppled`, for one tile or for ROW. */
  hasToppled(which: string): boolean {
    if (which !== ROW) return Boolean(this.tiles.find((t) => t.def.id === which)?.fell);
    const { wanted } = this;
    return wanted.length > 0 && wanted.every((t) => t.fell);
  }

  /** After a physics step. */
  after(): void {
    for (const t of this.tiles) {
      if (t.flat || !t.body.isAwake()) continue;
      if (!t.fell) {
        if (leanOf(t) > FALLEN) t.fell = ++this.count;
      } else if (this.board.level.free && leanOf(t) < STANDS) t.fell = 0;
    }
    // A new row begins at the bottom of the scale again.
    if (this.board.level.free && this.count && this.tiles.every((t) => !t.fell)) this.count = 0;
  }

  /** For free play: go on from another board, on which the same tiles stand. */
  adopt(old: Dominoes, _twin: unknown, heir: (body: Body) => Body | undefined): void {
    this.count = old.count;
    for (const t of this.tiles) t.fell = old.tiles.find((o) => heir(o.body) === t.body)?.fell ?? 0;
  }
}

/** How far a tile is from standing upright, on either end: 0 to a right angle. */
function leanOf({ body, up }: Tile): number {
  return Math.acos(Math.min(1, Math.abs(Math.cos(body.getAngle() - up))));
}

/** Whether a rule is about dominoes, for whoever wants to know what a level is after. */
export const isRowGoal = (c: Cond): boolean => c.type === 'toppled' && c.a === ROW;

/** What a screen reader is told about them. */
export function describeDominoes({ tiles, wanted }: Dominoes): string {
  const at = ({ def: { x, y } }: Tile) => `${Math.round(x * 10) / 10} across and ${Math.round(y * 10) / 10} up`;
  const standing = tiles.filter((t) => !t.flat);
  const kept = tiles.filter((t) => t.kept);
  if (!standing.length) return '';
  const many = standing.length > 1 ? `There are ${standing.length} dominoes, from ${at(standing[0])} to ${at(standing.at(-1)!)}. One that falls knocks over the next.` : `There is a domino at ${at(standing[0])}.`;
  return kept.length && wanted.length ? `${many} The ${kept.length > 1 ? 'ones' : 'one'} with a star, ${kept.map(at).join(' and ')}, must not fall.` : many;
}
