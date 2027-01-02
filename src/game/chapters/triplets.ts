import type { LevelDef, PieceDef } from '../types';

const mm = (v: number) => Math.round(v * 1000) / 1000;
/** A hen, and a basket for her. */
const hen = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x: mm(x), y: mm(y), skin: 'hen' });
const basket = (id: string, x: number, y: number, w = 1.5, h = 1.3): PieceDef => ({ id, shape: { kind: 'cup', w, h, t: 0.15 }, x: mm(x), y: mm(y), skin: 'basket', fixed: true });
/** A shelf from x1 to x2 that goes down to the right by so many degrees. Its top would be at height `y` if it went as far as the left wall. */
const slope = (id: string, x1: number, x2: number, y: number, deg = 12): PieceDef => {
  const a = (deg * Math.PI) / 180;
  const x = (x1 + x2) / 2;
  return { id, shape: { kind: 'box', w: mm((x2 - x1) / Math.cos(a)), h: 0.3 }, x: mm(x), y: mm(y - Math.tan(a) * x - 0.15 / Math.cos(a)), angle: -deg, fixed: true };
};
/** Where a hen sits on such a shelf. */
const on = (x: number, y: number, deg = 12): [number, number] => [x, y - Math.tan((deg * Math.PI) / 180) * x + 0.45 / Math.cos((deg * Math.PI) / 180) + 0.01];
/** From a board to the same place on the one above it, where there are two, and where there are three. */
const UP2 = 7.1;
const UP3 = 4.75;
/** And from the left board to the right one, where two stand side by side. */
const SIDE2 = 5.1;

