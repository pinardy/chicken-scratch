import { PolygonShape, Vec2 } from 'planck';
import type { Body } from 'planck';
import type { PieceDef, ShapeDef, Vec } from './types';

/** What the goat (goat.ts), the crow (crow.ts), the pig (pig.ts), the dog and the sheep (herd.ts) look like, for the engine and the painters alike. */

/** How tall they are, for each metre of their length. */
const TALL = { goat: 0.85, crow: 0.7, pig: 0.6, dog: 0.7, sheep: 0.7 };
export type AnimalShape = Extract<ShapeDef, { kind: 'goat' | 'crow' | 'pig' | 'dog' | 'sheep' }>;

export const isAnimal = (s: ShapeDef): s is AnimalShape => s.kind === 'goat' || s.kind === 'crow' || s.kind === 'pig' || s.kind === 'dog' || s.kind === 'sheep';
/** A dog who is asleep. He is no sheepdog then: herd.ts has nothing to do with him, but for his shape. */
export const isAsleep = ({ shape, naps, herds }: PieceDef): boolean => shape.kind === 'dog' && naps !== undefined && herds === undefined;
export const animalHeight = ({ kind, w }: AnimalShape): number => TALL[kind] * w;

/** Which way they look: a goat wherever he is told to, and a crow to where he takes things. */
export const facing = ({ faces, drops, x }: PieceDef): 1 | -1 => ((drops ? drops[0] < x : faces === 'left') ? -1 : 1);

// Convex parts of animals one unit long, centred, facing right.

/** The head comes last, as the painter lowers it. */
const GOAT_PARTS: Vec[][] = [
  // Tail.
  [[-0.42, 0.02], [-0.36, 0.1], [-0.43, 0.2], [-0.5, 0.17]],
  // Body, with a flat back to stand on.
  [[-0.42, -0.06], [-0.34, -0.15], [0.14, -0.15], [0.23, -0.02], [0.2, 0.12], [-0.36, 0.12], [-0.42, 0.06]],
  // Hind and front legs.
  [[-0.41, -0.08], [-0.37, -0.425], [-0.26, -0.425], [-0.22, -0.12]],
  [[0.03, -0.12], [0.06, -0.425], [0.17, -0.425], [0.2, -0.1]],
  // Neck.
  [[0.06, 0.12], [0.18, -0.07], [0.33, 0.12], [0.3, 0.24], [0.2, 0.26]],
];
const GOAT_HEAD: Vec[][] = [
  // Head, with the muzzle to the right, and the beard.
  [[0.2, 0.2], [0.28, 0.07], [0.44, 0.02], [0.5, 0.06], [0.49, 0.13], [0.37, 0.26], [0.24, 0.28]],
  [[0.38, -0.09], [0.44, 0.03], [0.32, 0.07]],
  // Horns, swept back.
  [[0.21, 0.25], [0.33, 0.25], [0.27, 0.35], [0.19, 0.4]],
  [[0.27, 0.32], [0.2, 0.4], [0.08, 0.425], [0.17, 0.33]],
];

/** A stub of a branch, which is there all the time. */
const PERCH_PARTS: Vec[][] = [
  [[-0.4, -0.35], [0.38, -0.35], [0.42, -0.3], [0.38, -0.25], [-0.4, -0.25]],
];
/** The crow on it: tail, body, head, beak and legs. */
const CROW_PARTS: Vec[][] = [
  [[-0.5, -0.2], [-0.4, -0.23], [-0.14, -0.1], [-0.2, 0.06], [-0.48, -0.12]],
  [[-0.24, 0], [-0.16, -0.14], [0, -0.19], [0.14, -0.13], [0.23, 0.02], [0.2, 0.15], [0.02, 0.13]],
  [[0.08, 0.16], [0.12, 0.08], [0.24, 0.05], [0.33, 0.13], [0.33, 0.25], [0.25, 0.33], [0.15, 0.32], [0.08, 0.25]],
  [[0.31, 0.24], [0.3, 0.12], [0.44, 0.12], [0.5, 0.15], [0.42, 0.21]],
  [[-0.03, -0.25], [0.1, -0.25], [0.08, -0.15], [-0.01, -0.15]],
];

/** The pig: tail, belly and feet in one, both halves of the barrel with a hollow back to ride on, head, ear and snout. His back is the same both ways round, so a rider can stay when he turns. */
const PIG_PARTS: Vec[][] = [
  [[-0.41, 0.02], [-0.37, 0.1], [-0.43, 0.17], [-0.5, 0.13], [-0.48, 0.05]],
  [[-0.22, -0.3], [0.22, -0.3], [0.38, -0.14], [0.3, -0.08], [-0.3, -0.08], [-0.38, -0.14]],
  [[-0.42, 0], [-0.38, -0.13], [-0.3, -0.18], [0, -0.19], [0, 0.08], [-0.28, 0.2], [-0.39, 0.13]],
  [[0, -0.19], [0.3, -0.18], [0.36, -0.08], [0.36, 0.12], [0.28, 0.2], [0, 0.08]],
  [[0.2, 0.04], [0.28, -0.09], [0.41, -0.1], [0.45, -0.03], [0.42, 0.12], [0.35, 0.21], [0.27, 0.2]],
  [[0.27, 0.17], [0.37, 0.12], [0.44, 0.2], [0.41, 0.3], [0.3, 0.27]],
  [[0.4, -0.09], [0.48, -0.09], [0.5, -0.05], [0.5, 0.03], [0.48, 0.07], [0.41, 0.09]],
];

