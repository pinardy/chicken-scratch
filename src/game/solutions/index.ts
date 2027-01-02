import { INK_SOLUTIONS } from './inks';
import { PIN_SOLUTIONS } from './pins';
import { YARD_SOLUTIONS } from './yard';
import { THRIFT_SOLUTIONS } from './thrift';
import { MIX_SOLUTIONS } from './mix';
import { EGG_SOLUTIONS } from './eggs';
import { POND_SOLUTIONS } from './pond';
import { ROPE_SOLUTIONS } from './rope';
import { MAGNET_SOLUTIONS } from './magnets';
import { GATE_SOLUTIONS } from './gates';
import { CRATE_SOLUTIONS } from './crates';
import { BURROW_SOLUTIONS } from './burrows';
import { HONEY_SOLUTIONS } from './honey';
import { BELT_SOLUTIONS } from './belts';
import { MILL_SOLUTIONS } from './mills';
import { FIRE_SOLUTIONS } from './fire';
import { CHICK_SOLUTIONS } from './chicks';
import { ERASER_SOLUTIONS } from './eraser';
import { SLING_SOLUTIONS } from './sling';
import { SNIPS_SOLUTIONS } from './snips';
import { SNOW_SOLUTIONS } from './snow';
import { CART_SOLUTIONS } from './cart';
import { SEASON_SOLUTIONS } from './seasons';
import { TALL_SOLUTIONS } from './tall';
import { LIFT_SOLUTIONS } from './lifts';
import { MOON_SOLUTIONS } from './moon';
import { VANISH_SOLUTIONS } from './vanish';
import { MIRROR_SOLUTIONS } from './mirror';
import { ROCKET_SOLUTIONS } from './rockets';
import { GLASS_SOLUTIONS } from './glass';
import { ANIMAL_SOLUTIONS } from './animals';
import { FLOOD_SOLUTIONS } from './flood';
import { STAMP_SOLUTIONS } from './stamps';
import { CIRCUIT_SOLUTIONS } from './circuits';
import { STORM_SOLUTIONS } from './storm';
import { FLIP_SOLUTIONS } from './flip';
import { GROW_SOLUTIONS } from './grow';
import { ONEWAY_SOLUTIONS } from './oneway';
import { HATCH_SOLUTIONS } from './hatch';
import { BEE_SOLUTIONS } from './bees';
import { MOLEPIG_SOLUTIONS } from './molepig';
import { TILT_SOLUTIONS } from './tilt';
import { VINE_SOLUTIONS } from './vines';
import { GEAR_SOLUTIONS } from './gears';
import { ELASTIC_SOLUTIONS } from './elastic';
import { GEYSER_SOLUTIONS } from './geysers';
import { POPCORN_SOLUTIONS } from './popcorn';
import { SHEEP_SOLUTIONS } from './sheep';
import { BELL_SOLUTIONS } from './bells';
import { COUNTY_SOLUTIONS } from './county';
import { SCALE_SOLUTIONS } from './scales';
import { BEAM_SOLUTIONS } from './beams';
import { TRACTOR_SOLUTIONS } from './tractor';
import { HUSH_SOLUTIONS } from './hush';
import { BUBBLE_SOLUTIONS } from './bubbles';
import { PAINT_SOLUTIONS } from './paint';
import { TILE_SOLUTIONS } from './tiles';
import { CANNON_SOLUTIONS } from './cannon';
import { PLANET_SOLUTIONS } from './planets';
import { ZIP_SOLUTIONS } from './zip';
import { HOTAIR_SOLUTIONS } from './hotair';
import { WHIRL_SOLUTIONS } from './whirl';
import { GRAIN_SOLUTIONS } from './grain';
import { GLIDE_SOLUTIONS } from './glide';
import { KEYS_SOLUTIONS } from './keys';
import { DUSK_SOLUTIONS } from './dusk';
import { JELLY_SOLUTIONS } from './jelly';
import { WALK_SOLUTIONS } from './walk';
import { ECHO_SOLUTIONS } from './echo';
import { KNIFE_SOLUTIONS } from './knife';
import { WHISTLE_SOLUTIONS } from './whistle';
import { BELLOWS_SOLUTIONS } from './bellows';
import { FOG_SOLUTIONS } from './fog';
import { DROPS_SOLUTIONS } from './drops';
import { PLACE_SOLUTIONS } from './place';
import { HARVEST_SOLUTIONS } from './harvest';
import { NIGHT_SOLUTIONS } from './night';
import { HOP_SOLUTIONS } from './hop';
import { SWAP_SOLUTIONS } from './swap';
import { FROST_SOLUTIONS } from './frost';
import { SCARECROW_SOLUTIONS } from './scarecrow';
import { MAGNETINK_SOLUTIONS } from './magnetink';
import { SPROUT_SOLUTIONS } from './sprout';
import { PENS_SOLUTIONS } from './pens';
import { TRIPLETS_SOLUTIONS } from './triplets';
import { RIVAL_SOLUTIONS } from './rival';
import { CHUTE_SOLUTIONS } from './chute';
import { PORTAL_SOLUTIONS } from './portal';
import { CLAY_SOLUTIONS } from './clay';
import { MOTOR_SOLUTIONS } from './motor';
import { REWIND_SOLUTIONS } from './rewind';
import { GUST_SOLUTIONS } from './gust';
import { LEVER_SOLUTIONS } from './lever';
import { CLONE_SOLUTIONS } from './clone';
import { YOKE_SOLUTIONS } from './yoke';
import { TALENT_SOLUTIONS } from './talent';
import { BOSS_A_SOLUTIONS } from './bossesA';
import { BOSS_B_SOLUTIONS } from './bossesB';
import { BARNYARD_SOLUTIONS } from './barnyard';
import { loop, zigzag, type ScriptedShape } from './shapes';

