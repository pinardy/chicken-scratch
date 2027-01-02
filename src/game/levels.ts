import { INK_LEVELS } from './chapters/inks';
import { PIN_LEVELS } from './chapters/pins';
import { YARD_LEVELS } from './chapters/yard';
import { THRIFT_LEVELS } from './chapters/thrift';
import { MIX_LEVELS } from './chapters/mix';
import { EGG_LEVELS } from './chapters/eggs';
import { POND_LEVELS } from './chapters/pond';
import { ROPE_LEVELS } from './chapters/rope';
import { MAGNET_LEVELS } from './chapters/magnets';
import { GATE_LEVELS } from './chapters/gates';
import { CRATE_LEVELS } from './chapters/crates';
import { BURROW_LEVELS } from './chapters/burrows';
import { HONEY_LEVELS } from './chapters/honey';
import { BELT_LEVELS } from './chapters/belts';
import { MILL_LEVELS } from './chapters/mills';
import { FIRE_LEVELS } from './chapters/fire';
import { CHICK_LEVELS } from './chapters/chicks';
import { ERASER_LEVELS } from './chapters/eraser';
import { SLING_LEVELS } from './chapters/sling';
import { SNIPS_LEVELS } from './chapters/snips';
import { SNOW_LEVELS } from './chapters/snow';
import { CART_LEVELS } from './chapters/cart';
import { SEASON_LEVELS } from './chapters/seasons';
import { TALL_LEVELS } from './chapters/tall';
import { LIFT_LEVELS } from './chapters/lifts';
import { MOON_LEVELS } from './chapters/moon';
import { VANISH_LEVELS } from './chapters/vanish';
import { MIRROR_LEVELS } from './chapters/mirror';
import { ROCKET_LEVELS } from './chapters/rockets';
import { GLASS_LEVELS } from './chapters/glass';
import { ANIMAL_LEVELS } from './chapters/animals';
import { FLOOD_LEVELS } from './chapters/flood';
import { STAMP_LEVELS } from './chapters/stamps';
import { CIRCUIT_LEVELS } from './chapters/circuits';
import { STORM_LEVELS } from './chapters/storm';
import { FLIP_LEVELS } from './chapters/flip';
import { GROW_LEVELS } from './chapters/grow';
import { ONEWAY_LEVELS } from './chapters/oneway';
import { HATCH_LEVELS } from './chapters/hatch';
import { BEE_LEVELS } from './chapters/bees';
import { MOLEPIG_LEVELS } from './chapters/molepig';
import { TILT_LEVELS } from './chapters/tilt';
import { VINE_LEVELS } from './chapters/vines';
import { GEAR_LEVELS } from './chapters/gears';
import { ELASTIC_LEVELS } from './chapters/elastic';
import { GEYSER_LEVELS } from './chapters/geysers';
import { POPCORN_LEVELS } from './chapters/popcorn';
import { SHEEP_LEVELS } from './chapters/sheep';
import { BELL_LEVELS } from './chapters/bells';
import { COUNTY_LEVELS } from './chapters/county';
import { SCALE_LEVELS } from './chapters/scales';
import { BEAM_LEVELS } from './chapters/beams';
import { TRACTOR_LEVELS } from './chapters/tractor';
import { HUSH_LEVELS } from './chapters/hush';
import { BUBBLE_LEVELS } from './chapters/bubbles';
import { PAINT_LEVELS } from './chapters/paint';
import { TILE_LEVELS } from './chapters/tiles';
import { CANNON_LEVELS } from './chapters/cannon';
import { PLANET_LEVELS } from './chapters/planets';
import { ZIP_LEVELS } from './chapters/zip';
import { HOTAIR_LEVELS } from './chapters/hotair';
import { WHIRL_LEVELS } from './chapters/whirl';
import { GRAIN_LEVELS } from './chapters/grain';
import { GLIDE_LEVELS } from './chapters/glide';
import { KEYS_LEVELS } from './chapters/keys';
import { DUSK_LEVELS } from './chapters/dusk';
import { JELLY_LEVELS } from './chapters/jelly';
import { WALK_LEVELS } from './chapters/walk';
import { ECHO_LEVELS } from './chapters/echo';
import { KNIFE_LEVELS } from './chapters/knife';
import { WHISTLE_LEVELS } from './chapters/whistle';
import { BELLOWS_LEVELS } from './chapters/bellows';
import { FOG_LEVELS } from './chapters/fog';
import { DROPS_LEVELS } from './chapters/drops';
import { PLACE_LEVELS } from './chapters/place';
import { HARVEST_LEVELS } from './chapters/harvest';
import { NIGHT_LEVELS } from './chapters/night';
import { HOP_LEVELS } from './chapters/hop';
import { SWAP_LEVELS } from './chapters/swap';
import { FROST_LEVELS } from './chapters/frost';
import { SCARECROW_LEVELS } from './chapters/scarecrow';
import { MAGNETINK_LEVELS } from './chapters/magnetink';
import { SPROUT_LEVELS } from './chapters/sprout';
import { PENS_LEVELS } from './chapters/pens';
import { TRIPLETS_LEVELS } from './chapters/triplets';
import { RIVAL_LEVELS } from './chapters/rival';
import { CHUTE_LEVELS } from './chapters/chute';
import { PORTAL_LEVELS } from './chapters/portal';
import { CLAY_LEVELS } from './chapters/clay';
import { MOTOR_LEVELS } from './chapters/motor';
import { REWIND_LEVELS } from './chapters/rewind';
import { GUST_LEVELS } from './chapters/gust';
import { LEVER_LEVELS } from './chapters/lever';
import { CLONE_LEVELS } from './chapters/clone';
import { YOKE_LEVELS } from './chapters/yoke';
import { TALENT_LEVELS } from './chapters/talent';
import { BOSSES_A } from './chapters/bossesA';
import { BOSSES_B } from './chapters/bossesB';
import { BARNYARD_LEVELS } from './chapters/barnyard';
import { withBonus } from './bonuses';
import { DRAWN, type ChapterId, type Difficulty, type LevelDef } from './types';

