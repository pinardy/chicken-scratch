import type { LevelDef, PieceDef } from '../types';

/**
 * Three kinds of crate, all through the chapter, so that what a player learns about one of them on one level
 * holds on the next. Weight (in metres of line) times drop (in metres) has to reach 5, 13 and 29.
 */
const FLIMSY = 5;
const STOUT = 8;
const TOUGH = 12;

const crate = (id: string, x: number, y: number, w: number, h: number, breaks: number): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, fixed: true, breaks,
});

/** Chapter: crates to smash. Gentlest first. Solutions live in tests/chapters/crates.ts. */
export const CRATE_LEVELS: LevelDef[] = [
  {
    id: 'crate-expectations',
    title: 'Crate expectations',
    chapter: 'crates',
    difficulty: 'easy',
    goal: 'Put the hen in the basket.',
    hint: 'A crate smashes if something heavy enough lands on it from high enough. A dot is no use. Scribble something high above it.',
    intro: 'Crates can be smashed. Drop something heavy on it, from high up.',
    guide: [[5.6, 10], [6.8, 10.35], [5.6, 10.7], [6.8, 11.05]],
    pieces: [
      { id: 'ramp', shape: { kind: 'box', w: 5.4, h: 0.3 }, x: 2.9, y: 5.3, angle: -22, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 4.95, y: 5.13, skin: 'hen' },
      crate('crate', 6.2, 4.6, 1.4, 1.4, FLIMSY),
      { id: 'cup', shape: { kind: 'cup', w: 2.6, h: 1.7, t: 0.2 }, x: 8.1, y: 0.85, skin: 'basket', fixed: true },
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'crate-knees',
    title: 'Weak at the knees',
    chapter: 'crates',
    difficulty: 'easy',
    goal: 'Get the hen into the marked zone. No drawing behind the chicken wire.',
    hint: 'The plank only stays up because of the crate under its far end. A blow goes right through a plank.',
    pieces: [
      { id: 'post', shape: { kind: 'box', w: 0.8, h: 3.6 }, x: 1.2, y: 1.8, fixed: true },
      crate('crate', 6.6, 2.9, 1.4, 1.4, STOUT),
      { id: 'beam', shape: { kind: 'plank', w: 7, h: 0.24 }, x: 4.1, y: 3.72, density: 0.8 },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 2.4, y: 4.29, skin: 'hen' },
    ],
    noDraw: [{ x: 0, y: 3.84, w: 5, h: 10.16 }],
    zones: [{ id: 'zone', x: 8.4, y: 1.1, w: 3.2, h: 2.2 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'zone' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'crate-cellar',
    title: 'Corn in the cellar',
    chapter: 'crates',
    difficulty: 'medium',
    goal: 'Touch the corn with a shape. No drawing behind the chicken wire.',
    hint: 'There is not much ink, so make up for it with height. Every lid takes some of the speed away, so start as high as you can.',
    pieces: [
      { id: 'left', shape: { kind: 'box', w: 0.4, h: 6.6 }, x: 3.2, y: 3.3, fixed: true },
      { id: 'right', shape: { kind: 'box', w: 0.4, h: 6.6 }, x: 6.8, y: 3.3, fixed: true },
      crate('top', 5, 6.1, 3.2, 0.8, FLIMSY),
      crate('middle', 5, 4.2, 3.2, 0.8, FLIMSY),
      crate('bottom', 5, 2.3, 3.2, 0.8, FLIMSY),
      { id: 'corn', shape: { kind: 'star', r: 0.45 }, x: 5, y: 0.55 },
    ],
    noDraw: [{ x: 3, y: 0, w: 4, h: 6.5 }],
    inkLimit: 2.4,
    win: [{ type: 'touch', a: 'drawn', b: 'corn' }],
    hold: 1,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'crate-easy-does-it',
    title: 'Easy does it',
    chapter: 'crates',
    difficulty: 'medium',
    goal: 'Smash the top crate, but not the one the chick is standing on.',
    hint: 'What breaks the first crate falls on to the second. Something light from high up has less left over than something heavy.',
    pieces: [
      { id: 'left', shape: { kind: 'box', w: 0.4, h: 4.6 }, x: 3.7, y: 4.4, fixed: true },
      { id: 'right', shape: { kind: 'box', w: 0.4, h: 4.6 }, x: 6.3, y: 4.4, fixed: true },
      crate('top', 5, 6.1, 2.2, 1, FLIMSY),
      crate('bottom', 5, 2.7, 2.2, 1, STOUT),
      { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 3.55, skin: 'chick', density: 0.6 },
    ],
    win: [{ type: 'broken', a: 'top' }, { type: 'not', cond: { type: 'broken', a: 'bottom' } }],
    lose: [{ type: 'broken', a: 'bottom' }],
    lost: 'That was one crate too many.',
    hold: 2,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'crate-knock-knock',
    title: 'Knock, knock',
    chapter: 'crates',
    difficulty: 'hard',
    goal: 'Get the hen down to the floor. No drawing behind the chicken wire.',
    hint: 'A crate can be smashed from underneath just as well. The trampoline throws everything equally high, so what counts is weight.',
    pieces: [
      { id: 'tramp', shape: { kind: 'box', w: 2.2, h: 0.5 }, x: 1.7, y: 0.8, angle: -14, fixed: true, spring: 11 },
      crate('crate', 4.6, 7.4, 1.6, 0.8, TOUGH),
      { id: 'left', shape: { kind: 'box', w: 0.3, h: 1.8 }, x: 3.65, y: 7.9, fixed: true },
      { id: 'right', shape: { kind: 'box', w: 0.3, h: 1.8 }, x: 5.55, y: 7.9, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 4.6, y: 8.25, skin: 'hen' },
    ],
    noDraw: [{ x: 0, y: 6, w: 10, h: 8 }],
    win: [{ type: 'touch', a: 'hen', b: 'floor' }],
    hold: 0,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'crate-wrecking-bawk',
    title: 'Wrecking bawk',
    chapter: 'crates',
    difficulty: 'expert',
    goal: 'Get the hen into the marked zone.',
    hint: 'Nothing can be dropped on a crate with a roof over it. Pin one end of something long and heavy, and swing it.',
    pieces: [
      { id: 'roof', shape: { kind: 'box', w: 3.9, h: 0.3 }, x: 8.2, y: 5.6, angle: 8, fixed: true },
      { id: 'floor2', shape: { kind: 'box', w: 4, h: 0.3 }, x: 8.4, y: 2.3, angle: 9, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 7.9, y: 2.85, skin: 'hen' },
      crate('crate', 6.8, 3.2, 0.9, 2.2, STOUT),
    ],
    zones: [{ id: 'zone', x: 2.5, y: 1.1, w: 5, h: 2.2 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'zone' }],
    hold: 1,
    pins: 1,
    par: { time: 9, shapes: 1 },
  },
];
