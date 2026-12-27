import { cut, stamp, type ScriptedShape } from './shapes';

export const KNIFE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'knife-bridge': [{ at: 0, points: [[2.9, 7.5], [7.1, 7.5]] }, cut(4, [4.7, 6.8], [4.7, 7.9])],
  'knife-cast-off': [{ at: 0, points: [[0.9, 4], [1.35, 4.5]] }, cut(6, [1.1, 3.6], [1.1, 5.2])],
  'knife-pole': [stamp('pole', 5, 6.4), cut(1, [5, 7], [5, 6])],
  'knife-fox': [{ at: 0, points: [[6.6, 12.5], [1.3, 10.6]] }, cut(7, [5.4, 11.4], [7.8, 11.4])],
  'knife-trim': [stamp('pole', 2.6, 5.3), cut(3, [1.4, 6], [1.4, 3]), cut(4, [3.8, 6], [3.8, 3])],
  'knife-boss': [
    { at: 0, points: [[0.95, 4], [1.95, 4.6]] },
    { at: 0.6, points: [[7.4, 12.7], [8.9, 11]] },
    cut(5.6, [0.8, 3.5], [8, 12]),
  ],
};
