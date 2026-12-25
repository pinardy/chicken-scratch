import { pull, zigzag, type ScriptedShape } from './shapes';

export const MOON_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'moon-featherlight': [{ at: 0, points: [[3.2, 3.3], [6.5, 2.65]] }],
  'moon-egg': [{ at: 0, points: [[2.2, 4.4], [7, 4.05]] }],
  'moon-cheep': [{ at: 0, points: [[1.7, 7.55], [4.28, 8.19]] }],
  'moon-curling': [{ at: 0, points: [[4, 4.3], [5.6, 4.3]] }],
  'moon-hangtime': [{ at: 0, points: [[4.3, 0.6], [4.9, 2.8], [5.6, 2.8], [6.5, 1.95]] }],
  'moon-landing': [
    pull(0.29, -0.2),
    { at: 0.38, points: zigzag(7.25, 7.95, 12.4, 13.3, 7) },
    { ...pull(1.94, -0.32, 1), at: 5.36 },
  ],
};
