import { loop, type ScriptedShape } from './shapes';

export const GEAR_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'gear-ride': [{ at: 0, points: loop(4, 5.2, 1.1) }],
  'gear-pair': [{ at: 0, points: loop(2.6, 4, 1.2) }, { at: 0.5, points: loop(5.2, 4, 1.1) }],
  'gear-wind': [{ at: 0, points: [[4, 8], [4, 3.6]] }],
  'gear-idler': [{ at: 0, points: loop(2, 5.2, 0.95) }, { at: 1, points: loop(4, 6.2, 0.95) }, { at: 2, points: loop(6, 5.2, 0.9) }],
  'gear-power': [{ at: 0, ink: 'copper', points: loop(3.4, 6.2, 1.55) }, { at: 1, ink: 'normal', points: loop(4.3, 3.4, 1.05) }],
  'gear-clockwork': [
    { at: 0, points: loop(8.4, 2.1, 0.8) },
    { at: 0.5, points: loop(6.2, 1.9, 1) },
    { at: 1, points: loop(5.4, 4.05, 0.85) },
    { at: 1.5, points: loop(3.6, 5.2, 1) },
    { at: 2, points: loop(3.6, 7.7, 1.15) },
  ],
};
