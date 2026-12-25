import type { ScriptedShape } from './shapes';

export const MIRROR_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'mirror-double': [{ at: 0, points: [[1.5, 6.5], [2, 8.5]] }],
  'mirror-far': [{ at: 0, points: [[0.4, 2.5], [1.4, 2.5]] }],
  'mirror-cards': [{ at: 0, points: [[3.2, 0.15], [4.9, 3.5]] }],
  'mirror-pin': [{ at: 0, points: [[2.25, 7.95], [4.4, 7.7]], pins: [[3.7, 7.78]] }],
  'mirror-sleep': [{ at: 0, points: [[0.4, 8.4], [2.7, 8.4]] }],
  'mirror-boss': [
    { at: 0, points: [[3.1, 7.18], [4.98, 7.18]] },
    { at: 0, ink: 'honey', points: [[4.5, 7.18], [4.5, 6.95], [4.98, 6.95]] },
    { at: 0, ink: 'normal', points: [[8.85, 9.4], [8.85, 6.2]], pins: [[8.85, 9.2]] },
  ],
};
