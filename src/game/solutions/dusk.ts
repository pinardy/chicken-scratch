import type { ScriptedShape } from './shapes';

export const DUSK_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'dusk-nodding-off': [{ at: 0, points: [[2.95, 4.3], [7.3, 2.25]] }],
  'dusk-early-bird': [{ at: 0, points: [[4, 0.3]] }, { at: 4.3, points: [[2.1, 7.6], [1.4, 9]] }],
  'dusk-sleeping-fox': [{ at: 0, points: [[3.2, 3.6], [5.5, 2.7]] }],
  'dusk-make-hay': [{ at: 0, points: [[0.6, 7.9], [4.4, 7.9]], rub: 9.8 }],
  'dusk-slow-fuse': [{ at: 0, points: [[3.5, 0.25], [5.4, 4.05], [7.55, 0.25]] }],
  'dusk-night-shift': [{ at: 0, points: [[3.7, 6.9], [4.75, 10.4]] }, { at: 0.2, points: [[6.1, 3.8], [8.1, 4.95]] }],
};
