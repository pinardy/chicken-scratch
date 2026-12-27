import { zigzag, type ScriptedShape } from './shapes';

export const BELLOWS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'bellows-first': [{ at: 0, points: [[0.5, 9.5], [2.2, 9.5], [0.5, 9.9]] }],
  'bellows-pair': [{ at: 0, points: zigzag(0.5, 1.9, 11, 11.8, 3) }],
  'bellows-shield': [{ at: 0, points: zigzag(2.7, 4, 0.2, 1.4, 6) }],
  'bellows-twice': [{ at: 0, points: zigzag(0.5, 1.7, 11, 11.8, 3), rub: 3 }, { at: 6, points: zigzag(0.5, 1.7, 11, 11.8, 3) }],
  'bellows-side': [{ at: 0, points: [[0.2, 4.4], [1.6, 1.8], [4.1, 0.2]] }],
  'bellows-boss': [
    { at: 0, points: [[4.1, 1.25], [8.1, 1.25]] },
    { at: 0, points: [[0.6, 13.2], [1.8, 13.2], [0.6, 13.6]] },
  ],
};
