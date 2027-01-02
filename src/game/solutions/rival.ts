import type { ScriptedShape } from './shapes';

export const RIVAL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'rival-post': [{ at: 0, points: [[7.55, 3.2], [7.55, 1.3]] }],
  'rival-detour': [{ at: 0, points: [[3, 6.6], [5.3, 6.6]] }],
  'rival-doorman': [{ at: 0, points: [[5.45, 3.1], [5.45, 1.3]] }],
  'rival-ride': [{ at: 0, points: [[2.3, 0.3], [4.8, 1.8]] }],
  'rival-fox': [
    { at: 0, points: [[2.7, 0.3], [4.75, 1.8]] },
    { at: 1.8, points: [[7.2, 9.7], [7.2, 8.55], [6.3, 8.55]] },
  ],
  'rival-boss': [
    { at: 0, points: [[1.3, 0.3], [3.55, 1.8]] },
    { at: 1.5, points: [[5.45, 7.5], [5.45, 5.7]] },
  ],
};
