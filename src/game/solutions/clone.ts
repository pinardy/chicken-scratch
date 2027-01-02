import { clone, type ScriptedShape } from './shapes';

export const CLONE_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'clone-first': [clone(0, 7.4, 1.05), { at: 0, points: [[4.4, 2.5], [4.7, 2.5]] }],
  // One half of the bridge, and the same again beyond the post.
  'clone-line': [{ at: 0, points: [[2.3, 6.85], [5, 6.62]] }, clone(1.5, 5, 6.6)],
  'clone-key': [clone(0, 5.05, 11.55), { at: 0, points: [[4, 2], [6, 2]] }],
  'clone-mat': [{ at: 0, points: [[3.05, 6], [6.1, 5.4]] }, clone(1.5, 2, 10.2)],
  // A dot sets the ball rolling, and the tap is ahead of it on its way down.
  'clone-pair': [{ at: 0, points: [[0.6, 0.6]] }, clone(4.6, 4.65, 10.05)],
  'clone-boss': [{ at: 0, points: [[3.9, 7.4], [5.75, 7.2]] }, clone(1.5, 5.7, 7.1), clone(3, 2.95, 4.65), clone(5, 2.95, 4.65), clone(7, 2.95, 4.65), clone(9, 1.9, 11.75)],
};
