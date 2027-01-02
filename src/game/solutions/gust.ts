import { gust, type ScriptedShape } from './shapes';

export const GUST_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'gust-sweep': [gust(0, [1.2, 6.8], [3, 6.8])],
  'gust-drift': [gust(0, [1, 11.6], [2.8, 11.6]), gust(4.5, [3.4, 5.5], [5.2, 5.5])],
  'gust-lift': [{ at: 0, points: [[0.6, 7], [1.7, 6]] }, gust(7, [3.4, 8], [5.2, 8])],
  'gust-sail': [{ at: 0, points: [[3.2, 7.4], [3.2, 3]] }, gust(1, [2.2, 6.7], [4, 6.7])],
  'gust-lee': [gust(0, [5.2, 5.9], [7, 5.9]), gust(3.5, [0.5, 1.15], [2.3, 1.15])],
  'gust-boss': [{ at: 0, points: [[3.9, 12.8], [3.1, 12.2]] }, gust(5.5, [0.9, 9.45], [2.7, 9.45]), gust(10, [9, 6.35], [7.2, 6.35]), gust(12.6, [0.9, 4.5], [2.7, 4.5])],
};