/** The dog: tail, belly and feet in one, which is cut away at the front so that they get up a step, back, neck, head, muzzle and the ear he pricks up. */
const DOG_PARTS: Vec[][] = [
  [[-0.35, -0.04], [-0.32, 0.05], [-0.44, 0.17], [-0.5, 0.12], [-0.47, 0]],
  [[-0.18, -0.35], [0.18, -0.35], [0.46, -0.07], [0.32, 0], [-0.32, 0], [-0.46, -0.07]],
  [[-0.38, -0.1], [-0.3, -0.17], [0.28, -0.17], [0.36, -0.06], [0.32, 0.08], [-0.3, 0.08], [-0.37, 0.02]],
  [[0.13, 0.07], [0.3, -0.08], [0.37, 0.08], [0.32, 0.2], [0.22, 0.2]],
  [[0.21, 0.14], [0.3, 0.07], [0.42, 0.08], [0.41, 0.2], [0.34, 0.28], [0.24, 0.27]],
  [[0.38, 0.08], [0.48, 0.09], [0.5, 0.14], [0.4, 0.21]],
  [[0.2, 0.23], [0.3, 0.26], [0.25, 0.35], [0.2, 0.34]],
];

/** The dog asleep: body and paws in one, the tail curled round, and the head down on his paws. As far down as when he stands, but less than half as high. */
const SLEEPER_PARTS: Vec[][] = [
  [[-0.44, -0.35], [0.22, -0.35], [0.3, -0.2], [0.22, -0.05], [0, 0.02], [-0.24, 0.04], [-0.4, -0.04], [-0.47, -0.2]],
  [[-0.5, -0.35], [-0.4, -0.35], [-0.4, -0.2], [-0.5, -0.27]],
  [[0.17, -0.18], [0.24, -0.35], [0.46, -0.35], [0.5, -0.31], [0.49, -0.24], [0.37, -0.11], [0.26, -0.08]],
];

/** The sheep: belly and feet in one, both halves of its fleece, which is hollow enough on top to lie on, and the head. */
const SHEEP_PARTS: Vec[][] = [
  [[-0.18, -0.35], [0.18, -0.35], [0.46, -0.07], [0.3, 0], [-0.3, 0], [-0.46, -0.07]],
  [[-0.5, 0.04], [-0.45, -0.12], [-0.32, -0.21], [0, -0.22], [0, 0.22], [-0.26, 0.31], [-0.42, 0.22]],
  [[0, -0.22], [0.28, -0.21], [0.38, -0.08], [0.38, 0.14], [0.26, 0.31], [0, 0.22]],
  [[0.26, 0.04], [0.32, -0.1], [0.45, -0.13], [0.5, -0.07], [0.47, 0.1], [0.4, 0.24], [0.28, 0.24]],
];

const sized = (parts: Vec[][], w: number, dir: 1 | -1): Vec[][] =>
  parts.map((part) => {
    const pts = part.map(([x, y]): Vec => [x * w * dir, y * w]);
    // The painter needs every part wound the same way, and mirroring reverses that.
    return dir === 1 ? pts : pts.reverse();
  });

export const goatParts = (w: number, dir: 1 | -1) => ({ trunk: sized(GOAT_PARTS, w, dir), head: sized(GOAT_HEAD, w, dir) });
export const pigParts = (w: number, dir: 1 | -1) => sized(PIG_PARTS, w, dir);
export const dogParts = (w: number, dir: 1 | -1) => sized(DOG_PARTS, w, dir);
export const sleeperParts = (w: number, dir: 1 | -1) => sized(SLEEPER_PARTS, w, dir);
export const sheepParts = (w: number, dir: 1 | -1) => sized(SHEEP_PARTS, w, dir);
export const crowParts = (w: number, dir: 1 | -1) => ({ perch: sized(PERCH_PARTS, w, dir), bird: sized(CROW_PARTS, w, dir) });

/** All of an animal as it sits or stands there before anything has happened. */
export function animalParts(def: PieceDef): Vec[][] {
  const { shape } = def;
  if (!isAnimal(shape)) return [];
  if (shape.kind === 'pig') return pigParts(shape.w, facing(def));
  if (shape.kind === 'dog') return (isAsleep(def) ? sleeperParts : dogParts)(shape.w, facing(def));
  if (shape.kind === 'sheep') return sheepParts(shape.w, facing(def));
  return Object.values((shape.kind === 'goat' ? goatParts : crowParts)(shape.w, facing(def))).flat();
}

/** What marks the fixtures of the crow himself, who comes and goes. The perch stays. */
export const BIRD = 'crow';

export function shapeAnimal(body: Body, def: PieceDef, mat: { friction: number; restitution: number }): void {
  const perch = def.shape.kind === 'crow' ? PERCH_PARTS.length : Infinity;
  animalParts(def).forEach((pts, i) => {
    body.createFixture({ shape: new PolygonShape(pts.map(([x, y]) => new Vec2(x, y))), friction: mat.friction, restitution: mat.restitution, ...(i >= perch && { userData: BIRD }) });
  });
}
