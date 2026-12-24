import { loop, zigzag, type ScriptedShape } from '../shapes';

export const GATE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'gates-open-sesame': [{ at: 0, points: [[1.7, 1.4], [3.5, 1.4]] }],
  'gates-lift': [{ at: 0, points: zigzag(2, 3, 1, 1.9, 5) }],
  'gates-dont-push': [{ at: 0, points: [[2.4, 6.3], [4.8, 6.2]] }],
  'gates-barn-door': [{ at: 0, points: [[7.8, 4.4], [7, 8.2]] }],
  'gates-warm-seat': [{ at: 0, points: zigzag(1.05, 2.3, 8.4, 9.1, 6) }],
  'gates-passing': [{ at: 0, points: loop(0.8, 2.2, 0.55, 18) }],
};
