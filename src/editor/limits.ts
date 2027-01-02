import { BOARD_H, BOARD_W } from '../game/types';

/**
 * What a player-made level may contain. The validator, the link format and the editor's controls all
 * read these tables, so what can be built, shared and opened are always the same thing.
 */

/** How many of each thing. Enough for a rich level, few enough for a cheap phone to simulate. */
export const MOST = {
  pieces: 40,
  fans: 4,
  foxes: 4,
  magnets: 4,
  burrows: 6,
  belts: 8,
  mills: 4,
  fires: 4,
  followers: 6,
  slings: 2,
  snips: 4,
  carts: 3,
  lamps: 4,
  lifts: 6,
  rockets: 6,
  goats: 3,
  crows: 2,
  batteries: 3,
  bulbs: 6,
  rods: 4,
  mushrooms: 4,
  oneways: 8,
  turnstiles: 4,
  hatching: 6,
  hives: 2,
  moles: 4,
  pigs: 2,
  vines: 3,
  cans: 3,
  hubs: 6,
  geysers: 4,
  kernels: 12,
  dogs: 2,
  sheep: 5,
  bells: 8,
  tune: 12,
  scales: 3,
  spotlights: 3,
  buds: 4,
  tractors: 2,
  sleepers: 2,
  wands: 3,
  dyers: 4,
  dominoes: 24,
  cannons: 3,
  planets: 4,
  cables: 4,
  gondolas: 3,
  airships: 3,
  whirls: 2,
  silos: 2,
  keys: 4,
  doors: 4,
  cages: 3,
  fireflies: 6,
  blooms: 8,
  jellies: 5,
  walkers: 4,
  bellows: 3,
  inkDrops: 8,
  roosters: 2,
  /** The ones that stand there from the start. The player's own are `NUM.scarecrows`. */
  scarecrows: 3,
  levers: 4,
  /** What one lever can move. */
  leverEnds: 6,
  /** Strings, each with a hen at either end. */
  yokes: 2,
  /** Lines that are there from the start, and the points of each. */
  sketch: 6,
  sketchPoints: 24,
  flip: 4,
  stamps: 8,
  mud: 4,
  zones: 6,
  wire: 8,
  water: 4,
  goals: 6,
  loses: 6,
  corners: 8,
};

/** Longest text, in characters. */
export const TEXT = { title: 40, goal: 140, hint: 240, intro: 140, lost: 80 };

/**
 * The range of every number, and how finely it is kept: `per` is steps per unit. Values are rounded to
 * these steps while editing too, so the level the author solved is exactly the level that is shared.
 *
 * Links store whole steps. `min` and `max` can change; a changed `per` would misread old links.
 */
export interface Num {
  min: number;
  max: number;
  per: number;
}

