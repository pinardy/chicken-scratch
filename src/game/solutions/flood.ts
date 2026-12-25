import { zigzag, type ScriptedShape } from './shapes';

export const FLOOD_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'flood-rising-damp': [{ at: 0, points: [[3.2, 1.8], [3.2, 0.6], [6, 0.6], [6, 1.8]] }],
  'flood-cold-feet': [{ at: 0, points: [[0.4, 8]] }, { at: 4.8, points: zigzag(1, 1.8, 5.5, 6.3, 4) }],
  'flood-step-up': [{ at: 0, points: [[0.3, 0.3], [4.1, 0.3], [4.1, 1.6], [0.3, 1.6], [0.3, 0.3]] }],
  'flood-egg-timer': [{ at: 0, points: [[5.4, 1.2], [5.4, 0.3], [8.6, 0.3], [8.6, 1.2]] }],
  'flood-night-boat': [{ at: 0, ink: 'ice', points: [[3.6, 2], [3.6, 0.4], [8, 0.4], [8, 2]] }],
  'flood-high-water': [
    { at: 0, points: [[3.9, 1.6], [3.9, 0.4], [6.1, 0.4], [6.1, 1.6]] },
    { flag: 1, at: 1, points: zigzag(0.4, 1.6, 15.4, 16.8, 8) },
    { flag: 2, at: 1, points: [[8.8, 20], [4, 20]] },
  ],
};
