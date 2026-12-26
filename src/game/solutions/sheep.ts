import type { ScriptedShape } from './shapes';

export const SHEEP_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'sheep-pen': [{ at: 0, points: [[4.8, 3.6], [6.2, 3.4]] }],
  'sheep-bridge': [{ at: 0, points: [[3.9, 2.9], [5.4, 3.1], [7, 2.9]] }],
  'sheep-gate': [{ at: 0, points: [[3.8, 3.2], [5.1, 3]] }],
  'sheep-leap': [{ at: 0, points: [[1.7, 7.3], [4.4, 7.4]] }],
  'sheep-turn': [
    { at: 0, points: [[1.8, 1.5], [5, 1.8], [9.2, 1.5]], rub: 5.5 },
    { at: 6.5, points: [[8.3, 1.6], [7.5, 1.6], [5.6, 0.4]] },
  ],
  'sheep-trials': [
    { at: 0, points: [[3.4, 10.4]] },
    { at: 4.5, points: [[4.5, 8.6], [5.7, 8.6], [9.3, 6.2]], rub: 9.2 },
    { at: 10.4, points: [[4.4, 7.5]] },
  ],
};
