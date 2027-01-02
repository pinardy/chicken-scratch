import type { ScriptedShape } from './shapes';

export const PORTAL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'portal-hedge': [{ at: 0, points: [[1.3, 7], [3.3, 7]] }, { at: 0, points: [[6.5, 6], [8.5, 6]] }],
  'portal-stall': [{ at: 0, points: [[0.6, 4], [2.6, 4]] }, { at: 0, points: [[5.2, 5.9], [5.2, 7.6]] }],
  'portal-loft': [{ at: 0, points: [[0.5, 0.4], [2.5, 0.4]] }, { at: 0, points: [[9.3, 0.6], [7.3, 0.6]] }],
  'portal-ball': [{ at: 0, points: [[5.4, 10.2], [5.4, 11.8]] }, { at: 0, points: [[4, 2], [4, 0.6]] }],
  'portal-sieve': [{ at: 0, points: [[0.9, 6], [2.1, 6]] }, { at: 0, points: [[6.5, 6], [8.5, 6]] }],
  'portal-round': [{ at: 0, points: [[0.8, 6], [1.85, 6]] }, { at: 0, points: [[4, 7.4], [4, 9.2]] }],
};
