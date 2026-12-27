import { whistle, type ScriptedShape } from './shapes';

export const WHISTLE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'whistle-overshoot': [{ at: 0, points: [[0.4, 2], [1.4, 2]] }, whistle(2.4, 3.78, 10.21)],
  'whistle-plank': [{ at: 0, points: [[0.6, 2], [1.8, 2]] }, whistle(2.2, 5, 6.6)],
  'whistle-crate': [{ at: 0, points: [[5.9, 6.8], [9.3, 6.1]] }, whistle(2.15, 4.4, 7.2)],
  'whistle-lift': [{ at: 0, points: [[0.3, 9.6], [1.2, 8.8]] }, whistle(1.3, 4.6, 5.4)],
  'whistle-mill': [{ at: 0, points: [[0.5, 2], [1.7, 2]] }, whistle(2.7, 4.3, 9.6), whistle(5.3, 8, 6.2)],
  'whistle-boss': [{ at: 0, points: [[0.4, 2], [1.4, 2]] }, whistle(2.1, 3.4, 7.6), whistle(4.6, 5.9, 6.9), whistle(7, 8, 6.9)],
};
