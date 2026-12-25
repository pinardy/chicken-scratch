import type { DuoBoard, DuoGame } from './duoGame';
import { hen, henOn, slope } from '../golf/pieces';
import { block, makeBoard, nest, onFloor, wire, type Plan } from './parts';

const lost = 'The hen fell on the floor.';

export interface SharedBoard extends DuoBoard {
  /** For the second and the third star: at most so many shapes and so many metres of ink, both pens together. */
  par: { shapes: number; ink: number };
}

const shared = (id: string, { par, ...plan }: Plan & { par: SharedBoard['par'] }): SharedBoard => ({ ...makeBoard(id, { seconds: 15, ...plan }), par });

/** What it took, and whether that is worth a star. */
export function tallyOf({ par }: SharedBoard, game: DuoGame) {
  const [shapes, ink] = [game.strokes.length, game.used(0) + game.used(1)];
  // To the tenth of a metre, as it is shown.
  return { shapes: { had: shapes, ok: shapes <= par.shapes }, ink: { had: ink, ok: Math.round(ink * 10) <= Math.round(par.ink * 10) } };
}

export function sharedStars(board: SharedBoard, game: DuoGame): number {
  if (game.status !== 'won') return 0;
  const { shapes, ink } = tallyOf(board, game);
  return 1 + Number(shapes.ok) + Number(ink.ok);
}

