import { zigzag, type ScriptedShape } from './shapes';

export const CHUTE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'chute-first': [{ at: 0, points: [[1, 12.5], [2, 11.5]] }],
  'chute-egg': [{ at: 0, points: [[2, 2.6], [6.2, 2]] }],
  'chute-geyser': [{ at: 0, points: [[4.8, 2.6], [5.6, 1.9]] }],
  'chute-fold': [
    { at: 0, points: [[1.6, 13.6], [2.8, 12.6]] },
    { at: 4.2, points: [[4.35, 9.1], [5.05, 9.1]] },
  ],
  'chute-bellows': [
    { at: 0, points: [[2.8, 13.5], [4.1, 12.5]] },
    { at: 5.1, points: zigzag(0.5, 1.7, 8, 9.6, 6) },
  ],
  'chute-boss': [
    { at: 0, points: [[5.2, 2.6], [4.6, 2.05]] },
    { at: 9, points: [[1.45, 7.2], [2.05, 7.2]] },
  ],
};
