import { swap, type ScriptedShape } from './shapes';

export const SWAP_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'swap-first': [swap(0, [2, 8.66], [4.3, 0.56])],
  // A dot in the corner sets the ball rolling. She takes its place while it is over the basket.
  'swap-drop': [{ at: 0, points: [[0.6, 0.6]] }, swap(2.4, [8.6, 0.76], [4.23, 10.19])],
  // The key onto the cage, which sends the bale into the basket. Then the hen, who has fallen out, for the bale.
  'swap-key': [swap(0, [7.6, 4.62], [2.1, 9.15]), swap(2, [2.1, 0.45], [7.6, 4.56])],
  // The ball onto the slope, and in full fall onto the boards next to the hen.
  'swap-chain': [swap(0, [1.3, 0.71], [2, 12.06]), swap(2.45, [5.58, 8.5], [8.35, 4.96])],
  // A bridge over the gap, and well before the fox she changes with the bale in the dip.
  'swap-fox': [{ at: 0, points: [[2.2, 11.4], [4.7, 10.95]] }, swap(3.7, [5.35, 11.02], [5.3, 5.36])],
  // A tray for her to fall into. Key onto the cage, ball onto the slope, ball onto the lid as it falls, and the hen for the ball.
  'swap-boss': [
    { at: 0, points: [[0.25, 8.3], [0.35, 7.95], [3.8, 7.95], [3.9, 8.3]] },
    swap(0.5, [8.5, 7.52], [1.9, 11.16]),
    swap(2, [8.5, 5.71], [8.7, 12.61]),
    swap(4.65, [4.82, 5.9], [7.6, 2.36]),
    swap(7, [1.9, 8.33], [7.07, 0.6]),
  ],
};
