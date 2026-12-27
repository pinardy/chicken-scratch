import type { LevelDef } from './types';

/*
 * What the third star is for: few shapes, or on a level where nothing is drawn (placing.ts), touching the star that hangs there. `shapes` in a
 * result is then the number of stars missed, 0 or 1, so that fewer is better there as well. Free of the engine: saved runs go by it too.
 */

/** Whether that many shapes earn the third star. */
export const isSparing = ({ par, placing }: LevelDef, shapes: number): boolean => shapes <= (placing ? 0 : par.shapes);
