import { loop, type ScriptedShape } from './shapes';

export const NIGHT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'night-light': [{ at: 0, points: [[3.1, 7.6], [5.2, 7.6]] }],
  'night-tunnel': [{ at: 0, points: [[3.3, 7.6], [6, 7.6]] }],
  'night-close': [{ at: 0, ink: 'ice', points: loop(7, 0.8, 0.7) }],
  'night-hush': [{ at: 0, points: [[3.6, 7.8], [8.2, 2]] }],
  'night-hold': [{ at: 0, points: [[5, 6.7], [5, 5]] }],
  'night-slow': [{ at: 0, points: [[3.6, 4.4], [2.4, 5.5], [1.2, 4.4], [1.6, 6], [5, 6], [5.6, 4]] }],
  'night-lighthouse': [{ at: 0, points: [[5, 0.85], [5, 2.35]] }],
  'night-darkest': [
    { at: 0, points: [[2.1, 4.4], [2.6, 5.75], [3.4, 5.7], [4.2, 4.1]] },
    { at: 0.5, points: [[4.4, 9.2], [6.8, 7.9]] },
  ],
};