export const NUM = {
  x: { min: 0, max: BOARD_W, per: 1000 },
  y: { min: 0, max: BOARD_H, per: 1000 },
  angle: { min: -180, max: 180, per: 10 },
  radius: { min: 0.2, max: 1.5, per: 1000 },
  side: { min: 0.05, max: 14, per: 1000 },
  lip: { min: 0, max: 1.5, per: 1000 },
  cupW: { min: 0.8, max: 8, per: 1000 },
  cupH: { min: 0.5, max: 8, per: 1000 },
  cupT: { min: 0.08, max: 0.4, per: 1000 },
  fanH: { min: 0.6, max: 3, per: 1000 },
  foxW: { min: 0.8, max: 3, per: 1000 },
  corner: { min: -7, max: 7, per: 1000 },
  density: { min: 0.05, max: 10, per: 100 },
  friction: { min: 0, max: 2, per: 1000 },
  // A perfect bounce would never come to rest.
  bounce: { min: 0, max: 0.9, per: 100 },
  pivotLimit: { min: 1, max: 180, per: 10 },
  pivotFriction: { min: 0, max: 50, per: 100 },
  reach: { min: 1, max: 14, per: 10 },
  push: { min: 1, max: 40, per: 10 },
  spring: { min: 0.5, max: 12, per: 10 },
  fragile: { min: 0.5, max: 20, per: 10 },
  magnetReach: { min: 1, max: 14, per: 10 },
  /** Negative pushes away. */
  pull: { min: -40, max: 40, per: 10 },
  /** In metres of drawn line. */
  load: { min: 0.1, max: 40, per: 10 },
  breaks: { min: 0.5, max: 20, per: 10 },
  speed: { min: 0.2, max: 4, per: 100 },
  belt: { min: -6, max: 6, per: 100 },
  millR: { min: 0.6, max: 4, per: 1000 },
  sails: { min: 2, max: 6, per: 1 },
  turn: { min: -360, max: 360, per: 1 },
  burns: { min: 0.5, max: 30, per: 10 },
  follows: { min: 0.2, max: 4, per: 100 },
  nerve: { min: 1, max: 5, per: 1 },
  /** Metres per second at full stretch. */
  sling: { min: 4, max: 20, per: 10 },
  snips: { min: 0.5, max: 10, per: 10 },
  lamp: { min: 1, max: 8, per: 10 },
  cartW: { min: 1.4, max: 5, per: 1000 },
  cartH: { min: 0.8, max: 3, per: 1000 },
  /** Pushing less than gravity pulls, a rocket would never leave the ground. */
  rocketPush: { min: 5, max: 60, per: 10 },
  rocketLasts: { min: 0.3, max: 10, per: 10 },
  snaps: { min: 0.5, max: 20, per: 10 },
  melts: { min: 0.5, max: 30, per: 10 },
  goatW: { min: 0.8, max: 3, per: 1000 },
  butts: { min: 2, max: 16, per: 10 },
  crowW: { min: 0.6, max: 2, per: 1000 },
  bulb: { min: 1, max: 8, per: 10 },
  hatches: { min: 0.5, max: 20, per: 10 },
  bees: { min: 1, max: 20, per: 10 },
  moleEvery: { min: 1, max: 10, per: 10 },
  moleKick: { min: 2, max: 16, per: 10 },
  pigW: { min: 0.8, max: 3, per: 1000 },
  trots: { min: 0.3, max: 4, per: 100 },
  /** Metres it can grow. */
  vine: { min: 1, max: 14, per: 10 },
  pours: { min: 0.5, max: 20, per: 10 },
  geyserEvery: { min: 1, max: 20, per: 10 },
  geyserLasts: { min: 0.5, max: 10, per: 10 },
  geyserHigh: { min: 1, max: 13, per: 10 },
  pops: { min: 0.5, max: 20, per: 10 },
  dogW: { min: 1.1, max: 2.5, per: 1000 },
  herds: { min: 0.5, max: 6, per: 100 },
  sheepW: { min: 1.1, max: 2.5, per: 1000 },
  shies: { min: 0.5, max: 6, per: 100 },
  /** Notes of the scale, from the lowest up. */
  bell: { min: 1, max: 8, per: 1 },
  scaleArm: { min: 1, max: 4, per: 10 },
  scaleDrop: { min: 0.5, max: 3, per: 10 },
  /** Metres of light, bounces and all. */
  beam: { min: 2, max: 40, per: 1 },
  bud: { min: 0.2, max: 10, per: 10 },
  tractorW: { min: 1.6, max: 4, per: 1000 },
  /** How deep a sleep, from a light one up. */
  naps: { min: 1, max: 10, per: 10 },
  wandEvery: { min: 0.5, max: 20, per: 10 },
  wandSize: { min: 0.3, max: 1.2, per: 100 },
  /** Which of the colours in paint.ts. */
  colour: { min: 1, max: 4, per: 1 },
  cannonPower: { min: 1, max: 30, per: 10 },
  cannonFuse: { min: 0.3, max: 10, per: 10 },
  /** Planets can be bigger than other balls. Written as `radius` is, so that has to have the same `per`. */
  planetR: { min: 0.4, max: 2.5, per: 1000 },
  planetReach: { min: 1, max: 9, per: 10 },
  planetPull: { min: 1, max: 40, per: 10 },
  /** From the rim of a gondola up to its wheel. */
  hangs: { min: 0.3, max: 3, per: 10 },
  lift: { min: 0.5, max: 10, per: 10 },
  cools: { min: 0, max: 20, per: 10 },
  whirlSpeed: { min: 0, max: 4, per: 100 },
  /** In metres of drawn line, like `load`. */
  whirlLifts: { min: 0.5, max: 40, per: 10 },
  grains: { min: 1, max: 60, per: 1 },
  grainEvery: { min: 0.05, max: 5, per: 100 },
  grainFirst: { min: 0, max: 60, per: 10 },
  /** Which of the signs a key and its lock have. */
  sign: { min: 1, max: 4, per: 1 },
  jelly: { min: 1, max: 10, per: 10 },
  /** Negative is to the left. Nobody walks at 0. */
  walks: { min: -2, max: 2, per: 10 },
  bellowsReach: { min: 1, max: 8, per: 10 },
  bellowsForce: { min: 1, max: 40, per: 10 },
  /** Metres of line in a drop. */
  inkDrop: { min: 0.5, max: 10, per: 10 },
  /** How fast a rival rooster walks, in metres a second. */
  rivalSpeed: { min: 0.2, max: 3, per: 10 },
  /** How far a scarecrow scares, in metres. */
  scarecrowReach: { min: 1, max: 6, per: 10 },
  /** Metres of string between two hens. */
  yokeLength: { min: 0.5, max: 12, per: 10 },
  storm: { min: 2, max: 20, per: 10 },
  /** How long a day or a night is. */
  dayLasts: { min: 1, max: 30, per: 10 },
  /** How far the board can be tipped, in degrees. */
  tip: { min: 5, max: 40, per: 1 },
  floodTo: { min: 0.5, max: 14, per: 1000 },
  floodSpeed: { min: 0.05, max: 3, per: 100 },
  floodAfter: { min: 0, max: 60, per: 10 },
  erasers: { min: 1, max: 6, per: 1 },
  knives: { min: 1, max: 9, per: 1 },
  whistles: { min: 1, max: 9, per: 1 },
  hops: { min: 1, max: 9, per: 1 },

  swaps: { min: 1, max: 9, per: 1 },

  frosts: { min: 1, max: 9, per: 1 },

  /** The ones the player has to put down. */
  scarecrows: { min: 1, max: 4, per: 1 },

  rewinds: { min: 1, max: 9, per: 1 },

  gusts: { min: 1, max: 9, per: 1 },

  clones: { min: 1, max: 9, per: 1 },

  /** Left out, there is no end of them. */
  flips: { min: 1, max: 20, per: 1 },

  /** How long there is to look before it comes in. */
  fog: { min: 1, max: 20, per: 10 },
  /** Width and height of zones, chicken wire and ponds. */
  area: { min: 0.3, max: 14, per: 1000 },
  tilt: { min: 5, max: 170, per: 10 },
  hold: { min: 0, max: 30, per: 10 },
  inkLimit: { min: 0.5, max: 100, per: 10 },
  pins: { min: 1, max: 6, per: 1 },
  parTime: { min: 1, max: 300, per: 10 },
  parShapes: { min: 1, max: 50, per: 1 },
  /** Picks the scenery behind the level. */
  scene: { min: 0, max: 65535, per: 1 },
} satisfies Record<string, Num>;

/** Into range and onto the grid. Null for anything that is not a real number. */
export function fit(v: unknown, n: Num): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const c = Math.min(n.max, Math.max(n.min, v));
  // Adding 0 turns a -0 into a plain 0.
  return Math.round(c * n.per) / n.per + 0;
}
