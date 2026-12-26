import type { Vec } from '../types';
import type { ScriptedShape } from './shapes';

/** A domino as a hand draws one, all in one line, that stands at `x` on something `base` high. */
const stand = (x: number, h: number, base = 0, w = 0.4): Vec[] => [[x - w / 2, base + 0.16], [x - w / 2, base + h], [x + w / 2, base + h], [x + w / 2, base + 0.16], [x - w / 2, base + 0.16]];
/** A low cushion. */
const cushion = (x: number): Vec[] => [[x - 0.22, 0.16], [x - 0.22, 0.4], [x + 0.22, 0.4], [x + 0.22, 0.16]];

export const TILE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'tiles-pushover': [{ at: 0, points: [[0.7, 0.3], [1.3, 2.4]] }],
  'tiles-stand-in': [{ at: 0, points: stand(5.4, 1.3) }],
  'tiles-wedge': [{ at: 0, points: [[4.2, 6.2], [5, 4.6], [5.8, 6.2]] }],
  'tiles-star': [{ at: 0, points: cushion(6.65) }],
  'tiles-upstairs': [{ at: 0, points: stand(4.2, 2.4) }],
  'tiles-grand-run': [
    { at: 0, points: cushion(7.85) },
    { at: 1, points: [[4.03, 6.4], [4.03, 5.31], [4.41, 5.31], [4.41, 6.4]] },
    { at: 2, points: [[1.2, 9.8], [1.5, 11.9]] },
  ],
};
