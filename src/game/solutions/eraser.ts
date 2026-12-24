import type { ScriptedShape } from './shapes';

export const ERASER_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'eraser-halfway': [{ at: 0, points: [[3.5, 4.6], [6.5, 4.6]], rub: 1.5 }],
  'eraser-plug': [{ at: 0, points: [[5, 8.6], [7, 8.6]], rub: 3.6 }],
  'eraser-catapult': [{ at: 0, points: [[6.1, 8.8], [8.9, 8.8]], rub: 4 }],
  'eraser-balloon': [{ at: 0, points: [[1.9, 5.5], [2.05, 3.6], [2.6, 3.1], [3.15, 3.6], [3.3, 5.5]], rub: 10 }],
  'eraser-lift': [
    { at: 0, points: [[3.2, 8.3], [3.2, 9.1], [3.4, 8.3], [3.4, 9.1], [3.6, 8.3], [3.6, 9.1]], rub: 4.6 },
    { at: 0.5, points: [[1.2, 0.9], [2.8, 0.9], [1.2, 1.2], [2.8, 1.2]], rub: 7.5 },
  ],
  'eraser-swing': [{ at: 0, points: [[4.9, 12.6], [1.1, 10.3]], rub: 2.4 }],
};
