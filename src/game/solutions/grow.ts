import { zigzag, type ScriptedShape } from './shapes';

export const GROW_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'grow-small-fry': [{ at: 0, points: [[3.1, 8.1], [5.5, 7.45]] }],
  'grow-stretch': [{ at: 0, points: [[3.7, 5.9], [6.5, 5.9]] }],
  'grow-hay': [{ at: 0, points: zigzag(6.75, 7.35, 9, 9.7, 6) }],
  'grow-cosy': [{ at: 0, points: [[4.8, 5.75], [6.75, 6.35]] }],
  'grow-jack': [{ at: 0, points: [[1.6, 0.2], [1.6, 1.8], [3, 1.6], [3, 0.2], [1.6, 0.2]] }],
  'grow-boss': [{ at: 0, points: [[7.4, 10.65], [5.45, 9.95]] }, { at: 9, points: zigzag(1.5, 1.95, 10.8, 11.3, 5) }],
};
