import type { ScriptedShape } from '../shapes';

export const PIN_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'pin-hang': [{ at: 0, points: [[3.6, 8.2], [6.4, 8.8]], pins: [[5, 8.5]] }],
  'pin-swing': [{ at: 0, points: [[4.7, 11], [1.2, 9.6]], pins: [[4.7, 11]] }],
  'pin-chute': [{ at: 0, points: [[2.2, 7.6], [6.2, 6]], pins: [[2.8, 7.4], [5.4, 6.3]] }],
  'pin-seesaw': [{ at: 0, points: [[1.5, 2], [8.4, 2]], pins: [[4.9, 2]] }],
  'pin-drawbridge': [{ at: 0, points: [[3.7, 4.9], [4.75, 9.3]], pins: [[3.7, 4.9]] }],
  'pin-crowbar': [{ at: 0, points: [[5.7, 3.3], [9.6, 3.3]], pins: [[6.7, 3.3]] }],
};
