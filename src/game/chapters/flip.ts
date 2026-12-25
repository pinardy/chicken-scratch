import type { LevelDef, PieceDef, Vec } from '../types';

const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const cm = (v: number) => Math.round(v * 100) / 100;
/** A beam to roll along under, by the left and the right end of its underside. */
const beam = (id: string, [x0, y0]: Vec, [x1, y1]: Vec, h = 0.35): PieceDef => {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const angle = Math.round((a * 1800) / Math.PI) / 10;
  return {
    id, shape: { kind: 'box', w: cm(Math.hypot(x1 - x0, y1 - y0)), h }, x: cm((x0 + x1) / 2 - (Math.sin(a) * h) / 2), y: cm((y0 + y1) / 2 + (Math.cos(a) * h) / 2),
    ...(angle && { angle }), fixed: true,
  };
};
/** A block standing on the floor, from x0 to x1. */
const block = (id: string, x0: number, x1: number, h: number): PieceDef => ({ id, shape: { kind: 'box', w: cm(x1 - x0), h }, x: cm((x0 + x1) / 2), y: h / 2, fixed: true });
/** A basket hanging upside down, to fall up into. */
const hung = (x: number, y: number, w = 2, h = 1.5): PieceDef => ({ id: 'cup', shape: { kind: 'cup', w, h, t: 0.2 }, x, y, angle: 180, skin: 'basket', fixed: true });

