import { INK_SOLUTIONS } from './chapters/inks';
import { PIN_SOLUTIONS } from './chapters/pins';
import { YARD_SOLUTIONS } from './chapters/yard';
import { THRIFT_SOLUTIONS } from './chapters/thrift';
import { MIX_SOLUTIONS } from './chapters/mix';
import { EGG_SOLUTIONS } from './chapters/eggs';
import { POND_SOLUTIONS } from './chapters/pond';
import { ROPE_SOLUTIONS } from './chapters/rope';
import { MAGNET_SOLUTIONS } from './chapters/magnets';
import { GATE_SOLUTIONS } from './chapters/gates';
import { CRATE_SOLUTIONS } from './chapters/crates';
import { BARNYARD_SOLUTIONS } from './chapters/barnyard';
import { loop, zigzag, type ScriptedShape } from './shapes';

const CLASSIC_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'first-drop': [{ at: 0, points: [[4.7, 5], [5.3, 5]] }],
  nudge: [{ at: 0, points: [[4.66, 8.06], [6.12, 6.14]] }],
  'off-the-shelf': [{ at: 0, points: [[1.91, 8.82], [5.72, 3.94]] }],
  timber: [{ at: 0, points: [[3.5, 0.5], [5.2, 8.19]] }],
  'hands-off': [{ at: 0, points: loop(2.0, 6.3, 0.45) }],
  'hole-in-one': [{ at: 0, points: [[2.31, 8.96], [6.49, 6.27]] }],
  reach: [{ at: 0, points: [[3.4, 0.25], [5, 7], [6.6, 0.25], [3.4, 0.25]] }],
  catch: [{ at: 0, points: [[6.5, 2.5], [6.5, 0.3], [9.7, 0.3], [9.7, 2.5]] }],
  liftoff: [{ at: 0, points: zigzag(7, 8.2, 8, 12, 14) }],
  'meet-up': [{ at: 0, points: zigzag(1.75, 2.5, 4.2, 5.2, 6) }],
  bridge: [{ at: 0, points: [[3.0, 5.2], [7.0, 4.6]] }],
  topple: [{ at: 0, points: [[8.82, 1.6], [5.5, 8.68]] }],
  outweigh: [{ at: 0, points: [[2.5, 3.0], ...zigzag(4.0, 2.5, 3.0, 4.5, 6)] }],
  spill: [{ at: 0, points: [[4.34, 8.01], [6.74, 1.24]] }],
  twins: [{ at: 0, points: [[2, 0.25], [2.5, 5.8], [7.5, 5.8], [8, 0.25], [2, 0.25]] }],
  lean: [{ at: 0, points: [[8.6, 0.3], [6.8, 6.6]] }],
  'tall-order': [{ at: 0, points: [[2, 0.25], [2.5, 3.25], [7.5, 7.25], [8, 0.25], [2, 0.25]] }],
  dominoes: [{ at: 0, points: [[1.2, 0.5], [3.2, 6]] }],
  roof: [{ at: 0, points: [[0.4, 0.3], [9.6, 0.3]] }],
  'tip-in': [{ at: 0, points: zigzag(5.5, 6.3, 4.2, 5.4, 6) }],
  guard: [{ at: 0, points: [[5.2, 6.0], ...zigzag(6.6, 5.2, 6.0, 7.2, 6)] }],
  'under-the-bar': [{ at: 0, points: [[0.3, 3.2], [3.3, 0.9]] }],
  'slide-home': [{ at: 0, points: [[4.81, 7.54], [8.18, 2.85]] }],
  'over-the-fence': [{ at: 0, points: zigzag(4.31, 5.71, 4.35, 7.95, 13) }],
  'bale-stack': [{ at: 0, points: [[8.34, 1.62], [5.05, 8.59]] }],
  'three-bales': [{ at: 0, points: [[8.34, 1.62], [5.05, 8.59]] }],
  brake: [{ at: 0, points: [[3.0, 5.25], [8.3, 4.62], [8.3, 5.6]] }],
  'nest-shot': [{ at: 0, points: zigzag(4.31, 5.71, 4.35, 7.95, 13) }],
  delivery: [{ at: 0, points: zigzag(1.22, 3.13, 9.76, 12.25, 17) }],
  rescue: [{ at: 0, points: [[2.95, 3.96], [7.81, 8.79], [2.73, 6.54]] }],
};

/** One known solution per level id. These are not the only solutions, just proof that one exists. */
export const SOLUTIONS: Record<string, ScriptedShape[]> = {
  ...CLASSIC_SOLUTIONS,
  ...INK_SOLUTIONS,
  ...YARD_SOLUTIONS,
  ...PIN_SOLUTIONS,
  ...THRIFT_SOLUTIONS,
  ...MIX_SOLUTIONS,
  ...EGG_SOLUTIONS,
  ...POND_SOLUTIONS,
  ...ROPE_SOLUTIONS,
  ...MAGNET_SOLUTIONS,
  ...GATE_SOLUTIONS,
  ...CRATE_SOLUTIONS,
  ...BARNYARD_SOLUTIONS,
};
