import { loop, type ScriptedShape } from './shapes';

export const MILL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'mill-run': [{ at: 0, points: loop(1.5, 10.4, 0.5) }],
  'mill-spoke': [{ at: 0, points: loop(2.4, 9.5, 0.4) }],
  'mill-winch': [{ at: 0, points: [[3, 0.95], [3, 7.15]] }],
  'mill-gap': [{ at: 0, points: loop(3.1, 12.1, 0.28) }],
  'mill-through': [
    { at: 0, points: [[3.45, 5.95], [3.5, 6.8], [6.1, 6]] },
    { at: 1, points: loop(0.45, 12, 0.28) },
  ],
  'mill-tilt': [{ at: 0, points: [[5, 3.6], [2.9, 4.2], [2.3, 0.1]] }],
};
