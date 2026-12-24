import { zigzag, type ScriptedShape } from '../shapes';

export const EGG_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'egg-touchdown': [{ at: 0, points: [[4.7, 2], [8, 0.2]] }],
  // Heavy enough that the hen can't shove it into the egg.
  'egg-bodyguard': [{ at: 0, points: zigzag(6, 7, 0.2, 1.5, 13) }],
  'egg-over-easy': [{ at: 0, points: [[2.4, 1.8], [3, 0.4], [4, 0.1], [5, 0.4], [5.6, 1.8]] }],
  // A sled: light enough to be hit, heavy enough to be a drag all the way down.
  'egg-brake-fast': [{ at: 0, points: [[3.5, 7.8], [3.5, 7.3], [4.35, 7.3], [4.35, 7.8]] }],
  'egg-going-down': [{ at: 0, points: [[4.3, 10.1], [4.3, 9.2], [5.7, 9.2], [5.7, 10.1]] }],
  'egg-sunny-side-up': [{ at: 0, points: [[2.5, 6.46], [4.38, 8]], pins: [[2.69, 6.61], [4.19, 7.85]] }],
};