/**
 * Level data. Everything is plain data so levels can be added without touching the engine:
 * pieces on the board, the conditions that win (all, held for `hold` seconds), the
 * conditions that lose (any), and the star thresholds.
 *
 * Every level here has a scripted solution in tests/solutions.ts; `npm test` replays them.
 *
 * Levels are grouped by difficulty, easiest tier first, and ordered from gentlest to
 * toughest inside each tier. The tiers were set from two things: how many ideas a level
 * needs at once, and how forgiving it is (the share of random shapes that solve it,
 * measured with scripts/search.ts).
 */
const CLASSIC_LEVELS: LevelDef[] = [
  {
    id: 'first-drop',
    title: 'Feather the nest',
    difficulty: 'easy',
    goal: 'Drop a shape into the basket.',
    hint: 'Anything you draw becomes solid and falls. Draw something small above the basket.',
    pieces: [{ id: 'cup', shape: { kind: 'cup', w: 2.4, h: 2, t: 0.2 }, x: 5, y: 1, skin: 'basket' }],
    intro: 'Drag to draw a line above the basket, then let go.',
    guide: [[4.3, 5.4], [5.7, 5.0]],
    win: [{ type: 'inZone', a: DRAWN, zone: 'cup.inside' }],
    hold: 1,
    par: { time: 4, shapes: 1 },
  },
  {
    id: 'nudge',
    title: 'Shoo',
    difficulty: 'easy',
    goal: 'Make the hen touch the right wall.',
    hint: 'A slanted line that falls onto the hen will shove her sideways.',
    pieces: [{ id: 'ball', shape: { kind: 'ball', r: 0.45 }, x: 5.5, y: 0.45, skin: 'hen' }],
    win: [{ type: 'touch', a: 'ball', b: 'rightWall' }],
    hold: 0,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'hands-off',
    title: 'No trespassing',
    difficulty: 'easy',
    goal: 'Get a shape into the basket. No drawing behind the chicken wire.',
    hint: 'The ramp is slippery. Draw above it and let the shape slide the rest of the way.',
    pieces: [
      { id: 'ramp', shape: { kind: 'box', w: 4.2, h: 0.25 }, x: 2.4, y: 4.6, angle: -35, fixed: true, friction: 0.05 },
      { id: 'cup', shape: { kind: 'cup', w: 3, h: 1.8, t: 0.2 }, x: 6.2, y: 0.9, skin: 'basket', fixed: true },
    ],
    noDraw: [{ x: 3.4, y: 0, w: 6.6, h: 14 }],
    win: [{ type: 'inZone', a: DRAWN, zone: 'cup.inside' }],
    hold: 1,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'catch',
    title: 'Soft landing',
    difficulty: 'easy',
    goal: 'Keep the hen off the floor for 5 seconds.',
    hint: 'Nothing moves until your first shape lands. Draw a basket where the hen will come down.',
    pieces: [
      { id: 'slope', shape: { kind: 'box', w: 5, h: 0.3 }, x: 3, y: 6, angle: -14, fixed: true },
      { id: 'ball', shape: { kind: 'ball', r: 0.45 }, x: 1.98, y: 6.88, skin: 'hen' },
    ],
    win: [{ type: 'not', cond: { type: 'touch', a: 'ball', b: 'floor' } }],
    lose: [{ type: 'touch', a: 'ball', b: 'floor' }],
    lost: 'The hen hit the floor.',
    hold: 5,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'meet-up',
    title: 'Mother hen',
    difficulty: 'easy',
    goal: 'Bring the hen and her chick together.',
    hint: 'Tilt the beam and they roll together. Just don\u2019t leave anything lying between them.',
    pieces: [
      { id: 'post', shape: { kind: 'box', w: 0.3, h: 2.76 }, x: 5, y: 1.38, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 7, h: 0.2, lip: 0.5 },
        x: 5,
        y: 3,
        pivot: [5, 3],
        pivotLimit: 12,
        pivotFriction: 1,
        skin: 'plank',
      },
      { id: 'a', shape: { kind: 'ball', r: 0.4 }, x: 3.2, y: 3.5, skin: 'hen' },
      { id: 'b', shape: { kind: 'ball', r: 0.4 }, x: 6.8, y: 3.5, skin: 'chick' },
    ],
    win: [{ type: 'touch', a: 'a', b: 'b' }],
    hold: 0.5,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'guard',
    title: 'Hold the line',
    difficulty: 'easy',
    goal: 'Keep the hay bale off the floor for 5 seconds.',
    hint: 'The hen is about to barrel into it. Put something heavy in her way before she gets there.',
    pieces: [
      { id: 'slope', shape: { kind: 'box', w: 4, h: 0.3 }, x: 2.2, y: 6.5, angle: -15, fixed: true },
      { id: 'perch', shape: { kind: 'box', w: 4.5, h: 0.3 }, x: 6.4, y: 5.6, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 1.0, y: 7.45, skin: 'hen' },
      { id: 'bale', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 8.2, y: 6.15, skin: 'hay', density: 0.5 },
    ],
    win: [{ type: 'not', cond: { type: 'touch', a: 'bale', b: 'floor' } }],
    lose: [{ type: 'touch', a: 'bale', b: 'floor' }],
    lost: 'The hay bale hit the floor.',
    hold: 5,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'tip-in',
    title: 'Roll on in',
    difficulty: 'easy',
    goal: 'Put the hen in the basket.',
    hint: 'She is balanced right on the pivot. Weigh down the basket side and she rolls off the end.',
    pieces: [
      { id: 'post', shape: { kind: 'box', w: 0.3, h: 2.76 }, x: 4, y: 1.38, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 5, h: 0.2 },
        x: 4,
        y: 3,
        pivot: [4, 3],
        pivotLimit: 14,
        pivotFriction: 1.5,
        skin: 'plank',
      },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 4, y: 3.55, skin: 'hen' },
      { id: 'cup', shape: { kind: 'cup', w: 2.6, h: 1.7, t: 0.2 }, x: 8.3, y: 0.85, skin: 'basket', fixed: true },
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'dominoes',
    title: 'Dominoes',
    difficulty: 'easy',
    goal: 'Tip over the last plank.',
    hint: 'You only need to reach the first one. Let the planks do the rest.',
    pieces: [
      { id: 'd1', shape: { kind: 'box', w: 0.3, h: 2.4 }, x: 4.2, y: 1.2, skin: 'plank', density: 0.6 },
      { id: 'd2', shape: { kind: 'box', w: 0.3, h: 2.4 }, x: 5.7, y: 1.2, skin: 'plank', density: 0.6 },
      { id: 'd3', shape: { kind: 'box', w: 0.3, h: 2.4 }, x: 7.2, y: 1.2, skin: 'plank', density: 0.6 },
    ],
    noDraw: [{ x: 4.9, y: 0, w: 5.1, h: 14 }],
    win: [{ type: 'tilted', a: 'd3', min: 55 }],
    hold: 0.3,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'off-the-shelf',
    title: 'Off the perch',
    difficulty: 'medium',
    goal: 'Get the hen down to the floor.',
    hint: 'Draw a long line over the hen, high on the wall side and low past the end of the perch. It slides off and takes her along.',
    pieces: [
      { id: 'shelf', shape: { kind: 'box', w: 4.5, h: 0.3 }, x: 2.25, y: 5, fixed: true },
      { id: 'ball', shape: { kind: 'ball', r: 0.45 }, x: 3.2, y: 5.6, skin: 'hen' },
    ],
    win: [{ type: 'touch', a: 'ball', b: 'floor' }],
    hold: 0,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'reach',
    title: 'Corn on high',
    difficulty: 'medium',
    goal: 'Touch the corn with a shape and keep it there.',
    hint: 'It has to stand on its own. A wide base beats a tall stick.',
    pieces: [{ id: 'star', shape: { kind: 'star', r: 0.45 }, x: 5, y: 6.5 }],
    win: [{ type: 'touch', a: DRAWN, b: 'star' }],
    hold: 3,
    par: { time: 5, shapes: 1 },
  },
  {
    id: 'timber',
    title: 'Upset the basket',
    difficulty: 'medium',
    goal: 'Tip the basket over.',
    hint: 'Tall things fall over when pushed near the top. Lean something long against the rim.',
    pieces: [
      { id: 'cup', shape: { kind: 'cup', w: 1.4, h: 2.8, t: 0.18 }, x: 5, y: 1.4, skin: 'basket', density: 0.6 },
    ],
    win: [{ type: 'tilted', a: 'cup', min: 60 }],
    hold: 0.3,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'roof',
    title: 'Off the roof',
    difficulty: 'medium',
    goal: 'Keep the hen and her chick off the floor for 5 seconds.',
    hint: 'They roll off opposite sides. A bird that lands on your shape has not touched the floor.',
    pieces: [
      { id: 'left', shape: { kind: 'box', w: 3, h: 0.3 }, x: 3.6, y: 6, angle: 12, fixed: true },
      { id: 'right', shape: { kind: 'box', w: 3, h: 0.3 }, x: 6.4, y: 6, angle: -12, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 4.06, y: 6.72, skin: 'hen' },
      { id: 'chick', shape: { kind: 'ball', r: 0.4 }, x: 5.93, y: 6.67, skin: 'chick' },
    ],
    win: [
      { type: 'not', cond: { type: 'touch', a: 'hen', b: 'floor' } },
      { type: 'not', cond: { type: 'touch', a: 'chick', b: 'floor' } },
    ],
    lose: [
      { type: 'touch', a: 'hen', b: 'floor' },
      { type: 'touch', a: 'chick', b: 'floor' },
    ],
    lost: 'A bird hit the floor.',
    hold: 5,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'twins',
    title: 'Double helping',
    difficulty: 'medium',
    goal: 'Touch both kernels of corn at once and hold.',
    hint: 'One shape can do it. Think table, not tower.',
    pieces: [
      { id: 's1', shape: { kind: 'star', r: 0.45 }, x: 2.5, y: 5.5 },
      { id: 's2', shape: { kind: 'star', r: 0.45 }, x: 7.5, y: 5.5 },
    ],
    win: [
      { type: 'touch', a: DRAWN, b: 's1' },
      { type: 'touch', a: DRAWN, b: 's2' },
    ],
    hold: 3,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'bridge',
    title: 'To the other side',
    difficulty: 'medium',
    goal: 'Get the hen across to the far ledge.',
    hint: 'The hen starts rolling as soon as your first shape lands. Make that shape a bridge.',
    pieces: [
      { id: 'left', shape: { kind: 'box', w: 3.5, h: 0.3 }, x: 1.75, y: 5.2, angle: -12, fixed: true },
      { id: 'right', shape: { kind: 'box', w: 3.5, h: 0.3 }, x: 8.25, y: 4.2, angle: -3, fixed: true },
      { id: 'ball', shape: { kind: 'ball', r: 0.45 }, x: 0.87, y: 6.0, skin: 'hen' },
    ],
    zones: [{ id: 'ledge', x: 8.25, y: 5.2, w: 3.5, h: 1.6 }],
    win: [{ type: 'inZone', a: 'ball', zone: 'ledge' }],
    lose: [{ type: 'below', a: 'ball', y: 3 }],
    lost: 'The hen fell into the gap.',
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'liftoff',
    title: 'Flying lesson',
    difficulty: 'medium',
    goal: 'Launch the hen above the line.',
    hint: 'Weight comes from ink. Scribble something big and drop it on the high end.',
    pieces: [
      { id: 'fulcrum', shape: { kind: 'poly', points: [[-0.55, 0], [0.55, 0], [0, 0.88]] }, x: 5, y: 0, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 6, h: 0.2, lip: 0.3 },
        x: 5,
        y: 1,
        angle: 17,
        pivot: [5, 1],
        pivotLimit: 17.5,
        skin: 'plank',
      },
      { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 2.56, y: 0.79, skin: 'hen', density: 0.5 },
    ],
    win: [{ type: 'above', a: 'ball', y: 4.5 }],
    hold: 0,
    par: { time: 5, shapes: 1 },
  },
  {
    id: 'outweigh',
    title: 'Heavier than it looks',
    difficulty: 'medium',
    goal: 'Lift the hay bale above the line and hold it there.',
    hint: 'One line won\u2019t do it. The bale weighs as much as about five metres of ink.',
    pieces: [
      { id: 'post', shape: { kind: 'box', w: 0.3, h: 1.36 }, x: 5, y: 0.68, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 6, h: 0.2, lip: 0.4 },
        x: 5,
        y: 1.6,
        angle: -9,
        pivot: [5, 1.6],
        pivotLimit: 9.5,
        skin: 'plank',
      },
      { id: 'block', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 7.45, y: 1.71, angle: -9, skin: 'hay', density: 1.2 },
    ],
    win: [{ type: 'above', a: 'block', y: 2.3 }],
    hold: 2,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'tall-order',
    title: 'Tall order',
    difficulty: 'medium',
    goal: 'Touch both kernels of corn at once and hold.',
    hint: 'One is low and one is high. A lopsided table reaches both.',
    pieces: [
      { id: 's1', shape: { kind: 'star', r: 0.45 }, x: 2.5, y: 3 },
      { id: 's2', shape: { kind: 'star', r: 0.45 }, x: 7.5, y: 7 },
    ],
    win: [
      { type: 'touch', a: DRAWN, b: 's1' },
      { type: 'touch', a: DRAWN, b: 's2' },
    ],
    hold: 3,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'under-the-bar',
    title: 'Under the bar',
    difficulty: 'medium',
    goal: 'Touch the corn and hold. No drawing behind the chicken wire.',
    hint: 'A long line laid on the slippery ramp slides down and shoots along the floor.',
    pieces: [
      { id: 'ramp', shape: { kind: 'box', w: 3.6, h: 0.25 }, x: 1.9, y: 1.6, angle: -38, fixed: true, friction: 0.05 },
      { id: 'bar', shape: { kind: 'box', w: 4, h: 0.3 }, x: 6, y: 1.6, fixed: true },
      { id: 'star', shape: { kind: 'star', r: 0.45 }, x: 5.2, y: 0.6 },
    ],
    noDraw: [{ x: 3.6, y: 0, w: 6.4, h: 3 }],
    win: [{ type: 'touch', a: DRAWN, b: 'star' }],
    hold: 2,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'hole-in-one',
    title: 'Home to roost',
    difficulty: 'hard',
    goal: 'Put the hen in the basket.',
    hint: 'Push too hard and she overshoots. A short, light line gives a gentle push.',
    pieces: [
      { id: 'shelf', shape: { kind: 'box', w: 4, h: 0.3 }, x: 2, y: 6, fixed: true },
      { id: 'ball', shape: { kind: 'ball', r: 0.45 }, x: 3.1, y: 6.6, skin: 'hen' },
      { id: 'cup', shape: { kind: 'cup', w: 2.4, h: 1.7, t: 0.2 }, x: 5.3, y: 0.85, skin: 'basket', fixed: true },
    ],
    win: [{ type: 'inZone', a: 'ball', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'lean',
    title: 'Lean on me',
    difficulty: 'hard',
    goal: 'Touch the corn and hold. No drawing behind the chicken wire.',
    hint: 'Stand a long line outside the wire, tilted towards the post, and let it fall across the top.',
    pieces: [
      { id: 'post', shape: { kind: 'box', w: 0.5, h: 4.3 }, x: 5, y: 2.15, fixed: true },
      { id: 'star', shape: { kind: 'star', r: 0.45 }, x: 5, y: 4.7 },
    ],
    noDraw: [{ x: 3.4, y: 0, w: 3.2, h: 14 }],
    win: [{ type: 'touch', a: DRAWN, b: 'star' }],
    hold: 3,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'over-the-fence',
    title: 'Over the fence',
    difficulty: 'hard',
    goal: 'Launch the hen over the fence.',
    hint: 'She flies towards the pivot. The heavier the drop, the further she goes.',
    pieces: [
      { id: 'fulcrum', shape: { kind: 'poly', points: [[-0.55, 0], [0.55, 0], [0, 0.88]] }, x: 3.6, y: 0, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 5, h: 0.2, lip: 0.3 },
        x: 3.6,
        y: 1,
        angle: 20,
        pivot: [3.6, 1],
        pivotLimit: 20.5,
        skin: 'plank',
      },
      { id: 'hen', shape: { kind: 'ball', r: 0.4 }, x: 1.63, y: 0.76, skin: 'hen', density: 0.5 },
      { id: 'fence', shape: { kind: 'box', w: 0.3, h: 3.2 }, x: 7.3, y: 1.6, fixed: true },
    ],
    zones: [{ id: 'pen', x: 8.72, y: 1.6, w: 2.56, h: 3.2 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'pen' }],
    hold: 1,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'spill',
    title: 'Fly the coop',
    difficulty: 'hard',
    goal: 'Get the chick out of the basket and onto the floor.',
    hint: 'You can\u2019t reach in, so move the basket instead.',
    pieces: [
      { id: 'cup', shape: { kind: 'cup', w: 1.5, h: 2.6, t: 0.18 }, x: 5, y: 1.3, skin: 'basket', density: 0.4 },
      { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 5, y: 0.58, skin: 'chick', density: 0.3 },
    ],
    win: [{ type: 'touch', a: 'ball', b: 'floor' }],
    hold: 0,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'slide-home',
    title: 'The long way home',
    difficulty: 'hard',
    goal: 'Put the hen in the basket.',
    hint: 'She will fall short on her own. A slanted line in her path can bounce her the rest of the way.',
    pieces: [
      { id: 'perch', shape: { kind: 'box', w: 3.5, h: 0.3 }, x: 1.75, y: 7, angle: -10, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 0.87, y: 7.77, skin: 'hen' },
      { id: 'cup', shape: { kind: 'cup', w: 2.4, h: 1.7, t: 0.2 }, x: 8.3, y: 0.85, skin: 'basket', fixed: true },
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 9, shapes: 1 },
  },
  {
    id: 'topple',
    title: 'Hay up there',
    difficulty: 'hard',
    goal: 'Knock the hay bale down to the floor.',
    hint: 'A long line leaning towards the post falls like a hammer.',
    pieces: [
      { id: 'tower', shape: { kind: 'box', w: 0.8, h: 6 }, x: 4.5, y: 3, fixed: true },
      { id: 'box', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 4.5, y: 6.45, skin: 'hay' },
    ],
    win: [{ type: 'touch', a: 'box', b: 'floor' }],
    hold: 0,
    par: { time: 6, shapes: 1 },
  },
  {
    id: 'bale-stack',
    title: 'Two for one',
    difficulty: 'hard',
    goal: 'Knock both hay bales down to the floor.',
    hint: 'Hit the bottom bale and the top one has nowhere to stay.',
    pieces: [
      { id: 'tower', shape: { kind: 'box', w: 0.8, h: 5 }, x: 4.5, y: 2.5, fixed: true },
      { id: 'b1', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 4.5, y: 5.45, skin: 'hay', density: 0.6 },
      { id: 'b2', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 4.5, y: 6.35, skin: 'hay', density: 0.6 },
    ],
    win: [
      { type: 'touch', a: 'b1', b: 'floor' },
      { type: 'touch', a: 'b2', b: 'floor' },
    ],
    hold: 0.2,
    par: { time: 7, shapes: 1 },
  },
  {
    id: 'three-bales',
    title: 'Clean sweep',
    difficulty: 'hard',
    goal: 'Knock all three hay bales down to the floor.',
    hint: 'Knock out the bottom bale and the two above it have nothing to stand on.',
    pieces: [
      { id: 'tower', shape: { kind: 'box', w: 0.8, h: 4 }, x: 4.5, y: 2, fixed: true },
      { id: 'b1', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 4.5, y: 4.45, skin: 'hay', density: 0.6 },
      { id: 'b2', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 4.5, y: 5.35, skin: 'hay', density: 0.6 },
      { id: 'b3', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 4.5, y: 6.25, skin: 'hay', density: 0.6 },
    ],
    win: [
      { type: 'touch', a: 'b1', b: 'floor' },
      { type: 'touch', a: 'b2', b: 'floor' },
      { type: 'touch', a: 'b3', b: 'floor' },
    ],
    hold: 0.2,
    par: { time: 9, shapes: 1 },
  },
  {
    id: 'brake',
    title: 'Bridge and brake',
    difficulty: 'expert',
    goal: 'Get the hen onto the far ledge, and keep her there.',
    hint: 'A bridge gets her across, but she arrives fast and the ledge is short. Something has to stop her.',
    pieces: [
      { id: 'left', shape: { kind: 'box', w: 3.5, h: 0.3 }, x: 1.75, y: 5.2, angle: -12, fixed: true },
      { id: 'right', shape: { kind: 'box', w: 2.2, h: 0.3 }, x: 7.4, y: 4.25, fixed: true },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 0.87, y: 6.0, skin: 'hen' },
    ],
    zones: [{ id: 'ledge', x: 7.4, y: 5.1, w: 2.2, h: 1.4 }],
    win: [{ type: 'inZone', a: 'hen', zone: 'ledge' }],
    lose: [{ type: 'below', a: 'hen', y: 3.2 }],
    lost: 'The hen fell off.',
    hold: 2,
    par: { time: 9, shapes: 1 },
  },
  {
    id: 'nest-shot',
    title: 'Nest shot',
    difficulty: 'expert',
    goal: 'Launch the hen into the basket.',
    hint: 'Too little ink and she falls short, too much and she sails over. Start small and add rows.',
    pieces: [
      { id: 'fulcrum', shape: { kind: 'poly', points: [[-0.55, 0], [0.55, 0], [0, 0.88]] }, x: 3.6, y: 0, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 5, h: 0.2, lip: 0.3 },
        x: 3.6,
        y: 1,
        angle: 20,
        pivot: [3.6, 1],
        pivotLimit: 20.5,
        skin: 'plank',
      },
      { id: 'hen', shape: { kind: 'ball', r: 0.4 }, x: 1.63, y: 0.76, skin: 'hen', density: 0.5 },
      { id: 'post', shape: { kind: 'box', w: 0.3, h: 2.6 }, x: 7.5, y: 1.3, fixed: true },
      { id: 'cup', shape: { kind: 'cup', w: 1.9, h: 1.3, t: 0.2 }, x: 7.5, y: 3.25, skin: 'basket', fixed: true },
    ],
    win: [{ type: 'inZone', a: 'hen', zone: 'cup.inside' }],
    hold: 1,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'delivery',
    title: 'Special delivery',
    difficulty: 'expert',
    goal: 'Launch the hen above the line. No drawing behind the chicken wire.',
    hint: 'You can\u2019t reach the high end, but the chute can. Send something heavy down it.',
    pieces: [
      { id: 'fulcrum', shape: { kind: 'poly', points: [[-0.55, 0], [0.55, 0], [0, 0.88]] }, x: 5, y: 0, fixed: true },
      {
        id: 'beam',
        shape: { kind: 'plank', w: 6, h: 0.2, lip: 0.3 },
        x: 5,
        y: 1,
        angle: 17,
        pivot: [5, 1],
        pivotLimit: 17.5,
        skin: 'plank',
      },
      { id: 'hen', shape: { kind: 'ball', r: 0.4 }, x: 2.56, y: 0.79, skin: 'hen', density: 0.5 },
      { id: 'chute', shape: { kind: 'box', w: 4.6, h: 0.25 }, x: 3.0, y: 8.2, angle: -28, fixed: true, friction: 0.15 },
    ],
    noDraw: [{ x: 5.2, y: 0, w: 4.8, h: 14 }],
    win: [{ type: 'above', a: 'hen', y: 3.2 }],
    hold: 0,
    par: { time: 8, shapes: 1 },
  },
  {
    id: 'rescue',
    title: 'Bring her chick back',
    difficulty: 'expert',
    goal: 'Get the chick out of the basket and over to the hen.',
    hint: 'Hook the far rim and drag the basket over towards the hen. Once its mouth dips, the chick rolls out to her.',
    pieces: [
      { id: 'cup', shape: { kind: 'cup', w: 1.5, h: 2.6, t: 0.18 }, x: 3, y: 1.3, skin: 'basket', density: 0.4 },
      { id: 'chick', shape: { kind: 'ball', r: 0.4 }, x: 3, y: 0.58, skin: 'chick', density: 0.3 },
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 6.3, y: 0.45, skin: 'hen' },
    ],
    win: [{ type: 'touch', a: 'chick', b: 'hen' }],
    hold: 0.2,
    par: { time: 9, shapes: 1 },
  },
];

