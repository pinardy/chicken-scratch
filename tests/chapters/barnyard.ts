import { loop, zigzag, type ScriptedShape } from '../shapes';

export const BARNYARD_SOLUTIONS: Record<string, ScriptedShape[]> = {
  // Down at the bottom, so that the egg is already in the water when they meet.
  'barnyard-soft-boiled': [{ at: 0, points: [[3.4, 1.3], [3.4, 0.4], [6.6, 0.4], [6.6, 1.3]] }],
  'barnyard-hat-trick': [{ at: 0, points: [[4.3, 7.4], [4.3, 8.4], [5.7, 8.4], [5.7, 7.4]] }],
  'barnyard-bubble-wrap': [{ at: 0, points: loop(2.4, 4.6, 0.95, 18) }],
  'barnyard-sledge-ahoy': [{ at: 0, ink: 'ice', points: [[0.5, 6.8], [0.4, 5.95], [2.8, 5.6], [2.9, 6.45]] }],
  'barnyard-ferry-tale': [{ at: 0, points: [[4.6, 3.2], [4.6, 2.4], [6.8, 2.4], [6.8, 4]] }],
  'barnyard-frying-pan': [{ at: 0, points: [[0.95, 3.1], [1, 2.2], [4.7, 4.2]], pins: [[4.7, 4.2]] }],
  // On end: it hits as hard as any other shape its weight, and lets the wind past.
  'barnyard-lid': [{ at: 0, points: [[4.15, 7], [4.15, 11.5]] }],
  'barnyard-pressing-matter': [{ at: 0, points: [[3.45, 3.87], [6.95, 3.87]], pins: [[3.45, 3.87]] }],
  'barnyard-weathercock': [{ at: 0, points: [[4, 1.9], [4, 9.4]], pins: [[4, 5.3]] }],
  'barnyard-loose-cannon': [{ at: 0, points: [[3.25, 7.7], [5.85, 7.7]] }],
  'barnyard-last-straw': [
    { at: 0, ink: 'rope', points: [[3.4, 9.85], [3.4, 5.8]] },
    { at: 1.5, ink: 'normal', points: zigzag(0.8, 1.7, 11, 11.84, 7) },
  ],
};
