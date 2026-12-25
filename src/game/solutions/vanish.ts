import type { ScriptedShape } from './shapes';
import { zigzag } from './shapes';

export const VANISH_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'vanish-wait': [{ at: 0, points: [[4.6, 7.8], [7.1, 7.8]] }],
  'vanish-after-you': [{ at: 0, points: [[4.25, 7.65], [6.65, 7.15]] }],
  'vanish-return': [{ at: 0, points: [[0.8, 6.6], [2.4, 6.6], [0.8, 6.9], [2.4, 6.9]] }],
  'vanish-door': [{ at: 0, points: zigzag(6.4, 7.6, 4.3, 4.8, 4) }],
  'vanish-steps': [
    { at: 0, ink: 'vanish', points: [[3.7, 8.7], [6.3, 8.7]] },
    { at: 2, ink: 'vanish', points: [[3.7, 7.5], [6.3, 7.5]] },
    { at: 4.5, ink: 'vanish', points: [[3.7, 6.3], [6.3, 6.3]] },
    { at: 7, ink: 'normal', points: [[3.7, 5.1], [6.3, 5.1]] },
  ],
  'vanish-houdini': [
    { at: 0, ink: 'vanish', points: [[4.55, 11.68], [6.4, 11.3]] },
    { at: 0.5, ink: 'normal', points: [[2.95, 4.05], [6.05, 4.05]] },
    { at: 3, ink: 'vanish', points: [[6, 8.32], [3.15, 7.68]] },
  ],
};
