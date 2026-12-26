import type { ScriptedShape } from './shapes';

export const VINE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'vine-trellis': [{ at: 0, points: [[3.1, 1], [5, 2.5], [6.9, 4.15]] }],
  'vine-tip': [{ at: 0, points: [[4.95, 9], [4.55, 9.9], [5.35, 9.9], [4.95, 9]] }],
  'vine-wire': [{ at: 0, points: [[1.5, 1.2], [7.5, 3.5]], pins: [[2, 1.39], [7, 3.31]] }],
  'vine-snips': [{ at: 0, points: [[3.05, 3.56], [6, 5.4]] }],
  'vine-bridge': [{ at: 0, points: [[4.9, 4.02], [1.9, 5.25], [0.5, 5.43]] }],
  'vine-boss': [
    { at: 0, points: [[4.75, 12.3], [4.35, 13.2], [5.15, 13.2], [4.75, 12.3]] },
    { at: 2.5, points: [[1.85, 5.56], [4.8, 7.4]] },
    { at: 4, points: [[5.4, 8.45], [8.3, 10.8]] },
  ],
};
