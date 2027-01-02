import type { LevelDef, Vec } from './types';

/*
 * Where the golden eggs are: one in every chapter, and one in each row of the classics. By level id, the middle of the egg.
 * The rules are in golden.ts.
 *
 * To hide one: `npx tsx scripts/eggs.ts <chapter>` looks for places and for a way to get there. Then a line here, and the way in
 * tests/goldenSolutions.ts. `npm test` checks both, and `npm run robust -- --eggs <id>` whether a shaky hand can find it.
 */
export const GOLDEN_EGGS: Record<string, Vec> = {
  catch: [4.65, 0.65],
  timber: [1.15, 0.4],
  topple: [0.9, 1.15],
  brake: [4.65, 4.15],
  'ink-hen-pong': [4.4, 4.9],
  'yard-good-fences': [5.4, 0.65],
  'pin-chute': [7.15, 8.9],
  'thrift-doorstop': [0.65, 0.65],
  'walk-to-bed': [4.9, 9.2],
  'echo-crow': [7.7, 5.8],
  'knife-bridge': [7.1, 2.8],
  'bellows-first': [6.9, 3.4],
  'fog-by-heart': [5.3, 5.1],
  'drops-top-up': [5.45, 6.4],
  'place-seesaw': [6.15, 7.15],
  'whistle-plank': [3.65, 5.4],
  'harvest-first-class': [2.4, 9.4],
  'mix-hold-the-door': [6.9, 9.4],
  'egg-going-down': [0.65, 0.65],
  'pond-boat': [1.4, 5.9],
  'rope-kite': [6.65, 6.15],
  'magnet-shove': [7.9, 3.65],
  'gates-open-sesame': [6.15, 2.4],
  'crate-wrecking-bawk': [4.15, 2.4],
  'burrow-cannon': [9.15, 4.9],
  'honey-stay': [6.4, 7.15],
  'belt-treadmill': [9.4, 5.15],
  'mill-through': [9.15, 6.4],
  'fire-crossing': [5.4, 5.4],
  'chick-stay': [5.4, 3.65],
  'eraser-balloon': [0.65, 3.65],
  'sling-take-flight': [6.9, 9.65],
  'snips-split': [2.15, 5.9],
  'snow-slim': [9.4, 8.9],
  'cart-no-brakes': [8.4, 2.9],
  'season-soft-touch': [3.15, 1.4],
  'tall-way-down': [2.5, 9.7],
  'lift-weight': [5.9, 9.4],
  'moon-egg': [6.65, 6.65],
  'vanish-after-you': [6.15, 0.9],
  'mirror-pin': [4.15, 5.4],
  'rocket-corner': [4.15, 10.4],
  'glass-hard-landing': [4.65, 3.65],
  'goat-butt': [7.15, 6.4],
  'flood-rising-damp': [1.9, 2.15],
  'stamp-long-short': [2.65, 7.9],
  'circuits-trapdoor': [3.9, 2.15],
  'storm-heads-down': [6.65, 0.65],
  'flip-above': [3.9, 8.9],
  'grow-hay': [9.4, 0.4],
  'oneway-upstairs': [1.75, 7.5],
  'hatch-service': [2.4, 0.65],
  'bees-switch': [3.15, 5.4],
  'pig-button': [7.9, 2.15],
  'tilt-tip': [0.4, 8.15],
  'vine-trellis': [2.4, 2.15],
  'gear-ride': [6.4, 7.4],
  'elastic-net': [3.15, 6.65],
  'geyser-relay': [6.65, 11.4],
  'popcorn-quiz': [5.4, 3.15],
  'sheep-bridge': [6.9, 4.65],
  'bells-mice': [9.15, 7.15],
  'county-striker': [4.9, 4.65],
  'scales-tipping': [1.9, 4.9],
  'beam-boss': [4.3, 7.2],
  'tractor-first': [5.9, 2.65],
  'hush-hay': [3.4, 2.4],
  'bubble-draught': [6.4, 7.4],
  'paint-umbrella': [7.65, 3.15],
  'tiles-pushover': [1.4, 0.5],
  'cannon-hen': [8, 3.6],
  'planets-stile': [8.65, 8.4],
  'zip-egg': [7.15, 3.65],
  'hotair-off': [1.4, 9.4],
  'whirl-ride': [6.9, 1.4],
  'grain-chute': [4.4, 8.9],
  'glide-carry-on': [9.15, 4.4],
  'keys-nest': [9.15, 9.4],
  'dusk-nodding-off': [4.4, 1.65],
  'jelly-landing': [4.4, 2.6],
  'barnyard-frying-pan': [3.15, 9.15],
  'night-hush': [0.9, 0.65],

  // The ten that came in together. Each has a place of its own, under its name.
  // ---- hop
  'hop-gap': [2.3, 8.75],

  // ---- swap
  'swap-fox': [6.9, 10.7],

  // ---- frost
  'frost-thaw': [5.9, 3.45],

  // ---- scarecrow
  'scarecrow-chick': [5.4, 5.9],

  // ---- magnet ink
  'magnetink-key': [7.15, 0.4],

  // ---- growing ink
  'sprout-little': [0.65, 6.4],

  // ---- pens
  'pens-snap': [9.15, 10.15],

  // ---- triplets
  'triplets-turvy': [2.4, 7.4],

  // ---- rival rooster
  'rival-post': [6.15, 2.15],

  // ---- parachute
  'chute-fold': [5.9, 3.5],

  // The nine that came after those, each in a place of its own, under its name.
  // ---- portal ink
  'portal-loft': [5, 11.3],

  // ---- clay ink
  'clay-kiln': [6.2, 6.5],

  // ---- motor ink
  'motor-bat': [5.65, 6.65],

  // ---- rewind
  'rewind-step': [4.6, 8.3],

  // ---- gust
  'gust-drift': [7.5, 6.3],

  // ---- lever
  'lever-belts': [8.65, 9.1],

  // ---- double
  'clone-mat': [6.1, 3.8],

  // ---- yoked hens
  'yoke-weight': [6.25, 5.55],

  // ---- talents
  'talent-feather': [5.4, 5.15],
};

const hidden = new Map<string, LevelDef>();

/**
 * The level with its egg in it, if it has one: for the barn and the journey only. `secret` until the level has been solved, as whoever plays
 * it for the first time has enough to look at. Always the same object for the same level.
 */
export function hideEgg(level: LevelDef, secret = false): LevelDef {
  const at = GOLDEN_EGGS[level.id];
  if (!at) return level;
  const key = `${level.id} ${secret}`;
  let known = hidden.get(key);
  if (!known) hidden.set(key, (known = { ...level, golden: { at, secret } }));
  return known;
}
