import { tip, type ScriptedShape } from './shapes';

export const COUNTY_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'county-power-hog': [{ at: 0, points: [[6.6, 0.15], [7, 1.3], [7.4, 0.15]] }],
  'county-bees-knees': [{ at: 0, points: [[3, 3.4], [5.1, 3.4]] }, tip(1, -14), tip(3, 14)],
  'county-blue': [{ at: 0, points: [[8.25, 7.95], [9.2, 7.95]] }],
  'county-marrow': [{ at: 0, points: [[1.85, 4.95], [4.1, 5.35]] }],
  'county-striker': [{ at: 0, points: [[3.4, 2.85], [3.75, 3.2], [4.2, 2.75]] }],
  'county-coconut': [{ at: 0, points: [[3.45, 10], [5.5, 9.9]] }, { at: 0, points: [[6.6, 3.35], [8.3, 3.3]] }],
  'county-wheel': [{ at: 0, points: [[0.25, 3.4], [2.9, 3.5]] }, tip(1, -15), tip(3.6, 15), tip(6.8, -15)],
  'county-best': [
    { at: 0, ink: 'normal', points: [[0.8, 5.5], [0.25, 11.8]] },
    { at: 0, ink: 'normal', points: [[3.7, 6.9], [5.8, 7.1]] },
    { at: 0, ink: 'copper', points: [[6.7, 9.8], [7.2, 10.5], [8.6, 10.8], [9.6, 10.1]] },
  ],
};
