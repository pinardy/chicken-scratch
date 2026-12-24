import { loop, zigzag, type ScriptedShape } from '../shapes';

export const POND_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'pond-boat': [{ at: 0, points: [[3.5, 6.5], [3.5, 5.5], [6.5, 5.5], [6.5, 6.5]] }],
  'pond-soggy-bale': [{ at: 0, points: loop(5, 1.2, 1) }],
  'pond-ballast': [{ at: 0, points: zigzag(4.4, 5.6, 5.1, 6.4, 14) }],
  'pond-sail': [{ at: 0, points: [[1.1, 4.5], [1.1, 3.8], [4.4, 3.8], [4.4, 6.9]] }],
  // A pontoon: thick enough to ride up under her weight, thin enough for her to get on.
  'pond-pontoon': [{ at: 0, points: [[2.8, 3.4], [7.2, 3.4], [7.2, 4.6], [2.8, 4.6], [2.8, 3.4]] }],
  // The mast between the birds is the wall that keeps them apart.
  'pond-pecking-order': [{ at: 0, points: [[1, 4.5], [1, 3.8], [2.9, 3.8], [2.9, 6.6], [2.95, 3.8], [4.8, 3.8], [4.8, 4.5]] }],
};
