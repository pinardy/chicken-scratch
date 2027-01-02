import { cut, type ScriptedShape } from './shapes';

export const YOKE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'yoke-first': [{ at: 0, points: [[4.2, 8.15], [6.9, 7.35]] }],
  'yoke-weight': [{ at: 0, points: [[2.9, 6.9], [2.95, 8.4], [4.35, 8.4], [4.35, 6.9]] }],
  'yoke-honey': [{ at: 0, points: [[1.5, 10.15], [2.05, 10.4]] }],
  'yoke-prop': [{ at: 0, points: [[4.25, 4.45], [5, 7], [5.75, 4.45]] }],
  'yoke-crane': [{ at: 0, points: [[4, 11.8], [6.8, 12.1]] }, cut(12, [7.4, 9], [9.8, 9])],
  'yoke-boss': [{ at: 0, points: [[3.65, 4.1], [6, 3.45]] }, cut(4, [5.3, 9], [6.5, 9])],
};
