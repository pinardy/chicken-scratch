import type { LevelDef, PieceDef } from '../types';

const shelf = (id: string, x: number, y: number, w: number, h: number, angle?: number): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, ...(angle ? { angle } : {}), fixed: true,
});
const pane = (id: string, x: number, y: number, w: number, h: number, breaks: number): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, skin: 'glass', fixed: true, breaks,
});
const thin = (id: string, x: number, y: number, w: number, snaps: number): PieceDef => ({
  id, shape: { kind: 'box', w, h: 0.16 }, x, y, skin: 'plank', fixed: true, snaps,
});
const ice = (id: string, x: number, y: number, w: number, h: number, melts: number): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, density: 0.9, melts,
});
const campfire = (id: string, x: number, y: number, w: number): PieceDef => ({
  id, shape: { kind: 'box', w, h: 0.4 }, x, y, fixed: true, fire: true,
});
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const egg = (x: number, y: number, fragile: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x, y, skin: 'egg', fragile });

/** Chapter: glass, thin planks and ice. Gentlest first. Solutions live in solutions/glass.ts. */
export const GLASS_LEVELS: LevelDef[] = [
  {
    id: 'glass-houses',
    title: 'Glass houses',
    chapter: 'glass',
    difficulty: 'easy',
    goal: 'Put the hen in the basket.',
    hint: 'Glass doesn\u2019t mind weight, only speed. Even something tiny shatters it if it falls from high enough.',
    intro: 'Glass breaks if something hits it fast enough, however light it is. Drop a little something from high up.',
    guide: [[3.4, 11.2], [4, 11.2]],
    pieces: [
      shelf('left', 1.4, 7, 2.8, 0.4),
      shelf('right', 8.6, 7, 2.8, 0.4),
      pane('pane', 5, 7, 4.4, 0.2, 8),
      hen(5, 7.55),
      { id: 'cup', shape: { kind: 'cup', w: 3.2, h: 1.7, t: 0.2 }, x: 5, y: 0.85, skin: 'basket', fixed: true },
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'glass-snap-decision',
    title: 'Snap decision',
    chapter: 'glass',
    difficulty: 'medium',
    goal: 'Get the hen into the marked zone.',
    hint: 'A thin plank snaps right where something heavy lands on it, and both halves swing down from their nails. Hers has to be long enough to reach across.',
    pieces: [
      shelf('island', 1.6, 1.6, 3.2, 3.2),
      thin('plank', 4.75, 7, 9.1, 5),
      hen(8.3, 7.53),
      { id: 'fox', shape: { kind: 'fox', w: 1.7 }, x: 7.4, y: 0.56, fixed: true, faces: 'left' },
    ],
    zones: [{ id: 'zone', x: 1.6, y: 4.4, w: 3.2, h: 2.4 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'zone' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'glass-let-down',
    title: 'Let her down gently',
    chapter: 'glass',
    difficulty: 'medium',
    goal: 'Get the egg down to the floor in one piece. No drawing behind the chicken wire.',
    hint: 'Ice melts near anything that burns, and gets lower and lower. A line from the campfire burns like a fuse, and lasts longer if it goes on up along the ice.',
    pieces: [
      campfire('fire', 1.4, 0.2, 1.1),
      ice('ice', 6.6, 0.9, 1.8, 1.8, 1.8),
      egg(6.6, 2.15, 5),
    ],
    noDraw: [{ x: 0, y: 2.2, w: 10, h: 11.8 }],
    win: [{ type: 'touch', a: 'egg', b: 'floor' }],
    hold: 0.5,
    par: { time: 11, shapes: 1 },
  },
  {
    id: 'glass-hard-landing',
    title: 'Hard-boiled landing',
    chapter: 'glass',
    difficulty: 'hard',
    goal: 'Put the egg in the basket. No drawing behind the chicken wire.',
    hint: 'She has to go through the glass herself, and only just fast enough. Lead her to the edge of a line that sticks out over it, a little way up.',
    pieces: [
      shelf('ledge', 0.9, 5.7, 2, 0.3, -8),
      egg(0.7, 6.24, 5.5),
      shelf('step', 2.05, 4.45, 4.1, 0.3, -4),
      shelf('stand', 6.9, 1.25, 3.4, 2.5),
      { id: 'cup', shape: { kind: 'cup', w: 3.2, h: 1, t: 0.2 }, x: 6.9, y: 3, skin: 'basket', fixed: true },
      pane('lid', 6.9, 3.4, 2.8, 0.2, 3),
    ],
    noDraw: [{ x: 6.4, y: 3.5, w: 3.6, h: 10.5 }],
    win: [{ type: 'inZone', a: 'egg', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'glass-slippery-customer',
    title: 'Slippery customer',
    chapter: 'glass',
    difficulty: 'hard',
    goal: 'Get the block of ice into the marked zone before it melts.',
    hint: 'Nothing slows it down but the end of the shelf, so it all depends on the push. Send something heavy down the slope behind it.',
    pieces: [
      shelf('ramp', 0.8, 6.95, 4.2, 0.3, -38),
      shelf('shelf', 6.1, 5.4, 7.8, 0.3),
      shelf('stop', 9.8, 6.2, 0.4, 1.3),
      shelf('lid', 4.8, 7.05, 2.6, 0.3),
      campfire('fire1', 5, 4.5, 0.9),
      campfire('fire2', 6.6, 4.5, 0.9),
      ice('ice', 3.6, 6, 0.9, 0.9, 2.2),
    ],
    zones: [{ id: 'zone', x: 8.7, y: 6.4, w: 1.8, h: 1.7 }],
    win: [{ type: 'inZone', a: 'ice', zone: 'zone' }],
    lose: [{ type: 'melted', a: 'ice' }],
    lost: 'The ice is just a puddle now.',
    hold: 1,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'glass-menagerie',
    title: 'Glass menagerie',
    chapter: 'glass',
    difficulty: 'expert',
    boss: true,
    goal: 'Put the hen in the basket. No drawing behind the chicken wire.',
    hint: 'Light a fuse up along the ice, and it shrinks until it falls through the roof. That snaps the plank, and her half swings down, so first build something tall for it to come to rest on.',
    pieces: [
      shelf('roof1', 0.75, 10, 1.5, 0.4),
      shelf('roof2', 6.25, 10, 7.5, 0.4),
      ice('ice', 2, 10.95, 1.5, 1.5, 3),
      campfire('fire', 6.4, 10.4, 1),
      thin('plank', 5, 7, 9.4, 5),
      hen(8.7, 7.53),
      { id: 'cup', shape: { kind: 'cup', w: 2.6, h: 1.8, t: 0.2 }, x: 1.5, y: 0.9, skin: 'basket', fixed: true },
      pane('lid', 1.5, 1.7, 2.2, 0.2, 6),
      { id: 'fox', shape: { kind: 'fox', w: 1.1 }, x: 3.5, y: 0.363, fixed: true, faces: 'left' },
    ],
    noDraw: [{ x: 0, y: 4, w: 10, h: 6.2 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 16, shapes: 2 },
  },
];
