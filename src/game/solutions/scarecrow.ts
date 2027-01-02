import { scare, type ScriptedShape } from './shapes';

export const SCARECROW_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'scarecrow-shoo': [scare(0, 4.6, 1.6), { at: 0, points: [[1, 3], [2, 3]] }],
  'scarecrow-guard': [scare(0, 4.9, 0.4), { at: 0, points: [[1, 2], [2, 2]] }],
  'scarecrow-chick': [scare(0, 8.6, 4.4), { at: 0, points: [[3.3, 7.25], [6.65, 6.5]] }],
  'scarecrow-cart': [scare(0, 2.1, 3.6), { at: 0, points: [[0.4, 1], [1.2, 1]] }],
  'scarecrow-topple': [{ at: 0, points: [[5.9, 0.4], [6.4, 3]] }],
  'scarecrow-boss': [scare(0, 8.4, 1.8), scare(0, 4.8, 2), { at: 0, points: [[5.4, 6.4], [5.65, 6.4]] }, { at: 2.2, points: [[5.6, 1.85], [5.25, 4.4]] }],
};
