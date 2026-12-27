import { zigzag, type ScriptedShape } from './shapes';
import { wheel } from './tractor';

export const HARVEST_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'harvest-night-flight': [{ at: 0, points: [[3.6, 0.8], [4.9, 2.6], [6.9, 2.6], [5.2, 2.8]] }],
  'harvest-first-class': [{ at: 0, points: [[0.7, 11.5], [4.4, 11.5]] }],
  'harvest-bath-day': [
    { at: 0, points: zigzag(5.9, 6.9, 0.2, 1.4, 7) },
    { at: 13.8, points: [[8.4, 10], [9.4, 10]] },
  ],
  'harvest-pudding': [{ at: 0, points: [[8.5, 11.2], [3.7, 8.6]] }],
  'harvest-lullaby': [
    { at: 0, points: [[0.3, 2.8], [0.8, 5]] },
    { at: 3, points: [[9.6, 4.6], [9, 6.6]] },
  ],
  'harvest-world-post': [{ at: 0, points: zigzag(2.55, 3.35, 2.8, 3.7, 7) }],
  'harvest-first-row': [
    { at: 0, points: [[0.35, 1.97], [1.1, 1.22]] },
    { at: 1, points: wheel(2.26, 0.5) },
    { at: 1.8, points: wheel(3.94, 0.5) },
  ],
  'harvest-boss': [
    { at: 0, points: [[9, 10.8], [8.75, 12.6]] },
    { at: 8, points: [[5.1, 2.5], [8.5, 2.7]] },
  ],
};
