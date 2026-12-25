import { zigzag, type ScriptedShape } from './shapes';

export const BOSS_B_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'mill-big-wheel': [
    { at: 0, ink: 'rope', points: [[0.45, 5.5], [0.7, 6.9]] },
    { at: 1.5, ink: 'normal', points: [[9.8, 5.4], [7.8, 5.4]] },
  ],
  'fire-round-the-houses': [
    { at: 0, ink: 'ice', points: [[2, 5.6], [5, 7.4], [8, 5.6]] },
    { at: 0.5, ink: 'normal', points: [[1.1, 6.35], [1.5, 6.3], [2, 6.1], [5, 7.8], [8.52, 5.97]] },
  ],
  'honey-train': [
    { at: 0, points: [[0.95, 11.6], [4, 10.5]] },
    { at: 3, points: [[0.5, 5], [1.5, 5]] },
  ],
  'eraser-avalanche': [
    { at: 0, points: [[4.1, 10.9], [7.5, 10.9]], rub: 6.8 },
    { at: 0.2, points: [[7.75, 7.65], [4.2, 6.9]], rub: 5.6 },
  ],
  'belt-factory': [
    { at: 0, points: zigzag(4.8, 6, 6, 6.8, 5) },
    { at: 1.5, points: [[4.15, 8.1], [3.7, 8.1], [2.05, 7.35]] },
  ],
  'burrow-warren': [
    { at: 0, points: [[2.55, 10.5], [4.6, 10.4]] },
    { at: 0.5, points: [[2.05, 6.9], [5.6, 6.45]] },
  ],
  'crate-fort': [
    { at: 0, points: zigzag(4.3, 5.7, 11, 12.5, 3) },
    { at: 3, points: zigzag(7, 8.1, 11, 11.6, 3) },
  ],
  'chick-brood': [
    { at: 0, points: [[2.65, 1], [4.3, 1]] },
    { at: 1.5, points: zigzag(8.5, 9.5, 8, 8.6, 3) },
  ],
  'barnyard-nine-yards': [
    { at: 0, points: zigzag(2.7, 4, 6.4, 7.4, 3) },
    { at: 0.4, points: [[7, 11.05], [6.45, 10.95], [6.1, 10.6], [3.4, 10.6]] },
  ],
};
