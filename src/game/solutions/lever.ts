import { flip, zigzag, type ScriptedShape } from './shapes';

export const LEVER_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'lever-door': [{ at: 0, points: [[5.35, 7.75], [7.9, 7.1]] }, flip(0.8, 2, 4.3)],
  'lever-lock': [{ at: 0, points: [[2.7, 4.1], [7.6, 1.95]] }, flip(0.8, 1.2, 0.5), flip(4, 1.2, 0.5)],
  'lever-sort': [{ at: 0, points: [[5.62, 3.9], [5.68, 4.65], [6.4, 4.6], [7.9, 3.05]] }, flip(2.3, 1.4, 4.3), flip(5, 1.4, 4.3)],
  'lever-lift': [{ at: 0, points: [[4.65, 5.4], [7.6, 4.15]] }, flip(0.8, 5.8, 0.5), flip(2.9, 5.8, 0.5)],
  'lever-belts': [{ at: 0, points: zigzag(2.6, 3.8, 5.9, 6.6, 4) }, flip(6, 3.6, 0.5)],
  'lever-boss': [{ at: 0, points: [[4.74, 8.3], [4.78, 9.05], [5.3, 9.05], [6.7, 8.65]] }, flip(2.4, 1, 6.3), flip(4.7, 1, 6.3), flip(7.8, 2.8, 6.3)],
};
