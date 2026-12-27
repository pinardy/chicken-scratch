import { loop, type ScriptedShape } from './shapes';

export const FOG_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'fog-gone-gap': [{ at: 0, points: [[2.7, 9], [7.8, 7]] }],
  'fog-odd-one-out': [{ at: 0, points: loop(5.8, 7.2, 0.3) }],
  'fog-join-the-corn': [{ at: 0, points: [[1.8, 5.1], [4.4, 9.2], [8.2, 3.6]] }],
  'fog-harbour-light': [{ at: 0, points: [[1.6, 8.4], [6.4, 7.1]] }],
  'fog-fox-ahead': [{ at: 0, points: [[6.3, 10.6], [6.3, 7.4]], pins: [[6.3, 10.2], [6.3, 7.8]] }],
  'fog-by-heart': [
    { at: 0, points: [[2.4, 11], [6.2, 9.8]] },
    { at: 0, points: [[7, 7.4], [3.8, 6.2]] },
    { at: 0, points: [[3.6, 2.7], [7.2, 1.9]], pins: [[4.5, 2.5], [6.3, 2.1]] },
  ],
};
