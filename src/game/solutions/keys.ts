import type { ScriptedShape } from './shapes';

export const KEYS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'keys-first': [{ at: 0, points: [[2.6, 3.4], [6, 2.9]] }],
  'keys-jail': [{ at: 0, points: [[2.1, 8.5], [2.9, 8.5], [2.1, 8.8], [2.9, 8.8]] }],
  'keys-well': [{ at: 0, points: [[3, 0.9], [3.6, 3.4], [3.7, 7], [4.4, 7.5], [6.2, 7.5], [7, 6.4]] }],
  'keys-nest': [
    { at: 0, points: [[2.2, 10.7], [6.4, 10]] },
    { at: 0, points: [[9, 5.9], [4, 4.6]] },
  ],
  'keys-order': [{ at: 0, points: [[2.6, 11.7], [5.6, 11.7]], rub: 6 }],
  'keys-keep': [
    { at: 0, ink: 'rope', points: [[6.4, 12], [6.6, 10.75], [8.4, 10.75], [8.95, 10], [9.2, 6.15]] },
    { at: 0, ink: 'normal', points: [[1, 12.15], [3, 11.5]] },
    { at: 0, ink: 'normal', points: [[4.8, 2.7], [2.6, 2.25]] },
  ],
};
