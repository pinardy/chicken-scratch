import type { ScriptedShape } from './shapes';

export const HATCH_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'hatch-toasty': [{ at: 0, points: [[5.9, 6.2], [5.9, 7.2], [6.7, 7.2], [6.7, 6.1]] }],
  'hatch-sitting': [{ at: 0, points: [[3.8, 3.54], [4.35, 3.46], [6.75, 1.98]] }],
  'hatch-service': [{ at: 0, points: [[3.22, 6.86], [3.75, 6.79], [5.75, 5.28]] }],
  'hatch-coddled': [{ at: 0, ink: 'ice', points: [[3.1, 3.42], [4, 3.15], [5, 3], [6, 3.15], [6.9, 3.5]] }],
  'hatch-stairway': [{ at: 0, points: [[4.9, 5.5], [7.4, 6.55], [8, 6.55]] }],
  'hatch-boss': [
    { at: 0, points: [[3.68, 8.8], [3.4, 6.25], [1.4, 6.2], [0.6, 5.5]] },
    { at: 0, points: [[5, 9.94], [5.9, 9.9]] },
    { at: 0, points: [[6, 4.5], [8.2, 4.5]] },
  ],
};
