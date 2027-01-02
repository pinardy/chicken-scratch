import { isAsleep } from '../game/animals';
import { signOf } from '../game/bells';
import type { LevelDef, PieceDef, Skin } from '../game/types';

/** The pieces an author can put on the board, and what to call them. */
export type Kind =
  | 'hen'
  | 'chick'
  | 'egg'
  | 'basket'
  | 'hay'
  | 'shelf'
  | 'slope'
  | 'plank'
  | 'seesaw'
  | 'corn'
  | 'fan'
  | 'trampoline'
  | 'fox'
  | 'magnet'
  | 'bucket'
  | 'weight'
  | 'cannonball'
  | 'crate'
  | 'button'
  | 'gate'
  | 'burrow'
  | 'belt'
  | 'mill'
  | 'fire'
  | 'sling'
  | 'snips'
  | 'snowball'
  | 'cart'
  | 'lantern'
  | 'lift'
  | 'rocket'
  | 'pane'
  | 'thin'
  | 'iceblock'
  | 'goat'
  | 'crow'
  | 'battery'
  | 'bulb'
  | 'rod'
  | 'mushroom'
  | 'oneway'
  | 'turnstile'
  | 'hatcher'
  | 'hive'
  | 'mole'
  | 'pig'
  | 'vine'
  | 'can'
  | 'hub'
  | 'geyser'
  | 'kernel'
  | 'dog'
  | 'sheep'
  | 'bell'
  | 'scale'
  | 'spotlight'
  | 'bud'
  | 'tractor'
  | 'sleeper'
  | 'wand'
  | 'dyer'
  | 'domino'
  | 'cannon'
  | 'planet'
  | 'cable'
  | 'gondola'
  | 'airship'
  | 'whirl'
  | 'silo'
  | 'key'
  | 'door'
  | 'cage'
  | 'firefly'
  | 'bloom'
  | 'jelly'
  | 'walker'
  | 'bellows'
  | 'inkdrop'
  | 'rooster'
  | 'scarecrow'
  | 'lever'
  | 'yoked';

/** A piece before it has a place on the board. */
type Blank = Omit<PieceDef, 'id' | 'x' | 'y'>;

interface Entry {
  /** On its button. */
  label: string;
  /** In a sentence, after "the" or a number. */
  noun: string;
  plural: string;
  make: () => Blank;
}