const BOSSES = [...BOSSES_A, ...BOSSES_B];
/** The older chapters have their last level in a file of its own. */
const withBoss = (levels: LevelDef[]) => [...levels, ...BOSSES.filter((b) => b.chapter === levels[0]?.chapter)];

/** Every level in play order. The classic tiers come first, so their numbers never change; chapters follow. */
export const LEVELS: LevelDef[] = [
  CLASSIC_LEVELS,
  INK_LEVELS,
  YARD_LEVELS,
  PIN_LEVELS,
  THRIFT_LEVELS,
  MIX_LEVELS,
  EGG_LEVELS,
  POND_LEVELS,
  ROPE_LEVELS,
  MAGNET_LEVELS,
  GATE_LEVELS,
  CRATE_LEVELS,
  BURROW_LEVELS,
  HONEY_LEVELS,
  BELT_LEVELS,
  MILL_LEVELS,
  FIRE_LEVELS,
  CHICK_LEVELS,
  ERASER_LEVELS,
  SLING_LEVELS,
  SNIPS_LEVELS,
  SNOW_LEVELS,
  CART_LEVELS,
  SEASON_LEVELS,
  TALL_LEVELS,
  LIFT_LEVELS,
  MOON_LEVELS,
  VANISH_LEVELS,
  MIRROR_LEVELS,
  ROCKET_LEVELS,
  GLASS_LEVELS,
  ANIMAL_LEVELS,
  FLOOD_LEVELS,
  STAMP_LEVELS,
  CIRCUIT_LEVELS,
  STORM_LEVELS,
  FLIP_LEVELS,
  GROW_LEVELS,
  ONEWAY_LEVELS,
  HATCH_LEVELS,
  BEE_LEVELS,
  MOLEPIG_LEVELS,
  TILT_LEVELS,
  VINE_LEVELS,
  GEAR_LEVELS,
  ELASTIC_LEVELS,
  GEYSER_LEVELS,
  POPCORN_LEVELS,
  SHEEP_LEVELS,
  BELL_LEVELS,
  COUNTY_LEVELS,
  SCALE_LEVELS,
  BEAM_LEVELS,
  TRACTOR_LEVELS,
  HUSH_LEVELS,
  BUBBLE_LEVELS,
  PAINT_LEVELS,
  TILE_LEVELS,
  CANNON_LEVELS,
  PLANET_LEVELS,
  ZIP_LEVELS,
  HOTAIR_LEVELS,
  WHIRL_LEVELS,
  GRAIN_LEVELS,
  GLIDE_LEVELS,
  KEYS_LEVELS,
  DUSK_LEVELS,
  JELLY_LEVELS,
  WALK_LEVELS,
  ECHO_LEVELS,
  KNIFE_LEVELS,
  WHISTLE_LEVELS,
  BELLOWS_LEVELS,
  FOG_LEVELS,
  DROPS_LEVELS,
  PLACE_LEVELS,
  HARVEST_LEVELS,
  HOP_LEVELS,
  SWAP_LEVELS,
  FROST_LEVELS,
  SCARECROW_LEVELS,
  MAGNETINK_LEVELS,
  SPROUT_LEVELS,
  PENS_LEVELS,
  TRIPLETS_LEVELS,
  RIVAL_LEVELS,
  CHUTE_LEVELS,
  PORTAL_LEVELS,
  CLAY_LEVELS,
  MOTOR_LEVELS,
  REWIND_LEVELS,
  GUST_LEVELS,
  LEVER_LEVELS,
  CLONE_LEVELS,
  YOKE_LEVELS,
  TALENT_LEVELS,
  BARNYARD_LEVELS,
  NIGHT_LEVELS,
].flatMap(withBoss).map(withBonus);

