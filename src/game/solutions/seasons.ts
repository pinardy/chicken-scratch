import { loop, zigzag, type ScriptedShape } from './shapes';

export const SEASON_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'season-splashdown': [{ at: 0, points: [[3, 6.5], [6.4, 5.2]] }],
  'season-roll': [{ at: 0, points: loop(1.6, 3.6, 1, 18) }],
  'season-soft-touch': [{ at: 0, points: [[4.3, 6.2], [7.8, 0.4]] }],
  'season-bottoms-up': [{ at: 0, points: [[4.3, 4.6], [5.7, 4.6], [4.3, 4.3], [5.7, 4.3]] }],
  'season-kite': [{ at: 0, points: [[4, 3.9], [4, 3], [6, 3], [6, 3.9]] }],
  'season-deep-end': [{ at: 0, points: loop(2.6, 1.6, 0.7) }],
  'season-combine': [{ at: 0, points: [[0.9, 6.1], [0.9, 3.4], [2.8, 3.4], [2.8, 4.2]] }],
  'season-hayloft': [{ at: 0, points: zigzag(1, 1.9, 9, 9.8, 6) }],
  'season-carpet': [{ at: 0, points: [[3.4, 5.8], [5, 6.5], [7.9, 5.2]] }],
  'season-curling': [{ at: 0, points: zigzag(0.4, 1.2, 8, 8.6, 4) }],
  'season-ski-lift': [{ at: 0, points: [[3.3, 3.1], [3.3, 8.6], [6.3, 8.6], [6.3, 7.3]] }],
  'season-boss': [
    { at: 0, points: [[1, 5.1], [1, 3.2], [4.3, 3.2], [4.3, 5.1]] },
    { at: 4.5, points: zigzag(0.4, 1.3, 12.6, 13.4, 6) },
  ],
};
