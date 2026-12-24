import type { ScriptedShape } from '../shapes';

export const THRIFT_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'thrift-chicken-feed': [
    { at: 0, points: [[1.7, 3.6], [2.1, 3.6]] },
    { at: 0.5, points: [[4.8, 3.6], [5.2, 3.6]] },
    { at: 1, points: [[7.9, 3.6], [8.3, 3.6]] },
  ],
  'thrift-featherweight': [{ at: 0, points: [[7.0, 4.2], [8.0, 4.4]] }],
  'thrift-doorstop': [{ at: 0, points: [[5.45, 0.15], [5.65, 1.75]] }],
  'thrift-leg-up': [{ at: 0, points: [[4.3, 5.33], [6.55, 7.1], [6.1, 5.33]] }],
  'thrift-pass-it-on': [{ at: 0, points: [[0.5, 8.9], [1.2, 8.2]] }],
  'thrift-half-bridge': [{ at: 0, points: [[3.05, 6.53], [5.48, 5.41]], pins: [[4.42, 5.9]] }],
};
