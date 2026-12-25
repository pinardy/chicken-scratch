import { loop, type ScriptedShape } from './shapes';

export const GLASS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'glass-houses': [{ at: 0, points: [[3.4, 11.2], [4, 11.2]] }],
  'glass-snap-decision': [{ at: 0, points: [[1, 12.8], [2.1, 12.8]] }],
  'glass-let-down': [{ at: 0, points: [[2.1, 0.25], [5.5, 0.25], [5.5, 1.4]] }],
  'glass-hard-landing': [{ at: 0, points: [[0.8, 4.87], [5.8, 4.5]] }],
  'glass-slippery-customer': [{ at: 0, points: [...loop(0.7, 10, 0.5), ...loop(0.7, 10, 0.3), ...loop(0.7, 10, 0.12)] }],
  'glass-menagerie': [
    { at: 0, points: [[4.2, 0.12], [4.2, 3.6], [5, 3.6], [5, 0.12]] },
    { at: 0.5, points: [[3.02, 11.5], [3.02, 10.45], [5.76, 10.45]] },
  ],
};
