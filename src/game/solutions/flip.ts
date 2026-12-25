import { zigzag, type ScriptedShape } from './shapes';

export const FLIP_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'flip-upstairs': [{ at: 0, points: [[4.3, 6.6], [7, 7.6]] }],
  'flip-thin-air': [{ at: 0, points: [[2, 5.2], [6.4, 5.1]] }],
  'flip-above': [{ at: 0, points: [[7, 2.5], [8.6, 2.5]] }],
  'flip-ceiling': [{ at: 0, points: [[3.6, 6.3], [6.6, 6]] }],
  'flip-shove': [{ at: 0, points: zigzag(4.6, 5.4, 7.4, 11.4, 14) }],
  'flip-cake': [
    { at: 0, points: [[2.5, 7.3], [4.6, 8]] },
    { at: 0, points: [[4.9, 5], [7, 4.45]] },
    { at: 0, points: zigzag(5.3, 6.7, 10.6, 12, 5) },
  ],
};
