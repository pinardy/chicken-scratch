import { zigzag, type ScriptedShape } from './shapes';

export const TALENT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'talent-heavy': [{ at: 0, points: [[0.4, 11.7], [6.6, 9.3]] }],
  'talent-feather': [{ at: 0, points: [[7.5, 8.5], [7.5, 4.2], [9.6, 3.9]] }],
  'talent-sticky': [{ at: 0, points: zigzag(0.5, 1.7, 0.55, 2.2, 6) }],
  'talent-pond': [{ at: 0, points: [[0.2, 7.9], [4.2, 5.8]] }],
  'talent-lids': [{ at: 0, points: [[0.3, 11.8], [4.8, 9.3]] }],
  'talent-show': [{ at: 0, points: [[6, 12], [2, 9.3]] }],
};