const CLASSIC_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'first-drop': [{ at: 0, points: [[4.7, 5], [5.3, 5]] }],
  nudge: [{ at: 0, points: [[4.66, 8.06], [6.12, 6.14]] }],
  'off-the-shelf': [{ at: 0, points: [[1, 7.9], [5.6, 5.6]] }],
  timber: [{ at: 0, points: [[3.5, 0.5], [5.2, 8.19]] }],
  'hands-off': [{ at: 0, points: loop(2.0, 6.3, 0.45) }],
  'hole-in-one': [{ at: 0, points: [[2.31, 8.96], [6.49, 6.27]] }],
  reach: [{ at: 0, points: [[3.4, 0.25], [5, 7], [6.6, 0.25], [3.4, 0.25]] }],
  catch: [{ at: 0, points: [[6.5, 2.5], [6.5, 0.3], [9.7, 0.3], [9.7, 2.5]] }],
  liftoff: [{ at: 0, points: zigzag(7, 8.2, 8, 12, 14) }],
  'meet-up': [{ at: 0, points: zigzag(1.75, 2.5, 4.2, 5.2, 6) }],
  bridge: [{ at: 0, points: [[3.0, 5.2], [7.0, 4.6]] }],
  topple: [{ at: 0, points: [[8.82, 1.6], [5.5, 8.68]] }],
  outweigh: [{ at: 0, points: [[2.5, 3.0], ...zigzag(4.0, 2.5, 3.0, 4.5, 6)] }],
  spill: [{ at: 0, points: [[4.34, 8.01], [6.74, 1.24]] }],
  twins: [{ at: 0, points: [[2, 0.25], [2.5, 5.8], [7.5, 5.8], [8, 0.25], [2, 0.25]] }],
  lean: [{ at: 0, points: [[8.6, 0.3], [6.8, 6.6]] }],
  'tall-order': [{ at: 0, points: [[2, 0.25], [2.5, 3.25], [7.5, 7.25], [8, 0.25], [2, 0.25]] }],
  dominoes: [{ at: 0, points: [[1.2, 0.5], [3.2, 6]] }],
  roof: [{ at: 0, points: [[0.4, 0.3], [9.6, 0.3]] }],
  'tip-in': [{ at: 0, points: zigzag(5.5, 6.3, 4.2, 5.4, 6) }],
  guard: [{ at: 0, points: [[5.2, 6.0], ...zigzag(6.6, 5.2, 6.0, 7.2, 6)] }],
  'under-the-bar': [{ at: 0, points: [[0.3, 3.2], [3.3, 0.9]] }],
  'slide-home': [{ at: 0, points: [[4.81, 7.54], [8.18, 2.85]] }],
  'over-the-fence': [{ at: 0, points: zigzag(4.31, 5.71, 4.35, 7.95, 13) }],
  'bale-stack': [{ at: 0, points: [[8.34, 1.62], [5.05, 8.59]] }],
  'three-bales': [{ at: 0, points: [[8.34, 1.62], [5.05, 8.59]] }],
  brake: [{ at: 0, points: [[3.0, 5.25], [8.3, 4.62], [8.3, 5.6]] }],
  'nest-shot': [{ at: 0, points: zigzag(4.31, 5.71, 4.35, 7.95, 13) }],
  delivery: [{ at: 0, points: zigzag(1.22, 3.13, 9.76, 12.25, 17) }],
  rescue: [{ at: 0, points: [[2.95, 3.96], [7.81, 8.79], [2.73, 6.54]] }],
};

/**
 * One known solution per level id. These are not the only solutions, just proof that one exists. The tests replay
 * them, and hints show where they go. Import this lazily: most visits never ask.
 */
