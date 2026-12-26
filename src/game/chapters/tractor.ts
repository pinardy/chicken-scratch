import type { LevelDef, PieceDef } from '../types';

/** To the millimetre, as the editor has it. */
const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** One on the ground, on its belly, where the ground is `y` up. A plain one is 2.4 m long and drives to the right. */
const tractor = (x: number, y = 0, more: Partial<PieceDef> = {}, w = 2.4): PieceDef => ({ id: 'tractor', shape: { kind: 'tractor', w }, x, y: mm(y + 0.2 * w), density: 1, drives: -120, ...more });
/** One without an engine. */
const trailer = (x: number, y = 0, w = 2): PieceDef => ({ id: 'trailer', shape: { kind: 'tractor', w }, x, y: mm(y + 0.2 * w), density: 1 });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
/** Dark wood that is nailed down, given by its left, bottom, right and top. */
const wood = (id: string, x0: number, y0: number, x1: number, y1: number): PieceDef => ({ id, shape: { kind: 'box', w: mm(x1 - x0), h: mm(y1 - y0) }, x: mm((x0 + x1) / 2), y: mm((y0 + y1) / 2), fixed: true, skin: 'timber' });

/** Chapter: the tractor. Gentlest first. Solutions live in solutions/tractor.ts. */
export const TRACTOR_LEVELS: LevelDef[] = [
  {
    id: 'tractor-first',
    title: 'Reinventing the wheel',
    difficulty: 'easy',
    chapter: 'tractor',
    goal: 'Drive the tractor into the marked spot.',
    hint: 'Draw a loop round each of its two axles. The ground stops your pen, and that is fine: an arch from the ground and back will do.',
    intro: 'This tractor has an engine, and no wheels. A loop drawn round an axle becomes one.',
    pieces: [tractor(2)],
    zones: [{ id: 'yard', x: 8.5, y: 1.2, w: 3, h: 2.4 }],
    win: [{ type: 'inZone', a: 'tractor', zone: 'yard' }],
    hold: 1,
    par: { time: 10, shapes: 2 },
  },
  {
    id: 'tractor-step',
    title: 'Big wheels',
    difficulty: 'easy',
    chapter: 'tractor',
    goal: 'Drive the tractor up into the marked spot.',
    hint: 'Small wheels only bump into the step. Draw them big, as tall as a hen and a half, and it rolls right up.',
    pieces: [tractor(1.9), wood('step', 5.2, 0, 10, 0.42)],
    zones: [{ id: 'yard', x: 8.5, y: 1.7, w: 3, h: 2.5 }],
    win: [{ type: 'inZone', a: 'tractor', zone: 'yard' }],
    hold: 1,
    par: { time: 10, shapes: 2 },
  },
  {
    id: 'tractor-beam',
    title: 'Mind your head',
    difficulty: 'medium',
    chapter: 'tractor',
    goal: 'Take the hen to the marked spot.',
    hint: 'She rides on the tractor, and the beam is low. Small wheels keep her head down. They are slower, too.',
    pieces: [tractor(1.9), hen(1.9, 1.3), wood('beam', 4.4, 1.72, 6.2, 2.6), wood('post', 5, 2.6, 5.6, 14), wood('kerb', 7, 0, 10, 0.16)],
    zones: [{ id: 'yard', x: 8.5, y: 1.4, w: 3, h: 2.8 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'yard' }],
    hold: 1,
    par: { time: 13, shapes: 2 },
  },
  {
    id: 'tractor-both',
    title: 'Penny-farthing',
    difficulty: 'hard',
    chapter: 'tractor',
    goal: 'Drive the tractor up to the marked spot.',
    hint: 'Two big wheels won\u2019t fit side by side, and only a very big one climbs this. Draw the front wheel as big as it goes, and a small one behind it.',
    pieces: [tractor(1.7), wood('step', 6.2, 0, 10, 0.6)],
    zones: [{ id: 'yard', x: 8.5, y: 1.9, w: 3, h: 2.8 }],
    noDraw: [{ x: 3.9, y: 0, w: 2.5, h: 14 }],
    win: [{ type: 'inZone', a: 'tractor', zone: 'yard' }],
    hold: 1,
    par: { time: 14, shapes: 2 },
  },
  {
    id: 'tractor-tow',
    title: 'Hitched',
    difficulty: 'hard',
    chapter: 'tractor',
    inks: ['normal', 'rope'],
    goal: 'Bring the hen to the marked spot.',
    hint: 'The trailer needs wheels too, and a rope from its front to the back of the tractor. Tie that before the tractor has both its wheels, or it is off without her.',
    pieces: [
      trailer(1.4),
      hen(1.4, 1.2),
      wood('yard', 2.9, 0, 10, 0.2),
      tractor(4.5, 0.2),
    ],
    zones: [{ id: 'spot', x: 6, y: 1.6, w: 3, h: 2.8 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'spot' }],
    hold: 1,
    par: { time: 14, shapes: 5 },
  },
  {
    id: 'tractor-boss',
    title: 'Harvest home',
    difficulty: 'expert',
    chapter: 'tractor',
    boss: true,
    inks: ['normal', 'rope'],
    goal: 'Bring the hen and her trailer to the marked spot.',
    hint: 'A wheel on the motor lets her down into the trailer. Give that small wheels, for the beam is low, and tie it to the tractor before the tractor has both of its own.',
    pieces: [
      trailer(1.4),
      { id: 'shelf', shape: { kind: 'box', w: 1.3, h: 0.2 }, x: 0.62, y: 1.9, angle: -7, fixed: true, skin: 'timber' },
      wood('stop', 2.45, 1.8, 2.7, 3.4),
      { id: 'gate', shape: { kind: 'box', w: 0.3, h: 1.5 }, x: 1.1, y: 2.75, fixed: true, gate: { to: [1.1, 4.3] } },
      hen(0.5, 2.45),
      { id: 'motor', shape: { kind: 'box', w: 0.7, h: 0.7 }, x: 6.2, y: 5.6, fixed: true, hub: { turn: -90, opens: 'gate' } },
      wood('yard', 2.9, 0, 10, 0.2),
      tractor(4.5, 0.2),
      wood('beam', 3.1, 1.85, 4.1, 2.6),
      wood('post', 3.35, 2.6, 3.85, 14),
    ],
    zones: [{ id: 'spot', x: 5.85, y: 1.6, w: 2.9, h: 2.8 }],
    noDraw: [{ x: 0, y: 1.25, w: 2.9, h: 12.75 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'spot' }, { type: 'inZone', a: 'trailer', zone: 'spot' }],
    hold: 1,
    par: { time: 18, shapes: 6 },
  },
];
