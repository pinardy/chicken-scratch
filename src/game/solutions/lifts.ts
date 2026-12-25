import { loop, zigzag, type ScriptedShape } from './shapes';

export const LIFT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'lift-weight': [{ at: 0, points: zigzag(6.6, 8, 8.8, 9.8, 5) }],
  'lift-step': [{ at: 0, points: zigzag(8.1, 9.3, 10.2, 11.2, 5) }],
  'lift-load': [{ at: 0, points: loop(1, 5.4, 0.3) }],
  'lift-egg': [{ at: 0, points: [[1.8, 2.1], [3.3, 2.1], [2.6, 2.9]] }],
  'lift-chain': [
    { at: 0, points: zigzag(3.1, 4.5, 7.12, 7.46, 6) },
    { at: 1, points: [[2.1, 7.9], [5.7, 7.6]] },
  ],
  'lift-grand': [
    { at: 0, points: [[5.5, 6.6], [6.9, 6.6]] },
    { at: 1, points: zigzag(2.9, 4.3, 7.45, 8.1, 6) },
    { at: 2, points: [[2.7, 8.85], [5.2, 8.6]] },
  ],
};
