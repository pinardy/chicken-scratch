import type { ScriptedShape } from './shapes';

export const CIRCUIT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'circuits-bright-idea': [{ at: 0, points: [[2.2, 4.3], [7.6, 4.3]] }],
  'circuits-trapdoor': [{ at: 0, points: [[1.2, 7.45], [4.05, 7.45]] }],
  'circuits-missing-link': [{ at: 0, points: [[6.1, 1.35], [7.7, 1.35]] }],
  'circuits-high-and-dry': [{ at: 0, points: [[2.6, 4.2], [0.85, 4.2], [2.6, 3.9], [0.85, 3.6], [2.6, 3.3], [0.85, 3.1], [5.7, 3.1]] }],
  'circuits-crane': [{ at: 0, points: [[4.1, 6.45], [5.7, 6.45]], rub: 6 }],
  'circuits-boss': [
    { at: 0, points: [[4.8, 7.6], [8.9, 7.9]] },
    { at: 0.5, points: [[3.45, 6.95], [4.3, 6.95]] },
    { at: 4, points: [[5.2, 8], [4.8, 8], [0.4, 5.2]] },
  ],
};
