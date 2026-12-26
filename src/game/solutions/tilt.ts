import type { Vec } from '../types';
import { loop, tip, type ScriptedShape } from './shapes';

/** An arch with straight feet, to put over somebody. */
const hood = (x: number, y: number, w: number, h: number): Vec[] => [[x - w / 2, y], [x - w / 2, y + h], [x + w / 2, y + h], [x + w / 2, y]];

export const TILT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'tilt-tip': [{ at: 0, points: [[3.2, 7.6], [6.4, 7.6]] }, tip(0.8, 20)],
  'tilt-maze': [{ at: 0, points: [[5, 12]] }, tip(0.5, 20), tip(4, -20), tip(8, 20)],
  'tilt-marble': [{ at: 0, points: loop(2.5, 10.2, 0.3) }, tip(0.8, 20), tip(4.5, -20), tip(8.5, 20)],
  'tilt-chick': [{ at: 0, points: hood(2, 7.3, 1.4, 1.1) }, tip(0.8, 20)],
  'tilt-plank': [{ at: 0, points: [[9.4, 9]] }, tip(0.3, -20), { at: 3, points: [[5.9, 5.6], [7.3, 5.6]] }, tip(4.5, 20)],
  'tilt-boss': [
    { at: 0, points: hood(1.4, 10.92, 1.4, 1.1) },
    { at: 0.5, points: [[1.7, 2.85], [4.9, 2.85]] },
    { at: 1, points: loop(5.7, 11.7, 0.25) },
    tip(2, 20),
    tip(6, -20),
    tip(10, 20),
  ],
};
