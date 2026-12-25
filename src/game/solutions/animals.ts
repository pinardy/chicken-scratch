import { zigzag, type ScriptedShape } from './shapes';

export const ANIMAL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'goat-butt': [{ at: 0, points: [[2.7, 3.18], [5.1, 3.51]] }],
  'crow-flies': [{ at: 0, points: [[5, 3], [5.8, 3]] }],
  'goat-gunner': [{ at: 0, points: [[2, 3], [2.4, 3.6], [2.8, 3], [2, 3]] }],
  'crow-view': [{ at: 0, points: zigzag(3.4, 4.2, 6.15, 6.8, 6) }],
  'animals-both': [
    { at: 0, points: [[4.6, 5], [5.3, 5]] },
    { at: 0, points: [[7.65, 3.9], [9.75, 4.65]] },
  ],
  'animals-goat': [
    { at: 0, points: zigzag(7.2, 7.8, 11.6, 12.5, 7) },
    { at: 0, points: [[5.72, 1.66], [7.7, 1.41]] },
  ],
};
