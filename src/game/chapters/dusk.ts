import type { LevelDef, PieceDef } from '../types';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const flower = (id: string, blooms: 'day' | 'night', x: number, y: number, w: number, more: Partial<PieceDef> = {}): PieceDef => box(id, x, y, w, 0.4, { blooms, ...more });
const firefly = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.25 }, x, y, fixed: true, firefly: true });
const basket = (x: number, w = 2.2, y = 0.8): PieceDef => ({ id: 'cup', shape: { kind: 'cup', w, h: 1.6, t: 0.2 }, x, y, skin: 'basket', fixed: true });
const fox = (x: number, y: number, w: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w }, x, y, fixed: true, ...more });
/** A round bale, which rolls. */
const bale = (x: number, y: number, r: number): PieceDef => ({
  id: 'hay', shape: { kind: 'poly', points: Array.from({ length: 8 }, (_, i) => [Number((r * Math.cos(((i + 0.5) * Math.PI) / 4)).toFixed(2)), Number((r * Math.sin(((i + 0.5) * Math.PI) / 4)).toFixed(2))]) }, x, y, skin: 'hay', density: 0.6, burns: 1.5,
});
const CUP = [{ type: 'inZone' as const, a: 'hen', zone: 'cup.inside' }];

/** Chapter: Day and night. Gentlest first. Solutions live in solutions/dusk.ts. */
export const DUSK_LEVELS: LevelDef[] = [
  {
    id: 'dusk-nodding-off',
    title: 'Nodding off',
    chapter: 'dusk',
    difficulty: 'easy',
    goal: 'Get the hen into the basket.',
    hint: 'At nightfall the flower closes and lets her fall. Have a slope ready under it.',
    intro: 'The flower only holds her by day. Your first shape starts the clock.',
    pieces: [box('left', 1.1, 8.3, 0.4, 2), box('right', 3.9, 8.3, 0.4, 2), flower('flower', 'day', 2.5, 7.8, 2.4), hen(2.5, 8.45), box('ledge', 2.1, 4, 2.2, 0.35, { angle: -14 }), basket(8.2)],
    daynight: { day: 4, night: 5 },
    win: CUP,
    hold: 1,
    par: { time: 12, shapes: 1 },
  },
  {
    id: 'dusk-early-bird',
    title: 'The early bird falls',
    chapter: 'dusk',
    difficulty: 'easy',
    goal: 'Get the hen into the basket.',
    hint: 'The flower in the gap is shut until the sun comes up. Any little line sets the clock going, and only then is it time to give her a push.',
    pieces: [box('ledge', 1.6, 6.2, 1.8, 0.4), box('slope', 3.05, 6.06, 1.3, 0.4, { angle: -12 }), hen(2.32, 6.85), flower('flower', 'day', 4.8, 5.65, 2.2, { angle: -10 }), box('far', 6.6, 5.1, 1.4, 0.4, { angle: -14 }), basket(8.6)],
    daynight: { day: 5, night: 4, from: 'night' },
    win: CUP,
    hold: 1,
    par: { time: 17, shapes: 2 },
  },
  {
    id: 'dusk-sleeping-fox',
    title: 'Let the fox lie',
    chapter: 'dusk',
    difficulty: 'medium',
    goal: 'Get the hen into the basket.',
    hint: 'By day the fox is as good as a bridge. She has to be across his back before he wakes up.',
    inkLimit: 3,
    pieces: [
      box('slope', 1.7, 3.6, 3, 0.35, { angle: -14 }), box('lip', 3.4, 3, 0.6, 0.4), hen(0.7, 4.6),
      box('bank', 5, 1.15, 0.7, 2.3), box('ditch', 6, 0.77, 1.3, 1.54), fox(6, 1.936, 1.2), box('far', 7, 1.13, 0.7, 2.26), basket(8.7),
    ],
    daynight: { day: 4.5, night: 5 },
    win: CUP,
    hold: 1,
    par: { time: 9, shapes: 1 },
  },
  {
    id: 'dusk-make-hay',
    title: 'While the sun shines',
    chapter: 'dusk',
    difficulty: 'medium',
    goal: 'Get the bale into the basket without a spark.',
    hint: 'The bale comes down at nightfall, just as the fireflies light up. Catch it before it gets to them, and rub your line out in the morning.',
    erasers: 1,
    pieces: [
      box('left', 1, 10.9, 0.4, 2.2), box('right', 4, 10.9, 0.4, 2.2), flower('flower', 'day', 2.5, 10, 2.6), bale(2.5, 10.8, 0.6),
      box('shelf1', 0.9, 7.4, 1.4, 0.4), box('shelf2', 4.1, 7.4, 1.4, 0.4),
      box('slide', 3.6, 4.4, 5, 0.3, { angle: -20 }),
      firefly('f1', 2.2, 5.6), firefly('f2', 3.6, 5.1), firefly('f3', 5, 4.6),
      basket(8, 2.8),
    ],
    daynight: { day: 5, night: 4 },
    win: [{ type: 'inZone', a: 'hay', zone: 'cup.inside' }],
    lose: [{ type: 'burning', a: 'hay' }],
    lost: 'The bale caught fire.',
    hold: 1,
    par: { time: 20, shapes: 1 },
  },
  {
    id: 'dusk-slow-fuse',
    title: 'The long way round',
    chapter: 'dusk',
    difficulty: 'hard',
    goal: 'Send the rocket up to the corn.',
    hint: 'The firefly only lights a line by night, and all night long the moon flower keeps the lid on the rocket. The fuse has to burn until morning.',
    pieces: [
      firefly('fly', 3.6, 0.5),
      { id: 'rocket', shape: { kind: 'box', w: 0.6, h: 1.5 }, x: 8, y: 0.75, density: 1, rocket: { push: 24, lasts: 1.6 } },
      box('wall1', 7.2, 3.9, 0.3, 4.2), box('wall2', 8.8, 3.9, 0.3, 4.2),
      flower('lid', 'night', 8, 5.6, 1.2),
      box('post', 5.4, 1.5, 0.4, 3),
      { id: 'corn', shape: { kind: 'star', r: 0.45 }, x: 8, y: 11.5 },
    ],
    daynight: { day: 5, night: 6 },
    win: [{ type: 'touch', a: 'rocket', b: 'corn' }],
    hold: 0,
    par: { time: 22, shapes: 1 },
  },
  {
    id: 'dusk-night-shift',
    title: 'The night shift',
    chapter: 'dusk',
    difficulty: 'expert',
    boss: true,
    goal: 'Get the hen into the basket.',
    hint: 'She comes down one floor at every change. The door has to burn while she waits on the moon flower, and by the time she gets down to the fox it had better be day.',
    pieces: [
      box('left', 0.7, 10.3, 0.4, 5), box('right', 3.5, 10.7, 0.4, 4.2),
      flower('a', 'day', 2.1, 11.4, 2.4), flower('b', 'night', 2.1, 8.9, 2.4), hen(2.1, 12.05),
      box('shelf', 3, 6.6, 5, 0.35, { angle: -10 }),
      { id: 'door', shape: { kind: 'box', w: 0.35, h: 2.1 }, x: 4.6, y: 7.6, fixed: true, skin: 'plank', burns: 1.5 },
      firefly('fly', 4.75, 10.4),
      box('rock', 8.6, 2.3, 1.6, 4.6), box('pier', 6.2, 1.75, 0.6, 3.5),
      box('ditch', 5.25, 1.4, 1.3, 2.8), fox(5.25, 3.196, 1.2, { faces: 'left' }), box('bank', 4.25, 1.65, 0.7, 3.3),
      basket(2.7),
    ],
    daynight: { day: 6, night: 4.5 },
    win: CUP,
    hold: 1,
    par: { time: 26, shapes: 2 },
  },
];
