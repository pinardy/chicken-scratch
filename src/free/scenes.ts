import { CATALOG, type Kind } from '../editor/catalog';
import type { LevelDef, PieceDef, Rect } from '../game/types';
import { blank } from './toys';

/** Ready-made boards to start messing about on. */
export interface Scene {
  id: string;
  title: string;
  level: LevelDef;
}

type Placed = [kind: Kind, x: number, y: number, more?: Partial<PieceDef>];

const scene = (id: string, title: string, view: number, placed: Placed[], water?: Rect[]): Scene => ({
  id,
  title,
  level: {
    ...blank(view),
    pieces: placed.map(([kind, x, y, more], i) => ({ id: `p${i}`, x, y, ...CATALOG[kind].make(), ...more })),
    ...(water ? { water } : {}),
  },
});

const onTheMoon = (s: Scene): Scene => ({ ...s, level: { ...s.level, moon: true } });

const upsideDown = (s: Scene, ...upside: Rect[]): Scene => ({ ...s, level: { ...s.level, upside } });

const shelf = (w: number): Partial<PieceDef> => ({ shape: { kind: 'box', w, h: 0.3 } });
const mat = (w: number, spring: number, angle?: number): Partial<PieceDef> => ({ shape: { kind: 'box', w, h: 0.5 }, spring, ...(angle ? { angle } : {}) });

