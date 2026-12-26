import type { LevelDef, PieceDef } from '../types';

/** A pair of scales on a post that stands on the ground: the beam turns `top` metres up. */
const scales = (id: string, x: number, top: number, arm: number, drop: number): PieceDef => ({ id, shape: { kind: 'box', w: 0.4, h: top }, x, y: top / 2, fixed: true, scale: { arm, drop } });
const hen = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
/** A bale. One of 1 by 0.5 m weighs as much as 3.125 m of line for every 1 of density, and a line weighs 0.16 kg a metre. */
const bale = (id: string, x: number, y: number, w: number, h: number, density: number): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, skin: 'hay', density });

/** Chapter: scales. Gentlest first. Solutions live in solutions/scales.ts. */
export const SCALE_LEVELS: LevelDef[] = [
  {
    id: 'scales-fair',
    title: 'Fair and square',
    chapter: 'scales',
    difficulty: 'easy',
    goal: 'Balance the scales.',
    hint: 'The hen weighs as much as four metres of line. Scribble that much into the empty pan: the tag by the needle counts along as you draw.',
    intro: 'Ink is weight. The tags show what each pan holds, in metres of line.',
    pieces: [scales('scales', 5, 5.2, 2.2, 1.3), hen('hen', 2.8, 4.35)],
    win: [{ type: 'balanced', a: 'scales' }],
    hold: 1,
    par: { time: 5, shapes: 2 },
  },
  {
    id: 'scales-makeweight',
    title: 'Makeweight',
    chapter: 'scales',
    difficulty: 'easy',
    goal: 'Balance the scales.',
    hint: 'The tags say how much the bale is short of the hen: 1.3 metres of line. Draw just that much on top of it, and a dot if the needle is still off.',
    pieces: [scales('scales', 5, 5.8, 2.3, 1.4), hen('hen', 2.7, 4.85), bale('bale', 7.3, 4.65, 1, 0.5, 0.86)],
    win: [{ type: 'balanced', a: 'scales' }],
    hold: 1,
    par: { time: 5, shapes: 2 },
  },
  {
    id: 'scales-relief',
    title: 'Light relief',
    chapter: 'scales',
    difficulty: 'medium',
    goal: 'Balance the scales. Mind the ink.',
    hint: 'There is too little ink to make the bale as heavy as the hen. A metre of balloon ink under her pan takes a metre and a half off it.',
    inks: ['normal', 'balloon'],
    inkLimit: 1.1,
    pieces: [scales('scales', 5, 6.4, 2.3, 1.4), hen('hen', 2.7, 5.45), bale('bale', 7.3, 5.25, 1, 0.5, 0.8)],
    win: [{ type: 'balanced', a: 'scales' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'scales-tipping',
    title: 'Off the beam',
    chapter: 'scales',
    difficulty: 'medium',
    goal: 'Hen in the basket, and the scales level.',
    hint: 'Weight in the right pan tips the beam, and she rolls off it. Vanishing ink weighs nothing once it is gone, so the scales come level again.',
    inks: ['normal', 'vanish'],
    pieces: [
      scales('scales', 4.4, 7.6, 2.5, 1.5),
      bale('left', 1.9, 6.4, 1, 0.6, 0.8),
      bale('right', 6.9, 6.4, 1, 0.6, 0.8),
      hen('hen', 4.4, 8.13),
      { id: 'cup', shape: { kind: 'cup', w: 2, h: 1.6, t: 0.2 }, x: 8.9, y: 2.6, skin: 'basket', fixed: true },
    ],
    win: [
      { type: 'inZone', a: 'hen', zone: 'cup.inside' },
      { type: 'balanced', a: 'scales' },
    ],
    hold: 1,
    par: { time: 16, shapes: 1 },
  },
  {
    id: 'scales-floor',
    title: 'First floor, please',
    chapter: 'scales',
    difficulty: 'hard',
    goal: 'Stop the hen with the frame round her middle.',
    hint: 'Her pan is a lift, and what is in the other one says where it stops: level for the same weight, and a tick of the dial higher for every half metre more. Two ticks will do.',
    pieces: [scales('scales', 5, 9, 4, 2), hen('hen', 1, 7.45)],
    zones: [{ id: 'landing', x: 1, y: 8.17, w: 1.7, h: 0.36 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'landing' }],
    hold: 1,
    par: { time: 6, shapes: 2 },
  },
  {
    id: 'scales-weigh-in',
    title: 'The weigh-in',
    chapter: 'scales',
    difficulty: 'expert',
    boss: true,
    goal: 'Both scales level, and the hen in the frame.',
    hint: 'Tip the top beam and she rolls off it into the pan below. Then put right what that took: as much again in the other pan up there, and four metres against her down here.',
    pieces: [
      scales('top', 2.6, 11, 1.6, 1.2),
      scales('low', 6.4, 6, 2.6, 1.4),
      hen('hen', 2.6, 11.53),
    ],
    // Where she sits once the right-hand pan down there hangs level.
    zones: [{ id: 'seat', x: 9, y: 5.05, w: 1.9, h: 1 }],
    win: [
      { type: 'balanced', a: 'top' },
      { type: 'balanced', a: 'low' },
      { type: 'inZone', a: 'hen', zone: 'seat' },
    ],
    hold: 1,
    par: { time: 20, shapes: 3 },
  },
];