/** The tiers in play order, with the line shown under each heading in the barn. */
export const DIFFICULTIES: Array<{ id: Difficulty; label: string; blurb: string }> = [
  { id: 'easy', label: 'Easy', blurb: 'One idea at a time, and plenty of room for error.' },
  { id: 'medium', label: 'Medium', blurb: 'There is a trick to spot, or it takes a steadier hand.' },
  { id: 'hard', label: 'Hard', blurb: 'Tight margins, and far fewer shapes that work.' },
  { id: 'expert', label: 'Expert', blurb: 'One shape has to do two jobs, or weigh exactly enough.' },
];

/** The mechanic chapters, listed after the tiers. */
const CHAPTERS: Array<{ id: ChapterId; label: string; blurb: string }> = [
  { id: 'inks', label: 'Special inks', blurb: 'The same drawing hand, with ink that bounces, slides or floats.' },
  { id: 'yard', label: 'Farm hazards', blurb: 'Fans, trampolines and a fox. Some help, some do not.' },
  { id: 'pins', label: 'Pins', blurb: 'Tap a shape to pin it to the board, and build your own machines.' },
  { id: 'thrift', label: 'Ink limit', blurb: 'Only so much ink in the pot. Make every line count.' },
  { id: 'mix', label: 'Ink choice', blurb: 'More than one pot of ink. Pick the right one for each shape.' },
  { id: 'eggs', label: 'Eggs', blurb: 'Handle with care: eggs crack if they land too hard.' },
  { id: 'pond', label: 'The pond', blurb: 'Some shapes float and some sink. Mind the hen.' },
  { id: 'rope', label: 'Rope', blurb: 'Tie things up, let them swing, or tow them along.' },
  { id: 'magnets', label: 'Magnets', blurb: 'Magnets pull or push anything metal, even through a wall.' },
  { id: 'gates', label: 'Gates', blurb: 'Put some weight on a button and see what opens.' },
  { id: 'crates', label: 'Crates', blurb: 'Crates are in the way, until something hits them hard enough.' },
  { id: 'burrows', label: 'Burrows', blurb: 'In at one end of the burrow and out at the other, just as fast.' },
  { id: 'honey', label: 'Honey ink', blurb: 'Honey sticks to whatever it touches, and does not let go.' },
  { id: 'belts', label: 'Conveyor belts', blurb: 'Hop on. Belts only go one way, unless a button says so.' },
  { id: 'mills', label: 'Windmills', blurb: 'Round and round. It is all about the moment.' },
  { id: 'fire', label: 'Fire', blurb: 'Fire eats hay and ink alike. Keep the birds well away.' },
  { id: 'chicks', label: 'Little followers', blurb: 'Where the hen goes, the chicks go.' },
  { id: 'eraser', label: 'Eraser', blurb: 'What you have drawn, you can rub out again.' },
  { id: 'sling', label: 'Slingshot', blurb: 'Pull back, take aim and let go.' },
  { id: 'snips', label: 'Scissors', blurb: 'Snip, snap. Get your line past the blades in time, or let them have it.' },
  { id: 'snow', label: 'Mud and snow', blurb: 'Mud slows you down, and a snowball only gets bigger.' },
  { id: 'cart', label: 'House on wheels', blurb: 'Load it, push it, and mind the hill.' },
  { id: 'seasons', label: 'Four seasons', blurb: 'Once round the year on the farm.' },
  { id: 'tall', label: 'Contraptions', blurb: 'Too tall for the screen. One thing leads to another, all the way.' },
  { id: 'lifts', label: 'Lifts', blurb: 'What goes up on one side comes down on the other.' },
  { id: 'moon', label: 'On the moon', blurb: 'Everything falls slowly here, and goes a long way.' },
  { id: 'vanish', label: 'Vanishing ink', blurb: 'Here one moment, gone the next. Draw it just in time.' },
  { id: 'mirror', label: 'Mirror', blurb: 'Whatever you draw on one side turns up on the other as well.' },
  { id: 'rockets', label: 'Fireworks', blurb: 'Light the fuse and stand well back.' },
  { id: 'glass', label: 'Breakables', blurb: 'Glass shatters, thin planks snap, and ice does not like the heat.' },
  { id: 'animals', label: 'Goat and crow', blurb: 'The goat butts, the crow steals. Both can be of use.' },
  { id: 'flood', label: 'High water', blurb: 'The water is coming up. Get the hen out of the way.' },
  { id: 'stamps', label: 'Stamps', blurb: 'No drawing here: turn and place the shapes you are given.' },
  { id: 'circuits', label: 'Circuits', blurb: 'Copper ink carries power from the battery to whatever needs it.' },
  { id: 'storm', label: 'Thunderstorm', blurb: 'Lightning strikes whatever is highest. Make sure that is not the hen.' },
  { id: 'flip', label: 'Upside down', blurb: 'In some places, up is down.' },
  { id: 'grow', label: 'Mushrooms', blurb: 'Blue mushrooms make things small, and red ones make them big.' },
  { id: 'oneway', label: 'One way only', blurb: 'Up through the floor, round with the turnstile, and no way back.' },
  { id: 'hatch', label: 'Hatching', blurb: 'Keep an egg warm for a while, but not too warm.' },
  { id: 'bees', label: 'Bees', blurb: 'Best not to bump into the hive. Unless you want to.' },
  { id: 'molepig', label: 'Mole and pig', blurb: 'The mole pops up when it suits him, and the pig eats all he can find.' },
  { id: 'tilt', label: 'Tilt', blurb: 'Tip the whole board, and see where everything rolls.' },
  { id: 'vines', label: 'Vines', blurb: 'Water the seed, and give the vine something to climb.' },
  { id: 'gears', label: 'Gears', blurb: 'Draw a wheel on a hub, and it drives whatever it touches.' },
  { id: 'elastic', label: 'Elastic ink', blurb: 'It stretches, and it snaps back.' },
  { id: 'geysers', label: 'Geysers', blurb: 'Hot water from below, right on time. Hop on.' },
  { id: 'popcorn', label: 'Popcorn', blurb: 'Warm the corn, and make some room.' },
  { id: 'sheep', label: 'Sheepdog', blurb: 'The dog follows your lines, and the sheep run from the dog.' },
  { id: 'bells', label: 'Bells', blurb: 'Ring them in the right order, and it is music.' },
  { id: 'county', label: 'County fair', blurb: 'Thunder, bees, mushrooms and moles, all at the same show.' },
  { id: 'scales', label: 'Scales', blurb: 'A pan on either side. Get the weight just right, and they hang level.' },
  { id: 'beams', label: 'Sunbeams', blurb: 'Light bounces off your lines. Send it round the corner, to the sunflowers.' },
  { id: 'tractor', label: 'Tractor', blurb: 'It has an engine, and no wheels. Draw them on, and off it goes.' },
  { id: 'hush', label: 'Hush', blurb: 'The dog is asleep. Set things down gently, and he stays that way.' },
  { id: 'bubbles', label: 'Bubbles', blurb: 'Up they float, with a hen inside if you like. They burst on anything you draw.' },
  { id: 'paint', label: 'Paint', blurb: 'Under the shower and out in red. Every nest wants its own colour.' },
  { id: 'tiles', label: 'Dominoes', blurb: 'Tip the first one, and the rest sort themselves out.' },
  { id: 'cannon', label: 'Cannon', blurb: 'In at the mouth, and out again with a bang.' },
  { id: 'planets', label: 'Little planets', blurb: 'Every one of them has a pull of its own, and down is wherever it is.' },
  { id: 'zip', label: 'Zip line', blurb: 'Hang the gondola on the wire, and away it goes. Or draw a wire of your own.' },
  { id: 'hotair', label: 'Hot air', blurb: 'Light a fire under it, and up it goes. Let it cool, and down it comes.' },
  { id: 'whirl', label: 'Whirlwind', blurb: 'It picks up whatever is light enough, and puts it down where it likes.' },
  { id: 'grain', label: 'Grain', blurb: 'It pours like water and piles up like sand. Show it the way.' },
  { id: 'glide', label: 'Glider ink', blurb: 'It does not just fall. It sails.' },
  { id: 'keys', label: 'Keys and cages', blurb: 'Bring the key to the lock with the same sign.' },
  { id: 'dusk', label: 'Day and night', blurb: 'Fireflies come out at night, and flowers go by the sun. Wait for the right moment.' },
  { id: 'jelly', label: 'Jelly', blurb: 'It wobbles, it gives, and it does not break.' },
  { id: 'walk', label: 'Sleepwalking', blurb: 'She walks straight on, fast asleep. Smooth the way for her.' },
  { id: 'echo', label: 'Echo ink', blurb: 'Draw it once, and it comes a second time.' },
  { id: 'knife', label: 'Knife', blurb: 'Draw it whole, and cut it when the time is right.' },
  { id: 'whistle', label: 'Whistle', blurb: 'One whistle, and it stands still in mid-air. But not for long.' },
  { id: 'bellows', label: 'Bellows', blurb: 'Drop something on them, and out comes a puff of air.' },
  { id: 'fog', label: 'Fog', blurb: 'Have a good look around while you can.' },
  { id: 'drops', label: 'Ink drops', blurb: 'The pot is nearly empty. There is more of it out there.' },
  { id: 'place', label: 'Where to start', blurb: 'This time you say where she sits to begin with.' },
  { id: 'harvest', label: 'Harvest festival', blurb: 'Balloons, dominoes and a cannon full of keys. Everybody brought something.' },
  { id: 'hop', label: 'Hop', blurb: 'Tap the hen, and up she goes. Only a few times, so pick your moment.' },
  { id: 'swap', label: 'Swap', blurb: 'Tap two things, and they change places.' },
  { id: 'frost', label: 'Frost', blurb: 'One tap, and the pond is frozen over. Not for long.' },
  { id: 'scarecrow', label: 'Scarecrow', blurb: 'Foxes and crows keep well away from it. Put it where it helps.' },
  { id: 'magnetink', label: 'Magnet ink', blurb: 'What you draw with it pulls iron towards it.' },
  { id: 'sprout', label: 'Growing ink', blurb: 'Draw a little, and it grows a lot, straight on until something is in the way.' },
  { id: 'pens', label: 'Pens', blurb: 'A thick line is heavy and stiff. A thin one is light, and snaps under a load.' },
  { id: 'triplets', label: 'Triplets', blurb: 'One line, and it lands on every board at once. It has to solve them all.' },
  { id: 'rival', label: 'Rival rooster', blurb: 'He is after the corn as well. Get there first, or get in his way.' },
  { id: 'chute', label: 'Parachute', blurb: 'With a parachute she comes down slowly, and the wind takes her a long way.' },
  { id: 'portal', label: 'Portals', blurb: 'Two lines that are one place. What goes into the first comes out of the second.' },
  { id: 'clay', label: 'Clay', blurb: 'Soft at first, and it sags. Then it dries, and stays the way it is.' },
  { id: 'motor', label: 'Motor ink', blurb: 'Whatever you draw with it turns, and keeps turning.' },
  { id: 'rewind', label: 'Rewind', blurb: 'Send one thing three seconds back. Everything else carries on.' },
  { id: 'gust', label: 'Gust', blurb: 'A swipe across the board, and the wind blows that way.' },
  { id: 'lever', label: 'Levers', blurb: 'A tap on the lever, and the gates, belts and fans it is tied to change over.' },
  { id: 'clone', label: 'Double', blurb: 'Tap a bale, a weight or your own line, and there are two of it.' },
  { id: 'yoke', label: 'Yoked hens', blurb: 'Two hens on one string. Where one goes, the other has to follow.' },
  { id: 'talent', label: 'Talents', blurb: 'A heavy hen, a feather of a hen, and one that sticks to everything.' },
  { id: 'barnyard', label: 'Barnyard', blurb: 'Everything at once. Tricks from every row, mixed together.' },
  { id: 'night', label: 'Barnyard at night', blurb: 'The newer tricks mixed together, by lantern light.' },
];

export type SectionId = Difficulty | ChapterId;

/** Every floor of the barn, in the order LEVELS is grouped. */
export const SECTIONS: Array<{ id: SectionId; label: string; blurb: string }> = [...DIFFICULTIES, ...CHAPTERS];

/** The floor a level lives on. Levels unlock within their own section. */
export function sectionOf(level: Pick<LevelDef, 'difficulty' | 'chapter'>): SectionId {
  return level.chapter ?? level.difficulty;
}
