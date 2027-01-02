import { frost, type ScriptedShape } from './shapes';

export const FROST_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'frost-cross': [frost(0, 4.6, 3.5)],
  'frost-step': [{ at: 0, points: [[0.8, 5], [1.8, 5]] }, frost(2.5, 4.05, 3.1)],
  'frost-plunge': [{ at: 0, points: [[1.6, 4.8], [2.9, 4.8]] }, frost(2.1, 5.2, 3.5)],
  'frost-two': [{ at: 0, points: [[9.7, 4.9], [7.8, 3.7]] }, frost(1.2, 3.8, 7.8), frost(4.4, 5.3, 3.1)],
  'frost-thaw': [frost(0, 4.6, 3.6), frost(2.9, 4.6, 3.6)],
  'frost-boss': [{ at: 0, points: [[9.7, 4.9], [7.8, 3.7]] }, frost(2.1, 5.1, 7.8), frost(4.3, 5.1, 7.8), frost(5.6, 5.4, 3.1)],
};
