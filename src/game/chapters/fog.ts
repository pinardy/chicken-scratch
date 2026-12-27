import type { LevelDef, PieceDef } from '../types';

const shelf = (id: string, x: number, y: number, w: number, h: number, angle?: number): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, ...(angle ? { angle } : {}), fixed: true,
});
const hen = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const egg = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.42 }, x, y, skin: 'egg' });
const corn = (id: string, x: number, y: number, r = 0.55): PieceDef => ({ id, shape: { kind: 'star', r }, x, y });
const basket = (x: number, y: number, w: number, h: number): PieceDef => ({ id: 'cup', shape: { kind: 'cup', w, h, t: 0.2 }, x, y, skin: 'basket', fixed: true });
/** Nailed to the board: it keeps the fog away from what is around it. */
const lantern = (x: number, y: number, lamp: number): PieceDef => ({ id: 'lantern', shape: { kind: 'box', w: 0.5, h: 0.7 }, x, y, lamp, fixed: true });

/** Chapter: Fog. Gentlest first. Solutions live in solutions/fog.ts. */
export const FOG_LEVELS: LevelDef[] = [
  {
    id: 'fog-gone-gap',
    title: 'Now you see it',
    chapter: 'fog',
    difficulty: 'easy',
    goal: 'Get the hen to the marked zone.',
    hint: 'There is one gap on her way. Remember about how high and how far along it is, and draw a line that is much longer than it needs to be.',
    intro: 'Have a good look at the gap. Fog is coming in, and you draw from memory.',
    fog: 6,
    pieces: [shelf('left', 1.7, 8.6, 4, 0.4, -24), hen('hen', 0.6, 9.9), shelf('right', 8, 6, 4.2, 0.4, -5)],
    zones: [{ id: 'zone', x: 9, y: 7.1, w: 2, h: 1.8 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'zone' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'fog-odd-one-out',
    title: 'Which one was she?',
    chapter: 'fog',
    difficulty: 'easy',
    goal: 'Knock the hen off her post, and no egg off its own.',
    hint: 'Count the posts from the side while you can. Something small that comes down on her shoulder is enough.',
    fog: 5,
    pieces: [
      ...[1.4, 3.8, 6.2, 8.6].map((x, i) => shelf(`post${i + 1}`, x, 2.5, 0.7, 5)),
      egg('egg1', 1.4, 5.42), egg('egg2', 3.8, 5.42), hen('hen', 6.2, 5.45), egg('egg3', 8.6, 5.42),
    ],
    win: [{ type: 'touch', a: 'hen', b: 'floor' }],
    lose: ['egg1', 'egg2', 'egg3'].map((a) => ({ type: 'below' as const, a, y: 4.8 })),
    lost: 'That was an egg.',
    hold: 0.5,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'fog-join-the-corn',
    title: 'Corn on the cob web',
    chapter: 'fog',
    difficulty: 'medium',
    goal: 'Touch all three kernels at the same time.',
    hint: 'Two of them are just above a shelf, and the third is high up in between. Learn them as one big arch: up, and down again.',
    fog: 6,
    pieces: [corn('corn1', 1.8, 5.2), corn('corn2', 4.4, 9, 0.65), corn('corn3', 8.2, 3.7), shelf('low1', 1.8, 4.3, 1.8, 0.4), shelf('low3', 8.2, 2.8, 1.8, 0.4)],
    win: ['corn1', 'corn2', 'corn3'].map((b) => ({ type: 'touch' as const, a: 'drawn', b })),
    hold: 0.5,
    par: { time: 3, shapes: 1 },
  },
  {
    id: 'fog-harbour-light',
    title: 'Leave a light on',
    chapter: 'fog',
    difficulty: 'medium',
    goal: 'Put the hen in the basket.',
    hint: 'The lantern keeps one of the two pegs in sight. Lay a long line across both, so that it slopes down towards the basket.',
    fog: 5,
    pieces: [
      shelf('ledge', 1, 10.4, 2, 0.4, -10), hen('hen', 0.7, 11.2),
      shelf('pegA', 2.2, 7.3, 0.7, 0.4), shelf('pegB', 5.4, 6.2, 0.7, 0.4),
      lantern(5.4, 5, 1.6),
      basket(8.1, 1, 3, 2),
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 9, shapes: 1 },
  },
  {
    id: 'fog-fox-ahead',
    title: 'The fox in the fog',
    chapter: 'fog',
    difficulty: 'hard',
    goal: 'Put the hen in the basket, not in front of the fox.',
    hint: 'She is too fast to fall into the hole by herself. Hang a line in it with two pins, near its far side, for her to run into.',
    fog: 7,
    pins: 2,
    pieces: [
      shelf('left', 2.4, 9.9, 5, 0.4, -22), hen('hen', 0.6, 11.35),
      shelf('right', 8.35, 6.9, 3.3, 0.4),
      { id: 'fox', shape: { kind: 'fox', w: 1.5 }, x: 9, y: 7.595, fixed: true, faces: 'left' },
      basket(5.8, 1, 3.4, 2),
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'fog-by-heart',
    title: 'The way home by heart',
    chapter: 'fog',
    boss: true,
    difficulty: 'expert',
    goal: 'Get the hen down to the basket.',
    hint: 'Draw all three lines before you let go. The upper two floors have a gap to bridge. The lowest one just ends, so hang a line there with both pins, from a little below its end to over the basket.',
    fog: 8,
    pins: 2,
    pieces: [
      hen('hen', 0.6, 11.7),
      shelf('a1', 1.60, 10.68, 3.4, 0.35, -18), shelf('a2', 6.40, 9.12, 2.5, 0.35, -18),
      shelf('b1', 8.20, 7.24, 3.8, 0.35, 20), shelf('b2', 3.25, 5.44, 2.2, 0.35, 20),
      shelf('c1', 1.70, 3.70, 3.6, 0.35, -18),
      lantern(4.2, 8.8, 1.4),
      basket(8.7, 0.7, 2.5, 1.4),
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    lose: [{ type: 'touch', a: 'hen', b: 'floor' }],
    lost: 'She is somewhere down there in the fog.',
    hold: 1,
    par: { time: 18, shapes: 3 },
  },
];
