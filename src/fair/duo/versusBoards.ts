import { mirrored } from '../../game/daily/twist';
import { hen, henOn, ridge, slope } from '../golf/pieces';
import type { DuoBoard } from './duoGame';
import { block, makeBoard, nest, onFloor, shelf, wire } from './parts';

const lost = 'She is on the floor.';

/** No drawing over the nest for the fox, all the way up, or a lid on it would settle every round. */
const noLid = (x0: number, x1: number) => [wire(x0, x1, 0, 14)];

/** The fox is the first hand and the hen the second. */
export const VERSUS: DuoBoard[] = [
  makeBoard('gap', {
    title: 'Mind the gap',
    pieces: [slope('top', [0, 10], [2.8, 9.4]), henOn([0, 10], [2.8, 9.4], 0.9), block('post', 2.6, 3, 6), block('far', 8.2, 8.6, 6.6), block('stand', 5.5, 7.9, 1.6), nest(5.5, 7.9, 1.6)],
    lose: [onFloor],
    lost,
    noDraw: [wire(0, 3.1, 9.2, 11.6), wire(5.3, 8.1, 1.6, 3.8)],
    kits: [{ ink: 'normal', metres: 3, wire: noLid(5.3, 8.1) }, { ink: 'normal', metres: 7 }],
  }),
  makeBoard('drop', {
    title: 'Long way down',
    pieces: [
      slope('top', [0, 11.4], [3, 10.6]), henOn([0, 11.4], [3, 10.6], 0.9), block('left', 3, 3.4, 5), block('right', 8.6, 9, 7),
      nest(5, 6.6, 0.8), block('stand', 5, 6.6, 0.8),
    ],
    lose: [onFloor],
    lost,
    noDraw: [wire(0, 3.3, 10.4, 13), wire(4.8, 6.8, 0.8, 3)],
    kits: [{ ink: 'normal', metres: 4, wire: noLid(4.8, 6.8) }, { ink: 'normal', metres: 5.5 }],
  }),
  makeBoard('belt', {
    title: 'Slow ride',
    pieces: [
      { id: 'belt', shape: { kind: 'box', w: 5.6, h: 0.4 }, x: 2.8, y: 6.8, fixed: true, belt: 1.2 }, hen(0.9, 7),
      block('stand', 6.8, 9, 0.8), nest(6.8, 9, 0.8),
    ],
    lose: [onFloor],
    lost,
    noDraw: [wire(0, 2.1, 7, 8.8), wire(6.6, 9.2, 0.8, 3)],
    kits: [{ ink: 'normal', metres: 4, wire: noLid(6.6, 9.2) }, { ink: 'normal', metres: 5 }],
  }),
  makeBoard('bounce', {
    title: 'Spring clean',
    pieces: [slope('top', [0, 10.4], [2.4, 9.7]), henOn([0, 10.4], [2.4, 9.7], 0.8), block('step', 2.6, 5, 4), nest(5.8, 8.4, 1), block('stand', 5.8, 8.4, 1), block('far', 9.2, 10, 5)],
    lose: [onFloor],
    lost,
    noDraw: [wire(0, 2.7, 9.6, 12), wire(5.6, 8.6, 1, 3.4)],
    kits: [{ ink: 'bouncy', metres: 3.5, wire: noLid(5.6, 8.6) }, { ink: 'bouncy', metres: 6 }],
  }),
  makeBoard('wind', {
    title: 'Fair wind',
    pieces: [
      shelf('perch', 0, 3.4, 8), ridge('left', 1.4, 8, 0.02), { id: 'fan', shape: { kind: 'box', w: 0.6, h: 1.2 }, x: 0.4, y: 8.6, fixed: true, wind: { reach: 6, push: 9 } }, hen(2, 8),
      block('post', 4.9, 5.3, 5), nest(6, 8.4, 1), block('stand', 6, 8.4, 1),
    ],
    lose: [onFloor],
    lost,
    noDraw: [wire(0, 3, 8, 9.8), wire(5.8, 8.6, 1, 3.2)],
    kits: [{ ink: 'normal', metres: 3, wire: noLid(5.8, 8.6) }, { ink: 'normal', metres: 6 }],
  }),
  makeBoard('stone', {
    title: 'Stepping stone',
    pieces: [slope('top', [0, 7.6], [2.4, 6.9]), henOn([0, 7.6], [2.4, 6.9], 0.8), block('post', 3.6, 4, 4), block('stand', 4, 6.4, 0.8), nest(4, 6.4, 0.8)],
    lose: [onFloor],
    lost,
    noDraw: [wire(0, 2.7, 6.8, 9.4), wire(4, 6.6, 0.8, 3)],
    kits: [{ ink: 'normal', metres: 3, wire: noLid(4, 6.6) }, { ink: 'normal', metres: 7 }],
  }),
];

/** A board with left and right changed places, for the second of the two rounds on it. */
export function flipped(board: DuoBoard): DuoBoard {
  const [fox, hen] = board.kits.map((kit) => ({ ...kit, ...(kit.wire && { wire: mirrored({ ...board.level, noDraw: kit.wire }).noDraw }) }));
  return { ...board, level: mirrored(board.level), kits: [fox, hen] };
}

const turned: DuoBoard[] = [];
/** The same board every time, as a new one would begin the round again. */
export const flippedBoard = (at: number): DuoBoard => (turned[at] ??= flipped(VERSUS[at]));
