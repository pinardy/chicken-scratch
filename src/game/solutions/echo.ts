import type { ScriptedShape } from './shapes';
import { zigzag } from './shapes';

export const ECHO_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'echo-come-again': [{ at: 0, points: zigzag(1.9, 2.9, 5, 5.5, 3) }],
  'echo-one-each': [{ at: 0, points: [[4.6, 9.9], [5.4, 9.9]] }],
  'echo-spare-plank': [{ at: 0, points: [[3.3, 7.15], [6.8, 6.75]] }],
  'echo-repeat': [{ at: 0, points: [[2.2, 5.4], [3.4, 5.4]] }],
  'echo-crow': [{ at: 0, points: [[3.43, 9.17], [4.57, 9.01]] }],
  'echo-round': [
    { at: 0, points: [[7.7, 10.9], [8.6, 10.9]] },
    { at: 1.3, points: [[1.4, 10.9], [2.3, 10.9]] },
  ],
};
