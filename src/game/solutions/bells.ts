import type { ScriptedShape } from './shapes';

export const BELL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'bells-door': [{ at: 0, points: [[3.45, 10.3], [4.15, 10.3]] }],
  'bells-mice': [{ at: 0, points: [[4.8, 7.05], [7.3, 6.4]] }],
  'bells-beat': [
    { at: 0, points: [[2.1, 7.5]] },
    { at: 4.2, points: [[8.1, 7.5]] },
  ],
  'bells-cuckoo': [
    { at: 0, points: [[7.3, 7.6], [9, 6.2]], pins: [[7.3, 7.6]] },
    { at: 0, points: [[2.4, 9], [0.4, 6.2]], pins: [[2.4, 9]] },
  ],
  'bells-buns': [
    { at: 0, ink: 'vanish', points: [[0.3, 12.55], [2.7, 12.55]] },
    { at: 0.8, ink: 'normal', points: [[4.8, 6.9], [7.3, 6.6]] },
  ],
  'bells-tower': [
    { at: 0, ink: 'vanish', points: [[7.2, 12.25], [9.6, 12.25]] },
    { at: 0.7, ink: 'normal', points: [[1.7, 7], [4.2, 7.3]] },
    { at: 2, ink: 'normal', points: [[8.3, 7], [5.8, 7.3]] },
    { at: 3.2, ink: 'vanish', points: [[7.2, 11.3], [9.6, 11.3]] },
  ],
};