export const CATALOG: Record<Kind, Entry> = {
  hen: { label: 'Hen', noun: 'hen', plural: 'hens', make: () => ({ shape: { kind: 'ball', r: 0.45 }, skin: 'hen' }) },
  chick: { label: 'Chick', noun: 'chick', plural: 'chicks', make: () => ({ shape: { kind: 'ball', r: 0.35 }, skin: 'chick', density: 0.6 }) },
  egg: { label: 'Egg', noun: 'egg', plural: 'eggs', make: () => ({ shape: { kind: 'ball', r: 0.35 }, skin: 'egg', fragile: 5 }) },
  basket: { label: 'Basket', noun: 'basket', plural: 'baskets', make: () => ({ shape: { kind: 'cup', w: 2.4, h: 1.7, t: 0.2 }, skin: 'basket', fixed: true }) },
  hay: { label: 'Hay bale', noun: 'hay bale', plural: 'hay bales', make: () => ({ shape: { kind: 'box', w: 0.9, h: 0.9 }, skin: 'hay', density: 0.6 }) },
  shelf: { label: 'Shelf', noun: 'shelf', plural: 'shelves', make: () => ({ shape: { kind: 'box', w: 3, h: 0.3 }, skin: 'timber', fixed: true }) },
  slope: { label: 'Slope', noun: 'slope', plural: 'slopes', make: () => ({ shape: { kind: 'poly', points: [[-1.5, -0.5], [1.5, -0.5], [-1.5, 0.5]] }, skin: 'timber', fixed: true }) },
  plank: { label: 'Plank', noun: 'plank', plural: 'planks', make: () => ({ shape: { kind: 'plank', w: 2.4, h: 0.2 }, skin: 'plank' }) },
  seesaw: { label: 'Seesaw', noun: 'seesaw', plural: 'seesaws', make: () => ({ shape: { kind: 'plank', w: 4.5, h: 0.2, lip: 0.3 }, skin: 'plank', pivot: [0, 0], pivotLimit: 18, pivotFriction: 0.5 }) },
  corn: { label: 'Corn', noun: 'corn', plural: 'kernels of corn', make: () => ({ shape: { kind: 'star', r: 0.45 } }) },
  fan: { label: 'Fan', noun: 'fan', plural: 'fans', make: () => ({ shape: { kind: 'box', w: 0.7, h: 1.6 }, fixed: true, wind: { reach: 6, push: 9 } }) },
  trampoline: { label: 'Trampoline', noun: 'trampoline', plural: 'trampolines', make: () => ({ shape: { kind: 'box', w: 2.2, h: 0.5 }, fixed: true, spring: 4 }) },
  crate: { label: 'Crate', noun: 'crate', plural: 'crates', make: () => ({ shape: { kind: 'box', w: 1.2, h: 1.2 }, density: 0.6, breaks: 8 }) },
  fox: { label: 'Fox', noun: 'fox', plural: 'foxes', make: () => ({ shape: { kind: 'fox', w: 1.6 }, fixed: true, faces: 'left' }) },
  magnet: { label: 'Magnet', noun: 'magnet', plural: 'magnets', make: () => ({ shape: { kind: 'box', w: 1.1, h: 1.1 }, fixed: true, magnet: { reach: 5, pull: 25 } }) },
  bucket: { label: 'Bucket', noun: 'bucket', plural: 'buckets', make: () => ({ shape: { kind: 'cup', w: 1.6, h: 1.3, t: 0.15 }, metal: true }) },
  weight: { label: 'Iron weight', noun: 'iron weight', plural: 'iron weights', make: () => ({ shape: { kind: 'box', w: 0.8, h: 0.8 }, metal: true }) },
  cannonball: { label: 'Cannonball', noun: 'cannonball', plural: 'cannonballs', make: () => ({ shape: { kind: 'ball', r: 0.35 }, metal: true }) },
  button: { label: 'Button', noun: 'button', plural: 'buttons', make: () => ({ shape: { kind: 'box', w: 1.4, h: 0.5 }, fixed: true, button: { load: 1.5 } }) },
  gate: { label: 'Gate', noun: 'gate', plural: 'gates', make: () => ({ shape: { kind: 'box', w: 0.4, h: 2 }, fixed: true, gate: { to: [0, 2.1] } }) },
  burrow: { label: 'Burrow', noun: 'burrow', plural: 'burrows', make: () => ({ shape: { kind: 'box', w: 1.6, h: 0.7 }, fixed: true, burrow: {} }) },
  belt: { label: 'Conveyor belt', noun: 'belt', plural: 'belts', make: () => ({ shape: { kind: 'box', w: 3, h: 0.5 }, fixed: true, belt: 1.5 }) },
  mill: { label: 'Windmill', noun: 'windmill', plural: 'windmills', make: () => ({ shape: { kind: 'mill', r: 1.5, sails: 4 }, fixed: true, turn: 60 }) },
  fire: { label: 'Campfire', noun: 'fire', plural: 'fires', make: () => ({ shape: { kind: 'box', w: 1.2, h: 0.4 }, fixed: true, fire: true }) },
  sling: { label: 'Slingshot', noun: 'slingshot', plural: 'slingshots', make: () => ({ shape: { kind: 'box', w: 1.4, h: 1.6 }, fixed: true, sling: 12 }) },
  snips: { label: 'Scissors', noun: 'scissors', plural: 'scissors', make: () => ({ shape: { kind: 'box', w: 1.8, h: 0.8 }, fixed: true, snips: { every: 2 } }) },
  snowball: { label: 'Snowball', noun: 'snowball', plural: 'snowballs', make: () => ({ shape: { kind: 'ball', r: 0.3 }, skin: 'snow', density: 0.5 }) },
  cart: { label: 'House on wheels', noun: 'house on wheels', plural: 'houses on wheels', make: () => ({ shape: { kind: 'cart', w: 2.4, h: 1.6 }, density: 0.5 }) },
  lantern: { label: 'Lantern', noun: 'lantern', plural: 'lanterns', make: () => ({ shape: { kind: 'box', w: 0.5, h: 0.7 }, density: 0.6, lamp: 3 }) },
  lift: { label: 'Lift', noun: 'lift', plural: 'lifts', make: () => ({ shape: { kind: 'box', w: 2, h: 0.25 }, density: 0.5, lift: { top: 11 } }) },
  rocket: { label: 'Rocket', noun: 'rocket', plural: 'rockets', make: () => ({ shape: { kind: 'box', w: 0.5, h: 1.2 }, density: 1, rocket: { push: 25, lasts: 1 } }) },
  pane: { label: 'Glass pane', noun: 'pane', plural: 'panes', make: () => ({ shape: { kind: 'box', w: 0.2, h: 2 }, skin: 'glass', fixed: true, breaks: 4 }) },
  thin: { label: 'Thin plank', noun: 'thin plank', plural: 'thin planks', make: () => ({ shape: { kind: 'box', w: 3, h: 0.15 }, skin: 'plank', fixed: true, snaps: 5 }) },
  iceblock: { label: 'Ice block', noun: 'block of ice', plural: 'blocks of ice', make: () => ({ shape: { kind: 'box', w: 1, h: 1 }, density: 0.9, melts: 3 }) },
  goat: { label: 'Goat', noun: 'goat', plural: 'goats', make: () => ({ shape: { kind: 'goat', w: 1.6 }, fixed: true, butts: 8, faces: 'left' }) },
  crow: { label: 'Crow', noun: 'crow', plural: 'crows', make: () => ({ shape: { kind: 'crow', w: 1 }, fixed: true, drops: [2.5, -2] }) },
  battery: { label: 'Battery', noun: 'battery', plural: 'batteries', make: () => ({ shape: { kind: 'box', w: 1.2, h: 0.7 }, fixed: true, battery: true }) },
  bulb: { label: 'Light bulb', noun: 'light bulb', plural: 'light bulbs', make: () => ({ shape: { kind: 'box', w: 0.6, h: 0.8 }, fixed: true, bulb: 3 }) },
  rod: { label: 'Lightning rod', noun: 'lightning rod', plural: 'lightning rods', make: () => ({ shape: { kind: 'box', w: 0.2, h: 3 }, fixed: true, rod: true }) },
  mushroom: { label: 'Mushrooms', noun: 'mushroom patch', plural: 'mushroom patches', make: () => ({ shape: { kind: 'box', w: 1.6, h: 1 }, fixed: true, mushroom: 'shrink' }) },
  oneway: { label: 'One-way platform', noun: 'one-way platform', plural: 'one-way platforms', make: () => ({ shape: { kind: 'box', w: 3, h: 0.2 }, fixed: true, oneway: true }) },
  turnstile: { label: 'Turnstile', noun: 'turnstile', plural: 'turnstiles', make: () => ({ shape: { kind: 'mill', r: 1.2, sails: 4 }, fixed: true, ratchet: 'right' }) },
  hatcher: { label: 'Hatching egg', noun: 'hatching egg', plural: 'hatching eggs', make: () => ({ shape: { kind: 'ball', r: 0.35 }, skin: 'egg', fragile: 5, hatches: 3 }) },
  hive: { label: 'Bee hive', noun: 'hive', plural: 'hives', make: () => ({ shape: { kind: 'box', w: 0.9, h: 1.1 }, fixed: true, bees: 5 }) },
  mole: { label: 'Molehill', noun: 'molehill', plural: 'molehills', make: () => ({ shape: { kind: 'box', w: 1.4, h: 0.5 }, fixed: true, mole: { every: 3, kick: 8 } }) },
  pig: { label: 'Pig', noun: 'pig', plural: 'pigs', make: () => ({ shape: { kind: 'pig', w: 1.6 }, density: 1, trots: 1.2, faces: 'left' }) },
  vine: { label: 'Vine', noun: 'vine', plural: 'vines', make: () => ({ shape: { kind: 'box', w: 0.9, h: 0.7 }, fixed: true, vine: 5 }) },
  can: { label: 'Watering can', noun: 'watering can', plural: 'watering cans', make: () => ({ shape: { kind: 'box', w: 1.1, h: 0.8 }, density: 0.6, pours: 3 }) },
  hub: { label: 'Turning hub', noun: 'hub', plural: 'hubs', make: () => ({ shape: { kind: 'box', w: 0.6, h: 0.6 }, fixed: true, hub: { turn: 60 } }) },
  geyser: { label: 'Geyser', noun: 'geyser', plural: 'geysers', make: () => ({ shape: { kind: 'box', w: 1.4, h: 0.6 }, fixed: true, geyser: { every: 4, lasts: 1.5, high: 5 } }) },
  kernel: { label: 'Popcorn kernel', noun: 'kernel of popcorn', plural: 'kernels of popcorn', make: () => ({ shape: { kind: 'ball', r: 0.25 }, skin: 'kernel', density: 0.8, pops: 2 }) },
  dog: { label: 'Sheepdog', noun: 'sheepdog', plural: 'sheepdogs', make: () => ({ shape: { kind: 'dog', w: 1.3 }, density: 1, herds: 2.5, faces: 'left' }) },
  sheep: { label: 'Sheep', noun: 'sheep', plural: 'sheep', make: () => ({ shape: { kind: 'sheep', w: 1.3 }, density: 0.8, shies: 2, faces: 'left' }) },
  bell: { label: 'Bell', noun: 'bell', plural: 'bells', make: () => ({ shape: { kind: 'box', w: 0.8, h: 0.8 }, fixed: true, bell: 1 }) },
  scale: { label: 'Scales', noun: 'scales', plural: 'pairs of scales', make: () => ({ shape: { kind: 'box', w: 0.4, h: 3 }, fixed: true, scale: { arm: 2, drop: 1.2 } }) },
  spotlight: { label: 'Spotlight', noun: 'spotlight', plural: 'spotlights', make: () => ({ shape: { kind: 'box', w: 0.7, h: 0.7 }, fixed: true, beam: 20 }) },
  bud: { label: 'Sunflower bud', noun: 'bud', plural: 'buds', make: () => ({ shape: { kind: 'box', w: 0.7, h: 0.7 }, fixed: true, bud: 2 }) },
  tractor: { label: 'Tractor', noun: 'tractor', plural: 'tractors', make: () => ({ shape: { kind: 'tractor', w: 2.4 }, density: 1, drives: -120 }) },
  sleeper: { label: 'Sleeping dog', noun: 'sleeping dog', plural: 'sleeping dogs', make: () => ({ shape: { kind: 'dog', w: 1.3 }, density: 1, naps: 4, faces: 'left' }) },
  wand: { label: 'Bubble wand', noun: 'bubble wand', plural: 'bubble wands', make: () => ({ shape: { kind: 'box', w: 0.8, h: 0.8 }, fixed: true, wand: { every: 3, size: 0.6 } }) },
  dyer: { label: 'Paint pot', noun: 'paint pot', plural: 'paint pots', make: () => ({ shape: { kind: 'box', w: 1.2, h: 0.6 }, fixed: true, dye: 1 }) },
  domino: { label: 'Domino', noun: 'domino', plural: 'dominoes', make: () => ({ shape: { kind: 'box', w: 0.25, h: 1.2 }, skin: 'domino', density: 1 }) },
  cannon: { label: 'Cannon', noun: 'cannon', plural: 'cannons', make: () => ({ shape: { kind: 'box', w: 1.8, h: 1.2 }, angle: 60, fixed: true, cannon: { power: 12, fuse: 1.5 } }) },
  planet: { label: 'Little planet', noun: 'little planet', plural: 'little planets', make: () => ({ shape: { kind: 'ball', r: 0.8 }, fixed: true, planet: { reach: 4, pull: 20 } }) },
  cable: { label: 'Zip line', noun: 'zip line', plural: 'zip lines', make: () => ({ shape: { kind: 'box', w: 0.3, h: 3 }, fixed: true, cable: { to: [4.5, 0.5] } }) },
  gondola: { label: 'Gondola', noun: 'gondola', plural: 'gondolas', make: () => ({ shape: { kind: 'cup', w: 1.6, h: 1, t: 0.12 }, hangs: 1 }) },
  airship: { label: 'Hot-air balloon', noun: 'hot-air balloon', plural: 'hot-air balloons', make: () => ({ shape: { kind: 'cup', w: 1.6, h: 1, t: 0.16 }, soars: { lift: 6, cools: 4 } }) },
  whirl: { label: 'Whirlwind', noun: 'whirlwind', plural: 'whirlwinds', make: () => ({ shape: { kind: 'box', w: 1.6, h: 4 }, fixed: true, whirl: { to: 3, speed: 1, lifts: 5 } }) },
  silo: { label: 'Silo', noun: 'silo', plural: 'silos', make: () => ({ shape: { kind: 'box', w: 1.4, h: 2 }, fixed: true, silo: { grains: 20, every: 0.2 } }) },
  key: { label: 'Key', noun: 'key', plural: 'keys', make: () => ({ shape: { kind: 'box', w: 1.2, h: 0.6 }, key: 1 }) },
  door: { label: 'Locked door', noun: 'locked door', plural: 'locked doors', make: () => ({ shape: { kind: 'box', w: 0.6, h: 2 }, fixed: true, locked: 1 }) },
  cage: { label: 'Cage', noun: 'cage', plural: 'cages', make: () => ({ shape: { kind: 'box', w: 1.8, h: 1.8 }, fixed: true, cage: 1 }) },
  firefly: { label: 'Firefly', noun: 'firefly', plural: 'fireflies', make: () => ({ shape: { kind: 'ball', r: 0.25 }, fixed: true, firefly: true }) },
  bloom: { label: 'Day or night flower', noun: 'flower', plural: 'flowers', make: () => ({ shape: { kind: 'box', w: 1.6, h: 0.4 }, fixed: true, blooms: 'day' }) },
  jelly: { label: 'Jelly', noun: 'jelly', plural: 'jellies', make: () => ({ shape: { kind: 'box', w: 1.6, h: 1 }, density: 1, jelly: 5 }) },
  walker: { label: 'Sleepwalking hen', noun: 'sleepwalking hen', plural: 'sleepwalking hens', make: () => ({ shape: { kind: 'ball', r: 0.45 }, skin: 'hen', walks: 0.8 }) },
  bellows: { label: 'Bellows', noun: 'bellows', plural: 'pairs of bellows', make: () => ({ shape: { kind: 'box', w: 1.6, h: 0.7 }, fixed: true, bellows: { reach: 4, force: 20 } }) },
  inkdrop: { label: 'Ink drop', noun: 'ink drop', plural: 'ink drops', make: () => ({ shape: { kind: 'ball', r: 0.4 }, fixed: true, inkDrop: 2 }) },
  // Where he goes is settled when he is put on a board (ops.ts): there has to be something to go to.
  rooster: { label: 'Rival rooster', noun: 'rooster', plural: 'roosters', make: () => ({ shape: { kind: 'ball', r: 0.45 }, skin: 'hen', rival: { speed: 0.8, to: '' } }) },

  scarecrow: { label: 'Scarecrow', noun: 'scarecrow', plural: 'scarecrows', make: () => ({ shape: { kind: 'box', w: 0.5, h: 1.6 }, fixed: true, scarecrow: 2.5 }) },

  // What it moves is settled when it is put on a board (ops.ts).
  lever: { label: 'Lever', noun: 'lever', plural: 'levers', make: () => ({ shape: { kind: 'box', w: 0.8, h: 1 }, fixed: true, lever: { to: [] } }) },

  // So is who is at the other end of the string.
  yoked: { label: 'Yoked hen', noun: 'yoked hen', plural: 'yoked hens', make: () => ({ shape: { kind: 'ball', r: 0.45 }, skin: 'hen', yoke: { to: '', length: 2 } }) },
};

