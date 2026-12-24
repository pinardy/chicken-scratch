import { zigzag, type ScriptedShape } from '../shapes';

export const YARD_SOLUTIONS: Record<string, ScriptedShape[]> = {
  // A heavy scribble in front of the fan: she sits in its shelter.
  'yard-windbreak': [{ at: 0, points: zigzag(2.7, 3.8, 4.4, 5.9, 8) }],
  'yard-spring-corn': [{ at: 0, points: [[5.6, 2.6], [6.4, 2.6]] }],
  'yard-good-fences': [{ at: 0, points: [[4.7, 0.3], [5.2, 1.5], [5.7, 0.3]] }],
  'yard-updraft': [{ at: 0, points: [[3.2, 7.5], [4.9, 5.3]] }],
  // A table over the fox: he paces between its legs while she comes down on top.
  'yard-fox-in-a-box': [{ at: 0, points: [[7.3, 0.2], [7.3, 1.4], [9.75, 1.4], [9.75, 0.2]] }],
  // A hook over the fan: one leg behind the housing, one in front of the blades.
  'yard-headwind': [{ at: 0, points: [[9.65, 4.8], [9.65, 6.25], [8.4, 6.25], [8.4, 3.8]] }],
};
