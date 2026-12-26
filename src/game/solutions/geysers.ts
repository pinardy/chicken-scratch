import type { ScriptedShape } from './shapes';

export const GEYSER_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'geyser-liftoff': [{ at: 0, points: [[5.55, 2.95], [6.6, 4.3]] }],
  'geyser-hens': [{ at: 0, points: [[3.7, 3.6], [3.8, 2.75], [6.2, 2.75], [6.3, 3.6]] }],
  'geyser-shutter': [{ at: 0, points: [[2.45, 4.3], [2.6, 7.4]] }],
  'geyser-hotfoot': [{ at: 0, points: [[7.4, 1.4], [7.5, 3], [8.4, 1.4]] }],
  'geyser-relay': [{ at: 0, points: [[5.5, 4], [6.5, 3.3], [7.6, 3.1], [8.7, 3.3], [9.7, 4]] }],
  'geyser-boss': [
    { at: 0, points: [[0.3, 3.8], [1, 2.7], [1.9, 2.3], [2.8, 2.7], [3.5, 3.8]] },
    { at: 0, points: [[6.5, 3.8], [7.2, 2.7], [8.1, 2.3], [9, 2.7], [9.7, 3.8]] },
  ],
};
