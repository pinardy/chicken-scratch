import type { ScriptedShape } from './shapes';

export const GRAIN_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'grain-chute': [{ at: 0, points: [[0.9, 8.6], [5.95, 5.5]] }],
  'grain-roof': [{ at: 0, points: [[3.2, 0.2], [5, 3.8], [6.8, 0.2]] }],
  'grain-press': [{ at: 0, points: [[1.2, 6], [1.7, 4.7], [3.1, 4.7], [3.6, 6]] }],
  'grain-turns': [{ at: 0, points: [[1.1, 8.4], [6.55, 5.4]] }],
  'grain-weigh': [{ at: 0, points: [[1.65, 5.9], [2.5, 4.85], [3.7, 4.85], [4, 5.5]] }],
  'grain-harvest': [
    { at: 0, points: [[0.4, 8.6], [0.9, 7.4], [2.3, 7.4], [2.8, 8.6]] },
    { at: 1, points: [[3.6, 6.5], [7.4, 4.1]] },
  ],
};
