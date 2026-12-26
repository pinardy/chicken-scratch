import type { ScriptedShape } from './shapes';

export const MOLEPIG_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'mole-hill': [{ at: 0, points: [[2.72, 3.95], [4.75, 3.7]] }],
  'pig-fence': [{ at: 0, points: [[7.2, 0.15], [7.6, 1.3], [8, 0.15]] }],
  'mole-lid': [{ at: 0, points: [[3.9, 0.4], [3.9, 1.5], [6.1, 1.5], [6.1, 0.4], [6.35, 0.4], [6.35, 1.7], [3.65, 1.7], [3.65, 0.4]] }],
  'pig-button': [{ at: 0, points: [[7.2, 1.05], [7.5, 2.1], [7.9, 1.05]] }],
  'pig-back': [
    { at: 0, points: [[2, 2.15], [2.3, 3], [2.65, 2.15]] },
    { at: 0, points: [[4.8, 2.15], [7.9, 2.15]] },
  ],
  'pig-fly': [
    { at: 0, points: [[1.95, 1.15], [3.95, 1.15]] },
    { at: 0, points: [[5.95, 1.15], [6.25, 2.2], [6.6, 1.15]] },
    { at: 0, points: [[2.7, 7.7], [3.55, 8.7]] },
  ],
};
