import type { ShapeDef } from './types';

/** The tractor: a chassis that can move, with an axle at each end. TODO: the axles and what they turn are being built (on gears.ts). */

export type TractorShape = Extract<ShapeDef, { kind: 'tractor' }>;

/** How tall the chassis is, for each metre of its length. */
const TALL = 0.3;
export const tractorHeight = ({ w }: TractorShape): number => TALL * w;
