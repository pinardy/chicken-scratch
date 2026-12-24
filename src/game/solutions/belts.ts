import { zigzag, type ScriptedShape } from './shapes';

export const BELT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'belt-gap': [{ at: 0, points: [[4.65, 6], [7.6, 5.5]] }],
  'belt-treadmill': [{ at: 0, points: [[5.2, 5], [9.7, 5]] }],
  'belt-parcel': [{ at: 0, points: [[4.2, 5.45], [7.2, 5.45]] }],
  'belt-change': [{ at: 0, points: [[9.7, 2.6], [8, 0.15]] }],
  'belt-bus': [{ at: 0, points: [[4.55, 0.2], [4.55, 4.6]] }],
  'belt-tow': [
    { at: 0, ink: 'rope', points: [[2.7, 5.8], [2.9, 8.2], [3.4, 8.7], [4.25, 8.6]] },
    { at: 1, ink: 'normal', points: zigzag(4.5, 5.5, 9.3, 10.4, 6) },
  ],
};
