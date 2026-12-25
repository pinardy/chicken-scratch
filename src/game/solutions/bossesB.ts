import { loop, zigzag, type ScriptedShape } from './shapes';

export const BOSS_B_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'mill-big-wheel': [
    { at: 0, ink: 'rope', points: [[0.7, 2.9], [0.85, 4.4]] },
    { at: 2.4, ink: 'normal', points: [[9.8, 5.25], [7.3, 5.25]] },
  ],
  'fire-round-the-houses': [
    { at: 0, ink: 'ice', points: [[2, 3.6], [5, 5.4], [8, 3.6]] },
    { at: 0.5, ink: 'normal', points: [[1.35, 4.1], [2, 4.1], [5, 5.8], [8.65, 3.9]] },
  ],
  'honey-train': [
    { at: 0, points: [[0.95, 11.6], [4, 10.5]] },
    { at: 1.5, points: [[9.45, 7.6], [9.3, 8.4]] },
    { at: 3, points: [[0.5, 5], [1.5, 5]] },
  ],
  'eraser-avalanche': [
    { at: 0, points: [[4.1, 10.9], [7.5, 10.9]], rub: 6.8 },
    { at: 0.2, points: [[8.3, 7.85], [4.2, 6.9]], rub: 5.6 },
  ],
  'belt-factory': [
    { at: 0, points: zigzag(4.8, 6, 6, 6.8, 5) },
    { at: 1.5, points: [[4.1, 8.05], [3.7, 8.05], [2, 7.3]] },
  ],
  'burrow-warren': [
    { at: 0, points: [[2.2, 10.35], [4.6, 10.35]] },
    { at: 0.5, points: [[2.1, 6.85], [5, 6.4]] },
  ],
  'crate-fort': [
    { at: 0, points: zigzag(1.9, 3.1, 11, 12, 4) },
    { at: 2, points: zigzag(2.7, 3.6, 8.2, 8.9, 3) },
    { at: 5.5, points: zigzag(4.5, 5.5, 11, 11.6, 3) },
  ],
  'chick-brood': [
    { at: 0, points: [[2.6, 0.95], [4.2, 0.95]] },
    { at: 0.8, points: zigzag(8.2, 9.2, 8, 8.4, 2) },
    { at: 3.4, points: zigzag(8.2, 9.2, 8, 8.4, 2) },
  ],
  'barnyard-nine-yards': [
    { at: 0, points: [[6.6, 10.85], [6.1, 10.55], [3.35, 10.55]] },
    { at: 0.6, points: zigzag(2.6, 3.8, 6.4, 7.2, 3) },
    { at: 3.2, points: zigzag(5, 6.2, 6.4, 7.2, 3) },
  ],
};
