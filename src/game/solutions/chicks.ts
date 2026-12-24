import { loop, zigzag, type ScriptedShape } from './shapes';

export const CHICK_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'chick-mind-the-gap': [{ at: 0, points: [[2.6, 6.4], [7.4, 6.4]] }],
  'chick-stay': [{ at: 0, points: [[3, 0.16], [3, 1.3], [3.4, 0.16], [3.4, 1.3], [3.8, 0.16], [3.8, 1.3]] }],
  'chick-sitting': [{ at: 0, points: [[4.4, 0.66], [4.4, 1.7], [4.7, 0.66], [4.7, 1.7], [5, 0.66], [5, 1.7]] }],
  'chick-plank': [{ at: 0, points: [[1.1, 0.55], [3.9, 1.85]] }],
  'chick-change-of-heart': [{ at: 0, points: zigzag(8.8, 9.5, 10, 11.4, 9) }],
  'chick-personal-space': [{ at: 0, points: loop(1.7, 5.6, 0.3) }],
};