export const SCENES: Scene[] = [
  scene('trampolines', 'Trampoline park', 11, [
    ['trampoline', 1.7, 0.6, mat(2.6, 7, -12)],
    ['trampoline', 5, 0.25, mat(2.6, 5)],
    ['trampoline', 8.3, 0.6, mat(2.6, 7, 12)],
    ['trampoline', 5, 5.5, mat(1.8, 3)],
    ['hen', 1.6, 9],
    ['chick', 4.8, 11],
    ['hen', 8.5, 10.5],
    ['egg', 5.2, 8.2],
    ['hay', 5.3, 2.4],
  ]),
  scene(
    'pond',
    'Pond',
    23,
    [
      ['bucket', 2.4, 4.4, { shape: { kind: 'cup', w: 1.9, h: 1.2, t: 0.12 }, metal: undefined, skin: 'plank', density: 0.4 }],
      ['chick', 2.4, 5.2],
      ['shelf', 8.4, 6, shelf(3.2)],
      ['hen', 7.6, 6.6],
      ['hen', 9, 6.6],
      ['plank', 5.6, 4.6, { shape: { kind: 'plank', w: 2.8, h: 0.24 } }],
      ['hay', 5.6, 5.4],
      ['shelf', 1.2, 9.2, { ...shelf(2.4), angle: -12 }],
      ['cannonball', 0.7, 9.9],
    ],
    [{ x: 0, y: 0, w: 10, h: 4 }],
  ),
  scene('hill', 'Windy hill', 5, [
    ['slope', 2.6, 1.6, { shape: { kind: 'poly', points: [[-2.6, -1.6], [2.6, -1.6], [-2.6, 1.6]] } }],
    ['hen', 0.7, 3.4],
    ['chick', 1.8, 2.9],
    ['fan', 7.2, 0.35, { shape: { kind: 'box', w: 0.7, h: 2.2 }, angle: 90, wind: { reach: 8, push: 16 } }],
    ['fan', 0.35, 9.5, { shape: { kind: 'box', w: 0.7, h: 2 }, wind: { reach: 7, push: 9 } }],
    ['shelf', 3, 8.2, shelf(3.4)],
    ['hay', 3.4, 8.8],
    ['chick', 2.2, 8.7],
    ['basket', 9, 5.6, { shape: { kind: 'cup', w: 1.8, h: 1.2, t: 0.2 } }],
  ]),
  scene('magnets', 'Scrapyard', 31, [
    ['magnet', 5, 11.2],
    ['magnet', 9.2, 5.5, { magnet: { reach: 4.5, pull: 28 } }],
    ['cannonball', 1.4, 3.6],
    ['cannonball', 2.4, 3.6],
    ['shelf', 1.9, 3, shelf(3)],
    ['weight', 5, 0.4],
    ['bucket', 7, 0.65],
    ['hen', 7, 0.7],
    ['crate', 3.6, 0.6],
    ['crate', 3.6, 1.8],
    ['chick', 3.6, 2.8],
  ]),
  scene('power', 'Power station', 11, [
    ['battery', 5, 0.35],
    ['bulb', 8.6, 0.4],
    ['bulb', 1, 5.1],
    ['shelf', 1.2, 4.55, shelf(2.4)],
    ['fan', 0.35, 1.3, { shape: { kind: 'box', w: 0.7, h: 1.8 }, wired: true }],
    ['hen', 2.2, 0.45],
    ['magnet', 5, 8.4, { wired: true }],
    ['bucket', 6.6, 0.65],
    ['cannonball', 3.4, 0.45],
    ['battery', 8.6, 8.35],
    ['shelf', 8.6, 7.85, shelf(2.8)],
    ['chick', 7.6, 8.3],
  ]),
  scene('foxes', 'Fox trouble', 47, [
    ['fox', 2, 0.53, { patrol: { to: 8 }, faces: undefined }],
    ['fox', 7.8, 6.68, { patrol: { to: 5 }, faces: undefined, shape: { kind: 'fox', w: 1.2 } }],
    ['shelf', 6.6, 6.1, shelf(5)],
    ['hen', 1.4, 5],
    ['hen', 4.6, 9],
    ['chick', 5.8, 9.4],
    ['chick', 8.6, 3],
    ['chick', 3.4, 4],
    ['corn', 9.2, 1.2],
    ['corn', 1.2, 8.2],
    ['trampoline', 0.9, 2.6, mat(1.5, 4)],
  ]),
  scene('crash', 'Crash site', 59, [
    ['crate', 5.2, 0.6],
    ['crate', 6.45, 0.6],
    ['crate', 7.7, 0.6],
    ['crate', 5.8, 1.8],
    ['crate', 7.1, 1.8],
    ['crate', 6.45, 3],
    ['egg', 6.45, 3.95],
    ['seesaw', 2.6, 1.6, { pivot: [2.6, 1.6], angle: 18 }],
    ['chick', 0.9, 1.6],
    ['weight', 3.9, 10],
    ['shelf', 4.4, 9.2, shelf(2)],
    ['cannonball', 5.1, 9.8],
  ]),
  onTheMoon(
    scene('moon', 'Moon base', 71, [
      ['fan', 8.4, 0.35, { shape: { kind: 'box', w: 0.7, h: 2.4 }, angle: 90, wind: { reach: 13, push: 5 } }],
      ['trampoline', 1.6, 0.5, mat(2.4, 8, -8)],
      ['shelf', 4.6, 6, shelf(2.6)],
      ['hen', 1.4, 5],
      ['hen', 8.3, 2.4],
      ['chick', 4.2, 6.7],
      ['egg', 5.2, 6.7],
      ['hay', 4.8, 0.5],
      ['cannonball', 4.9, 11],
    ]),
  ),
  upsideDown(
    scene('topsy', 'Topsy-turvy', 83, [
      ['shelf', 2.2, 6.4, { ...shelf(3.6), angle: -9 }],
      ['hen', 1.2, 7.2],
      ['chick', 3, 0.35],
      ['trampoline', 8.4, 10.6, mat(2.4, 5, 180)],
      ['hen', 8.3, 3],
      ['shelf', 6.2, 8.4, shelf(1.2)],
      ['chick', 6.1, 3.6],
      ['hay', 7.2, 13],
      ['basket', 3.4, 12.2, { shape: { kind: 'cup', w: 1.8, h: 1.2, t: 0.2 } }],
      ['egg', 1.4, 0.4],
    ]),
    { x: 5, y: 1.5, w: 5, h: 10 },
  ),
  scene('worlds', 'Little worlds', 97, [
    ['planet', 3, 8.2, { shape: { kind: 'ball', r: 1.2 }, planet: { reach: 2.8, pull: 14 } }],
    ['planet', 7, 5.4, { shape: { kind: 'ball', r: 1.6 }, planet: { reach: 3, pull: 20 } }],
    ['hen', 3.1, 9.9],
    ['chick', 1.7, 7.2],
    ['hen', 7.4, 3.35],
    ['chick', 5.2, 6.3],
    ['hay', 4.5, 12.4],
    ['cannonball', 1.6, 12.6],
    ['egg', 8.6, 0.4],
    ['trampoline', 3, 0.4, mat(2.4, 7, -6)],
  ]),
  scene('empty', 'Empty yard', 2, []),
];
