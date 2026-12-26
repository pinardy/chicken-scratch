import type { ScriptedShape } from './shapes';

export const HUSH_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'hush-lie': [{ at: 0, points: [[3, 3.5], [6.7, 3.45]] }],
  'hush-hay': [{ at: 0, points: [[3, 5.6], [4.4, 5.6], [3.05, 5.9], [4.35, 6.1], [3.1, 6.3]] }],
  'hush-little': [
    { at: 0, points: [[0.8, 2.65], [1.9, 2.6]] },
    { at: 1, points: [[0.8, 2.65], [1.9, 2.6]] },
    { at: 2, points: [[0.8, 2.65], [1.9, 2.6]] },
    { at: 3, points: [[0.8, 2.65], [1.9, 2.6]] },
    { at: 4, points: [[0.8, 2.65], [1.9, 2.6]] },
  ],
  'hush-call': [{ at: 0, points: [[0.2, 9], [2.6, 9]] }],
  'hush-cart': [
    { at: 0, points: [[7.4, 1.5], [6.8, 3.2]] },
    { at: 6, points: [[8.6, 5], [9.8, 5], [8.6, 5.2], [9.8, 5.4]] },
  ],
  'hush-house': [
    { at: 0, points: [[4.85, 9.7], [7.7, 9.6]] },
    { at: 0.5, points: [[6.6, 0.18], [4.2, 0.88], [2, 0.18]] },
    { at: 1.5, points: [[1, 9.4], [2.2, 9.4], [1, 9.6], [2.2, 9.8], [1, 10]] },
  ],
};
