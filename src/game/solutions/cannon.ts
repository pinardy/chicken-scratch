import { zigzag, type ScriptedShape } from './shapes';

export const CANNON_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'cannon-light-lunch': [{ at: 0, points: [[1.35, 3.1], [2, 3.1]] }],
  'cannon-heavy-post': [{ at: 0, points: zigzag(8.15, 8.75, 2.6, 3.4, 9) }],
  'cannon-hen': [{ at: 0, points: [[1.7, 3.4], [3.3, 2.8]] }],
  'cannon-baggage': [{ at: 0, points: zigzag(1.65, 2.15, 2.6, 3, 3) }],
  'cannon-relay': [{ at: 0, points: zigzag(1.4, 1.95, 2.6, 3.1, 3) }],
  'cannon-salute': [
    { at: 0, points: [[2.35, 2.9], [3, 2.9]] },
    { at: 5, points: zigzag(2.35, 2.95, 2.6, 3.5, 11) },
  ],
};
