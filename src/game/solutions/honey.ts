import { zigzag, type ScriptedShape } from './shapes';

export const HONEY_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'honey-stay': [{ at: 0, points: [[4.6, 8.9], [4.25, 7.8]] }],
  'honey-flypaper': [{ at: 0, points: [[9.8, 5.4], [4.2, 5.4]] }],
  'honey-masthead': [{ at: 0, points: [[3.28, 5.6], [6.72, 5.6]] }],
  'honey-express': [{ at: 0, points: [[0.6, 7.75], [0.95, 7.25]] }],
  'honey-shelf-life': [
    { at: 0, ink: 'honey', points: [[3.1, 8.55], [3.8, 8.6]] },
    { at: 0.1, ink: 'normal', points: [[3.6, 8.93], [7, 7.1]] },
  ],
  'honey-beeloon': [
    { at: 0, ink: 'honey', points: [[5, 1.1], [5, 2.9]] },
    { at: 0.5, ink: 'balloon', points: zigzag(4, 6, 3.1, 4.3, 5) },
  ],
};