/** Chapter: upside-down zones. Gentlest first. Solutions live in solutions/flip.ts. */
export const FLIP_LEVELS: LevelDef[] = [
  {
    id: 'flip-upstairs',
    title: 'Falling upstairs',
    chapter: 'flip',
    difficulty: 'easy',
    goal: 'Put the hen in the basket.',
    hint: 'She rolls along under the beams and slips up through the gap. Draw a line just below it: that falls up as well, and closes it.',
    intro: 'Where the arrows are, everything falls up. The hen does, and so does whatever you draw.',
    guide: [[4.3, 6.6], [7, 7.6]],
    pieces: [
      { id: 'bank', shape: { kind: 'poly', points: [[-1.2, -1.5], [1.2, -1.5], [1.2, 1.3], [-1.2, 1.7]] }, x: 1.2, y: 1.5, fixed: true },
      hen(0.6, 3.6),
      beam('beam1', [2.7, 6.6], [4.7, 7.3]),
      beam('beam2', [6.4, 7.9], [7.4, 8.25]),
      hung(8.6, 9.6),
    ],
    upside: [{ x: 2.6, y: 0, w: 7.4, h: 12.5 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'flip-thin-air',
    title: 'Thin air',
    chapter: 'flip',
    difficulty: 'easy',
    goal: 'Bring the hen to the corn.',
    hint: 'The top edge of the marked area holds up whatever comes down on it. Lay a line across, and the hen rolls over.',
    intro: 'What falls into the marked area falls straight back up. So things come to float at the top edge, like corks.',
    inkLimit: 5,
    pieces: [
      block('bank', 0, 2.2, 5),
      { id: 'slope', shape: { kind: 'poly', points: [[-1, -0.3], [1, -0.3], [-1, 0.6]] }, x: 1, y: 5.3, fixed: true },
      hen(0.55, 6.4),
      { id: 'corn', shape: { kind: 'star', r: 0.35 }, x: 6.8, y: 5.2 },
    ],
    upside: [{ x: 2.2, y: 0, w: 7.8, h: 4.8 }],
    win: [{ type: 'touch', a: 'hen', b: 'corn' }],
    hold: 0,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'flip-above',
    title: 'Look out above',
    chapter: 'flip',
    difficulty: 'medium',
    goal: 'Put the hen in the basket. No drawing behind the chicken wire.',
    hint: 'The plank sticks out into the marked area. Draw something below it there: it falls up, lifts that end, and the hen rolls down the other way.',
    pieces: [
      { id: 'cup', shape: { kind: 'cup', w: 2, h: 1.4, t: 0.2 }, x: 1.3, y: 0.7, skin: 'basket', fixed: true },
      block('post1', 2.7, 3, 4),
      block('post2', 5, 5.3, 4),
      { id: 'plank', shape: { kind: 'plank', w: 6.1, h: 0.24 }, x: 5.65, y: 4.12, density: 0.3 },
      hen(5, 4.69),
    ],
    noDraw: [{ x: 0, y: 0, w: 5.6, h: 14 }],
    upside: [{ x: 5.6, y: 0, w: 4.4, h: 10 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'flip-ceiling',
    title: 'Hit the ceiling',
    chapter: 'flip',
    difficulty: 'medium',
    goal: 'Bring the chick to the hen.',
    hint: 'A bridge across the ditch only falls up. But so does the chick, who then walks on along the ceiling. That is where the bridge has to be.',
    inkLimit: 3.2,
    pieces: [
      block('bank1', 0, 2.6, 4),
      block('bank2', 7.4, 10, 4),
      beam('beam1', [2, 7], [4, 7]),
      beam('beam2', [6, 6.6], [7.7, 6.6]),
      { id: 'chick', shape: { kind: 'ball', r: 0.3 }, x: 0.8, y: 4.3, skin: 'chick', follows: 1.4 },
      { ...hen(9, 4.45), fixed: true },
    ],
    upside: [{ x: 2.6, y: 0, w: 4.8, h: 10 }],
    win: [{ type: 'touch', a: 'chick', b: 'hen' }],
    hold: 0,
    par: { time: 10, shapes: 1 },
  },
  {
    id: 'flip-shove',
    title: 'The big push',
    chapter: 'flip',
    difficulty: 'hard',
    goal: 'Put the hen in the basket.',
    hint: 'She floats, and only a heavy load pushes her under. What follows her in pushes up as well, so scribble a tall stack: most of it has to stay above the edge.',
    pieces: [
      { id: 'wall1', shape: { kind: 'box', w: 0.4, h: 4.2 }, x: 4, y: 6.6, fixed: true },
      { id: 'wall2', shape: { kind: 'box', w: 0.4, h: 4.2 }, x: 6, y: 6.6, fixed: true },
      hen(5, 6.6),
      { id: 'cup', shape: { kind: 'cup', w: 2.2, h: 1.4, t: 0.2 }, x: 5, y: 0.7, skin: 'basket', fixed: true },
    ],
    upside: [{ x: 0, y: 5.1, w: 10, h: 1.5 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'flip-cake',
    title: 'Upside-down cake',
    chapter: 'flip',
    difficulty: 'expert',
    boss: true,
    goal: 'Put the hen in the basket. Mind the fox.',
    hint: 'Up on the left, down in the middle, up on the right: she needs a line below the first gap and one on top of the second. And something has to fall up against the button, or the gate stays shut.',
    inkLimit: 16,
    pieces: [
      { id: 'bank', shape: { kind: 'poly', points: [[-1, -1.2], [1, -1.2], [1, 0.9], [-1, 1.2]] }, x: 1, y: 1.2, fixed: true },
      hen(0.55, 2.9),
      beam('up1', [1.8, 7.6], [3, 8]),
      beam('up2', [4.3, 8.45], [4.9, 8.65]),
      beam('down1', [4.75, 4.45], [5.2, 4.33]),
      beam('down2', [6.35, 4], [7.4, 3.72]),
      { id: 'post', shape: { kind: 'box', w: 0.35, h: 3.2 }, x: 6.3, y: 7.9, fixed: true },
      { id: 'fox', shape: { kind: 'fox', w: 1.3 }, x: 5.5, y: 0.43, patrol: { to: 6.6, speed: 0.8 } },
      { id: 'button', shape: { kind: 'box', w: 1.6, h: 0.5 }, x: 6, y: 13.2, angle: 180, fixed: true, button: { opens: 'gate', load: 5 } },
      { id: 'gate', shape: { kind: 'box', w: 0.3, h: 1.7 }, x: 7.4, y: 5, fixed: true, gate: { to: [7.4, 7] } },
      hung(8.8, 8.6, 2.2),
    ],
    upside: [{ x: 2.1, y: 0, w: 2.6, h: 12 }, { x: 7.3, y: 0, w: 2.7, h: 10 }, { x: 5, y: 10.4, w: 2, h: 3 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 14, shapes: 3 },
  },
];
