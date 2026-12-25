import { loop, zigzag, type ScriptedShape } from './shapes';

export const TALL_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'tall-way-down': [
    { at: 0, points: [[2.5, 25.2], [6, 24.75]] },
    { flag: 1, at: 2, points: zigzag(2.4, 3.6, 20.2, 21.4, 6) },
    { flag: 2, at: 2, points: zigzag(1.5, 2.2, 15, 18, 10) },
  ],
  'tall-rise-and-shine': [
    { at: 0, points: loop(7.6, 5.6, 0.7) },
    { flag: 1, at: 1.5, points: [[5.8, 13.3], [2, 13]] },
    { flag: 2, at: 3, points: [[9.7, 20.1], [5, 19.2]] },
  ],
  'tall-here-we-go-again': [
    { at: 0, points: [[3.4, 27.6], [6.5, 27.15]] },
    { flag: 1, at: 2, points: loop(7.6, 17.9, 0.8) },
    { flag: 2, at: 2, points: [[7.4, 7.8], [6.6, 11.2]] },
  ],
  'tall-rube-goldbird': [
    { at: 0, points: [[2.3, 35.75], [5.7, 34.8]] },
    { flag: 1, at: 1.5, points: [[3.5, 23.35], [6.9, 22.35]] },
    { flag: 1, at: 3, points: zigzag(8.5, 9.5, 25.6, 26.8, 6) },
    { flag: 2, at: 2, points: zigzag(2.8, 4.2, 16.6, 18.4, 9) },
    { flag: 3, at: 2, points: [[0.3, 6.4], [0.4, 4.9], [3, 4.9], [3.1, 6.4]] },
    { flag: 3, at: 4, points: [[6.8, 5.6], [9.2, 5.6]] },
  ],
  'tall-high-places': [
    { at: 0, ink: 'balloon', points: zigzag(0.65, 1.85, 0.4, 2, 7) },
    { flag: 1, at: 2, ink: 'ice', points: [[4.75, 5.75], [7.8, 5.5]] },
    { flag: 1, at: 3, ink: 'normal', points: zigzag(3, 4, 12.1, 13, 5) },
    { flag: 2, at: 2, ink: 'rope', points: [[9.1, 8.6], [9.1, 4.38]] },
    { flag: 2, at: 3, ink: 'normal', points: zigzag(4.9, 6.3, 0.8, 1.8, 5) },
  ],
  'tall-clucktower': [
    { at: 0, points: [[2.4, 5.12], [6.6, 4.4]] },
    { flag: 1, at: 1, points: loop(6, 18, 0.5) },
    { flag: 2, at: 1, points: [[3.2, 25.7], [6.6, 24.5]] },
    { flag: 2, at: 2, points: zigzag(7.4, 8.6, 20.6, 21.8, 6) },
    { flag: 3, at: 2, points: [[3.75, 30.3], [1.2, 29.75]] },
    { flag: 3, at: 3, points: zigzag(5.3, 6.5, 27.5, 28.2, 6) },
  ],
};
