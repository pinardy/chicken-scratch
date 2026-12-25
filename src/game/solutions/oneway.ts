import { zigzag, type ScriptedShape } from './shapes';

export const ONEWAY_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'oneway-upstairs': [{ at: 0, points: [[6.6, 4.8], [8.4, 5.6]] }],
  'oneway-good-turn': [{ at: 0, points: zigzag(5.4, 6.8, 8, 9.4, 8) }],
  'oneway-high-spirits': [{ at: 0, points: [[3.1, 2.9], [5, 1.8], [6.9, 2.9]] }],
  'oneway-winch': [
    { at: 0, ink: 'rope', points: [[3.3, 1.1], [3.2, 5.8]] },
    { at: 0.5, ink: 'normal', points: zigzag(5.4, 7, 9.4, 11.3, 12) },
  ],
  'oneway-lift-under': [{ at: 0, points: zigzag(2.7, 3.7, 1, 3.4, 10) }],
  'oneway-ticket': [
    { at: 0, points: zigzag(8, 9, 9, 10.2, 6) },
    { at: 1, points: [[0.3, 6.4], [0.8, 7.2]] },
  ],
};
