import { stamp, type ScriptedShape } from './shapes';

export const STAMP_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'stamp-pole-position': [stamp('pole', 4.7, 8.35, -15)],
  'stamp-hard-hat': [stamp('bowl', 6, 0.7, 180)],
  'stamp-long-short': [stamp('stick', 4.2, 11.05, -12), stamp('pole', 5.3, 6.4, 9, { at: 1.5 })],
  'stamp-only-way-up': [stamp('pole', 4.57, 5.6, 24), stamp('ring', 0.8, 2.6, 0, { at: 1.5 })],
  'stamp-weight-and-see': [stamp('zigzag', 2, 1.2, 0, { ink: 'normal' }), stamp('ring', 6.55, 2.8, 0, { at: 2, ink: 'balloon' })],
  'stamp-collection': [stamp('pole', 5.2, 10.84, -12), stamp('stick', 6.3, 6.8, 9), stamp('bowl', 2.25, 3.6), stamp('ring', 6.2, 4.6, 0, { at: 4 })],
};
