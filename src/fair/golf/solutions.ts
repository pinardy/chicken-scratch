import type { ScriptedShape } from '../../game/solutions/shapes';

/** One known way round for each hole, at or under par. A chunk of its own, as only a hint in practice needs it. */
export const SOLUTIONS: Record<string, ScriptedShape[]> = {
  'golf-front-1': [{ at: 0, points: [[2.36, 10.01], [1.47, 10.49]] }],
  'golf-front-2': [{ at: 0, points: [[2.8, 12.01], [1.96, 13.78], [1.59, 13.78]] }],
  'golf-front-3': [{ at: 0, points: [[6.32, 4.31], [7.17, 7.1]] }],
  'golf-front-4': [{ at: 0, points: [[2.61, 11.85], [3.29, 12.4]] }],
  'golf-front-5': [{ at: 0, points: [[1.72, 7.55], [2.29, 8.57]] }],
  'golf-front-6': [{ at: 0, points: [[7.44, 7.41], [6.99, 8.08]] }],
  'golf-front-7': [{ at: 0, points: [[1.16, 11.47], [0.69, 12.94]] }],
  'golf-front-8': [{ at: 0, points: [[3.27, 10.97], [4.12, 11.96]] }],
  'golf-front-9': [{ at: 0, points: [[1.1, 10.81], [1.93, 11.17]] }],
  'golf-back-1': [{ at: 0, points: [[1.79, 11.67], [1.33, 13.9], [0.93, 13.9]] }],
  'golf-back-2': [{ at: 0, points: [[7.66, 10.83], [7.63, 11.5]] }],
  'golf-back-3': [{ at: 0, points: [[2.38, 10.67], [3.4, 12.89]] }],
  'golf-back-4': [{ at: 0, points: [[1.66, 5.42], [1.55, 7.57]] }],
  'golf-back-5': [{ at: 0, points: [[1.71, 12.48], [1.4, 13.6]] }],
  'golf-back-6': [{ at: 0, points: [[7.89, 9.46], [6.92, 10.24]] }],
  'golf-back-7': [{ at: 0, points: [[1.99, 4.51], [0.7, 4.9]] }],
  'golf-back-8': [{ at: 0, points: [[6.48, 11.92], [5.79, 13.62], [5.2, 13.76]] }],
  'golf-back-9': [{ at: 0, points: [[3.26, 9.43], [2.16, 10.15]] }],
};
