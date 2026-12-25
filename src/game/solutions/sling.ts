import { pull, type ScriptedShape } from './shapes';

/** Something heavy to shoot: round and round, a little further in each time. */
const rock = (x: number, y: number, r: number, turns: number): ScriptedShape => ({
  at: 0,
  points: Array.from({ length: turns * 10 + 1 }, (_, i) => {
    const far = r * (1 - i / (turns * 16));
    return [+(x + Math.cos(i * 0.628) * far).toFixed(2), +(y + Math.sin(i * 0.628) * far).toFixed(2)];
  }),
});

export const SLING_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'sling-take-flight': [pull(1.2, 1.5)],
  'sling-ammo': [rock(2.4, 4, 0.4, 3), pull(1, 1.65)],
  'sling-catch': [{ at: 0, points: [[2.7, 4.1], [4.4, 3.8]] }, pull(4.25, 1.65)],
  'sling-bank': [{ at: 0, points: [[6.3, 5.4], [6.3, 9]], pins: [[6.3, 5.7], [6.3, 8.7]] }, pull(1.85, 0.75)],
  'sling-relay': [{ at: 0, points: [[8.95, 3.55], [8.95, 7]] }, pull(1.45, 1), pull(8.65, 3.1, 1)],
  'sling-castle': [
    rock(2.15, 9.5, 0.35, 4),
    pull(0.55, 9.8, 1),
    pull(1.15, 1.05),
    { at: 0, points: [[0.63, 11.6], [1.13, 11.6]] },
    pull(0.7, 9.4, 1),
  ],
};
