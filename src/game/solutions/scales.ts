import { zigzag, type ScriptedShape } from './shapes';

export const SCALE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'scales-fair': [{ at: 0, points: zigzag(6.71, 7.69, 4.15, 4.9, 4) }],
  'scales-makeweight': [{ at: 0, points: [[6.85, 5.4], [7.25, 5.1], [7.65, 5.4], [7.8, 5.15]] }],
  'scales-relief': [{ at: 0, ink: 'balloon', points: [[2.2, 3.6], [3.2, 3.6]] }],
  'scales-tipping': [{ at: 0, ink: 'vanish', points: zigzag(6.5, 7.3, 6.9, 7.35, 3) }],
  'scales-floor': [{ at: 0, points: zigzag(8.51, 9.49, 7.3, 8.3, 5) }],
  'scales-weigh-in': [
    { at: 0, points: zigzag(3.7, 4.7, 10.1, 10.6, 2) },
    { at: 3, points: zigzag(0.7, 1.7, 10.6, 11.1, 2) },
    { at: 6, points: zigzag(3.51, 4.49, 5.7, 6.45, 4) },
  ],
};
