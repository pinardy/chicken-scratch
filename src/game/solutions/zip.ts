import { loop, type ScriptedShape } from './shapes';

export const ZIP_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'zip-gap': [{ at: 0, points: [[3.6, 9.2], [6.4, 8.2]] }],
  'zip-push': [{ at: 0, points: loop(0.85, 8.6, 0.7) }],
  'zip-slack': [{ at: 0, points: [[3.2, 9.8], [5.3, 6.5], [7.4, 9.4]] }],
  'zip-egg': [{ at: 0, points: [[2.6, 12.0], [2.84, 10.74], [3.12, 9.69], [3.44, 8.83], [3.8, 8.14], [4.21, 7.6], [4.66, 7.19], [5.15, 6.89], [5.69, 6.69], [6.28, 6.57], [6.92, 6.52], [7.6, 6.5]] }],
  'zip-change': [{ at: 0, points: [[4.6, 8.1], [9.2, 9]] }],
  'zip-boss': [
    { at: 0, points: [[3, 4.8], [6.2, 4.3], [7.2, 4.1]] },
    { at: 0.5, points: [[4.6, 10.8], [9.2, 11.7]] },
  ],
};
