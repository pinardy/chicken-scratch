import { zigzag, type ScriptedShape } from '../shapes';

export const MIX_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'mix-up-and-down': [
    { at: 0, ink: 'balloon', points: [[2.6, 6], [3.4, 6]] },
    { at: 2, ink: 'normal', points: [[6.6, 6], [7.4, 6]] },
  ],
  'mix-lid': [
    { at: 0, ink: 'normal', points: [[3.4, 9.8], [6.6, 9.8]] },
    { at: 2, ink: 'balloon', points: [[5, 0.6], [5, 2.6]] },
  ],
  'mix-hop-and-stop': [
    { at: 0, ink: 'normal', points: [[6.95, 2.45], [8.7, 2.45], [8.7, 4.3]] },
    { at: 1.5, ink: 'bouncy', points: [[3.2, 0.15], [6.2, 0.15]] },
  ],
  'mix-ice-breaker': [
    { at: 0, ink: 'normal', points: [[3.45, 2], [9.4, 3.7]] },
    { at: 1.5, ink: 'ice', points: [[0.3, 9.25], [3.4, 8.3]] },
  ],
  'mix-hold-the-door': [
    { at: 0, ink: 'ice', points: [[2.9, 4.68], [9.3, 1.9]] },
    { at: 2, ink: 'balloon', points: zigzag(3.5, 4.3, 4.7, 5.2, 5) },
  ],
  'mix-top-floor': [
    { at: 0, ink: 'normal', points: [[5.6, 8.2], [7.2, 8.05], [7.2, 9.8]] },
    { at: 2, ink: 'balloon', points: zigzag(1.9, 2.7, 2.6, 5, 16) },
  ],
};
