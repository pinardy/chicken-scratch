import type { ScriptedShape } from './shapes';

export const STORM_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'storm-heads-down': [{ at: 0, points: [[2.3, 4.6], [2.3, 6.2], [4, 6.2]] }],
  'storm-fuse': [{ at: 0, points: [[5.6, 1.1], [4.1, 6.6]] }],
  'storm-pulley': [{ at: 0, points: [[7.8, 6.1], [7.8, 8.3]] }],
  'storm-umbrella': [{ at: 0, ink: 'ice', points: [[4, 6.4], [4.4, 7.7], [5.6, 7.7], [6, 6.4]] }],
  'storm-foxfire': [{ at: 0, points: [[2.1, 4.5], [1.4, 5.6], [0.3, 5.6]] }],
  'storm-thunder-cluck': [{ at: 0, points: [[7.4, 3.8], [8.3, 10.3]] }],
};
