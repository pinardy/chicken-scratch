import type { ScriptedShape } from './shapes';

export const ELASTIC_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'elastic-pick-up': [{ at: 0, points: [[5, 7.3], [5, 1.1]] }],
  'elastic-net': [{ at: 0, points: [[2.4, 4.5], [7.6, 4.5]] }],
  'elastic-fetch': [{ at: 0, points: [[7.6, 0.8], [4.4, 0.2]] }],
  'elastic-toss': [{ at: 0, points: [[1.1, 4.6], [4.5, 3.1]] }],
  'elastic-ejector': [
    { at: 0, points: [[2.3, 5.9], [3.95, 0.7]] },
    { at: 0, points: [[7.7, 5.9], [6.05, 0.7]], pins: [[7.7, 5.9]] },
  ],
  'elastic-finale': [
    { at: 0, points: [[1.6, 1.05], [4.2, 11.5]], pins: [[4.2, 11.45]] },
    { at: 0, points: [[5.65, 4.3], [9.3, 3.7]] },
  ],
};
