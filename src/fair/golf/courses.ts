import { mirrored } from '../../game/daily/twist';
import type { LevelDef, PieceDef } from '../../game/types';
import { hen, henOn, nest, ridge, slope, sunk, turf } from './pieces';
import { parOf, type CourseId } from './score';

interface Plan extends Partial<LevelDef> {
  title: string;
  hint: string;
  pieces: PieceDef[];
  /** Every hole is laid out from left to right in here. These are played from right to left. */
  flip?: true;
}

/** What a hole must cost is in score.ts, as the clubhouse and the hub want to know that without the courses. */
const hole =
  (course: CourseId) =>
  ({ flip, ...plan }: Plan, i: number): LevelDef => {
    const level: LevelDef = {
      id: `golf-${course}-${i + 1}`,
      hole: i + 1,
      difficulty: 'medium',
      goal: 'Get the hen into the nest.',
      win: [{ type: 'inZone', a: 'hen', zone: 'nest.inside' }],
      hold: 0.8,
      // Neither is ever shown. The ink is what counts, and a bonus for ink has the game keep track of it.
      par: { time: 99, shapes: 99 },
      bonus: { type: 'ink', max: parOf(course, i) / 10 },
      ...plan,
    };
    return flip ? mirrored(level) : level;
  };

const FRONT: Plan[] = [
  {
    title: 'Off the tee',
    hint: 'She won’t go by herself. A slanted line that falls onto her gives her a shove, and the higher it starts, the harder it hits.',
    pieces: [turf('tee', 0, 3.1, 5), ridge('ridge', 2.7, 5, 0.02), hen(1.9, 5), slope('fairway', [3.1, 2.4], [6.6, 2], 0.6), ...sunk(6.6, 2), turf('rough', 8.6, 10, 2.6)],
  },
  {
    title: 'Water hazard',
    hint: 'Left alone she drops into the pond. A tall line that falls on her tail as she rolls off sends her further.',
    pieces: [turf('bank', 0, 0.4, 7), slope('tee', [0.4, 7], [3.2, 6]), henOn([0.4, 7], [3.2, 6], 0.7), turf('green', 5.3, 6.3, 4.6), ...sunk(6.3, 4.6), turf('rough', 8.3, 10, 4.6)],
    water: [{ x: 0.4, y: 0, w: 4.9, h: 2.4 }],
    lose: [{ type: 'below', a: 'hen', y: 2 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Dogleg',
    flip: true,
    hint: 'She comes off the last slope too fast and sails past the nest. Stand something behind it, or slow her down on the way.',
    pieces: [slope('top', [0, 10.8], [6.8, 10]), henOn([0, 10.8], [6.8, 10], 1), slope('low', [4.6, 5.5], [10, 6.6]), turf('rough', 4.7, 10, 2.4), ...sunk(2.7, 2.4), turf('edge', 2.3, 2.7, 2.4)],
    water: [{ x: 0, y: 0, w: 2.3, h: 2 }],
    lose: [{ type: 'below', a: 'hen', y: 1.4 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Rabbit hole',
    hint: 'The burrow beside her comes out next to the nest. Shove her that way.',
    pieces: [
      turf('tee', 1.4, 4, 5), turf('warren', 0, 1.4, 4.5),
      ridge('left', 1.9, 5, 0.02),
      ridge('right', 3.4, 5, 0.02),
      hen(2.65, 5),
      { id: 'in', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 0.7, y: 4.78, fixed: true, burrow: { to: 'out' } },
      turf('green', 6.9, 8, 3), ...sunk(8, 3),
      { id: 'out', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 7.4, y: 3.3, angle: -20, fixed: true, burrow: { to: 'in' } },
    ],
    water: [{ x: 4, y: 0, w: 2.9, h: 2.4 }],
    lose: [{ type: 'below', a: 'hen', y: 1.4 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Following wind',
    hint: 'The wind carries her right over the nest. Hold her up a little and she drops into it.',
    pieces: [
      turf('tee', 0, 4.6, 6),
      { id: 'fan', shape: { kind: 'box', w: 0.6, h: 1.2 }, x: 0.4, y: 6.6, fixed: true, wind: { reach: 5, push: 9 } },
      hen(2, 6),
      ...sunk(5.4, 2.6), turf('near', 4.6, 5.4, 2.6), turf('far', 7.4, 7.9, 2.6),
    ],
    water: [{ x: 7.9, y: 0, w: 2.1, h: 2 }],
    lose: [{ type: 'below', a: 'hen', y: 1.4 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Fox in the rough',
    flip: true,
    hint: 'She lands right in front of the fox. Shove her on the tee and she flies over it, or build a bridge.',
    pieces: [
      slope('tee', [0, 5.6], [3, 5]), henOn([0, 5.6], [3, 5], 0.8),
      turf('fairway', 3, 6.9, 1.6), ...sunk(6.9, 1.6), turf('back', 8.9, 10, 1.6),
      { id: 'fox', shape: { kind: 'fox', w: 1.5 }, x: 5.6, y: 2.095, patrol: { to: 3.9 } },
    ],
  },
  {
    title: 'Spring fairway',
    hint: 'She only just misses the green. Hurry her along on the tee and the trampoline throws her further.',
    pieces: [
      slope('tee', [0, 6.6], [2, 6.3]), henOn([0, 6.6], [2, 6.3], 0.7),
      turf('pit', 0, 3.2, 1),
      { id: 'mat', shape: { kind: 'box', w: 2.6, h: 0.5 }, x: 4.5, y: 1, fixed: true, spring: 7 },
      turf('cliff', 5.8, 7.8, 4), slope('green', [5.8, 4.3], [7.8, 5.4]), ...sunk(7.8, 5.4), turf('back', 9.8, 10, 6.4),
    ],
  },
  {
    title: 'Tipping point',
    flip: true,
    hint: 'She sits on the low end of the beam. Drop something on the high end and it tips her out.',
    pieces: [
      { id: 'fulcrum', shape: { kind: 'poly', points: [[-0.5, 0], [0.5, 0], [0, 0.8]] }, x: 3.2, y: 3, fixed: true },
      turf('mound', 2.5, 3.9, 3),
      { id: 'beam', shape: { kind: 'plank', w: 5, h: 0.2 }, x: 3.974, y: 4.065, angle: 12, pivot: [3.2, 3.9], pivotLimit: 12, pivotFriction: 3, skin: 'plank' },
      turf('stop', 0.9, 1.4, 4.2),
      henOn([1.5, 3.65], [6.4, 4.69], 0.5),
      ...sunk(7.1, 1.8), turf('near', 6.7, 7.1, 1.8), turf('back', 9.1, 10, 1.8),
    ],
    water: [{ x: 3.9, y: 0, w: 2.8, h: 1.2 }],
  },
  {
    title: 'The old mill',
    hint: 'It is all about when she gets to the mill. A shove on the tee, and it carries her over the top.',
    pieces: [
      slope('tee', [0, 6], [2.4, 5.5]), henOn([0, 6], [2.4, 5.5], 0.7),
      turf('fairway', 0, 7, 2), ...sunk(7, 2), turf('back', 9, 10, 2),
      { id: 'mill', shape: { kind: 'mill', r: 1.8, sails: 4 }, x: 4.9, y: 4.4, turn: -68, fixed: true },
      ridge('ridge', 6.5, 2, 0.3, 0.4),
    ],
  },
];

const BACK: Plan[] = [
  {
    title: 'Against the grain',
    hint: 'The belt brings her back. Drop something tall behind her so that she has the speed to get across, or keep her off it.',
    pieces: [
      slope('tee', [0, 6.4], [3, 5.6]), henOn([0, 6.4], [3, 5.6], 0.8),
      { id: 'belt', shape: { kind: 'box', w: 3.6, h: 0.5 }, x: 4.8, y: 3.25, fixed: true, belt: -2 },
      turf('green', 6.6, 7.3, 3.5), ...sunk(7.3, 3.5), turf('back', 9.3, 10, 3.5),
    ],
    water: [{ x: 0, y: 0, w: 6.6, h: 1.6 }],
    lose: [{ type: 'below', a: 'hen', y: 1.2 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Island green',
    flip: true,
    hint: 'She flies right over the island. Slow her down on the tee.',
    pieces: [slope('tee', [0, 9], [4, 7.4]), henOn([0, 9], [4, 7.4], 1), nest(4.46, 3), turf('island', 4.66, 6.26, 1.7)],
    water: [{ x: 0, y: 0, w: 10, h: 1.6 }],
    lose: [{ type: 'below', a: 'hen', y: 1.2 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Fox under the gap',
    hint: 'The gap is a little too wide for her. Drop a line across it, or shove her off faster. The burrow does the rest.',
    pieces: [
      slope('tee', [0, 9.7], [3, 8.95]), henOn([0, 9.7], [3, 8.95], 0.8),
      turf('ledge', 4.85, 5.9, 8.2, 7.7),
      { id: 'hole', shape: { kind: 'box', w: 1.5, h: 0.5 }, x: 6.65, y: 7.95, fixed: true, burrow: { to: 'way-out' } },
      turf('stop', 7.4, 7.7, 9.4, 7.7),
      { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 3.4, y: 0.528, fixed: true },
      turf('wall', 4.85, 5.05, 7.7),
      { id: 'way-out', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 5.7, y: 2, angle: -20, fixed: true, burrow: {} },
      ...sunk(7, 1.6), turf('back', 9, 10, 1.6),
    ],
  },
  {
    title: 'Updraft',
    flip: true,
    hint: 'The wind throws her over the nest. Get her into it a little faster or slower, or give her something to bump into.',
    pieces: [
      slope('tee', [0, 4.4], [3, 3.8]), henOn([0, 4.4], [3, 3.8], 0.8),
      { id: 'fan', shape: { kind: 'box', w: 0.6, h: 2 }, x: 3.4, y: 0.6, angle: 75, fixed: true, wind: { reach: 9, push: 26 } },
      turf('front', 5.2, 6.2, 2.6), ...sunk(6.2, 2.6), turf('rim', 8.2, 8.5, 2.6),
    ],
    water: [{ x: 8.5, y: 0, w: 1.5, h: 1.8 }],
    lose: [{ type: 'below', a: 'hen', y: 1.2 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Chip shot',
    hint: 'The trampoline throws her too far. Change her pace on the tee and she comes down somewhere else.',
    pieces: [
      slope('tee', [0, 9], [2.6, 8.4]), henOn([0, 9], [2.6, 8.4], 0.7),
      { id: 'mat', shape: { kind: 'box', w: 2.6, h: 0.5 }, x: 4.1, y: 1.5, angle: -4, fixed: true, spring: 5 },
      turf('green', 6.2, 6.5, 3), ...sunk(6.5, 3), turf('rim', 8.5, 8.75, 3),
    ],
    water: [{ x: 8.75, y: 0, w: 1.25, h: 2 }],
    lose: [{ type: 'below', a: 'hen', y: 1.4 }],
    lost: 'The hen went for a swim.',
  },
  {
    title: 'Miller’s lift',
    flip: true,
    hint: 'The mill carries her over, but she stops at the ridge. Get her there at another moment, or help her across it.',
    pieces: [
      slope('tee', [0, 6.9], [2.2, 6.5]), henOn([0, 6.9], [2.2, 6.5], 0.7),
      { id: 'mill', shape: { kind: 'mill', r: 2.2, sails: 4 }, x: 4.3, y: 4.8, turn: -40, fixed: true },
      turf('green', 5.6, 7.4, 2.2), ridge('ridge', 6.9, 2.2, 0.35), ...sunk(7.4, 2.2), turf('back', 9.4, 10, 2.2),
    ],
  },
  {
    title: 'Gatekeeper',
    hint: 'The gate stays open for as long as something lies on the button. It takes a line of a good metre.',
    pieces: [
      slope('tee', [0, 7.2], [6, 6.9]), henOn([0, 7.2], [6, 6.9], 0.8),
      { id: 'gate', shape: { kind: 'box', w: 0.4, h: 2 }, x: 4.4, y: 7.95, fixed: true, gate: { to: [4.4, 10] } },
      turf('stand', 0.6, 2.6, 3.05, 2.75),
      { id: 'button', shape: { kind: 'box', w: 1.2, h: 0.3 }, x: 1.6, y: 3.2, fixed: true, button: { opens: 'gate', load: 1.3 } },
      turf('front', 5.2, 6.9, 2), ...sunk(6.9, 2), turf('back', 8.9, 10, 2),
    ],
  },
  {
    title: 'Clubhouse crates',
    hint: 'She is too light for the crate. Drop something long on it from high up, before she gets there.',
    pieces: [
      slope('tee', [0, 8], [3, 7.2]), henOn([0, 8], [3, 7.2], 0.8),
      { id: 'crate', shape: { kind: 'box', w: 2, h: 1 }, x: 6, y: 3.1, fixed: true, breaks: 9 },
      ...sunk(5, 2.6), turf('left', 3, 5, 2.6), turf('right', 7, 7.6, 2.6),
    ],
    water: [{ x: 7.6, y: 0, w: 2.4, h: 2 }],
  },
  {
    title: 'Home green',
    flip: true,
    hint: 'She comes back down the slope a little too slow to clear the pond. A shove helps, and so does a bridge.',
    pieces: [
      slope('tee', [0, 10.6], [2.6, 10]), henOn([0, 10.6], [2.6, 10], 0.7),
      { id: 'belt', shape: { kind: 'box', w: 3.6, h: 0.5 }, x: 5.6, y: 7.6, fixed: true, belt: 2 },
      slope('low', [6, 3.8], [10, 4.6]),
      turf('edge', 0, 0.8, 1.6), ...sunk(0.8, 1.6), turf('front', 2.8, 3.4, 1.6), turf('far', 6.2, 10, 1.6)
    ],
    water: [{ x: 3.4, y: 0, w: 2.8, h: 1.2 }],
    lose: [{ type: 'below', a: 'hen', y: 0.9 }],
    lost: 'The hen went for a swim.',
  },
];

export const COURSES: Record<CourseId, readonly LevelDef[]> = { front: FRONT.map(hole('front')), back: BACK.map(hole('back')) };