/** Each of the pens has its own ink or its own part of the board, and none of these can be done by one alone. */
export const TOGETHER: SharedBoard[] = [
  shared('meet', {
    title: 'Meet in the middle',
    hint: 'One line each: from her slope to the post, and from the post to the nest.',
    pieces: [slope('top', [0, 10.2], [2.6, 8.7]), henOn([0, 10.2], [2.6, 8.7], 0.8), block('post', 4.5, 5.5, 7.6), block('stand', 8, 10, 5.6), nest(8, 10, 5.6)],
    lose: [onFloor],
    lost,
    par: { shapes: 2, ink: 7 },
    kits: [
      { ink: 'normal', metres: 4.5, wire: [wire(5, 10, 0, 14)] },
      { ink: 'normal', metres: 4.5, wire: [wire(0, 5, 0, 14)] },
    ],
  }),
  shared('fair', {
    title: 'Fair’s fair',
    goal: 'Reach both cobs without tipping the hen off.',
    hint: 'Whoever draws more tips the beam. Agree on a shape, and draw it as far from the middle as the other does.',
    pieces: [
      { id: 'beam', shape: { kind: 'box', w: 8, h: 0.3 }, x: 5, y: 4.6, pivot: [5, 4.6], pivotLimit: 16, pivotFriction: 6, skin: 'plank' },
      hen(5, 4.755), block('post', 4.85, 5.15, 4.3),
      { id: 'cornA', shape: { kind: 'star', r: 0.45 }, x: 2.4, y: 8.2 }, { id: 'cornB', shape: { kind: 'star', r: 0.45 }, x: 7.6, y: 8.2 },
    ],
    win: [{ type: 'touch', a: 'drawn', b: 'cornA' }, { type: 'touch', a: 'drawn', b: 'cornB' }],
    hold: 2,
    lose: [onFloor],
    lost,
    par: { shapes: 2, ink: 14 },
    kits: [
      { ink: 'normal', metres: 9, wire: [wire(4.2, 10, 0, 14)] },
      { ink: 'normal', metres: 9, wire: [wire(0, 5.8, 0, 14)] },
    ],
  }),
  shared('sledge', {
    title: 'Sledge run',
    goal: 'Get the hen across in her basket, and have it stop before the edge.',
    hint: 'A bridge of ice lets the basket slide across. The other pen builds something to stop it before the edge.',
    pieces: [
      { ...slope('top', [0, 9.8], [3, 8.4]), coat: 'ice' },
      { id: 'sledge', shape: { kind: 'cup', w: 1.4, h: 0.9, t: 0.15 }, x: 0.95, y: 9.87, angle: -25, skin: 'basket' },
      { ...hen(0, 0), x: 1, y: 10, shape: { kind: 'ball', r: 0.36 } },
      block('left', 2.7, 3.4, 8), block('right', 6.4, 7, 8), block('bank', 7, 8.6, 8.1),
    ],
    zones: [{ id: 'far', x: 7.8, y: 9, w: 2, h: 1.8 }],
    win: [{ type: 'inZone', a: 'sledge', zone: 'far' }, { type: 'inZone', a: 'hen', zone: 'sledge.inside' }],
    hold: 1.5,
    lose: [onFloor],
    lost,
    par: { shapes: 2, ink: 9 },
    kits: [
      { ink: 'ice', metres: 6, wire: [wire(7, 10, 0, 14)] },
      { ink: 'normal', metres: 4, wire: [wire(0, 7, 0, 14)] },
    ],
  }),
  shared('hop', {
    title: 'Hop over',
    goal: 'Get the hen over the wall and into the nest.',
    hint: 'A spring on the step throws her over the wall. Behind it, something has to lead her across the gap.',
    pieces: [slope('top', [0, 10.6], [1.6, 10.1]), henOn([0, 10.6], [1.6, 10.1], 0.7), block('step', 2.4, 4.8, 1.4), block('wall', 5.4, 6.4, 2.6), block('stand', 7.9, 9.9, 0.6), nest(7.9, 9.9, 0.6), slope('roof', [7.3, 4.2], [10, 5])],
    par: { shapes: 2, ink: 6.5 },
    kits: [
      { ink: 'bouncy', metres: 4, wire: [wire(5.4, 10, 0, 14)] },
      { ink: 'normal', metres: 5, wire: [wire(0, 5.4, 0, 14)] },
    ],
  }),
  shared('sign', {
    title: 'Hang up a sign',
    goal: 'Get the hen into the nest, but no ink.',
    hint: 'She flies too far. A sign right behind the nest stops her, if it hangs from the hook on a rope.',
    pieces: [
      slope('top', [0, 9], [3, 8.2]), henOn([0, 9], [3, 8.2], 0.8), block('hook', 5, 5.7, 12.2, 11.8),
      block('stand', 3.4, 5.6, 1), nest(3.4, 5.6, 1), slope('bank', [5.7, 1.1], [10, 0.2]),
    ],
    lose: [onFloor, { type: 'touch', a: 'drawn', b: 'nest' }],
    lost: 'Keep the hen off the floor, and the ink out of the nest.',
    par: { shapes: 2, ink: 9 },
    kits: [
      { ink: 'normal', metres: 5, wire: [wire(0, 10, 0, 3.6), wire(0, 10, 8, 14), wire(0, 4.4, 3.6, 8)] },
      { ink: 'rope', metres: 6, wire: [wire(0, 10, 0, 6.6), wire(0, 4.4, 6.6, 14)] },
    ],
  }),
  shared('ride', {
    title: 'Balloon ride',
    goal: 'Lift the hen up to the dashed line, basket and all.',
    hint: 'A closed balloon lifts best. Tie both ends of the basket to it, or it tips and she falls out.',
    pieces: [{ id: 'basket', shape: { kind: 'cup', w: 2, h: 1.1, t: 0.15 }, x: 5, y: 0.555, skin: 'basket', density: 0.25 }, { ...hen(5, 0.16), shape: { kind: 'ball', r: 0.36 }, y: 0.53 }],
    win: [{ type: 'above', a: 'hen', y: 8 }, { type: 'inZone', a: 'hen', zone: 'basket.inside' }],
    hold: 0.5,
    par: { shapes: 3, ink: 18 },
    kits: [
      { ink: 'balloon', metres: 14, wire: [wire(0, 10, 0, 3)] },
      { ink: 'rope', metres: 12 },
    ],
  }),
];
