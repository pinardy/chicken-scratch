import { loop, type ScriptedShape } from './shapes';

export const MOTOR_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'motor-uphill': [{ at: 0, points: loop(1.6, 1, 0.6).reverse() }],
  'motor-hamster': [{ at: 0, points: loop(1.6, 2.4, 0.8).reverse() }],
  'motor-stairs': [{ at: 0, points: [[0.6, 1], [3, 1]] }],
  'motor-bat': [{ at: 0, points: [[8.9, 3.2], [5.1, 3.2]], pins: [[7, 3.2]] }],
  'motor-paddle': [{ at: 0, points: loop(1.6, 4.4, 0.85).reverse() }],
  'motor-boss': [
    { at: 0, points: loop(1.3, 4, 0.85).reverse() },
    { at: 0, points: loop(5, 6.2, 0.8).reverse() },
    { at: 0, points: [[9.6, 9.3], [7.3, 9.3]] },
  ],
};
