import { zigzag, type ScriptedShape } from '../shapes';

export const CRATE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'crate-expectations': [{ at: 0, points: [[5.6, 10], [6.8, 10.35], [5.6, 10.7], [6.8, 11.05]] }],
  'crate-cellar': [{ at: 0, points: [[4.3, 13], [5.7, 13]] }],
  'crate-knees': [{ at: 0, points: zigzag(6.2, 7, 10, 11, 6) }],
  'crate-easy-does-it': [{ at: 0, points: [[4.5, 12.5], [5.5, 12.5]] }],
  'crate-knock-knock': [{ at: 0, points: zigzag(1.1, 2.3, 3.4, 4.8, 9) }],
  'crate-wrecking-bawk': [{ at: 0, points: [[4.7, 6.6], ...zigzag(1.3, 2.5, 6.4, 8, 9)], pins: [[4.7, 6.6]] }],
};