/** Chapter: Triplets. Gentlest first. Solutions live in solutions/triplets.ts. */
export const TRIPLETS_LEVELS: LevelDef[] = [
  {
    id: 'triplets-first',
    title: 'One for both',
    difficulty: 'easy',
    chapter: 'triplets',
    panels: { n: 2, stacked: true },
    goal: 'Get both hens into their baskets.',
    hint: 'The gap is wider on the lower board. One bridge that is long enough for that one will do for the two of them.',
    intro: 'Two small boards, one pen. Whatever you draw on one lands in the same place on the other.',
    // The shelves are steep where the hens set off, or one would come to a halt at the foot of a line that begins right in front of her.
    pieces: [
      slope('shelfA', 0, 3.6, 5.1 + UP2, 18),
      slope('ledgeA', 4.8, 8, 4.7 + UP2),
      hen('henA', ...on(0.6, 5.1 + UP2, 18)),
      basket('cupA', 9.05, 2.05 + UP2, 1.7, 1.5),
      slope('shelfB', 0, 3.6, 5.1, 18),
      slope('ledgeB', 6, 8, 4.7),
      hen('henB', ...on(0.6, 5.1, 18)),
      basket('cupB', 9.05, 2.05, 1.7, 1.5),
    ],
    win: [{ type: 'inZone', a: 'henA', zone: 'cupA.inside' }, { type: 'inZone', a: 'henB', zone: 'cupB.inside' }],
    lose: [{ type: 'touch', a: 'henA', b: 'floor' }, { type: 'touch', a: 'henB', b: 'floor' }],
    lost: 'A hen fell through the gap.',
    hold: 1,
    par: { time: 9, shapes: 1 },
  },
  {
    id: 'triplets-hill',
    title: 'Over hill, over dale',
    difficulty: 'easy',
    chapter: 'triplets',
    panels: { n: 2, stacked: true },
    goal: 'Get both hens into their baskets.',
    hint: 'A line has to fit on both boards, so it cannot go through the hump. Draw the bridge above it: up there it becomes a ramp.',
    pieces: [
      slope('shelfA', 0, 3.4, 5.08 + UP2, 18),
      slope('ledgeA', 4.6, 8, 4.7 + UP2),
      hen('henA', ...on(0.6, 5.08 + UP2, 18)),
      basket('cupA', 9.05, 2.05 + UP2, 1.7, 1.5),
      slope('shelfB', 0, 8, 4.7),
      slope('bankB', 0, 2, 4.92, 18),
      { id: 'hump', shape: { kind: 'box', w: 0.2, h: 0.9 }, x: 5.1, y: 3.66, fixed: true },
      hen('henB', ...on(0.6, 4.92, 18)),
      basket('cupB', 9.05, 2.05, 1.7, 1.5),
    ],
    win: [{ type: 'inZone', a: 'henA', zone: 'cupA.inside' }, { type: 'inZone', a: 'henB', zone: 'cupB.inside' }],
    lose: [{ type: 'touch', a: 'henA', b: 'floor' }, { type: 'touch', a: 'henB', b: 'floor' }],
    lost: 'A hen fell through the gap.',
    hold: 1,
    par: { time: 12, shapes: 1 },
  },
  {
    id: 'triplets-crowd',
    title: "Three's a crowd",
    difficulty: 'medium',
    chapter: 'triplets',
    panels: { n: 3, stacked: true },
    goal: 'Get all three hens into their baskets.',
    hint: 'The top board wants a bridge and the middle one a longer one. On the bottom one the line has to slip between the beam and the stump: what is in its way on one board stops it on all three.',
    pieces: [
      slope('shelfA', 0, 3.9, 3.6 + 2 * UP3),
      slope('ledgeA', 5.1, 8, 3.6 + 2 * UP3),
      hen('henA', ...on(0.6, 3.6 + 2 * UP3)),
      basket('cupA', 9.1, 0.65 + 2 * UP3, 1.7, 1.2),
      slope('shelfB', 0, 3.9, 3.6 + UP3),
      slope('ledgeB', 6.3, 8, 3.6 + UP3),
      hen('henB', ...on(0.6, 3.6 + UP3)),
      basket('cupB', 9.1, 0.65 + UP3, 1.7, 1.2),
      slope('shelfC', 0, 1.3, 3.6),
      hen('henC', ...on(0.6, 3.6)),
      basket('cupC', 2.25, 0.75, 1.7, 1.5),
      { id: 'beam', shape: { kind: 'box', w: 0.6, h: 1.05 }, x: 4.8, y: 3.975, fixed: true },
      { id: 'stump', shape: { kind: 'box', w: 0.6, h: 2.2 }, x: 4.8, y: 1.1, fixed: true },
    ],
    win: [
      { type: 'inZone', a: 'henA', zone: 'cupA.inside' },
      { type: 'inZone', a: 'henB', zone: 'cupB.inside' },
      { type: 'inZone', a: 'henC', zone: 'cupC.inside' },
    ],
    lose: [{ type: 'touch', a: 'henA', b: 'floor' }, { type: 'touch', a: 'henB', b: 'floor' }, { type: 'touch', a: 'henC', b: 'floor' }],
    lost: 'A hen missed her basket.',
    hold: 1,
    par: { time: 10, shapes: 1 },
  },
  {
    id: 'triplets-turvy',
    title: 'Topsy and Turvy',
    difficulty: 'hard',
    chapter: 'triplets',
    panels: { n: 2 },
    pins: 2,
    upside: [{ x: 5.1, y: 0, w: 4.9, h: 14 }],
    goal: 'Get both hens into their baskets.',
    hint: 'On the right board everything falls up, and Turvy would sail right past her basket. One slope from the top left down to the right, pinned twice, carries Topsy down and turns Turvy round: she runs up its underside.',
    pieces: [
      slope('stubA', 0.2, 1.4, 10.6),
      hen('henA', ...on(0.75, 10.6)),
      basket('cupA', 4, 5.6, 1.6, 1.5),
      { id: 'stubB', shape: { kind: 'box', w: 1.33, h: 0.3 }, x: 0.95 + SIDE2, y: 6.6, angle: 12, fixed: true },
      hen('henB', 0.8 + SIDE2, 5.94),
      { ...basket('cupB', 0.9 + SIDE2, 11.6, 1.6, 1.5), angle: 180 },
    ],
    win: [{ type: 'inZone', a: 'henA', zone: 'cupA.inside' }, { type: 'inZone', a: 'henB', zone: 'cupB.inside' }],
    lose: [{ type: 'touch', a: 'henA', b: 'floor' }, { type: 'above', a: 'henB', y: 12.6 }],
    lost: 'A hen missed her basket.',
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'triplets-turns',
    title: 'Ladies first',
    difficulty: 'hard',
    chapter: 'triplets',
    panels: { n: 2, stacked: true },
    inkLimit: 4.7,
    goal: 'Get both hens into their baskets.',
    hint: 'The hen below has to drop through the very hole the hen above has to cross. Bridge the first gap, let the lower hen fall, and only then draw the second bridge.',
    pieces: [
      slope('shelfA', 0, 3.4, 4.9 + UP2),
      slope('midA', 4.4, 6.8, 4.9 + UP2),
      slope('ledgeA', 8, 8.5, 4.9 + UP2),
      hen('henA', ...on(0.6, 4.9 + UP2)),
      basket('cupA', 9.2, 2.1 + UP2, 1.5, 1.5),
      slope('shelfB', 2.4, 6.8, 4.5),
      slope('ledgeB', 8, 8.9, 4.5),
      hen('henB', ...on(6.2, 4.5)),
      basket('cupB', 7.7, 0.75, 1.8, 1.5),
    ],
    win: [{ type: 'inZone', a: 'henA', zone: 'cupA.inside' }, { type: 'inZone', a: 'henB', zone: 'cupB.inside' }],
    lose: [{ type: 'touch', a: 'henA', b: 'floor' }, { type: 'touch', a: 'henB', b: 'floor' }],
    lost: 'A hen missed her basket.',
    hold: 1,
    par: { time: 12, shapes: 2 },
  },
  {
    id: 'triplets-circus',
    title: 'Three-ring circus',
    difficulty: 'expert',
    boss: true,
    chapter: 'triplets',
    panels: { n: 3, stacked: true },
    goal: 'Get all three hens into their baskets.',
    hint: 'First one bridge that is long enough for the gap at the top and the one in the middle. No line gets past the hen at the bottom while she sits under her roof: wait for her to drop, then bridge the second gap before the top hen is there.',
    pieces: [
      slope('shelfA', 0, 3.2, 3.6 + 2 * UP3),
      slope('midA', 4.2, 6.6, 3.6 + 2 * UP3),
      slope('ledgeA', 7.8, 8.4, 3.6 + 2 * UP3),
      hen('henA', ...on(0.6, 3.6 + 2 * UP3)),
      basket('cupA', 9.2, 0.65 + 2 * UP3, 1.5, 1.2),
      slope('shelfB', 0, 3.2, 3.6 + UP3),
      slope('ledgeB', 5.4, 8, 3.6 + UP3),
      hen('henB', ...on(0.6, 3.6 + UP3)),
      basket('cupB', 9.1, 0.65 + UP3, 1.7, 1.2),
      slope('shelfC', 2.4, 6.6, 3.2),
      slope('ledgeC', 7.8, 8.7, 3.2),
      hen('henC', ...on(6.25, 3.2)),
      { id: 'roofC', shape: { kind: 'box', w: 0.7, h: 1.5 }, x: 6.25, y: 3.75, fixed: true },
      basket('cupC', 7.5, 0.6, 1.8, 1.1),
    ],
    win: [
      { type: 'inZone', a: 'henA', zone: 'cupA.inside' },
      { type: 'inZone', a: 'henB', zone: 'cupB.inside' },
      { type: 'inZone', a: 'henC', zone: 'cupC.inside' },
    ],
    lose: [{ type: 'touch', a: 'henA', b: 'floor' }, { type: 'touch', a: 'henB', b: 'floor' }, { type: 'touch', a: 'henC', b: 'floor' }],
    lost: 'A hen missed her basket.',
    hold: 1,
    par: { time: 12, shapes: 2 },
  },
];
