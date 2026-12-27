import { zigzag, type ScriptedShape } from './shapes';

export const WALK_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'walk-to-bed': [{ at: 0, points: [[2.8, 6.5], [6.6, 6.5]] }],
  'walk-wrong-way': [{ at: 0, points: [[6.2, 7.7], [6.2, 6.4], [7.3, 6.4]] }],
  'walk-upstairs': [{ at: 0, points: [[2.6, 0.2], [7, 3.6]] }],
  'walk-door': [
    { at: 0, points: [[9.7, 2]] },
    { at: 5.2, points: zigzag(2.7, 3.7, 0.9, 1.9, 5) },
  ],
  'walk-twins': [
    { at: 0, points: [[0.25, 7.6]] },
    { at: 3, points: [[4, 7.1], [7.1, 7.1]] },
  ],
  'walk-night': [
    { at: 0, points: [[1.3, 11.1], [4.3, 11.1]] },
    { at: 2, points: [[3.95, 3.8], [3.95, 4.6], [4.75, 4.6], [4.75, 3.8]] },
    { at: 7, points: [[6.05, 8.4], [8.1, 7.15]] },
  ],
};