export const KINDS = Object.keys(CATALOG) as Kind[];

/** Areas of the board, as opposed to pieces on it. */
export type Region = 'zone' | 'wire' | 'pond' | 'mud' | 'flip' | 'place' | 'sketch';
export const REGIONS: Record<Region, { label: string }> = {
  zone: { label: 'Goal zone' },
  wire: { label: 'Chicken wire' },
  pond: { label: 'Pond' },
  mud: { label: 'Mud' },
  flip: { label: 'Upside-down zone' },
  place: { label: 'Where to start' },
  sketch: { label: 'Drawn line' },
};

/** The skins that make sense on each shape. The first is what a piece without one looks like. */
export const SKINS: Record<PieceDef['shape']['kind'], Skin[]> = {
  ball: ['hen', 'chick', 'egg', 'snow'],
  box: ['hay', 'plank', 'timber'],
  poly: ['timber', 'plank', 'hay'],
  cup: ['basket', 'plank', 'timber'],
  plank: ['plank', 'timber'],
  star: [],
  fox: [],
  mill: [],
  cart: [],
  goat: [],
  crow: [],
  pig: [],
  dog: [],
  sheep: [],
  tractor: [],
};

export function kindOf(def: PieceDef): Kind {
  if (def.wind) return 'fan';
  if (def.spring) return 'trampoline';
  if (def.magnet) return 'magnet';
  if (def.metal) return def.shape.kind === 'cup' ? 'bucket' : def.shape.kind === 'ball' ? 'cannonball' : 'weight';
  if (def.breaks) return def.skin === 'glass' ? 'pane' : 'crate';
  if (def.snaps) return 'thin';
  if (def.melts) return 'iceblock';
  if (def.lift) return 'lift';
  if (def.rocket) return 'rocket';
  if (def.button) return 'button';
  if (def.gate) return 'gate';
  if (def.burrow) return 'burrow';
  if (def.belt) return 'belt';
  if (def.fire) return 'fire';
  if (def.sling) return 'sling';
  if (def.snips) return 'snips';
  if (def.lamp) return 'lantern';
  if (def.battery) return 'battery';
  if (def.bulb) return 'bulb';
  if (def.rod) return 'rod';
  if (def.mushroom) return 'mushroom';
  if (def.oneway) return 'oneway';
  if (def.ratchet) return 'turnstile';
  if (def.hatches) return 'hatcher';
  if (def.bees) return 'hive';
  if (def.mole) return 'mole';
  if (def.vine) return 'vine';
  if (def.pours) return 'can';
  if (def.hub) return 'hub';
  if (def.geyser) return 'geyser';
  if (def.bell) return 'bell';
  if (def.scale) return 'scale';
  if (def.beam) return 'spotlight';
  if (def.bud) return 'bud';
  if (def.wand) return 'wand';
  if (def.dye) return 'dyer';
  if (def.cannon) return 'cannon';
  if (def.planet) return 'planet';
  if (def.cable) return 'cable';
  if (def.hangs) return 'gondola';
  if (def.soars) return 'airship';
  if (def.whirl) return 'whirl';
  if (def.silo) return 'silo';
  if (def.key) return 'key';
  if (def.locked) return 'door';
  if (def.cage) return 'cage';
  if (def.firefly) return 'firefly';
  if (def.blooms) return 'bloom';
  if (def.jelly) return 'jelly';
  if (def.walks) return 'walker';
  if (def.bellows) return 'bellows';
  if (def.inkDrop) return 'inkdrop';
  if (def.rival) return 'rooster';
  if (def.scarecrow) return 'scarecrow';
  if (def.lever) return 'lever';
  if (def.yoke) return 'yoked';
  if (def.skin === 'domino') return 'domino';
  if (def.pops || def.skin === 'kernel') return 'kernel';
  switch (def.shape.kind) {
    case 'fox':
      return 'fox';
    case 'mill':
      return 'mill';
    case 'cart':
      return 'cart';
    case 'goat':
      return 'goat';
    case 'crow':
      return 'crow';
    case 'pig':
      return 'pig';
    case 'dog':
      return isAsleep(def) ? 'sleeper' : 'dog';
    case 'sheep':
      return 'sheep';
    case 'tractor':
      return 'tractor';
    case 'star':
      return 'corn';
    case 'cup':
      return 'basket';
    case 'ball':
      if (def.skin === 'snow') return 'snowball';
      return def.skin === 'chick' || def.skin === 'egg' ? def.skin : 'hen';
    case 'poly':
      return 'slope';
    case 'box':
    case 'plank':
      if (def.pivot) return 'seesaw';
      if (def.shape.kind === 'box' && (def.skin ?? (def.fixed ? 'timber' : 'hay')) === 'hay') return 'hay';
      return def.fixed ? 'shelf' : 'plank';
  }
}

/** "hen", or "hen 2" where there is more than one. Only the editor shows the numbers. */
export function nameOf(level: LevelDef, def: PieceDef): string {
  const kind = kindOf(def);
  const alike = level.pieces.filter((p) => kindOf(p) === kind);
  // A bell goes by its sign, as long as it is the only one with it.
  if (def.bell && alike.length > 1 && alike.every((p) => p === def || p.bell !== def.bell)) return `${signOf(def.bell)} bell`;
  // A tractor without an engine is a trailer.
  if (kind === 'tractor') {
    const same = alike.filter((p) => !p.drives === !def.drives);
    const called = def.drives ? 'tractor' : 'trailer';
    return same.length > 1 ? `${called} ${same.findIndex((p) => p.id === def.id) + 1}` : called;
  }
  const { noun } = CATALOG[kind];
  return alike.length > 1 ? `${noun} ${alike.findIndex((p) => p.id === def.id) + 1}` : noun;
}
