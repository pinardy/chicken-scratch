import type { ScriptedShape } from './shapes';

export const CLAY_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'clay-catch': [{ at: 0, points: [[1.9, 3.8], [8.1, 3.8]] }],
  'clay-wait': [
    { at: 0, points: [[0.6, 6.35], [3.4, 6.3], [6.8, 5.65]] },
    { at: 3.3, points: [[7.7, 1], [8.3, 1]] },
  ],
  'clay-kiln': [{ at: 0, points: [[0.9, 5], [2.6, 5.2], [7, 4.4]] }],
  'clay-cosy': [{ at: 0, points: [[2.4, 6.2], [7.6, 6.2]] }],
  'clay-lower': [
    { at: 0, points: [[2.7, 4.7], [3.28, 5.98], [3.85, 6.66], [4.42, 7.07], [5, 7.2], [5.58, 7.07], [6.15, 6.66], [6.72, 5.98], [7.3, 4.7]], pins: [[2.7, 4.7], [7.3, 4.7]] },
  ],
  'clay-feats': [
    { at: 0, points: [[0.5, 9.3], [1.6, 9.15], [6.5, 8.45]] },
    { at: 5.3, points: [[3.1, 2.05], [8.7, 2.05]] },
  ],
};
