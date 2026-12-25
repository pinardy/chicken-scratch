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
    { at: 0, points: [[9.2, 7.7], [9.0, 8.3]] },
    { at: 0.05, points: [[0.4, 11.85], [3.7, 10.65]] },
  ],
  'eraser-avalanche': [
    { at: 0, points: [[4.6, 10.75], [8, 10.75]], rub: 7 },
    { at: 0.2, points: [[8, 7.72], [4.2, 6.9]], rub: 5.5 },
  ],
};
