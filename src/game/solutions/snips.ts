import type { ScriptedShape } from './shapes';

export const SNIPS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'snips-above': [{ at: 0, points: [[3.4, 6.75], [4, 6.7], [5, 5.4], [7.2, 5.5]] }],
  'snips-split': [{ at: 0, points: [[1.8, 5.3], [8.2, 5.3]] }],
  'snips-bale': [{ at: 0, points: [[8.1, 11.8], [8.05, 8.1]] }],
  'snips-fine': [{ at: 0, points: [[0.4, 11], [5.3, 11]] }],
  'snips-strings': [{ at: 0, points: [[4.8, 11.8], [1.5, 9]] }],
  'snips-madness': [
    { at: 0, ink: 'rope', points: [[6.2, 12.5], [6.2, 11.05]] },
    { at: 2, ink: 'normal', points: [[7.55, 5.4], [9.75, 5.4]] },
  ],
};
