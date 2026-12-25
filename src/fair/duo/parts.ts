import type { Cond, LevelDef, PieceDef, Rect } from '../../game/types';
import type { DuoBoard, Kit } from './duoGame';

/** What the boards for two are put together from, besides the slopes and the hens of ink golf. `top` is where things stand. */

export const block = (id: string, x0: number, x1: number, top: number, bottom = 0): PieceDef => ({
  id,
  shape: { kind: 'box', w: x1 - x0, h: top - bottom },
  x: (x0 + x1) / 2,
  y: (top + bottom) / 2,
  fixed: true,
});
export const shelf = (id: string, x0: number, x1: number, top: number): PieceDef => block(id, x0, x1, top, top - 0.3);

/** A nest from x0 to x1, standing at that height. */
export const nest = (x0: number, x1: number, base = 0, h = 1.2): PieceDef => ({ id: 'nest', shape: { kind: 'cup', w: x1 - x0, h, t: 0.18 }, x: (x0 + x1) / 2, y: base + h / 2, skin: 'basket', fixed: true });

export const wire = (x0: number, x1: number, y0: number, y1: number): Rect => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });

export const inNest: Cond = { type: 'inZone', a: 'hen', zone: 'nest.inside' };
export const onFloor: Cond = { type: 'touch', a: 'hen', b: 'floor' };

export interface Plan extends Partial<Omit<LevelDef, 'win' | 'par'>> {
  title: string;
  pieces: PieceDef[];
  win?: LevelDef['win'];
  kits: [Kit, Kit];
  seconds?: number;
}

export const makeBoard = (id: string, { kits, seconds = 12, ...plan }: Plan): DuoBoard => ({
  level: { id, difficulty: 'medium', goal: 'Get the hen into the nest.', hint: '', win: [inNest], hold: 0.8, par: { time: 99, shapes: 99 }, ...plan },
  kits,
  seconds,
});
