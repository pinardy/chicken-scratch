import type { ScriptedShape } from './shapes';

export const ROCKET_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'rocket-fuse': [{ at: 0, points: [[2, 1.3], [3.6, 0.5], [6.55, 0.35]] }],
  'rocket-cannon': [{ at: 0, points: [[1.4, 2.6], [1.9, 4], [1.6, 2.7], [2.1, 4]] }],
  'rocket-corner': [{ at: 0, points: [[1.35, 1.75], [5.6, 8.3]], pins: [[2, 2.75], [4.7, 6.9]] }],
  'rocket-hoist': [
    { at: 0, ink: 'rope', points: [[4.75, 0.6], [3.7, 1.2], [2.8, 0.7]] },
    { at: 0.6, ink: 'normal', points: [[8.5, 0.9], [7.6, 0.3], [5.65, 0.2]] },
  ],
  'rocket-relay': [
    { at: 0, points: [[2.95, 5.2], [7.2, 3.87]] },
    { at: 0.8, points: [[1, 0.9], [1.82, 0.27]] },
  ],
  'rocket-finale': [
    { at: 0, points: [[2.9, 5.7], [3.6, 5.7], [6.2, 4.78]] },
    { at: 0.8, points: [[4.7, 0.9], [3.8, 0.3], [2.85, 0.2]] },
    { at: 2, points: [[4.8, 2.4], [5.3, 3.8], [5, 2.5], [5.5, 3.8]] },
  ],
};
