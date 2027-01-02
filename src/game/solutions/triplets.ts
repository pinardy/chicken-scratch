import type { ScriptedShape } from './shapes';

export const TRIPLETS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'triplets-first': [{ at: 0, points: [[3.2, 4.35], [6.4, 3.65]] }],
  'triplets-hill': [{ at: 0, points: [[3, 4.7], [5.9, 4.3]] }],
  'triplets-crowd': [{ at: 0, points: [[3.5, 3.25], [6.8, 2.5]] }],
  'triplets-turvy': [{ at: 0, points: [[1.3, 9.3], [3.6, 8.1]], pins: [[1.8, 9.04], [3.1, 8.36]] }],
  'triplets-turns': [
    { at: 0, points: [[3, 4.65], [4.8, 4.25]] },
    { at: 2.3, points: [[6.4, 3.9], [8.3, 3.5]] },
  ],
  'triplets-circus': [
    { at: 0, points: [[2.8, 3.35], [5.8, 2.75]] },
    { at: 2.4, points: [[6.2, 2.65], [8.2, 2.25]] },
  ],
};
