import type { ScriptedShape } from './shapes';

export const PLANET_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'planets-fall': [{ at: 0, points: [[2.65, 9.55], [5.3, 8.7]] }],
  'planets-stile': [{ at: 0, points: [[6.55, 8.25], [7.5, 7], [6.55, 5.75]] }],
  'planets-bridge': [{ at: 0, points: [[3.2, 9.3], [7.2, 8.2]] }],
  'planets-orbit': [{ at: 0, points: [[1.83, 11.32], [3.5, 11.22]] }],
  'planets-egg': [{ at: 0, points: [[7.75, 10.25], [2.95, 8.6]] }],
  'planets-boss': [
    { at: 0, points: [[8.5, 7.1], [9.5, 6.9], [8.75, 6.2]] },
    { at: 0.6, points: [[3.55, 9.25], [4.2, 9.55], [5.55, 8.9], [6.2, 8]] },
  ],
};
