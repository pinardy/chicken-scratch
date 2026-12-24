import type { ScriptedShape } from './shapes';

export const FIRE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'fire-beacon': [{ at: 0, points: [[2, 1.2], [4, 0.35], [7.6, 0.35]] }],
  'fire-tin-roof': [{ at: 0, points: [[2.2, 2.75], [4.5, 2.1]] }],
  'fire-crossing': [{ at: 0, ink: 'ice', points: [[3.6, 4.2], [7.2, 3.5]] }],
  'fire-both-ends': [
    { at: 0, points: [[4.35, 0.9], [4.95, 0.2], [8.54, 0.2]] },
    { at: 1.5, points: [[3.95, 0.9], [3.35, 0.2], [1.46, 0.2]] },
  ],
  'fire-hot-potato': [{ at: 0, points: [[2.6, 5.4], [7.1, 3.4]] }],
  'fire-lift-off': [
    { at: 0, points: [[0.25, 3.7], [0.85, 2.7]] },
    { at: 0.5, ink: 'rope', points: [[4.4, 6.9], [8, 7.5]] },
  ],
};
