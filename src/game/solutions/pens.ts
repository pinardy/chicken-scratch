import type { ScriptedShape } from './shapes';

export const PENS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'pens-slot': [{ at: 0, pen: 'thin', points: [[4.7, 5.6], [4.85, 4.2]] }],
  'pens-feather': [{ at: 0, pen: 'thin', points: [[6.1, 5.35], [8.3, 5.35]] }],
  'pens-snap': [{ at: 0, pen: 'thin', points: [[3.4, 7.35], [7.3, 6.9]] }],
  'pens-draught': [{ at: 0, pen: 'thick', points: [[3.8, 6.25], [6.1, 6.15]] }],
  'pens-spread': [
    { at: 0, pen: 'thin', points: [[5.55, 8.9], [8.55, 8.3]] },
    { at: 1.6, pen: 'normal', points: [[2.7, 9.2], [5.1, 8.9]] },
  ],
  'pens-boss': [
    { at: 0, pen: 'thin', points: [[5.8, 10.6], [8.32, 10.1]] },
    { at: 1.6, pen: 'thick', points: [[2.4, 12.2], [4.6, 12.1]] },
    { at: 4, pen: 'normal', points: [[6, 6.75], [3.5, 6.45]] },
  ],
};
