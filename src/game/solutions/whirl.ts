import { zigzag, type ScriptedShape } from './shapes';

export const WHIRL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'whirl-ride': [{ at: 0, points: [[2.3, 6.5], [3.3, 6.3]] }],
  'whirl-turn': [{ at: 0, points: zigzag(7, 8.6, 0.2, 1.6, 5) }],
  'whirl-reach': [{ at: 0, points: [[2.2, 0.3], [4.9, 0.3]] }],
  'whirl-stay': [{ at: 0, ink: 'honey', points: [[4.6, 1.1], [5.4, 1.1]] }],
  'whirl-egg': [{ at: 0, points: [[1.3, 1], [1.7, 3.7]] }],
  'whirl-boss': [
    { at: 0, points: zigzag(8.1, 9.5, 3.7, 5, 5) },
    { at: 0, points: zigzag(0.3, 1.7, 7.2, 8.5, 5) },
  ],
};
