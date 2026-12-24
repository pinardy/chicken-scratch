import { loop, zigzag, type ScriptedShape } from '../shapes';

export const INK_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'ink-spring-chicken': [{ at: 0, points: [[2.8, 0.15], [5.5, 0.15]] }],
  'ink-up-and-in': [{ at: 0, points: loop(6, 3, 0.5) }],
  'ink-slippery-slope': [{ at: 0, points: [[0.6, 2.2], [3.4, 1.6]] }],
  'ink-hay-ride': [{ at: 0, points: [[2.7, 2.1], [6.4, 0.4]] }],
  'ink-basket-lift': [{ at: 0, points: zigzag(4.6, 5.4, 0.3, 2.9, 22) }],
  'ink-hen-pong': [{ at: 0, points: [[5.4, 0.18], [9.7, 5.75], [9.7, 0.2]] }],
};
