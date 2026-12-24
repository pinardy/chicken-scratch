import { zigzag, type ScriptedShape } from '../shapes';

export const ROPE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'rope-tether': [{ at: 0, points: [[5, 11.2], [5, 7.85]] }],
  'rope-trapeze': [{ at: 0, points: [[4.7, 11.55], [1.9, 9.2]] }],
  'rope-rug': [{ at: 0, points: [[4.35, 5.75], [5.8, 6.2], [6.8, 6.2], [7.25, 6.45]] }],
  'rope-mooring': [{ at: 0, points: [[0.95, 4.1], [1.1, 6.2], [1.8, 6.2], [1.35, 4.75]] }],
  'rope-well': [
    { at: 0, ink: 'normal', points: zigzag(5.5, 6.9, 3.8, 5.4, 9) },
    { at: 0, ink: 'rope', points: [[2.7, 1.1], [2.65, 6], [3.2, 6.3], [5.1, 6.3], [5.65, 5.65]] },
  ],
  'rope-kite': [
    { at: 0, ink: 'balloon', points: zigzag(1.4, 3.8, 2.3, 3.5, 5) },
    { at: 0, ink: 'rope', points: [[2.6, 1.1], [2.6, 2.15]] },
    { at: 0, ink: 'rope', points: [[3.2, 0.45], [6.9, 0.15]] },
  ],
};
