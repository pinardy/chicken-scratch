import type { ScriptedShape } from './shapes';

export const MAGNETINK_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'magnetink-key': [{ at: 0, points: [[6.8, 3], [9.3, 3]] }],
  'magnetink-scale': [{ at: 0, points: [[5.6, 2.9], [7.6, 2.9]] }],
  'magnetink-bridge': [{ at: 0, points: [[3.75, 3.8], [5.95, 3.68]] }],
  'magnetink-brake': [{ at: 0, points: [[2.4, 3.9], [4.2, 3.9]], rub: 4 }],
  'magnetink-ramp': [
    { at: 0, ink: 'normal', points: [[3.5, 0.3], [5.45, 1]] },
    { at: 0.8, ink: 'magnet', points: [[6, 1.3], [9, 1.3]] },
  ],
  'magnetink-boss': [
    { at: 0, points: [[3.45, 10.32], [5.8, 10.05]] },
    { at: 1.5, points: [[5.2, 6.3], [7.7, 6.3]] },
  ],
};