export const SOLUTIONS: Record<string, ScriptedShape[]> = {
  ...CLASSIC_SOLUTIONS,
  ...INK_SOLUTIONS,
  ...YARD_SOLUTIONS,
  ...PIN_SOLUTIONS,
  ...THRIFT_SOLUTIONS,
  ...MIX_SOLUTIONS,
  ...EGG_SOLUTIONS,
  ...POND_SOLUTIONS,
  ...ROPE_SOLUTIONS,
  ...MAGNET_SOLUTIONS,
  ...GATE_SOLUTIONS,
  ...CRATE_SOLUTIONS,
  ...BURROW_SOLUTIONS,
  ...HONEY_SOLUTIONS,
  ...BELT_SOLUTIONS,
  ...MILL_SOLUTIONS,
  ...FIRE_SOLUTIONS,
  ...CHICK_SOLUTIONS,
  ...ERASER_SOLUTIONS,
  ...SLING_SOLUTIONS,
  ...SNIPS_SOLUTIONS,
  ...SNOW_SOLUTIONS,
  ...CART_SOLUTIONS,
  ...SEASON_SOLUTIONS,
  ...TALL_SOLUTIONS,
  ...LIFT_SOLUTIONS,
  ...MOON_SOLUTIONS,
  ...VANISH_SOLUTIONS,
  ...MIRROR_SOLUTIONS,
  ...ROCKET_SOLUTIONS,
  ...GLASS_SOLUTIONS,
  ...ANIMAL_SOLUTIONS,
  ...FLOOD_SOLUTIONS,
  ...STAMP_SOLUTIONS,
  ...CIRCUIT_SOLUTIONS,
  ...STORM_SOLUTIONS,
  ...FLIP_SOLUTIONS,
  ...GROW_SOLUTIONS,
  ...ONEWAY_SOLUTIONS,
  ...HATCH_SOLUTIONS,
  ...BEE_SOLUTIONS,
  ...MOLEPIG_SOLUTIONS,
  ...TILT_SOLUTIONS,
  ...VINE_SOLUTIONS,
  ...GEAR_SOLUTIONS,
  ...ELASTIC_SOLUTIONS,
  ...GEYSER_SOLUTIONS,
  ...POPCORN_SOLUTIONS,
  ...SHEEP_SOLUTIONS,
  ...BELL_SOLUTIONS,
  ...COUNTY_SOLUTIONS,
  ...SCALE_SOLUTIONS,
  ...BEAM_SOLUTIONS,
  ...TRACTOR_SOLUTIONS,
  ...HUSH_SOLUTIONS,
  ...BUBBLE_SOLUTIONS,
  ...PAINT_SOLUTIONS,
  ...TILE_SOLUTIONS,
  ...CANNON_SOLUTIONS,
  ...PLANET_SOLUTIONS,
  ...ZIP_SOLUTIONS,
  ...HOTAIR_SOLUTIONS,
  ...WHIRL_SOLUTIONS,
  ...GRAIN_SOLUTIONS,
  ...GLIDE_SOLUTIONS,
  ...KEYS_SOLUTIONS,
  ...DUSK_SOLUTIONS,
  ...JELLY_SOLUTIONS,
  ...WALK_SOLUTIONS,
  ...ECHO_SOLUTIONS,
  ...KNIFE_SOLUTIONS,
  ...WHISTLE_SOLUTIONS,
  ...BELLOWS_SOLUTIONS,
  ...FOG_SOLUTIONS,
  ...DROPS_SOLUTIONS,
  ...PLACE_SOLUTIONS,
  ...HARVEST_SOLUTIONS,
  ...BARNYARD_SOLUTIONS,
  ...NIGHT_SOLUTIONS,
  ...HOP_SOLUTIONS,
  ...SWAP_SOLUTIONS,
  ...FROST_SOLUTIONS,
  ...SCARECROW_SOLUTIONS,
  ...MAGNETINK_SOLUTIONS,
  ...SPROUT_SOLUTIONS,
  ...PENS_SOLUTIONS,
  ...TRIPLETS_SOLUTIONS,
  ...RIVAL_SOLUTIONS,
  ...CHUTE_SOLUTIONS,
  ...PORTAL_SOLUTIONS,
  ...CLAY_SOLUTIONS,
  ...MOTOR_SOLUTIONS,
  ...REWIND_SOLUTIONS,
  ...GUST_SOLUTIONS,
  ...LEVER_SOLUTIONS,
  ...CLONE_SOLUTIONS,
  ...YOKE_SOLUTIONS,
  ...TALENT_SOLUTIONS,
  ...BOSS_A_SOLUTIONS,
  ...BOSS_B_SOLUTIONS,
};
