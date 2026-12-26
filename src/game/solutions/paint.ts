import type { ScriptedShape } from './shapes';

export const PAINT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'paint-coat': [{ at: 0, points: [[3.4, 7.95], [6.4, 7.4]] }],
  'paint-umbrella': [{ at: 0, points: [[4.1, 8.6], [7.3, 8.6]] }],
  'paint-order': [{ at: 0, points: [[4, 8.5], [6.8, 10]] }],
  'paint-sort': [{ at: 0, points: [[4.5, 3], [5, 2.2], [5.5, 3], [5, 2.4], [5, 7.6]] }],
  'paint-match': [{ at: 0, points: [[3.6, 6], [5, 3.1], [6.4, 6]] }],
  'paint-boss': [{ at: 0, points: [[2.9, 8.3], [5, 3.2], [6.8, 8.3]] }],
};
