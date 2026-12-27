import { loop, zigzag, type ScriptedShape } from './shapes';

export const JELLY_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'jelly-landing': [{ at: 0, points: [[0.4, 10.6], [1.3, 10.9]] }],
  'jelly-breathe-in': [{ at: 0, points: zigzag(4.3, 5.7, 9.4, 12, 8) }],
  'jelly-fill-the-gap': [
    { at: 0, points: [...loop(9.3, 8, 0.5), ...loop(9.3, 8, 0.3)] },
    { at: 5, points: [...loop(0.6, 7, 0.4), ...loop(0.6, 7, 0.2)] },
  ],
  'jelly-hop-over': [{ at: 0, points: [...loop(0.65, 13, 0.55), ...loop(0.65, 13, 0.35)] }],
  'jelly-melting-moment': [
    { at: 0, points: [[5, 9], [8.2, 9], [8.2, 9.4], [5, 9.4], [5, 9.8], [8.2, 9.8]] },
    { at: 3, points: [...loop(0.6, 12.6, 0.5), ...loop(0.6, 12.6, 0.3)] },
  ],
  'jelly-proof-of-the-pudding': [
    { at: 0, points: loop(8.9, 12.9, 0.85) },
    { at: 5, points: [[6.6, 8.4], [9.6, 8.4], [9.6, 8.1], [6.6, 8.1], [6.6, 7.8], [9.6, 7.8]] },
  ],
};
