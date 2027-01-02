import { rewind, type ScriptedShape } from './shapes';

export const REWIND_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'rewind-first': [{ at: 0, points: [[2.5, 1.4]] }, rewind(5, 4.06, 4.46)],
  'rewind-lid': [{ at: 0, points: [[8.65, 6.9], [6.65, 6.42]] }, rewind(5, 6, 4.5)],
  'rewind-small': [{ at: 0, points: [[5.15, 9.65], [6.95, 8.95]] }, rewind(4.5, 8.05, 8.6)],
  'rewind-hammer': [{ at: 0, points: [[1.7, 11.6], [2.7, 11.8], [1.7, 12], [2.4, 12.2]] }, rewind(4, 2.2, 4.8)],
  'rewind-step': [{ at: 0, points: [[6.4, 9.08], [2.8, 8.55]] }, rewind(8, 8.19, 11.31), rewind(13.5, 8.19, 11.31), rewind(14.5, 5.9, 12.31)],
  'rewind-boss': [{ at: 0, points: [[1.25, 4.82], [2.75, 4.64]] }, rewind(6, 4.95, 8), rewind(13, 0.7, 8.2)],
};
