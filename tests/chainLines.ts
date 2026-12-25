import type { Vec } from '../src/game/types';

/** A line for each board of the chain reaction booth that is worth a gold. */
export const GOLD_LINES: Record<string, Vec[]> = {
  knock: [[1.03, 11.56], [1.12, 12.91]],
  breakfast: [[4.85, 13.41], [5.62, 13.82]],
  bounce: [[0.77, 13.32], [0.94, 9.45]],
  balloons: [[4.02, 2.37], [4.69, 2.37], [4.02, 2.67], [4.69, 2.37], [4.02, 2.97], [4.69, 2.37], [4.02, 3.27]],
  burrows: [[2.18, 13.7], [0.12, 12.37]],
  'button-up': [[9.3, 13.8], [8.9, 13.5], [9.3, 13.5]],
  'hay-fever': [[2.4, 13.21], [0.1, 12.15]],
  scrap: [[1.08, 12.57], [0.1, 13.63]],
  mills: [[9.8, 11.8], [9.55, 13.6]],
  farm: [[9.75, 12.2], [9.4, 13.8]],
};
