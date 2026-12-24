import { zigzag, type ScriptedShape } from './shapes';

export const BURROW_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'burrow-hatch': [{ at: 0, points: [[4.9, 5], [7.5, 2.3]] }],
  'burrow-eeny': [{ at: 0, points: [[3.5, 1], [4.65, 5]] }],
  'burrow-cannon': [{ at: 0, points: zigzag(1.6, 2.4, 12, 12.8, 6) }],
  'burrow-vacancy': [{ at: 0, points: [[8.4, 0.3], [9.15, 2.4]] }],
  'burrow-egg': [{ at: 0, points: [[3.95, 0.85], [4.2, 8.2]] }],
  'burrow-drop': [{ at: 0, points: [[2.1, 3.3], [4.1, 4.6]] }],
};
