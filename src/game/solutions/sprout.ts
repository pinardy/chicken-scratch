import type { ScriptedShape } from './shapes';

export const SPROUT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'sprout-little': [{ at: 0, points: [[3, 5.6], [4.4, 5.6]] }],
  'sprout-room': [{ at: 0, points: [[2.6, 1.3], [2.6, 2.4]] }],
  'sprout-after': [{ at: 0, points: [[7.6, 6.2], [6.1, 6.2]] }],
  'sprout-ahead': [{ at: 0, points: [[1.75, 9.25], [2.95, 9.25]] }],
  'sprout-both': [
    { at: 0, ink: 'normal', points: [[1.9, 10.95], [3.5, 10.95]] },
    { at: 1, ink: 'sprout', points: [[7.45, 7.8], [6.3, 7.8]] },
  ],
  'sprout-drawbridge': [{ at: 0, points: [[1.5, 6.15], [1.72, 7.6]], pins: [[1.52, 6.25]] }],
};
