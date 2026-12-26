import type { ScriptedShape } from './shapes';

export const BUBBLE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'bubble-soap': [{ at: 0, points: [[5.6, 5.4], [6.25, 7.3]] }],
  'bubble-bath': [{ at: 0, points: [[4.2, 7], [4.4, 7.4], [4.6, 7]] }],
  'bubble-soft': [{ at: 0, points: [[4.2, 4.4], [4.85, 5.6]] }],
  'bubble-draught': [{ at: 0, points: [[2.45, 4.35], [2.5, 8.1]] }],
  'bubble-slide': [{ at: 0, ink: 'bouncy', points: [[0.2, 5.3], [9.7, 9.6]] }],
  'bubble-boss': [
    { at: 0, points: [[6.45, 2.6], [6.45, 5.9]] },
    { at: 0, points: [[5.65, 7.55], [5.25, 10]] },
  ],
};
