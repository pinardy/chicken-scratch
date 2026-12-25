import type { Vec } from '../types';
import { zigzag, type ScriptedShape } from './shapes';

/** A ball of scribble: `turns` rings, each inside the last. */
function wheel(cx: number, cy: number, r: number, turns: number): Vec[] {
  return Array.from({ length: turns * 14 + 1 }, (_, i): Vec => {
    const a = (i / 14) * Math.PI * 2;
    const q = r * (1 - (0.85 * i) / (turns * 14));
    return [cx + q * Math.cos(a), cy + q * Math.sin(a)];
  });
}

export const BOSS_A_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'ink-circus': [
    { at: 0, ink: 'bouncy', points: [[3.6, 0.15], [6.1, 0.15]] },
    { at: 0, ink: 'ice', points: [[2.95, 8.8], [9.7, 7.45]] },
    { at: 0, ink: 'balloon', points: zigzag(7.5, 8.5, 8.4, 9.6, 6) },
  ],
  'yard-foxtrot': [
    // One for every time he comes by, always when he is out in the open.
    { at: 0, points: zigzag(3.75, 4.85, 8.5, 9.4, 11) },
    { at: 4, points: zigzag(4.85, 5.95, 8.5, 9.4, 11) },
    { at: 10.2, points: zigzag(4.65, 5.75, 8.5, 9.4, 11) },
  ],
  'pin-barnstorming': [
    // A wrecking ball, one line: the chain first, then round and round.
    { at: 0, points: [[4.8, 7.25], ...wheel(2.1, 9.7, 0.8, 5)], pins: [[4.8, 7.25]] },
  ],
  'thrift-robber': [
    { at: 0, points: [[0.18, 8.5], [0.68, 8]] },
    { at: 4, points: [[9.82, 7.8], [9.32, 7.3]] },
    { at: 10.5, points: [[4.2, 9.2], [4.5, 9.2]] },
  ],
  'mix-obstacle-course': [
    { at: 0, ink: 'normal', points: [[3.17, 10.43], [5.5, 9.85]] },
    { at: 0, ink: 'balloon', points: zigzag(6.05, 6.95, 9.65, 9.97, 5) },
    { at: 0, ink: 'bouncy', points: [[7.6, 0.28], [9.7, 1.48], [9.7, 0.28]] },
  ],
  'egg-humpty': [
    { at: 0, points: [[2.8, 6.8], [7.6, 6.1]] },
    { at: 0, points: [[9.8, 6.4], [9.55, 5.2], [8.9, 4.5], [3.7, 3.2]] },
  ],
  'pond-ark': [{ at: 0, points: [[1.3, 6], [1.3, 3.4], [8.7, 3.4], [8.7, 6]] }],
  'rope-swing': [
    { at: 0, points: [[0.95, 4.1], [3.95, 4.5]] },
    { at: 0, points: [[9.05, 4.1], [6.05, 4.5]] },
  ],
  'magnet-heavy-metal': [
    { at: 0, points: [[1.6, 0.18], [4.9, 1.55]] },
    { at: 0, points: [[1.74, 5.2], [4.8, 5.8]] },
  ],
  'gates-castle': [
    { at: 0, points: zigzag(0.5, 1.3, 1, 1.9, 6) },
    // Round, so that it rolls in under the roof.
    { at: 1, points: wheel(2.6, 2.6, 0.6, 3) },
    // Something hung over the sides of the tower, so that it stays put.
    { at: 3, points: [[7.4, 1.2], [7.4, 3.2], [9, 3.2], [9, 1.2]] },
  ],
};
