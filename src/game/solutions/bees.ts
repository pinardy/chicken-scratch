import type { ScriptedShape } from './shapes';

export const BEE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'bees-line': [{ at: 0, points: [[1.05, 9.4], [1.75, 9.4]] }],
  'bees-back': [{ at: 0, points: [[4.75, 5.2], [7.1, 4.75]] }],
  'bees-rewind': [
    { at: 0, points: [[5, 10.4]] },
    { at: 6, points: [[5, 10.4]] },
  ],
  'bees-trap': [
    { at: 0, ink: 'normal', points: [[3.6, 6.7], [5.9, 6.25]] },
    { at: 0, ink: 'honey', points: [[5, 3], [6, 3]] },
  ],
  'bees-switch': [
    { at: 0, ink: 'honey', points: [[0.8, 3], [1.6, 3]], rub: 5 },
    { at: 0, ink: 'normal', points: [[9.1, 10.4]] },
  ],
  'bees-sting': [
    { at: 0, ink: 'normal', points: [[3.75, 4.65], [5.8, 5.3]] },
    { at: 0, ink: 'normal', points: [[9.1, 10.6]] },
    { at: 3, ink: 'honey', points: [[0.5, 5.25], [0.5, 6.4], [1.7, 6.4]] },
  ],
};
