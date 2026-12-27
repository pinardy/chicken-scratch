import type { ScriptedShape } from './shapes';

export const HOTAIR_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'hotair-off': [{ at: 0, points: [[2.4, 0.7], [4.4, 2.7], [6.3, 2.7]] }],
  'hotair-fuel': [{ at: 0, points: [[8.8, 2.5], [4.4, 2.5], [5.6, 2.75], [4.4, 3]] }],
  'hotair-wind': [{ at: 0, points: [[0.6, 0.6], [1.7, 2.7], [3.6, 2.7]] }],
  'hotair-lid': [{ at: 0, ink: 'ice', points: [[7.1, 0.9], [9.5, 0.9]] }],
  'hotair-twins': [{ at: 0, points: [[2, 2.45], [3.7, 2.6], [5, 1.6], [6.3, 2.6], [8, 2.45]] }],
  'hotair-boss': [
    { at: 0, ink: 'ice', points: [[0.5, 7.65], [3.1, 7.65]] },
    { at: 0, ink: 'normal', points: [[4.5, 0.6], [3.1, 2.55], [1.6, 2.55]] },
  ],
};
