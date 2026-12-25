import type { ShapeDef } from './types';

/** How tall the goat and the crow are, for each metre of their length. */
const TALL = { goat: 0.85, crow: 0.7 };
export type AnimalShape = Extract<ShapeDef, { kind: 'goat' | 'crow' }>;

export const isAnimal = (s: ShapeDef): s is AnimalShape => s.kind === 'goat' || s.kind === 'crow';
export const animalHeight = ({ kind, w }: AnimalShape): number => TALL[kind] * w;
