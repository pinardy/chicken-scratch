import type { ScriptedShape } from './shapes';

export const GLIDE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'glide-paper-round': [{ at: 0, points: [[1, 8], [3, 8]] }],
  'glide-air-mail': [{ at: 0, points: [[1, 8.8], [3, 8.8]] }],
  'glide-carry-on': [{ at: 0, points: [[0.3, 10.8], [4.8, 10.8]] }],
  'glide-about-turn': [{ at: 0, points: [[3.6, 9.4], [5.8, 9.4]] }],
  'glide-in-tow': [{ at: 0, ink: 'glider', points: [[0.3, 9.4], [4.7, 9.4]] }, { at: 0, ink: 'rope', points: [[2.1, 7.45], [2.6, 9.15]] }],
  'glide-wright-bird': [
    { at: 0, points: [[0.3, 9.1], [1.3, 8.4], [3.6, 8.4], [4.7, 9.1]] },
    { at: 1.5, points: [[3.3, 11.5], [4.9, 11.5]] },
    { at: 8, points: [[3.3, 12.5], [4.9, 12.5]] },
  ],
};
