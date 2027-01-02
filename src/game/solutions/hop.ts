import { hop, type ScriptedShape } from './shapes';

export const HOP_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'hop-gap': [hop(0, 0.8, 7.09), hop(2.9, 4.95, 6.31)],
  'hop-stairs': [{ at: 0, points: [[9.6, 6]] }, hop(1.7, 3.05, 0.46), hop(2.95, 6.05, 1.56)],
  'hop-cart': [{ at: 0, points: [[9.6, 5]] }, hop(1.61, 8, 0.45)],
  'hop-lid': [{ at: 0, points: [[3.45, 7.9], [5.1, 7.9]] }, hop(3.02, 6.33, 7.79), hop(6.5, 9.2, 8.36)],
  'hop-nest': [{ at: 0, points: [[0.5, 2], [1.5, 2]] }, hop(1.5, 5.2, 6.2), hop(2.9, 7.75, 6.31)],
  'hop-boss': [{ at: 0, points: [[4.05, 11.9], [5.75, 11.9]] }, hop(5.65, 5.9, 8.72), hop(9.66, 6.05, 5.23), hop(13, 9.24, 6.03)],
};
