import { zigzag, type ScriptedShape } from './shapes';

export const POPCORN_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'popcorn-quiz': [{ at: 0, points: [[4.3, 4.4], [6.8, 3.95]] }],
  'popcorn-fuse': [{ at: 0, points: [[1.5, 3], [4.9, 2.6]] }],
  'popcorn-jump': [{ at: 0, points: [[5.2, 5.9], [5.2, 5.4]] }],
  'popcorn-cushion': [{ at: 0, points: [[1.7, 10.2], [1.6, 9.3]], rub: 6 }],
  'popcorn-full': [{ at: 0, points: zigzag(1.75, 3.6, 3.35, 4.1, 5) }],
  'popcorn-boss': [
    { at: 0, points: [[1.4, 2.95], [3.5, 2.88]] },
    { at: 0, points: [[6.7, 5.75], [8.4, 5.2]] },
  ],
};
