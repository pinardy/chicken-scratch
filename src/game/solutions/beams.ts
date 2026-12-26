import { zigzag, type ScriptedShape } from './shapes';

export const BEAM_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'beam-first': [{ at: 0, points: [[4.4, 4.55], [7, 4.55]] }],
  'beam-corner': [
    { at: 0, points: [[2, 2.2], [3.3, 0.9]] },
    { at: 1, points: [[6, 0.9], [7.3, 2.2]] },
  ],
  'beam-plumb': [{ at: 0, points: [[7, 8], [7, 4.2]], pins: [[7, 7.9]] }],
  'beam-belt': [{ at: 0, points: [[0.5, 3.4], [1.7, 6.6]] }],
  'beam-lift': [
    { at: 0, points: [[3.4, 3], [5.4, 3]] },
    { at: 4, points: zigzag(7.7, 9.1, 3.7, 4.7, 4) },
  ],
  'beam-boss': [
    { at: 0, points: [[4.5, 4.9], [2.02, 7.28]], ink: 'ice' },
    { at: 2.5, points: [[2, 2.3], [3.3, 1]], ink: 'normal' },
    { at: 4, points: [[6.9, 1], [8.2, 2.3]], ink: 'normal' },
  ],
};
