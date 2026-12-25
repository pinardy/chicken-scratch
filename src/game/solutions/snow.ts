import type { ScriptedShape } from './shapes';

export const SNOW_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'snow-effect': [{ at: 0, points: [[1.7, 10.66], [3.6, 10.62]] }],
  'snow-mudlark': [{ at: 0, points: [[2.8, 3.2], [7.2, 3.2]] }],
  'snow-slim': [{ at: 0, points: [[1.7, 9.05], [7.7, 7.6]] }],
  'snow-mudbath': [{ at: 0, points: [[1.6, 9.55], [5.4, 8.9]] }],
  'snow-thaw': [{ at: 0, points: [[8.55, 8.95], [6.3, 8.05], [6.2, 8.5], [6.5, 8.3], [6.4, 8.8], [6, 8.7]] }],
  'snow-avalanche': [
    { at: 0, points: [[5, 11.35], [7.5, 11.35]] },
    { at: 0, points: [[5.1, 2.45], [8.3, 2.45]] },
  ],
};
