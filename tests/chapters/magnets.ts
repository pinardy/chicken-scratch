import type { Vec } from '../../src/game/types';
import { zigzag, type ScriptedShape } from '../shapes';

/** A ball of scribble: `turns` rings, each inside the last. Heavy, and it rolls. */
function wheel(cx: number, cy: number, r: number, turns: number): Vec[] {
  return Array.from({ length: turns * 14 + 1 }, (_, i): Vec => {
    const a = (i / 14) * Math.PI * 2;
    const q = r * (1 - (0.85 * i) / (turns * 14));
    return [cx + q * Math.cos(a), cy + q * Math.sin(a)];
  });
}

export const MAGNET_SOLUTIONS: Record<string, ScriptedShape[]> = {
  // Anything heavy on the high end of the seesaw.
  'magnet-lift': [{ at: 0, points: zigzag(5.6, 7, 3.4, 4.8, 6) }],
  'magnet-kick': [{ at: 0, points: zigzag(4.55, 5.5, 6.8, 7.9, 8) }],
  'magnet-uphill': [{ at: 0, points: [[2.4, 0.2], [6.2, 2]] }],
  // A prop from the bucket to the wall.
  'magnet-shove': [{ at: 0, points: [[5.6, 5], [9.85, 4.2]] }],
  // The right weight in ink, no more and no less.
  'magnet-hover': [{ at: 0, points: zigzag(4.6, 5.4, 7.4, 8.7, 8) }],
  'magnet-relay': [{ at: 0, points: wheel(1, 9.6, 0.82, 6) }],
};
