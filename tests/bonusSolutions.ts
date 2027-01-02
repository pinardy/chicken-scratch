import { cut, flip, gust, hop, place, rewind, scare, whistle } from '../src/game/solutions/shapes';
import { DEG } from '../src/game/geometry';
import type { Vec } from '../src/game/types';
import { loop, pull, stamp, tip, zigzag, type ScriptedShape } from './shapes';
import { hitch, wheel } from '../src/game/solutions/tractor';

/** A loop with a gap of some 60 degrees in it, that starts in this direction. */
const unclosed = (x: number, y: number, r: number, from = -60): Vec[] =>
  Array.from({ length: 19 }, (_, i): Vec => [x + r * Math.cos((from + i * 16.5) * DEG), y + r * Math.sin((from + i * 16.5) * DEG)]);

/** One script per level that wins it with its extra challenge met (src/game/bonuses.ts), by level id. */
export const BONUS_SOLUTIONS: Record<string, ScriptedShape[]> = {
  // ---- easy
  'first-drop': [
    { at: 0, points: [[0.2, 0.2], [0.2, 5.5], [3.6, 2.4], [3.6, 0.2]] },
    { at: 1.5, points: loop(1.2, 6, 0.3) },
  ],
  nudge: [{ at: 0, points: [[6.32, 8.07], [6.12, 8.83], [5.56, 9.39], [4.79, 9.6], [4.02, 9.39], [3.46, 8.83], [3.26, 8.07], [3.46, 7.3], [4.02, 6.74], [4.79, 6.54], [5.56, 6.74], [6.12, 7.3], [6.32, 8.07]] }],
  'hands-off': [{ at: 0, points: [[3.2, 4.4]] }],
  catch: [{ at: 0, points: zigzag(3.1, 4.4, 8.1, 9.2, 10) }],
  'meet-up': [
    { at: 0, points: [[2.5, 3.8]] },
    { at: 0.5, points: [[2.1, 3.8]] },
  ],
  guard: [{ at: 0, points: zigzag(4.9, 6.4, 6.1, 7.4, 8) }],
  'tip-in': [{ at: 0, points: [[5.15, 5]] }],
  dominoes: [{ at: 0, points: [[4.6, 1.1], [4.8, 2.55]] }],
  // ---- medium
  'off-the-shelf': [{ at: 0, points: [[2.1, 7.45], [2.6, 8.2]] }],
  reach: [{ at: 0, points: [[0.2, 13], [9.8, 0.2]] }],
  timber: [{ at: 0, points: zigzag(4.3, 5.35, 3, 4.7, 8) }],
  roof: [{ at: 0, points: [[1.9, 5], [1.9, 7.4], [8.1, 7.4], [8.1, 5]] }],
  twins: [{ at: 0, points: [[1.7, 4.5], [2.6, 5.6], [7.2, 5.4], [6.8, 0.3], [3.5, 0.3]] }],
  bridge: [{ at: 0, points: [[3.5, 9.5], [5.9, 8.6], [8.3, 9.5]] }],
  liftoff: [{ at: 0, points: zigzag(6.8, 7.7, 9.5, 11, 10) }],
  outweigh: [{ at: 0, points: [[1.7, 7.5], [1.9, 5.75], [3.5, 5.8], [2.8, 6.75]] }],
  'tall-order': [{ at: 0, points: [[0.15, 0.15], [9.85, 9.6]] }],
  'under-the-bar': [{ at: 0, points: [[1.65, 10.75], [2.35, 10.85]] }],
  // ---- hard
  'hole-in-one': [{ at: 0, points: zigzag(1.95, 3.15, 9.8, 10.8, 4) }],
  lean: [{ at: 0, points: [[7.25, 2.1], [6.8, 6.75]] }],
  'over-the-fence': [
    { at: 0, points: [[7.8, 1.4], [7.8, 0.2], [9.8, 0.2], [9.8, 1.4]] },
    { at: 3.6, points: zigzag(3.95, 5.35, 6.8, 8.8, 14) },
  ],
  spill: [{ at: 0, points: [[3.8, 10], [6.75, 1.7]] }],
  'slide-home': [{ at: 0, points: loop(5.4, 1.15, 1) }],
  topple: [{ at: 0, points: [[6.54, 11.2], [6.34, 11.97], [5.78, 12.53], [5.01, 12.73], [4.24, 12.53], [3.68, 11.97], [3.48, 11.2], [3.68, 10.43], [4.24, 9.87], [5.01, 9.66], [5.78, 9.87], [6.34, 10.43], [6.54, 11.2]] }],
  'bale-stack': [{ at: 0, points: [[9.3, 3.1], [5.2, 8.8]] }],
  'three-bales': [{ at: 0, points: loop(2.8, 11.1, 1.7) }],
  // ---- expert
  brake: [
    { at: 0, points: [[3, 5.25], [6.6, 4.65]] },
    { at: 0.9, points: [[7.9, 4.55], [9.85, 6.6]] },
  ],
  'nest-shot': [{ at: 0, points: zigzag(4.3, 5.4, 5.8, 8.2, 10) }],
  delivery: [{ at: 0, points: zigzag(4.4, 5, 8.1, 8.7, 10) }],
  rescue: [{ at: 0, points: [[2.9, 3.25], [6.7, 7.6], [2.3, 5.4]] }],
  // ---- inks
  'ink-spring-chicken': [{ at: 0, points: loop(4.45, 1.2, 1.1) }],
  'ink-up-and-in': [{ at: 0, points: loop(6.4, 4.4, 0.5) }],
  'ink-slippery-slope': [{ at: 0, points: [[3.75, 3]] }],
  'ink-hay-ride': [{ at: 0, points: [[3.75, 2.1], [6.4, 0.4]] }],
  'ink-basket-lift': [{ at: 0, points: zigzag(4.7, 5.25, 0.7, 2.5, 22) }],
  'ink-hen-pong': [{ at: 0, points: [[7.38, 0.66], [7.85, 1.09], [7.38, 1.51], [7.85, 1.93], [7.28, 2.48], [7.85, 2.78]] }],
  // ---- yard
  'yard-windbreak': [{ at: 0, points: [[5.95, 5], [5.95, 7.3], [7.1, 7.3], [7.1, 5]] }],
  'yard-spring-corn': [{ at: 0, points: [[3.85, 0.4], [4.6, 2.6]] }],
  'yard-good-fences': [{ at: 0, points: [[5.5, 1]] }],
  'yard-updraft': [
    { at: 0, points: [[2.58, 6.84]] },
    { at: 0.35, points: [[1.98, 5.94]] },
    { at: 1.28, points: [[5.11, 3.68]] },
    { at: 2, points: [[4.95, 3.35]] },
    { at: 2.35, points: [[2.88, 9.4]] },
  ],
  'yard-fox-in-a-box': [{ at: 0, points: [[7.6, 0.7], [7.6, 1.3], [9.8, 1.3], [9.8, 0.7]] }],
  'yard-headwind': [{ at: 0, points: [[9.55, 4.9], [9.55, 6.1], [8.5, 6.1], [8.3, 4.6]] }],
  // ---- pins
  'pin-hang': [{ at: 0, points: [[3.4, 9.4], [6.2, 9.95]], pins: [[4.95, 9.7]] }],
  'pin-swing': [{ at: 0, points: [[4.7, 11], [0.2, 9.75]], pins: [[4.7, 11]] }],
  'pin-chute': [{ at: 0, points: [[2, 6.9], [2, 4.9], [5.4, 4.9], [5.4, 6.9]], pins: [[4.6, 4.9]] }],
  'pin-seesaw': [
    { at: 0, points: [[3.9, 0.15], [4.4, 1.4], [4.9, 0.15]] },
    { at: 0, points: [[1.3, 2.25], [8.6, 2.25]] },
  ],
  'pin-drawbridge': [{ at: 0, points: [[3.55, 4.2], [4.85, 10]], pins: [[3.55, 4.2]] }],
  'pin-crowbar': [{ at: 0, points: [[5.7, 3.45], [7.8, 2.45]], pins: [[6.1, 3.26]] }],
  // ---- thrift
  'thrift-chicken-feed': [
    { at: 0, points: [[1.9, 0.7]] },
    { at: 0.5, points: [[5, 0.7]] },
    { at: 1, points: [[8.1, 0.7]] },
  ],
  'thrift-featherweight': [{ at: 0, points: [[7.15, 5.2], [8, 5.35]] }],
  'thrift-doorstop': [{ at: 0, points: [[5.15, 0.5]] }],
  'thrift-leg-up': [{ at: 0, points: [[4.7, 5.75], [6.5, 7.3], [6.25, 5.75]] }],
  'thrift-pass-it-on': [{ at: 0, points: [[0.9, 8.7], [1.25, 8.35]] }],
  'thrift-half-bridge': [{ at: 0, points: [[3.3, 6.6], [5.1, 5.45]], pins: [[4.55, 5.8]] }],
  // ---- mix
  'mix-up-and-down': [
    { at: 0, ink: 'balloon', points: [[2.8, 5], [3.3, 5]] },
    { at: 1, ink: 'normal', points: [[6.7, 4.6], [7.3, 4.6]] },
  ],
  'mix-lid': [{ at: 0, ink: 'balloon', points: [[4.85, 0.15], [5, 2.95]] }],
  'mix-hop-and-stop': [
    { at: 0, ink: 'bouncy', points: [[7.7, 2.75], [9.15, 2.75], [9.15, 4.6]] },
    { at: 1.5, ink: 'bouncy', points: [[2.1, 1.8], [5.2, 1.3]] },
  ],
  'mix-ice-breaker': [
    { at: 0, ink: 'normal', points: [[3.5, 2], [8.75, 3.6]] },
    { at: 1.4, ink: 'ice', points: [[0.9, 9.05], [2.65, 8.45]] },
  ],
  'mix-hold-the-door': [
    { at: 0, ink: 'ice', points: [[3.05, 4.75], [9.25, 1.9]] },
    { at: 1.2, ink: 'balloon', points: zigzag(3.2, 3.95, 4.9, 5.4, 5) },
  ],
  'mix-top-floor': [
    { at: 0, ink: 'normal', points: [[6.3, 8.1], [7.05, 8.05], [7.2, 8.75]] },
    { at: 3, ink: 'balloon', points: zigzag(2.1, 2.7, 2.9, 4.9, 16) },
  ],
  // ---- eggs
  'egg-touchdown': [{ at: 0, points: [[5.8, 3.45], [6.4, 3.1]] }],
  'egg-bodyguard': [{ at: 0, points: [[2.5, 4.65]] }],
  'egg-over-easy': [{ at: 0, points: [[4, 1.77], [4.45, 1.94]] }],
  'egg-brake-fast': [{ at: 0, points: [[8.4, 4.65], [9.35, 2.65], [9.85, 4.65]] }],
  'egg-going-down': [{ at: 0, points: [[3.25, 2.5], [6.2, 1.5]] }],
  'egg-sunny-side-up': [{ at: 0, points: [[2.35, 7.45], [4.3, 7.95]], pins: [[2.55, 7.5]] }],
  // ---- pond
  'pond-boat': [{ at: 0, points: loop(4.9, 8.3, 1.3) }],
  'pond-soggy-bale': [{ at: 0, points: loop(5, 1.4, 0.75) }],
  'pond-ballast': [{ at: 0, points: zigzag(4.65, 5.3, 5.4, 6.1, 14) }],
  'pond-sail': [{ at: 0, points: [[1.8, 4], [1.8, 3.3], [5.35, 3.3], [5.35, 6.6]] }],
  'pond-pontoon': [{ at: 0, points: [[2.8, 3.4], [7.1, 3.4], [6.9, 4.3], [2.75, 5.6], [2.8, 3.4]] }],
  'pond-pecking-order': [{ at: 0, points: [[1.45, 3.5], [1.45, 2.95], [2.6, 3.05], [3.1, 5.4], [3.2, 2.95], [4.5, 3.35], [4.8, 3.5]] }],
  // ---- rope
  'rope-trapeze': [{ at: 0, points: [[5.05, 11.6], [0.9, 9.3]] }],
  'rope-tether': [{ at: 0, points: [[0.15, 8.5], [4.5, 6.6], [5.5, 6.6], [9.85, 8.5]] }],
  'rope-rug': [{ at: 0, points: [[2.4, 5.72], [0.15, 7.35]] }],
  'rope-mooring': [{ at: 0, points: [[2.15, 5], [1.2, 6.45], [1.3, 10.55]] }],
  'rope-well': [
    { at: 0, ink: 'normal', points: [[1.35, 6.6], [7.25, 7.4], ...zigzag(7.3, 8.9, 6.8, 9.15, 16)], pins: [[5.75, 7.2]] },
    { at: 0, ink: 'rope', points: [[2.65, 0.8], [1.75, 6.35]] },
  ],
  'rope-kite': [
    { at: 0, ink: 'balloon', points: [[8.35, 3.1], [5.6, 2.55], ...zigzag(4.5, 2.6, 3.05, 1.9, 8)], pins: [[7.15, 2.86]] },
    { at: 0, ink: 'rope', points: [[3.15, 0.9], [3.15, 1.6]] },
  ],
  // ---- magnets
  'magnet-lift': [
    { at: 0, points: loop(2.65, 6.35, 1) },
    { at: 1.3, points: zigzag(5.6, 7, 3.4, 4.8, 6) },
  ],
  'magnet-kick': [{ at: 0, points: [[3.3, 11.85], [4.6, 9.9], [5.8, 11.4]] }],
  'magnet-uphill': [{ at: 0, points: [[1.9, 0.15], [6.7, 2.25]] }],
  'magnet-shove': [{ at: 0, points: [[0.7, 5.65], [0.7, 7], [4.7, 7], [4.7, 5.65]] }],
  'magnet-hover': [{ at: 0, points: zigzag(4.3, 5.7, 7.3, 8, 5) }],
  'magnet-relay': [{ at: 0, points: loop(1.6, 7.75, 0.8) }],
  // ---- gates
  'gates-open-sesame': [2, 2.3, 2.6, 2.9, 3.2, 2.45].map((x, i) => ({ at: i * 0.4, points: [[x, 0.75]] })),
  'gates-lift': [
    { at: 0, points: [[1.6, 0.7], [3.4, 0.7]] },
    { at: 0.8, points: [[1.6, 1], [3.4, 1]] },
  ],
  'gates-barn-door': [{ at: 0, points: [[4.3, 3.35], [5.85, 5.45]] }],
  'gates-dont-push': [{ at: 0, points: zigzag(0.5, 1.65, 11.35, 12.25, 14) }],
  'gates-warm-seat': [{ at: 0, points: loop(1.6, 11.1, 0.45) }],
  'gates-passing': [{ at: 0, points: [[3.2, 4.6], [2.05, 6.4]] }],
  // ---- crates
  'crate-cellar': [{ at: 0, points: [[4.15, 13.75], [5.1, 13.8]] }],
  'crate-expectations': [{ at: 0, points: [[5.6, 11.6], [6.6, 10.4]] }],
  'crate-easy-does-it': [{ at: 0, points: [[3.6, 12.6], [5, 11.6], [6.4, 12.6]] }],
  'crate-knees': [{ at: 0, points: [[6.4, 9.85], [6, 9.15], ...zigzag(6.4, 7, 10.35, 11, 4)] }],
  'crate-wrecking-bawk': [{ at: 0, points: [[4.85, 5.25], ...zigzag(1.8, 2.8, 4.7, 6.55, 10)], pins: [[4.6, 5.2]] }],
  'crate-knock-knock': [{ at: 0, points: [[2.25, 2.9], ...zigzag(2.75, 3.65, 3.95, 5.4, 4)] }],
  // ---- belts
  'belt-gap': [{ at: 0, points: [[2.6, 8.2], [4.4, 7.5], [6.2, 8.2]] }],
  'belt-treadmill': [{ at: 0, points: [[7.9, 0.2], [7.9, 5], [9.7, 5]] }],
  'belt-parcel': [{ at: 0, points: loop(6.2, 6.2, 0.5) }],
  'belt-change': [{ at: 0, points: [[5.3, 7.6], [6.5, 9.7]] }],
  'belt-bus': [{ at: 0, points: [[4.55, 1.4], [4.55, 3.2], [5.9, 3.2]] }],
  'belt-tow': [
    { at: 0, ink: 'rope', points: [[2.7, 5.8], [2.95, 8.5], [4.25, 8.6]] },
    { at: 1, ink: 'normal', points: [[4.6, 9.3], [5.8, 9.45], [4.6, 9.6], [5.4, 9.7]] },
  ],
  // ---- little followers
  'chick-mind-the-gap': [{ at: 0, points: [[3.1, 6.4], [6.9, 6.4]] }],
  'chick-stay': [{ at: 0, points: [[4, 0.15], [5.7, 1.4], [7.7, 1.4], [7.7, 0.15]] }],
  'chick-personal-space': [{ at: 0, points: [[0.25, 6.35], [2.2, 5.55]] }],
  'chick-plank': [{ at: 0, points: loop(3.05, 5.7, 0.75) }],
  'chick-sitting': [{ at: 0, points: loop(4.62, 1.35, 0.3) }],
  'chick-change-of-heart': [{ at: 0, points: zigzag(8.75, 9.65, 11.6, 12.9, 11) }],
  // ---- honey
  'honey-stay': [{ at: 0, points: [[0.15, 9.7], [3.6, 9.06]] }],
  'honey-flypaper': [{ at: 0, points: [[0.15, 5.4], [5.7, 5.4]] }],
  'honey-masthead': [
    { at: 0, points: zigzag(5.6, 7, 3.9, 5.05, 8) },
    { at: 0.2, points: [[3.3, 5.77]] },
  ],
  'honey-express': [{ at: 0, points: [[1, 7.46]] }],
  'honey-shelf-life': [
    { at: 0, ink: 'honey', points: [[3.5, 8.55]] },
    { at: 0.1, ink: 'normal', points: [[3.6, 8.93], [5.3, 8.2]] },
  ],
  'honey-beeloon': [
    { at: 0, ink: 'honey', points: [[0.15, 10.3], [6.8, 10.3]] },
    { at: 0.3, ink: 'honey', points: [[5, 1.1], [5, 2.6]] },
    { at: 0.6, ink: 'balloon', points: zigzag(3.9, 6.1, 2.75, 3.4, 4) },
  ],
  // ---- eraser
  'eraser-halfway': [{ at: 0, points: [[3.95, 4.6], [6.05, 4.6]], rub: 1.5 }],
  'eraser-plug': [{ at: 0, points: loop(6, 8.3, 0.75), rub: 3.4 }],
  'eraser-catapult': [{ at: 0, points: [[6.1, 8.8], [8.9, 8.8]], rub: 2.1 }],
  'eraser-balloon': [{ at: 0, points: [[2.1, 5], [2.1, 3.7], [2.6, 3.3], [3.1, 3.7], [3.1, 5]], rub: 10 }],
  'eraser-lift': [
    { at: 0, points: [[3, 8.3], [3.9, 8.2]], rub: 4.6 },
    { at: 0.5, points: [[1, 0.8], [3, 0.8]], rub: 7.5 },
  ],
  'eraser-swing': [{ at: 0, points: [[4.9, 12.6], [1.1, 10.3]], rub: 1.95 }],
  // ---- windmills
  'mill-run': [{ at: 0, points: [[3.18, 9.8]] }],
  'mill-spoke': [{ at: 0, points: [[5.61, 8.27], [0.32, 11.97]] }],
  'mill-winch': [{ at: 0, points: [[3, 1.12], [3, 7.07]] }],
  'mill-gap': [{ at: 0, points: [[2.84, 11.9], [3.36, 12.19]] }],
  'mill-through': [{ at: 0, points: loop(5.1, 6.6, 0.45) }, { at: 1, points: loop(0.5, 12, 0.3) }],
  'mill-tilt': [{ at: 0, points: [[5, 3.6], [2.57, 3.29], [0.12, 1.8]] }],
  // ---- scissors
  'snips-above': [{ at: 0, points: [[2.9, 7.55], [3.7, 7.3], [4.9, 5.5], [6.9, 5.45]] }],
  'snips-split': [{ at: 0, points: [[2.1, 5.3], [7.9, 5.3]] }],
  'snips-bale': [{ at: 0, points: [[7.92, 11.8], [7.7, 8.1]] }],
  'snips-fine': [{ at: 0, points: [[0.3, 3.7]] }, { at: 1.2, points: [[0.4, 5.6], [5.25, 5.6]] }],
  'snips-strings': [{ at: 0, points: [[4.46, 11.8], [1.53, 9.02]] }],
  'snips-madness': [{ at: 0, ink: 'rope', points: [[6.2, 12.5], [6.2, 11.05]] }, { at: 2, ink: 'normal', points: [[7.7, 5.4], [9.62, 5.4]] }],
  // ---- barnyard
  'barnyard-soft-boiled': [{ at: 0, points: loop(5, 2.9, 0.75) }],
  'barnyard-bubble-wrap': [{ at: 0, points: [[1.35, 3.5], [1.55, 1.2], [2.55, 1.2], [2.7, 3.4]] }],
  'barnyard-sledge-ahoy': [{ at: 0, ink: 'ice', points: [[1.05, 6.05], [5.1, 6.85]] }],
  'barnyard-ferry-tale': [
    { at: 0, points: [[4.6, 3.2], [4.6, 2.4], [6.8, 2.4], [6.8, 4]] },
    { at: 2.5, points: [[2.1, 3.8], [1.3, 4.3], [6.9, 3.7]] },
  ],
  'barnyard-frying-pan': [{ at: 0, points: [[1.2, 3.9], [1.85, 2.25], [4.8, 5.45]], pins: [[4.7, 5.34]] }],
  'barnyard-hat-trick': [{ at: 0, points: loop(4.75, 11, 0.9) }],
  'barnyard-pressing-matter': [{ at: 0, points: [[3.85, 3.87], [6.3, 3.87]], pins: [[3.85, 3.87]] }],
  'barnyard-lid': [{ at: 0, points: loop(4.85, 10.65, 0.45) }],
  'barnyard-weathercock': [{ at: 0, points: [[3.3, 1.9], [4.1, 8.9]], pins: [[3.86, 6.8]] }],
  'barnyard-loose-cannon': [0, 2, 4, 6, 1, 3, 5].map((spot, i) => ({ at: i * 0.4, points: [[3.85 + spot * 0.24, 7.6]] })),
  'barnyard-last-straw': [
    { at: 0, ink: 'rope', points: [[3.3, 10.25], [3.5, 5.8]] },
    { at: 1.5, ink: 'normal', points: [[1.1, 7], [1.1, 13.8]] },
  ],
  // ---- burrows
  'burrow-hatch': [{ at: 0, points: [[7.1, 4.6], [9.3, 1.4]] }],
  'burrow-eeny': [{ at: 0, points: [[3.12, 7.3], [4.16, 7.81]] }],
  'burrow-cannon': [{ at: 0, points: [[2, 12], [2, 13]] }],
  'burrow-vacancy': [{ at: 0, points: loop(7.9, 1.5, 1.2) }],
  'burrow-egg': [{ at: 0, points: [[3.95, 0.85], [4.15, 7.1]] }],
  'burrow-drop': [{ at: 0, points: [[3.2, 3.3], [4, 4.5]] }],

  // ---- fire
  'fire-beacon': [{ at: 0, points: [[1.6, 1.7], [7.6, 1.7]] }],
  'fire-tin-roof': [0, 1, 2, 3, 4, 5].map((i) => ({ at: i * 0.05, points: [[2.94 + i * 0.3, 2.1]] })),
  'fire-crossing': [{ at: 0, ink: 'ice', points: [[3.75, 3.7], [6.3, 3.25]] }],
  'fire-both-ends': [
    { at: 0, points: [[4.45, 0.65], [8.54, 0.2]] },
    { at: 1.5, points: [[3.85, 0.65], [1.46, 0.2]] },
  ],
  'fire-hot-potato': [{ at: 0, points: [[2.6, 5.4], [6.7, 3.55]] }],
  'fire-lift-off': [
    { at: 0, points: [[0.45, 2.9], [0.75, 2.45]] },
    { at: 0.5, ink: 'rope', points: [[4.75, 6.75], [8, 7.1]] },
  ],

  // ---- four seasons
  'season-splashdown': [{ at: 0, points: [[3.1, 6.1], [5.6, 5.15]] }],
  // It stands on end for a moment, and then falls over the ditch.
  'season-roll': [{ at: 0, points: [[2.6, 2.7], [3.2, 5.8]] }],
  'season-soft-touch': [{ at: 0, points: [[4.6, 6.3], [6.8, 2.4]] }],
  'season-bottoms-up': [{ at: 0, points: [[4.9, 1], [4.9, 4.8]] }],
  'season-kite': [{ at: 0, points: [[2.6, 4.1], [7.4, 4.7]] }],
  'season-deep-end': [{ at: 0, points: loop(2.4, 2.6, 0.9) }],
  'season-combine': [{ at: 0, points: [[1, 5.8], [2.6, 3.4], [1.4, 3.4]] }],
  'season-hayloft': [{ at: 0, points: loop(1.6, 9.8, 0.6) }],
  // A ring that is stuck in the gap by the wall.
  'season-carpet': [{ at: 0, points: loop(6.6, 7.3, 1.1, 24) }],
  'season-curling': [{ at: 0, points: [[0.4, 8.1], [2.8, 7]] }],
  'season-ski-lift': [{ at: 0, points: [[3.5, 3.1], [3.5, 8.45], [5.7, 8.45], [5.9, 7.25]] }],
  'season-boss': [
    { at: 0, points: [[1.2, 4.9], [1.2, 3.4], [4, 3.4], [4, 4.9]] },
    { at: 4.5, points: zigzag(0.4, 1.3, 12.6, 13.1, 3) },
  ],

  // ---- house on wheels
  'cart-push-off': [{ at: 0, points: [[4.7, 5.3], [3.6, 9]] }],
  'cart-no-brakes': [{ at: 0, points: [[3.7, 4], [3.7, 9]] }],
  'cart-engine': [{ at: 0, points: [[5.25, 2.5], [7.55, 2.5]] }, { at: 1.8, points: loop(2.2, 4.2, 0.6) }],
  'cart-handbrake': [{ at: 0, points: [[3.8, 4.2], [2.85, 4.25]], rub: 5 }],
  'cart-counterweight': [{ at: 0, points: [[2, 7], [7.7, 0.8]] }],
  'cart-moving-day': [
    { at: 0, points: [[4, 8], [3.1, 8], [3.1, 8.4], [4, 8]], rub: 5.6 },
    { at: 1, points: [[5.35, 7.2], [7.6, 6.95]] },
  ],
  'night-light': [0, 0.3, 0.6].map((at) => ({ at, points: [[3.62, 7.6]] })),
  'night-tunnel': [{ at: 0, points: [[3.3, 7.5], [4.3, 8.5]] }],
  'night-close': [{ at: 0, ink: 'normal', points: [[7.4, 0.2], [8.6, 0.2], [8.6, 1.2]] }],
  'night-hush': [{ at: 0, points: [[3.6, 8], [6.9, 3], [6.4, 0.2]] }],
  'night-hold': [{ at: 0, points: [[5.2, 5.9], [6, 5]] }],
  'night-slow': [{ at: 0, points: [[3.6, 4.4], [3, 5], [2.4, 4.2], [2.6, 5.4], [5, 5.4], [5.6, 4]] }],
  'night-lighthouse': [{ at: 0, points: [[5, 0.85], [4.2, 1.7], [4.85, 2.4]] }],
  'night-darkest': [
    { at: 0, points: [[4.2, 4.1], [2.9, 5.9]] },
    { at: 0.4, points: [[2.1, 4.4], [2.75, 5.7]] },
    { at: 0.8, points: [[4.4, 9.2], [6.8, 7.9]] },
  ],

  // ---- slingshot
  'sling-take-flight': [pull(1.75, 1.78)],
  'sling-ammo': [{ at: 0, points: [[2.4, 3.8]] }, pull(0.93, 1.48)],
  'sling-catch': [{ at: 0, points: [[2.87, 4.1], [4.25, 3.85]] }, pull(4.25, 1.65)],
  'sling-bank': [{ at: 0, points: [[6.45, 9.5], [6.45, 3.25]], pins: [[6.45, 9.4]] }, pull(1.98, 0.67)],
  'sling-relay': [pull(1.87, 1.03), pull(8.65, 3.1, 1)],
  'sling-castle': [
    { at: 0, points: [[0.63, 11.6], [1.13, 11.6]] },
    pull(0.7, 10, 1),
    pull(1.15, 1.05),
  ],

  // ---- mud and snow
  'snow-effect': [{ at: 0, points: [[1.75, 10.66], [3.1, 10.64]] }],
  'snow-mudlark': [{ at: 0, points: [[3, 3.2], [6.2, 3.2]] }],
  'snow-slim': [{ at: 0, points: [[1.7, 9.05], [7.6, 7.65], [7.9, 8]] }],
  'snow-mudbath': [{ at: 0, points: [[1.4, 9.6], [4.2, 9.12]] }],
  'snow-thaw': [{ at: 0, points: [[8.55, 8.95], [6.4, 8.1], [6, 8.5], [5.7, 8.85]] }],
  'snow-avalanche': [
    { at: 0, points: [[5.2, 11.35], [7.2, 11.35]] },
    { at: 0, points: [[5.1, 2.45], [7.6, 2.45]] },
  ],
  // ---- taller than the screen
  'tall-way-down': [
    { at: 0, points: [[2.8, 25.2], [8.6, 24.4]] },
    { flag: 1, at: 2, points: zigzag(2.4, 3.6, 20.2, 21.4, 6) },
    { flag: 2, at: 2, points: zigzag(1.5, 2.2, 15, 18, 10) },
  ],
  'tall-rise-and-shine': [
    { at: 0, points: loop(7.6, 5.6, 0.5) },
    { flag: 1, at: 1.5, points: [[5.8, 13.3], [2, 13]] },
    { flag: 2, at: 3, points: [[9.7, 20.1], [6.2, 19.45]] },
  ],
  'tall-here-we-go-again': [
    { at: 0, points: loop(7.6, 17.9, 0.8) },
    { at: 4, points: [[3.4, 27.6], [6.5, 27.15]] },
    { flag: 2, at: 2, points: [[7.4, 7.8], [6.6, 11.2]] },
  ],
  'tall-rube-goldbird': [
    { at: 0, points: [[2.3, 35.75], [5.7, 34.8]] },
    { at: 0.1, points: [[3.5, 23.35], [6.9, 22.35]] },
    { flag: 1, at: 0.6, points: zigzag(8.5, 9.5, 25.6, 26.8, 6) },
    { at: 0.3, points: zigzag(2.8, 4.2, 16.6, 18.4, 9) },
    { flag: 2, at: 0.1, points: [[0.3, 6.4], [0.4, 4.9], [3, 4.9], [3.1, 6.4]] },
    { flag: 3, at: 0.8, points: [[6.8, 5.6], [9.2, 5.6]] },
  ],
  'tall-high-places': [
    { at: 0, ink: 'balloon', points: zigzag(0.65, 1.85, 0.4, 2, 7) },
    { flag: 1, at: 2, ink: 'ice', points: [[4.75, 5.75], [7.8, 5.5]] },
    { flag: 1, at: 3, ink: 'ice', points: zigzag(2.9, 4.1, 12.1, 14, 7) },
    { flag: 2, at: 2, ink: 'rope', points: [[9.1, 8.6], [9.1, 4.38]] },
    { flag: 2, at: 3, ink: 'ice', points: zigzag(4.9, 6.3, 0.8, 1.8, 5) },
  ],
  'tall-clucktower': [
    { at: 0, points: [[2.4, 5.12], [6.6, 4.4]] },
    { flag: 1, at: 1, points: loop(6, 18, 0.4) },
    { flag: 2, at: 1, points: [[3.2, 25.7], [6.6, 24.5]] },
    { flag: 2, at: 2, points: zigzag(7.5, 8.5, 20.6, 21.4, 4) },
    { flag: 3, at: 2, points: [[3.75, 30.3], [1.2, 29.75]] },
    { flag: 3, at: 3, points: zigzag(5.4, 6.4, 27.5, 28.1, 4) },
  ],
  // ---- high water
  'flood-rising-damp': [{ at: 0, points: [[2.6, 2.2], [2.6, 0.3], [6.6, 0.3], [6.6, 2.2], [6.6, 1.8], [2.6, 1.8]] }],
  'flood-cold-feet': [{ at: 0, points: [[0.4, 8]] }, { at: 4.8, points: [[0.5, 6], [2, 5.6]] }],
  'flood-step-up': [{ at: 0, points: [[0.3, 0.3], [4.1, 0.3], [4.1, 2], [0.3, 2], [0.3, 0.3]] }],
  'flood-egg-timer': [{ at: 0, points: [[5.5, 0.7], [5.5, 0.3], [7.6, 0.3], [7.6, 0.7]] }],
  'flood-night-boat': [{ at: 0, ink: 'ice', points: [[3.6, 1], [3.6, 0.4], [7.6, 0.4], [7.6, 1.4]] }],
  'flood-high-water': [
    { at: 0, points: [[3.9, 1], [3.9, 0.4], [6.1, 0.4], [6.1, 1]] },
    { flag: 1, at: 1, points: zigzag(0.5, 1.5, 15.4, 16, 3) },
    { flag: 2, at: 1, points: [[8.6, 20], [6, 20]] },
  ],

  // ---- bosses, from Crates to Barnyard
  'crate-fort': [
    { at: 0, points: zigzag(4.3, 5.7, 11, 12.5, 3) },
    { at: 3, points: [[8.35, 9.8], [8.35, 13]] },
  ],
  'burrow-warren': [
    { at: 0, points: [[2.55, 10.5], [4.45, 10.45]] },
    { at: 0.5, points: [[2.35, 6.8], [5.5, 6.45]] },
  ],
  'honey-train': [
    { at: 0, points: [[1.65, 11.35], [2.25, 11.1]] },
    { at: 0.2, points: [[2.8, 10.95], [3.4, 10.7]] },
    { at: 3, points: [[0.5, 5], [1.5, 5]] },
  ],
  'belt-factory': [
    { at: 0, points: [[4.8, 5], [4.8, 7.7]] },
    { at: 0.1, points: [[5.05, 5], [5.05, 7.7]] },
    { at: 1.5, points: [[4.1, 8.25], [2.1, 7.5]] },
  ],
  'mill-big-wheel': [
    { at: 0, ink: 'rope', points: [[0.45, 5.5], [0.7, 6.9]] },
    { at: 1.5, ink: 'normal', points: [[9.6, 5.4], [7.9, 5.4]] },
  ],
  'fire-round-the-houses': [
    { at: 0, ink: 'ice', points: [[1.5, 5.8], [2.2, 6.7], [5, 8.2], [7.8, 6.7], [8.5, 5.8]] },
    { at: 0.5, ink: 'normal', points: [[1.4, 6.2], [2.1, 7.15], [5, 8.65], [7.9, 7.15], [8.5, 6.3]] },
  ],
  'chick-brood': [
    { at: 0, points: [[2.65, 1], [4.15, 1]] },
    { at: 1.5, points: [[8.9, 7.5], [8.9, 9.3]] },
  ],
  'eraser-avalanche': [
    { at: 0, points: [[4.45, 10.9], [7.15, 10.9]], rub: 6.8 },
    { at: 0.2, points: [[7.75, 7.65], [4.2, 6.9]], rub: 5.6 },
  ],
  'barnyard-nine-yards': [
    { at: 0, points: [[2.7, 7], [4, 7], [2.7, 7.1]] },
    { at: 0.4, points: [[7, 11.05], [6.45, 10.95], [6.1, 10.6], [3.4, 10.6]] },
  ],
  // An arch on two legs, for her to roll over.
  'ink-circus': [
    { at: 0, ink: 'ice', points: [[3, 0.2], [3, 4], [6.2, 3.3], [6.2, 0.2]] },
    { at: 0, ink: 'ice', points: [[2.95, 8.8], [9.7, 7.45]] },
    { at: 0, ink: 'balloon', points: zigzag(7.5, 8.5, 8.4, 9.6, 6) },
  ],
  // The first one bounces, and he meets it twice.
  'yard-foxtrot': [
    { at: 0, points: zigzag(4.15, 5.25, 8.5, 9.4, 11) },
    { at: 4.4, points: zigzag(4.65, 5.75, 8.5, 9.4, 11) },
  ],
  'pin-barnstorming': [{ at: 0, points: [[4.8, 7.25], ...loop(2.1, 9.7, 0.8), ...loop(2.1, 9.7, 0.6)], pins: [[4.8, 7.25]] }],
  // The bale takes the longest to come down, so that goes first.
  'thrift-robber': [
    { at: 0, points: [[4.2, 9.2], [4.5, 9.2]] },
    { at: 1, points: [[0.18, 8.5], [0.68, 8]] },
    { at: 3.5, points: [[9.82, 7.8], [9.32, 7.3]] },
  ],
  'mix-obstacle-course': [
    { at: 0, ink: 'normal', points: [[3.17, 10.43], [5.5, 9.85]] },
    { at: 0, ink: 'balloon', points: zigzag(6.05, 6.95, 9.65, 9.9, 3) },
    { at: 0, ink: 'bouncy', points: [[7.6, 0.28], [9.7, 1.48], [9.7, 0.9]] },
  ],
  'lift-weight': [
    { at: 0, points: [[5.9, 8.75], [8.2, 8.75]] },
    { at: 0, points: [[6.3, 9.05], [8.6, 9.05]] },
  ],
  'lift-load': [{ at: 0, points: loop(1, 5.28, 0.17) }],
  'lift-step': [{ at: 0, points: [[7.8, 10.1], [9.6, 10.18], [7.8, 10.26], [9.0, 10.34]] }],
  'lift-egg': [{ at: 0, points: [[1.9, 2.2], [3.3, 2.28], [2.52, 2.36]] }],
  'lift-chain': [
    { at: 0, points: [[3.3, 7.1], [4.4, 7.2], [3.3, 7.3], [4.4, 7.4], [3.3, 7.5], [4.4, 7.6], [3.3, 7.7], [4.4, 7.8], [3.3, 7.9], [4.4, 8.0], [3.3, 8.1], [3.8, 8.2]] },
    { at: 2, points: [[2.1, 7.85], [5.7, 7.5]] },
  ],
  'lift-grand': [
    { at: 0, points: [[5.8, 6.5], [6.6, 6.5]] },
    { at: 0, points: [...zigzag(2.8, 4.4, 7.45, 7.8, 5), [3.3, 7.87]] },
    { at: 0.8, points: [[2.7, 8.93], [5, 8.69]] },
  ],
  'egg-humpty': [
    { at: 0, points: [[2.9, 6.8], [7, 6.2]] },
    { at: 0, points: [[9.75, 5.8], [9.5, 5.1], [8.9, 4.5], [3.9, 3.25]] },
  ],
  // She only ever leans on one side of it.
  'pond-ark': [{ at: 0, points: [[1.3, 3.9], [1.3, 3.4], [8.7, 3.4], [8.7, 6]] }],
  'rope-swing': [
    { at: 0, points: [[0.95, 4.1], [3.7, 4.46]] },
    { at: 0, points: [[9.05, 4.1], [6.3, 4.46]] },
  ],
  'magnet-heavy-metal': [
    { at: 0, points: [[1.8, 0.18], [4.6, 1.4]] },
    { at: 0, points: [[1.74, 5.2], [4.2, 5.68]] },
  ],
  'gates-castle': [
    { at: 0, points: zigzag(0.5, 1.3, 1, 1.6, 4) },
    { at: 0.5, points: loop(2.6, 2.6, 0.6) },
    { at: 1.2, points: [[7.4, 1.6], [7.4, 3.2], [9, 3.2], [9, 1.6]] },
  ],
  'rocket-fuse': [
    { at: 0, points: loop(3.05, 1.25, 1.12) },
    { at: 0, points: loop(5.45, 1.25, 1.12) },
  ],
  'rocket-cannon': [{ at: 0, points: zigzag(0.8, 2.3, 3.1, 6, 9) }],
  'rocket-corner': [{ at: 0, points: [[1.45, 1.95], [2.85, 4.3]], pins: [[1.75, 2.45], [2.6, 3.88]] }],
  'rocket-hoist': [
    { at: 0, ink: 'rope', points: [[4.75, 0.5], [2.8, 0.5]] },
    { at: 0.6, ink: 'normal', points: [[8.3, 0.7], [7.8, 0.2], [5.65, 0.2]] },
  ],
  'rocket-relay': [
    { at: 0, points: [[3, 5.1], [7, 4]] },
    { at: 0.3, points: [[1, 0.9], [1.82, 0.27]] },
  ],
  'rocket-finale': [
    { at: 0, points: [[2.9, 5.7], [3.6, 5.7], [6.2, 4.78]] },
    { at: 0.8, points: [[5, 2.6], [4.9, 3.4], [4.7, 2.4], [4.35, 2.3], [4.3, 0.8], [3.8, 0.2], [2.85, 0.2]] },
  ],
  // ---- Vanishing ink
  'vanish-wait': [{ at: 0, points: [[4.95, 7.78], [6.8, 7.78]] }],
  'vanish-after-you': [{ at: 0, points: [[4.65, 7.5], [6.2, 7.15]] }],
  'vanish-return': [{ at: 0, points: [[0.2, 6.6], [3, 6.6]] }],
  'vanish-door': [{ at: 0, points: loop(7, 4.85, 0.6) }],
  // The lines may all go in at once, as long as there is time for the egg to land in between.
  'vanish-steps': [
    { at: 0, ink: 'vanish', points: [[3.7, 8.7], [6.3, 8.7]] },
    { at: 0.8, ink: 'vanish', points: [[3.7, 7.5], [6.3, 7.5]] },
    { at: 1.7, ink: 'vanish', points: [[3.7, 6.3], [6.3, 6.3]] },
    { at: 2.4, ink: 'normal', points: [[3.7, 5.1], [6.3, 5.1]] },
  ],
  'vanish-houdini': [
    { at: 0, ink: 'vanish', points: [[4.7, 11.62], [6.1, 11.32]] },
    { at: 0.5, ink: 'normal', points: [[3.05, 4.05], [5.95, 4.05]] },
    { at: 3, ink: 'vanish', points: [[5.5, 8.2], [3.4, 7.72]] },
  ],
  'glass-houses': [{ at: 0, points: [[3.6, 12.8]] }],
  'glass-snap-decision': [{ at: 0, points: loop(1.6, 12.5, 0.35) }],
  'glass-let-down': [{ at: 0, points: [[2.1, 0.25], [5.5, 0.25], [5.5, 0.7]] }],
  'glass-hard-landing': [{ at: 0, points: [[2, 4.75], [5.6, 4.5]] }],
  // What it lacks in weight it makes up for in height.
  'glass-slippery-customer': [{ at: 0, points: [...loop(0.7, 12.8, 0.45), ...loop(0.7, 12.8, 0.3)] }],
  'glass-menagerie': [
    { at: 0, points: [[4.2, 3.6], [4.2, 0.12], [5.2, 0.12]] },
    { at: 0.5, points: [[3.02, 11.5], [3.02, 10.45], [5.76, 10.45]] },
  ],
  // ---- stamps
  'stamp-pole-position': [stamp('pole', 5.2, 11.7, 165)],
  'stamp-hard-hat': [stamp('bowl', 5.9, 0.7, 165)],
  'stamp-long-short': [stamp('stick', 4, 5.2, 15), stamp('pole', 4.3, 10.3, -15)],
  'stamp-only-way-up': [stamp('pole', 4.57, 5.6, 24), stamp('ring', 3, 3.9)],
  // The stick lifts as well, on end below the ring.
  'stamp-weight-and-see': [stamp('zigzag', 2, 1.2, 0, { ink: 'normal' }), stamp('ring', 6.55, 3.3, 0, { ink: 'balloon' }), stamp('stick', 6.55, 1.4, 90, { ink: 'balloon' })],
  // The ring first: it is on its way to the button while the rest is being put in.
  'stamp-collection': [stamp('ring', 7.2, 4.2), stamp('pole', 5.2, 10.84, -12, { at: 2.5 }), stamp('stick', 6.3, 6.8, 9, { at: 5.5 }), stamp('bowl', 2.25, 3.6, 0, { at: 8.5 })],
  'mirror-double': [{ at: 0, points: [[2.07, 10.5]] }],
  'mirror-far': [{ at: 0, points: [[0.5, 2.5], [1.1, 2.5]] }],
  'mirror-cards': [{ at: 0, points: [[3.55, 0.15], [4.9, 2.3]] }],
  'mirror-pin': [{ at: 0, points: [[2.35, 7.95], [4.2, 7.75]], pins: [[3.8, 7.79]] }],
  'mirror-sleep': [{ at: 0, points: loop(1.2, 9.5, 0.8) }],
  'mirror-boss': [
    { at: 0, points: [[3.1, 7.18], [4.98, 7.18]] },
    { at: 0, ink: 'honey', points: [[4.5, 7.18], [4.5, 6.95], [4.98, 6.95]] },
    { at: 0, ink: 'normal', points: [[8.85, 8.4], [8.85, 6.3]], pins: [[8.85, 8.25]] },
  ],
  // ---- on the moon
  'moon-featherlight': [{ at: 0, points: [[3.5, 3.3], [6.1, 2.8]] }],
  'moon-egg': [{ at: 0, points: [[4.67, 3.89], [7, 7.55]] }],
  'moon-cheep': [{ at: 0, points: [[2.74, 7.58], [3.71, 8.21]] }],
  'moon-curling': [
    { at: 0, points: [[4.84, 5]] },
    { at: 0, points: [[4.1, 6]] },
  ],
  'moon-hangtime': [
    { at: 0, points: [[4.4, 0.7], [4.75, 3]] },
    { at: 0.3, points: [[4.3, 3.9], [6.8, 2.5]] },
  ],
  'moon-landing': [
    pull(0.24, -0.42),
    { at: 0.87, points: zigzag(6.8, 7.5, 12.5, 13.4, 5) },
    { ...pull(2.01, -0.33, 1), at: 5.53 },
  ],
  // ---- goat and crow
  // A table that stands in the gap.
  'goat-butt': [{ at: 0, points: [[3.55, 0.25], [3.55, 3.25], [4.55, 3.35], [4.55, 0.25]] }],
  'crow-flies': [{ at: 0, points: [[5, 3], [5.54, 3]] }],
  'goat-gunner': [{ at: 0, points: [[2, 2.6], [3.2, 2.6]] }],
  // A hat over his eyes.
  'crow-view': [{ at: 0, points: [[0.4, 6.7], [0.4, 7.7], [2.2, 7.7], [2.2, 6.7]] }],
  // She bounces off it, straight into the basket.
  'animals-both': [
    { at: 0, points: [[4.6, 5], [5.3, 5]] },
    { at: 0, points: [[9.3, 5.4], [9.8, 6.85]] },
  ],
  'animals-goat': [
    { at: 0, points: [[7.08, 11.66], [7.08, 12.2], [7.96, 12.2], [7.96, 11.66]] },
    { at: 0, points: [[5.72, 1.66], [7.7, 1.41]] },
  ],
  // ---- thunderstorm
  'storm-heads-down': [{ at: 0, points: [[2.7, 5.2], [1.8, 5.6]] }],
  // It stands on the bale by itself.
  'storm-fuse': [{ at: 0, points: [[4.5, 1.1], [5.2, 6.2], [5.8, 1.1]] }],
  'storm-pulley': [{ at: 0, points: [[7.6, 6], [8.2, 6], [7.6, 6.1], [8.2, 6.2]] }],
  // It stands next to her.
  'storm-umbrella': [{ at: 0, ink: 'ice', points: [[3.65, 6.35], [4, 7.4], [4.35, 6.35]] }],
  'storm-foxfire': [{ at: 0, points: [[0.95, 8]] }],
  'storm-thunder-cluck': [{ at: 0, points: [[7.75, 3.7], [8.35, 9.5]] }],
  // ---- circuits
  'circuits-bright-idea': [{ at: 0, points: [[3, 4.1], [7.15, 3.3]] }],
  'circuits-trapdoor': [{ at: 0, points: [[1.2, 7.4], [3.54, 7.4]] }],
  'circuits-missing-link': [{ at: 0, points: [[2.5, 3], [3.5, 3]] }],
  'circuits-high-and-dry': [{ at: 0, points: [[5.68, 3.1], [4.85, 3.1], [4.85, 3.85], [5.9, 3.85], [0.3, 3.98]] }],
  'circuits-crane': [{ at: 0, points: [[4.1, 6.45], [5.7, 6.45]], rub: 3.5 }],
  'circuits-boss': [
    { at: 0, points: [[5.4, 7.65], [8.65, 7.75]] },
    { at: 0.5, points: [[3.45, 6.95], [4.3, 6.95]] },
    { at: 4, points: [[0.15, 5.3], [3.75, 7.3]] },
  ],
  // ---- hatching eggs
  'hatch-toasty': [{ at: 0, points: [[5.8, 6.17], [6.3, 6.1]] }],
  'hatch-sitting': [{ at: 0, points: [[4, 3.51], [4.3, 3.45], [6.6, 1.92]] }],
  'hatch-service': [{ at: 0, points: [[3.42, 6.84], [3.75, 6.79], [5.6, 5.24]] }],
  // Up on the slope, right at the edge of the ring.
  'hatch-coddled': [{ at: 0, ink: 'normal', points: [[3.3, 3.99], [3.72, 3.91], [3.72, 4.4]] }],
  'hatch-stairway': [{ at: 0, points: [[5, 5.48], [7.5, 6.57]] }],
  'hatch-boss': [
    { at: 0, points: [[3.7, 8.8], [3.5, 6.2]] },
    { at: 0, points: [[3.27, 6.18], [1.68, 6.18]] },
    { at: 0, points: [[1.47, 6.35], [0.8, 5.42]] },
    { at: 0, points: [[5, 9.94], [5.9, 9.9]] },
    { at: 0, points: [[6, 4.5], [8.2, 4.5]] },
  ],
  // ---- bells
  'bells-door': [{ at: 0, points: loop(4, 10.8, 0.5) }],
  'bells-mice': [{ at: 0, points: [[4.88, 7], [7.08, 6.5]] }],
  // A hat for either bell. It rings as it lands, and stays.
  'bells-beat': [
    { at: 0, points: [[1.2, 6.1], [2, 7.5], [2.8, 6.1]] },
    { at: 4.2, points: [[7.2, 6.1], [8, 7.5], [8.8, 6.1]] },
  ],
  'bells-cuckoo': [
    { at: 0, points: [[7.2, 6.9], [8.6, 5.9]], pins: [[7.2, 6.9]] },
    { at: 0, points: [[2.6, 7.2], [1.2, 5.6]], pins: [[2.6, 7.2]] },
  ],
  'bells-buns': [
    { at: 0, ink: 'vanish', points: [[0.45, 12.5], [2.45, 12.5]] },
    { at: 0.8, ink: 'normal', points: [[5.05, 6.8], [6.95, 6.55]] },
  ],
  'bells-tower': [
    { at: 0, ink: 'vanish', points: [[7.6, 12.25], [9.4, 12.25]] },
    { at: 0.7, ink: 'normal', points: [[2.15, 7.1], [4.05, 7.25]] },
    { at: 2, ink: 'normal', points: [[7.85, 7.1], [5.95, 7.25]] },
    { at: 3.2, ink: 'vanish', points: [[7.6, 11.3], [9.4, 11.3]] },
  ],

  // ---- bees
  'bees-line': [{ at: 0, points: [[1.4, 9]] }],
  'bees-back': [{ at: 0, points: [[4.9, 5.2], [6.95, 4.75]] }],
  // The second one is on its way down while the bees are still on their way home.
  'bees-rewind': [
    { at: 0, points: [[5, 9.4]] },
    { at: 5.65, points: [[5, 9.6]] },
  ],
  // The honey hangs from the far slope.
  'bees-trap': [
    { at: 0, ink: 'normal', points: [[3.6, 6.7], [5.9, 6.25]] },
    { at: 0, ink: 'honey', points: [[6.5, 5.65], [6.5, 5.1]] },
  ],
  // Gone again as soon as they are past her.
  'bees-switch': [
    { at: 0, ink: 'honey', points: [[1.7, 5.2], [2.1, 5.2]], rub: 2.6 },
    { at: 0, ink: 'normal', points: [[9.1, 9.9]] },
  ],
  // The honey goes in the moment the fox has gone, and there is little of it to burn.
  'bees-sting': [
    { at: 0, ink: 'normal', points: [[3.75, 4.65], [5.8, 5.3]] },
    { at: 0, ink: 'normal', points: [[9.1, 10.3]] },
    { at: 1.9, ink: 'honey', points: [[0.5, 5.25], [0.8, 5.9]] },
  ],
  // ---- upside down
  // It falls up into the gap.
  'flip-upstairs': [{ at: 0, points: [[4.1, 1], [6.8, 1.6]] }],
  'flip-thin-air': [{ at: 0, points: [[1.9, 6.2], [6.4, 4.9]] }],
  'flip-above': [{ at: 0, points: loop(8.3, 2, 0.42) }],
  'flip-ceiling': [{ at: 0, points: [[3.8, 6.2], [6.15, 5.9]] }],
  'flip-shove': [{ at: 0, points: zigzag(4.6, 5.4, 8.9, 12.4, 14) }],
  // A pile of lines, one below the other.
  'flip-cake': [
    { at: 0, points: [[2.5, 7.3], [4.6, 8]] },
    { at: 0, points: [[4.9, 5], [7, 4.45]] },
    { at: 0, points: [[5.2, 12.5], [6.8, 12.5]] },
    { at: 0, points: [[5.2, 12.1], [6.8, 12.1]] },
    { at: 0, points: [[5.2, 11.7], [6.8, 11.7]] },
    { at: 0, points: [[5.2, 11.3], [6.8, 11.3]] },
  ],
  // ---- mole and pig
  'mole-hill': [{ at: 0, points: [[2.65, 3.9], [4.3, 3.62]] }],
  'pig-fence': [{ at: 0, points: loop(7.3, 0.6, 0.45) }],
  'mole-lid': [
    { at: 0, points: [[0.3, 1.45], [9.7, 1.45]] },
    { at: 0, points: [[0.3, 1.7], [9.7, 1.7]] },
  ],
  // The fence stands on the button, and he has his front feet on it.
  'pig-button': [{ at: 0, points: [[6.2, 1.07], [6.5, 2.2], [6.8, 1.07]] }],
  // The first leans on the beam.
  'pig-back': [
    { at: 0, points: [[3, 2.2], [2.37, 3.6]] },
    { at: 0, points: [[4.8, 2.2], [7.8, 2.2]] },
  ],
  // He is kept waiting at the ditch, so that he walks over the molehill at just the right moment.
  'pig-fly': [
    { at: 0, points: [[2.7, 7.7], [3.55, 8.7]] },
    { at: 2.2, points: [[2.55, 0.16], [2.55, 0.98], [3.35, 0.98], [3.35, 0.16]] },
  ],
  // ---- tilt
  'tilt-tip': [{ at: 0, points: [[3.8, 7.6], [5.8, 7.6]] }, tip(0.8, 20)],
  'tilt-maze': [{ at: 0, points: [[5, 12]] }, tip(0, 20), tip(2.8, -20), tip(5.8, 20)],
  'tilt-marble': [{ at: 0, points: [[2.5, 10.2]] }, tip(0.5, 20), tip(3.8, -20), tip(7.5, 20)],
  // Flat at its feet, and it can't roll over it.
  'tilt-chick': [{ at: 0, points: [[2.45, 7.35], [3, 7.35]] }, tip(0.8, 20)],
  // From so high up that the plank has cleared off by the time it lands.
  'tilt-plank': [tip(0, -20), { at: 0, points: [[8.55, 12.5], [9.75, 12.5]] }, tip(4, 20)],
  'tilt-boss': [
    { at: 0, points: [[0.7, 10.92], [0.7, 12.02], [2.1, 12.02], [2.1, 10.92]] },
    { at: 0, points: [[1.7, 2.85], [4.9, 2.85]] },
    { at: 0, points: loop(5.7, 11.7, 0.25) },
    tip(1, 20),
    tip(4, -20),
    tip(7.4, 20),
  ],
  'grow-small-fry': [{ at: 0, points: [[2.56, 5.6], [2.86, 8.2], [4.6, 7.8]] }],
  'grow-stretch': [{ at: 0, points: [[3.5, 6.7], [6.3, 6.7]] }],
  'grow-hay': [{ at: 0, points: [[6.95, 8.9], [6.95, 12.5]] }],
  'grow-cosy': [{ at: 0, points: [[4.8, 5.75], [6.6, 6.25], [6.7, 8]] }],
  'grow-jack': [{ at: 0, points: [[0.9, 0.2], [0.9, 1.75], [2.25, 1.6], [2.25, 0.2], [0.9, 0.2]] }],
  'grow-boss': [
    { at: 0, points: [[7.25, 10.6], [5.6, 9.98]] },
    { at: 9, points: zigzag(1.5, 1.95, 10.75, 11.1, 4) },
  ],
  // ---- one-way platforms and turnstiles
  'oneway-upstairs': [{ at: 0, points: loop(7, 6, 0.5) }],
  'oneway-good-turn': [{ at: 0, points: [[6.1, 8], [6.1, 12.5]] }],
  // Two layers rise faster than one.
  'oneway-high-spirits': [{ at: 0, points: [[3.1, 2.9], [5, 1.8], [6.9, 2.9], [6.9, 2.5], [5, 1.4], [3.1, 2.5]] }],
  'oneway-winch': [
    { at: 0, ink: 'rope', points: [[3.3, 1.1], [3.2, 5.8]] },
    { at: 0.5, ink: 'normal', points: zigzag(6.1, 7.1, 11.4, 12.84, 12) },
  ],
  'oneway-lift-under': [{ at: 0, points: [[3, 1], [3, 4]] }],
  'oneway-ticket': [
    { at: 0, points: loop(8.6, 9, 0.5) },
    { at: 1, points: loop(1, 6.5, 0.4) },
  ],
  // ---- elastic ink
  'elastic-pick-up': [{ at: 0, points: [[4.8, 1.05], [0.17, 11.8]] }],
  'elastic-net': [{ at: 0, points: [[0.17, 6.1], [9.83, 6.1]] }],
  // A longer line pulls it less far.
  'elastic-fetch': [{ at: 0, points: [[7.4, 0.8], [6.2, 1.7], [5.1, 0.4], [3.8, 1.7], [2.5, 0.4], [1.3, 1.7], [0.17, 0.8]] }],
  'elastic-toss': [{ at: 0, points: [[1.1, 5.2], [5.9, 4]] }],
  'elastic-ejector': [
    { at: 0, points: [[0.17, 9], [2.3, 6.7], [3.95, 0.7]] },
    { at: 0, points: [[9.83, 9], [7.7, 6.7], [6.05, 0.7]], pins: [[7.7, 6.7]] },
  ],
  'elastic-finale': [
    { at: 0, points: [[1.6, 1.05], [4.2, 11.5]], pins: [[4.2, 11.45]] },
    { at: 0, points: [[5.65, 4.35], [9.83, 4.9]] },
  ],

  // ---- bubbles
  'bubble-soap': [{ at: 0, points: [[4.3, 5.4], [5, 6.85], [5.7, 5.4]] }],
  'bubble-bath': [{ at: 0, points: loop(4.2, 8, 0.6) }],
  'bubble-soft': [{ at: 0, points: [[5, 5.45]] }],
  'bubble-draught': [{ at: 0, points: [[2.42, 4.35], [2.6, 7.6]] }],
  'bubble-slide': [{ at: 0, ink: 'bouncy', points: [[0.93, 0.2], [0.93, 5.6], [9.7, 9.6]] }],
  'bubble-boss': [
    { at: 0, points: [[6.45, 2.6], [6.45, 5.6]] },
    { at: 0, points: [[5.5, 7.55], [5.25, 9.6]] },
  ],
  // ---- geysers
  'geyser-liftoff': [{ at: 0, points: [[5.8, 2.95], [6.6, 3.7]] }],
  'geyser-hens': [{ at: 0, points: [[3.7, 3.3], [3.95, 2.75], [5, 3.4], [6.05, 2.75], [6.3, 3.3]] }],
  'geyser-shutter': [{ at: 0, points: [[2.6, 4.4], [2.64, 6.85]] }],
  'geyser-hotfoot': [{ at: 0, points: [[7, 1.5]] }],
  'geyser-relay': [{ at: 0, points: [[5.6, 3.75], [9.4, 3.9]] }],
  'geyser-boss': [
    { at: 0, points: [[0.4, 3.4], [1, 2.7], [1.9, 2.3], [2.8, 2.7], [3.4, 3.4]] },
    { at: 0, points: [[6.6, 3.4], [7.2, 2.7], [8.1, 2.3], [9, 2.7], [9.6, 3.4]] },
  ],

  // ---- paint
  'paint-coat': [{ at: 0, points: [[3.65, 7.85], [6.12, 7.4]] }],
  'paint-umbrella': [{ at: 0, points: loop(5.7, 9.7, 1.2) }],
  'paint-order': [{ at: 0, points: [[3.4, 8.6], [5.4, 9.2], [6.1, 8.5]] }],
  // Two arms that lie on the lids, so that it stands without going down between the nests.
  'paint-sort': [{ at: 0, points: [[5, 0.15], [5, 7.6]] }],
  // Short of the blue until it leans over.
  'paint-match': [{ at: 0, points: [[3.6, 5], [4.6, 4], [5.6, 6]] }],
  // Just wide enough at the top, and no higher than it has to be.
  'paint-boss': [{ at: 0, points: [[3.1, 6.6], [5, 3.2], [6.8, 6.6]] }],

  // ---- gears
  'gear-ride': [{ at: 0, points: [[2, 5.2], [6, 5.2]] }],
  // A large wheel on the motor makes a small one spin.
  'gear-pair': [
    { at: 0, points: loop(2.6, 4, 1.75) },
    { at: 0.8, points: loop(5.2, 4, 0.55) },
  ],
  'gear-wind': [{ at: 0, points: loop(4, 5.4, 1.9) }],
  // The larger the one in the middle, the less it takes in all.
  'gear-idler': [
    { at: 0, points: loop(2, 5.2, 0.55) },
    { at: 1, points: loop(4, 6.2, 1.4) },
    { at: 2, points: loop(6, 5.2, 0.5) },
  ],
  // A loop need not be closed to become a wheel.
  'gear-power': [
    { at: 0, ink: 'copper', points: unclosed(3.4, 6.2, 1.55, -150) },
    { at: 1, ink: 'normal', points: unclosed(4.3, 3.4, 0.95) },
  ],
  'gear-clockwork': [
    { at: 0, points: unclosed(8.4, 2.1, 0.77) },
    { at: 0.5, points: unclosed(6.2, 1.9, 0.97) },
    { at: 1, points: unclosed(5.4, 4.05, 0.82, 150) },
    { at: 1.5, points: unclosed(3.6, 5.2, 0.97, -20) },
    { at: 2, points: unclosed(3.6, 7.7, 1.12) },
  ],

  // ---- county fair
  'county-power-hog': [{ at: 0, points: [[6.7, 0.15], [7, 0.9], [7.3, 0.15]] }],
  'county-bees-knees': [{ at: 0, points: [[3, 3.4], [5.1, 3.4]] }, tip(0.1, -14), tip(1.4, 14)],
  // It lies on top of the battery, with its weight doubled back over it.
  'county-blue': [{ at: 0, points: [[7.7, 9.1], [7.1, 9.1], [7.1, 8.6], [9.24, 8.6]] }],
  'county-marrow': [{ at: 0, points: [[2, 5], [4, 5.35]] }],
  'county-striker': [{ at: 0, points: [[3.7, 3.2], [3.7, 2.8]] }],
  'county-coconut': [
    { at: 0, points: [[3.5, 10], [5.3, 9.9]] },
    { at: 0, points: [[6.7, 3.45], [8.2, 3.42]] },
  ],
  'county-wheel': [{ at: 0, points: [[0.25, 3.4], [2.9, 3.5]] }, tip(0, -15), tip(2.2, 15), tip(4, -15)],
  'county-best': [
    { at: 0, ink: 'normal', points: [[0.8, 5.4], [0.5, 11]] },
    { at: 0, ink: 'normal', points: [[3.9, 7], [5.6, 7.1]] },
    { at: 0, ink: 'copper', points: [[7, 9.8], [8.1, 10.3], [9, 10.3], [9.5, 10.1]] },
  ],

  // ---- the sheepdog
  'sheep-pen': [{ at: 0, points: [[6.2, 2]] }],
  // The sheep at the gate keeps him from running on.
  'sheep-gate': [{ at: 0, points: [[6.4, 3]] }],
  'sheep-bridge': [{ at: 0, points: [[4.15, 2.8], [6.65, 2.8]] }],
  'sheep-leap': [{ at: 0, points: [[1.95, 7.4], [4.15, 7.4]] }],
  'sheep-turn': [
    // Curled back at the end: he stops half way, and comes down with it.
    { at: 0, points: [[1.9, 1.5], [8, 1.5], [5.7, 1.9]], rub: 5 },
  ],
  'sheep-trials': [
    { at: 0, points: [[3.4, 9.5]] },
    { at: 3.8, points: [[4.5, 8.6], [5.7, 8.6], [9.3, 6.2]], rub: 7.8 },
    { at: 8.1, points: [[4.4, 7.5]] },
  ],

  // ---- popcorn
  'popcorn-quiz': [{ at: 0, points: [[4.5, 4.4], [6.5, 3.95]] }],
  'popcorn-fuse': [{ at: 0, points: [[2.1, 2.6], [4.85, 2.5]] }],
  'popcorn-jump': [{ at: 0, points: [[5.2, 5.7], [5.2, 5.4]] }],
  'popcorn-cushion': [{ at: 0, points: [[2, 9.75], [2, 9.4]], rub: 6 }],
  'popcorn-full': [
    { at: 0, points: [[1.8, 3.3], [4.3, 3.3]] },
    { at: 0, points: [[1.8, 3.5], [4.2, 3.5]] },
    { at: 0, points: [[1.8, 3.7], [3.9, 3.7]] },
    { at: 0, points: [[1.8, 3.9], [3.9, 3.9]] },
  ],
  'popcorn-boss': [
    { at: 0, points: [[1.7, 2.9], [3.45, 2.88]] },
    { at: 0, points: [[6.7, 5.75], [8.35, 5.2]] },
  ],

  // ---- vines
  'vine-trellis': [{ at: 0, points: [[3.1, 1], [3.4, 2.9], [6.9, 4.15]] }],
  'vine-tip': [
    { at: 0, points: [[4.88, 9.3]] },
    { at: 0.25, points: [[4.88, 9.3]] },
  ],
  'vine-wire': [{ at: 0, points: [[1.55, 1.2], [7.5, 3.5]], pins: [[5.2, 2.61]] }],
  'vine-snips': [{ at: 0, points: [[3.05, 3.56], [5.5, 5.18]] }],
  'vine-bridge': [{ at: 0, points: [[4.8, 3.97], [1.18, 5.44]] }],
  'vine-boss': [
    { at: 0, points: [[4.66, 12.2], [5.1, 13.7]] },
    { at: 2.5, points: [[1.85, 5.56], [4.8, 7.4]] },
    { at: 4, points: [[5.4, 8.45], [8.3, 10.8]] },
  ],
  // ---- the tractor
  // A bar through an axle is a wheel too, if a bumpy one.
  'tractor-first': [
    { at: 0, points: [[0.7, 0.2], [1.6, 0.2]] },
    { at: 0.8, points: [[2.4, 0.2], [3.3, 0.2]] },
  ],
  'tractor-step': [
    { at: 0, points: wheel(1.06, 0.3) },
    { at: 0.8, points: wheel(2.74, 0.9) },
  ],
  // The front wheel alone drags her under on the tractor's belly.
  'tractor-beam': [{ at: 0, points: wheel(2.74, 0.5) }],
  // A tall line felled across the chicken wire makes a ramp, and wheels of one size will do.
  'tractor-both': [
    { at: 0, points: [[3.3, 0.2], [3.75, 4.2]] },
    { at: 3, points: wheel(0.86, 0.5) },
    { at: 3.8, points: wheel(2.54, 0.5) },
  ],
  // The trailer rides on its back wheel alone, its nose hanging in the rope.
  'tractor-tow': [
    hitch,
    { at: 0.9, ink: 'normal', points: wheel(2.1, 0.45, 0, 0.15) },
    { at: 1.8, points: wheel(3.66, 0.5, 0.2) },
    { at: 2.7, points: wheel(5.34, 0.5, 0.2) },
  ],
  'tractor-boss': [
    { at: 0, points: loop(6.2, 5.6, 0.6) },
    { ...hitch, at: 0.6 },
    { at: 1.2, ink: 'normal', points: wheel(0.7, 0.34, 0, 0.15) },
    { at: 1.8, points: wheel(2.1, 0.34, 0, 0.15) },
    { at: 2.4, points: wheel(3.66, 0.5, 0.2) },
    { at: 3.2, points: wheel(5.34, 0.5, 0.2) },
  ],

  // ---- sunbeams
  'beam-first': [{ at: 0, points: [[5.25, 4.55], [6.15, 4.55]] }],
  'beam-corner': [{ at: 0, points: [[1.9, 2.33], [3.1, 1.13], [6.2, 1.13], [7.4, 2.33]] }],
  'beam-plumb': [{ at: 0, points: [[7, 6.2], [7, 4.9]], pins: [[7, 6.1]] }],
  'beam-belt': [{ at: 0, points: [[1.15, 7.7], [1.3, 11.6]] }],
  'beam-lift': [
    { at: 0, points: [[3.4, 3], [5.4, 3]] },
    { at: 4, points: [[6.7, 3.6], [9.9, 3.6]] },
  ],
  'beam-boss': [
    { at: 0, points: [[4.5, 4.9], [2.02, 7.28]], ink: 'ice' },
    { at: 2.5, points: [[1.9, 2.33], [3.1, 1.13], [7.1, 1.13], [8.3, 2.33]], ink: 'normal' },
  ],

  // ---- scales
  'scales-fair': [
    { at: 0, points: [[6.55, 4.2], [7.85, 4.2]] },
    { at: 1.5, points: [[6.4, 5.1], [7.7, 5.1]] },
    { at: 3, points: [[6.45, 5.2], [7.85, 5.2]] },
  ],
  'scales-makeweight': [
    { at: 0, points: [[7, 5.05]] },
    { at: 0, points: [[7.3, 5.05]] },
    { at: 0, points: [[7.6, 5.05]] },
    { at: 0, points: [[7.3, 5.35]] },
  ],
  'scales-relief': [{ at: 0, ink: 'balloon', points: [[2.2, 4.6], [3.2, 4.6]] }],
  'scales-tipping': [
    { at: 0, points: zigzag(6.5, 7.3, 6.9, 7.3, 2) },
    { at: 3.5, points: zigzag(1.55, 2.35, 7.74, 7.9, 2) },
  ],
  'scales-floor': [{ at: 0, points: zigzag(7.5, 9, 9.5, 10.1, 4) }],
  'scales-weigh-in': [
    { at: 0, points: [[3.7, 10.5], [4.2, 10.15], [4.7, 10.5]] },
    { at: 5, points: [[0.55, 10.75], [1.05, 10.4], [1.55, 10.75]] },
    { at: 7, points: zigzag(3.51, 4.49, 5.7, 6.45, 4) },
  ],

  // ---- dominoes
  'tiles-pushover': [{ at: 0, points: loop(1.62, 5, 0.58) }],
  'tiles-stand-in': [{ at: 0, points: [[5.45, 0.2], [5.75, 1.5]] }],
  'tiles-wedge': [{ at: 0, points: [[4.35, 5.7], [5, 5], [5.65, 5.7]] }],
  'tiles-upstairs': [{ at: 0, points: [[4.2, 0.16], [4.8, 3]] }],
  'tiles-star': [{ at: 0, points: [[6.4, 0.3], [6.42, 0.3]] }],
  'tiles-grand-run': [
    { at: 0, points: [[7.6, 0.3], [7.62, 0.3]] },
    { at: 1, points: [[4.25, 5.35], [3.95, 6.6]] },
    { at: 2, points: [[1.2, 9.8], [1.5, 11.9]] },
  ],

  // ---- hush
  'hush-lie': [{ at: 0, points: [[3.25, 3.4], [6.35, 3.4]] }],
  'hush-hay': [{ at: 0, points: [[1.8, 5.2], [5.6, 5.2]] }],
  'hush-little': [
    { at: 0, points: [[0.7, 2.6], [1.95, 2.6]] },
    { at: 1, points: [[0.7, 2.6], [1.95, 2.6]] },
    { at: 2, points: [[0.7, 2.6], [1.95, 2.6]] },
    { at: 3, points: [[0.7, 2.6], [1.95, 2.6]] },
  ],
  'hush-call': [{ at: 0, points: [[0.4, 7.2], [2.4, 7.2], [0.4, 7.4], [2.4, 7.6]] }],
  'hush-cart': [
    { at: 0, points: [[7.4, 1.5], [6.8, 3.2]] },
    { at: 6, points: [[8.7, 8], [9.7, 8]] },
  ],
  'hush-house': [
    { at: 0, points: [[4.85, 9.66], [8.4, 9.6]] },
    { at: 0.5, points: [[6.6, 0.18], [4.2, 0.88], [2, 0.18]] },
    { at: 1.5, points: [[1, 9.4], [2.2, 9.4], [1, 9.6], [2.2, 9.8]] },
  ],
  // ---- keys and cages
  'keys-first': [{ at: 0, points: [[2.85, 3.35], [5.6, 2.85]] }],
  'keys-jail': [{ at: 0, points: loop(2.3, 8.7, 0.5) }],
  'keys-well': [{ at: 0, points: [[2.95, 0.9], [3.75, 6.85], [4.3, 7.25], [6.1, 7.25], [6.95, 6.5]] }],
  'keys-nest': [
    { at: 0, points: [[2.4, 10.45], [6.2, 9.85]] },
    { at: 0, points: [[8.8, 5.8], [4.45, 4.6]] },
  ],
  'keys-order': [{ at: 0, points: [[2.6, 11.7], [5.6, 11.7]], rub: 3.7 }],
  'keys-keep': [
    { at: 0, ink: 'rope', points: [[6.4, 11.6], [6.5, 10.65], [8.4, 10.55], [8.8, 10], [9.2, 6.15]] },
    { at: 0, ink: 'normal', points: [[1.05, 12.15], [2.8, 11.5]] },
    { at: 0, ink: 'normal', points: [[4.65, 2.65], [2.8, 2.25]] },
  ],

  // ---- little planets
  'planets-fall': [{ at: 0, points: [[2.12, 9.03], [3.89, 10.11]] }],
  'planets-stile': [{ at: 0, points: [[7.18, 7.77], [7.3, 7.44]] }],
  'planets-bridge': [{ at: 0, points: [[3.25, 10]] }],
  'planets-orbit': [{ at: 0, points: [[1.54, 11.05], [2.9, 11.94]] }],
  'planets-egg': [{ at: 0, points: [[8.36, 11.03], [8.46, 12.83]] }],
  'planets-boss': [
    { at: 0, points: [[8.36, 10.13], [8.67, 10.06]] },
    { at: 2.1, points: [[4.26, 8.84], [6.39, 9.51]] },
  ],

  // ---- cannon
  'cannon-light-lunch': [{ at: 0, points: [[1.65, 2.8]] }],
  'cannon-heavy-post': [2.5, 2.8, 3.1, 3.4].map((y) => ({ at: 0, points: [[7.8, y], [9.1, y]] })),
  'cannon-hen': [
    { at: 0, points: zigzag(3.95, 4.6, 2.6, 3.4, 7) },
    { at: 0.6, points: [[1.7, 3.4], [3.3, 2.8]] },
  ],
  'cannon-baggage': [{ at: 0, points: [[1.35, 3], [2.4, 3]] }],
  'cannon-relay': [{ at: 0, points: loop(1.65, 2.8, 0.3) }],
  'cannon-salute': [
    { at: 0, points: [[2.35, 2.9], [3, 2.9]] },
    { at: 3.9, points: zigzag(2.35, 2.95, 2.6, 3.5, 11) },
  ],

  // ---- hot air
  'hotair-off': [{ at: 0, points: [[2.2, 0.6], [4.6, 2.65]] }],
  'hotair-fuel': [{ at: 0, points: [[8.7, 2.5], [4.4, 2.5], [5.5, 2.8]] }],
  'hotair-wind': [{ at: 0, points: [[0.6, 0.6], [1.7, 2.65], [2.8, 2.6], [2.2, 2.75], [2.8, 2.9]] }],
  'hotair-lid': [{ at: 0, ink: 'ice', points: [[7.68, 0.15], [7.68, 0.85], [8.92, 0.85], [8.92, 0.15]] }],
  'hotair-twins': [{ at: 0, points: [[2.8, 2.55], [3.75, 2.6], [5, 1.6], [6.25, 2.6], [7.2, 2.55]] }],
  'hotair-boss': [
    { at: 0, ink: 'ice', points: [[0.8, 7.6], [2.8, 7.6]] },
    { at: 0, ink: 'normal', points: [[4.35, 0.55], [3.1, 2.55], [1.8, 2.55]] },
  ],
  // ---- zip line
  'zip-gap': [{ at: 0, points: [[3.68, 9.17], [6.32, 8.23]] }],
  'zip-push': [{ at: 0, points: [[2.5, 7], [2.5, 9]] }],
  'zip-slack': [{ at: 0, points: [[2.02, 8.13], [6.36, 7.6]] }],
  'zip-egg': [{ at: 0, points: [[2.6, 12], [2.87, 10.99], [3.14, 10.12], [3.43, 9.38], [3.74, 8.76], [4.08, 8.24], [4.48, 7.81], [4.94, 7.45], [5.46, 7.16], [6.08, 6.91], [6.78, 6.7], [7.6, 6.5]] }],
  'zip-change': [{ at: 0, points: [[4.75, 8.13], [8.68, 8.84]] }],
  'zip-boss': [
    { at: 0, points: [[3.1, 4.77], [6.7, 4.22]] },
    { at: 0.5, points: [[4.75, 10.83], [8.68, 11.54]] },
  ],
  // ---- whirlwind
  'whirl-ride': [{ at: 0, points: loop(2.8, 6.9, 0.45) }],
  'whirl-turn': [{ at: 0, points: zigzag(7.2, 8.6, 0.2, 1.2, 4) }],
  'whirl-reach': [{ at: 0, points: [[0.2, 3], [2.9, 3]] }],
  'whirl-stay': [4.8, 5.2].map((x) => ({ at: 0, ink: 'honey', points: [[x, 1.02]] })),
  'whirl-egg': [3.6, 3.3, 3, 2.7, 2.4, 2.1, 1.8, 1.5].map((y) => ({ at: 0, points: [[1.3, y]] })),
  'whirl-boss': [
    { at: 0, points: loop(8.9, 4.7, 0.88) },
    { at: 0, points: loop(1.1, 8.1, 0.88) },
  ],
  // ---- grain
  'grain-chute': [{ at: 0, points: [[0.9, 8.6], [5.2, 6.1], [5.1, 0.15]] }],
  'grain-roof': [{ at: 0, points: [[3.45, 0.9], [5, 3.3], [6.55, 0.9]] }],
  'grain-press': [{ at: 0, points: [[1.5, 4.7], [3.3, 4.7]] }],
  'grain-turns': [
    { at: 0, points: [[9.5, 0.2], [9.7, 0.2]] },
    { at: 2.8, points: [[1.1, 8.4], [6.55, 5.4]] },
  ],
  'grain-weigh': [{ at: 0, points: [[2.05, 5.6], [2.5, 4.85], [3.6, 4.85], [3.8, 5.3]] }],
  'grain-harvest': [
    { at: 0, points: [[0.9, 8.1], [1.1, 7.4], [2.1, 7.4], [2.3, 8.1]] },
    { at: 1, points: [[3.6, 6.5], [7.4, 4.1]] },
  ],
  // ---- day and night
  // It stands on the floor.
  'dusk-nodding-off': [{ at: 0, points: [[3.45, 0.3], [3.45, 3.3], [7.35, 1.95]] }],
  'dusk-early-bird': [{ at: 0, points: [[4, 0.3]] }, { at: 4.3, points: [[2.05, 8], [1.55, 9]] }],
  'dusk-sleeping-fox': [{ at: 0, points: [[3.3, 3.4], [3.8, 3.35], [4.9, 2.5]] }],
  'dusk-make-hay': [{ at: 0, points: [[1.4, 7.85], [3.6, 7.85]], rub: 9.6 }],
  'dusk-slow-fuse': [{ at: 0, points: [[3.5, 0.25], [5.4, 3.75], [7.55, 0.12]] }],
  // The steeper her way down, the sooner she is there.
  'dusk-night-shift': [{ at: 0, points: [[3.7, 6.9], [4.75, 10.4]] }, { at: 0.2, points: [[7.6, 0.2], [7.6, 5.6], [6.1, 3.8]] }],
  // ---- jelly
  'jelly-landing': [
    { at: 0, points: [[1.25, 13.5]] },
    { at: 0.7, points: [[1.3, 13.5]] },
  ],
  'jelly-breathe-in': [{ at: 0, points: loop(5, 11, 0.95) }],
  'jelly-fill-the-gap': [
    { at: 0, points: [...loop(9.3, 8, 0.5), ...loop(9.3, 8, 0.3)] },
    { at: 1.3, points: [...loop(0.6, 7, 0.4), ...loop(0.6, 7, 0.2)] },
  ],
  'jelly-hop-over': [{ at: 0, points: loop(0.5, 13.3, 0.38) }],
  'jelly-melting-moment': [
    { at: 0, points: [[5, 13], [8, 13]] },
    { at: 3.5, points: loop(0.6, 12.6, 0.5) },
  ],
  'jelly-proof-of-the-pudding': [
    { at: 0, points: [[6.6, 8.4], [9.6, 8.4], [9.6, 8.1], [6.6, 8.1], [6.6, 7.8], [9.6, 7.8]] },
    { at: 0.6, points: loop(8.9, 12.9, 0.85) },
  ],
  // ---- glider ink
  'glide-paper-round': [{ at: 0, points: [[2.2, 7], [2.9, 7]] }],
  'glide-air-mail': [{ at: 0, points: [[2, 9.4], [4, 9.4]] }],
  'glide-carry-on': [{ at: 0, points: [[0.5, 10.9], [4.3, 10.9]] }],
  'glide-about-turn': [{ at: 0, points: [[3.6, 8.7], [5.4, 8.7]] }],
  'glide-in-tow': [{ at: 0, ink: 'glider', points: [[1, 9], [4, 9]] }, { at: 0, ink: 'rope', points: [[2.1, 7.45], [2.3, 8.75]] }],
  'glide-wright-bird': [
    { at: 0, points: [[0.3, 9.1], [1.3, 8.4], [3.6, 8.4], [4.7, 9.1]] },
    { at: 0.5, points: [[3.3, 11.5], [4.9, 11.5]] },
    { at: 3, points: [[3.3, 12.5], [4.9, 12.5]] },
  ],

  // ---- bellows
  'bellows-first': [{ at: 0, points: loop(1.3, 9, 0.5) }],
  'bellows-pair': [0.8, 1.2, 1.6].flatMap((x) => [10.5, 11.2].map((y) => ({ at: 0, points: [[x, y]] }))),
  'bellows-shield': [{ at: 0, points: [[2.75, 0.15], [4.2, 0.15], [4.2, 0.95], [2.75, 0.3]] }],
  'bellows-twice': [{ at: 0, points: [[0.4, 12], [1.8, 12]], rub: 3 }, { at: 6.5, points: [[0.4, 12], [1.8, 12]] }],
  'bellows-side': [{ at: 0, points: [[4, 0.15], [0.4, 0.15], [0.6, 2.7], [1.9, 1.2], [4, 0.25]] }],
  'bellows-boss': [{ at: 0, points: [[4.1, 1.25], [8.1, 1.25]] }, { at: 0, points: [[0.4, 13.2], [2, 13.2]] }],

  // ---- echo ink
  'echo-come-again': [{ at: 0, points: [[2.15, 4], [2.65, 7.6]] }],
  'echo-one-each': [{ at: 0, points: [[4.38, 9.85], [5.18, 9.85]] }],
  'echo-spare-plank': [{ at: 0, points: [[3.35, 7.2], [3.35, 7.45], [6.85, 6.8]] }],
  'echo-repeat': [{ at: 0, points: loop(2.9, 4.75, 0.35) }],
  'echo-crow': [{ at: 0, points: [[3.5, 9.12], [4.45, 8.98]] }],
  'echo-round': [
    { at: 0, points: [[7.7, 10.6], [8.6, 10.6]] },
    { at: 0.85, points: [[1.4, 10.6], [2.3, 10.6]] },
  ],

  // ---- ink drops
  'drops-top-up': [
    { at: 0, points: loop(2, 7, 0.21) },
    { at: 1.6, points: loop(8.2, 7.3, 0.73) },
  ],
  'drops-rounds': [
    { at: 0, points: [[0.3, 13.15], [0.7, 13.6]] },
    { at: 11, points: [[6.02, 5.45], [8.78, 5.2]] },
  ],
  'drops-save-some': [
    { at: 0, points: [[1.1, 0.7], [2.4, 0.7]] },
    { at: 1.2, points: [[4.75, 3.7]] },
    { at: 2, points: [[7.7, 0.9], [8.7, 0.9], [7.7, 1.2], [8.7, 1.2], [7.7, 1.5], [8.7, 1.5]] },
  ],
  'drops-penny': [
    { at: 0, points: [[0.56, 0.8], [1.84, 0.8]] },
    { at: 0.6, points: [[0.56, 1.1], [1.84, 1.1]] },
    { at: 1.2, points: [[0.56, 1.4], [1.84, 1.4]] },
    { at: 3.6, points: [[5.35, 6.7], [8.2, 6.3]] },
  ],
  'drops-rising': [
    { at: 0, points: loop(0.9, 6, 0.21) },
    { at: 4.6, points: loop(8, 1.8, 0.48) },
    { at: 4.6, points: loop(8, 0.75, 0.3) },
  ],
  'drops-boss': [
    { at: 0, points: [[1, 3.8]] },
    { at: 0.6, points: [[0.4, 1.2], [1.6, 1.2]] },
    { at: 3.5, points: [[5.2, 11.4], [6.8, 11.1]] },
    { at: 9.8, points: [[5.92, 6], [8.8, 5.75]] },
  ],

  // ---- sleepwalking
  'walk-to-bed': [{ at: 0, points: [[1.9, 6.3], [3.9, 7.7], [6.2, 6.3]] }],
  'walk-wrong-way': [{ at: 0, points: loop(6.2, 6.9, 0.6) }],
  'walk-upstairs': [{ at: 0, points: [[1.9, 0.8], [7, 3.45]] }],
  // She meets the heap on her way back.
  'walk-door': [
    { at: 0, points: [[9.7, 2]] },
    { at: 7.6, points: zigzag(2.7, 3.7, 0.9, 1.9, 5) },
  ],
  'walk-twins': [
    { at: 0, points: [[0.25, 7.6]] },
    { at: 3, points: [[4.4, 7], [6.8, 7]] },
  ],
  'walk-night': [
    { at: 0, points: [[1.3, 11.1], [4.3, 11.1]] },
    { at: 2, points: [[3.95, 3.8], [3.95, 4.6], [4.75, 4.6], [4.75, 3.8]] },
    { at: 7, points: [[6.65, 7.2], [6.65, 8.2], [8.3, 7.2], [6.75, 7.2]] },
  ],

  // ---- fog
  'fog-gone-gap': [{ at: 0, points: [[3.1, 8.8], [6.3, 7.3]] }],
  'fog-odd-one-out': [{ at: 0, points: [[5.67, 9.17], [6.32, 6.29]] }],
  'fog-join-the-corn': [
    { at: 0, points: [[1.8, 4.75]] },
    { at: 0, points: [[8.2, 3.25]] },
    { at: 0.5, points: [[4.4, 9.55]] },
    { at: 0.75, points: [[4.4, 9.55]] },
  ],
  'fog-harbour-light': [{ at: 0, points: [[2.4, 5.5], [9, 0.6]] }],
  'fog-fox-ahead': [{ at: 0, points: [[6.3, 13], [6.3, 2.1]] }],
  'fog-by-heart': [
    { at: 0, points: [[2.4, 11], [6.2, 9.8]] },
    { at: 0, points: [[7, 7.4], [3.8, 6.2]] },
    { at: 0, points: [[3.6, 2.7], [7.8, 1.8]], pins: [[4, 2.61]] },
  ],

  'place-over-the-hill': [place(6.5, 7)],
  'place-two-chutes': [place(3.25, 8.7)],
  'place-seesaw': [place(1.47, 9)],
  'place-boing-voyage': [place(2.7, 6.3)],
  'place-chain-of-events': [place(1.3, 12.3)],
  'place-fowl-shot': [place(1, 11.9)],

  // ---- the knife
  'knife-bridge': [{ at: 0, points: [[2.9, 7.6], [6.4, 7.25]] }, cut(7.7, [5, 6.7], [5, 8.2])],
  'knife-cast-off': [{ at: 0, points: [[0.95, 4.8], [1.35, 4.5]] }, cut(7.4, [1.15, 4], [1.15, 5.8])],
  'knife-pole': [stamp('pole', 5, 9.5), cut(0.4, [5, 12], [5, 8])],
  'knife-fox': [{ at: 0, points: [[5.3, 12.5], [1.3, 10.6]] }, cut(3.6, [4.2, 11.4], [6.4, 11.4])],
  'knife-trim': [stamp('pole', 2.6, 5.3), cut(0.4, [1.4, 6], [1.4, 3]), cut(0.8, [3.8, 6], [3.8, 3])],
  'knife-boss': [
    { at: 0, points: [[0.95, 4], [1.95, 4.6]] },
    { at: 0.6, points: [[7.4, 12.7], [8.9, 11]] },
    cut(4.3, [0.8, 3.5], [8, 12]),
  ],

  // ---- whistle
  // The second whistle lets go early.
  'whistle-overshoot': [{ at: 0, points: [[0.4, 2], [1.4, 2]] }, whistle(2.4, 3.78, 10.21), whistle(2.9, 3.78, 10.21)],
  'whistle-plank': [{ at: 0, points: [[0.6, 2], [1.8, 2]] }, whistle(2.4, 5, 6.6), whistle(4.57, 5, 6.6)],
  'whistle-crate': [{ at: 0, points: [[6.1, 6.7], [8.8, 6.2]] }, whistle(2.15, 4.4, 7.2)],
  'whistle-lift': [{ at: 0, points: [[1.1, 10]] }, whistle(1.3, 4.6, 5.4)],
  'whistle-mill': [{ at: 0, points: [[0.5, 2], [1.7, 2]] }, whistle(2.7, 4.3, 9.6), whistle(5.3, 8, 6.2), whistle(5.7, 8, 6.2)],
  'whistle-boss': [{ at: 0, points: [[0.4, 2], [1.4, 2]] }, whistle(2.1, 3.4, 7.6), whistle(4.6, 5.9, 6.9), whistle(7, 8, 6.9), whistle(7.4, 8, 6.9)],

  // ---- harvest festival
  'harvest-night-flight': [
    { at: 0, points: [[3.6, 0.8], [4.9, 2.6], [6.9, 2.6], [5.2, 2.8]] },
    { at: 14, points: [[7.2, 5], [7.4, 5]] },
  ],
  'harvest-first-class': [{ at: 0, points: [[0.7, 11.9], [4.4, 11.4]] }],
  'harvest-bath-day': [
    { at: 0, points: zigzag(5.9, 6.9, 0.2, 1.4, 7) },
    { at: 12.7, points: [[8.3, 8], [9.1, 8.2]] },
  ],
  'harvest-pudding': [{ at: 0, points: [[7.8, 11.2], [3.7, 8.6]] }],
  'harvest-lullaby': [
    { at: 0, points: [[0.3, 2.8], [0.8, 5]] },
    { at: 0.5, points: [[9.6, 4.6], [9, 6.6]] },
  ],
  'harvest-world-post': [
    { at: 0, points: loop(2.95, 2.87, 0.22) },
    { at: 0.4, points: loop(2.95, 3.35, 0.22) },
    { at: 0.8, points: loop(2.95, 3.8, 0.22) },
  ],
  'harvest-first-row': [
    { at: 0, points: [[0.35, 1.97], [1.1, 1.22]] },
    { at: 0.6, points: wheel(2.26, 0.6) },
    { at: 1.2, points: wheel(3.94, 0.55) },
  ],
  'harvest-boss': [
    { at: 0, points: [[9, 10.8], [8.75, 12.6]] },
    { at: 7, points: [[5.1, 2.4], [6.3, 2.7], [8.3, 2.7]] },
  ],

  // The ten that came in together. Each has a place of its own, under its name.
  // ---- hop

  // ---- swap
  // Written out in full, so that nothing has to be fetched at the top for them.
  'swap-first': [{ at: 0, points: [], swap: { a: [2, 8.66], b: [8.4, 7.17] } }],
  'swap-drop': [{ at: 0, points: [[0.6, 0.6]] }, { at: 1.8, points: [], swap: { a: [8.6, 0.76], b: [2.79, 11.28] } }],
  // She is caught in full fall.
  'swap-key': [{ at: 0, points: [], swap: { a: [7.6, 4.62], b: [2.1, 9.15] } }, { at: 0.6, points: [], swap: { a: [2.1, 5.82], b: [7.6, 4.56] } }],
  'swap-chain': [{ at: 0, points: [], swap: { a: [1.3, 0.71], b: [2, 12.06] } }, { at: 2.95, points: [], swap: { a: [5.87, 3.68], b: [8.35, 4.96] } }],
  'swap-fox': [{ at: 0, points: [[2.55, 11.32], [4.32, 10.98]] }, { at: 3.5, points: [], swap: { a: [5.53, 10.98], b: [5.3, 5.36] } }],
  // No tray. The ball does its work first, the cage opens last, and she changes with the ball before the fox has her.
  'swap-boss': [{ at: 0, points: [], swap: { a: [8.5, 5.71], b: [8.7, 12.6] } }, { at: 2.65, points: [], swap: { a: [4.82, 5.9], b: [7.6, 2.36] } }, { at: 5, points: [], swap: { a: [8.5, 7.52], b: [1.9, 11.16] } }, { at: 5.6, points: [], swap: { a: [1.9, 7.82], b: [7.09, 0.6] } }],

  // ---- frost

  // ---- scarecrow

  // ---- magnet ink

  // ---- growing ink

  // ---- pens

  // ---- triplets

  // ---- rival rooster
  'rival-post': [{ at: 0, points: [[8.05, 2.4], [8.05, 1.15], [8.8, 1.15]] }],
  'rival-detour': [{ at: 0, points: [[3, 6.6], [5.1, 6.6], [5.1, 7.7]] }],
  'rival-doorman': [
    { at: 0, points: [[5.45, 3.1], [5.45, 1.3]] },
    { at: 1, points: [[6.4, 6.3]] },
  ],
  'rival-ride': [{ at: 0, points: [[3.25, 0.3], [4.7, 1.75]] }],
  'rival-fox': [
    { at: 0, points: [[7.2, 9.7], [7.2, 8.55], [6.3, 8.55]] },
    { at: 2, points: [[4.7, 1.6], [4.7, 3.2], [6.5, 2.8]] },
  ],
  'rival-boss': [
    { at: 0, points: [[1.3, 0.3], [3.55, 1.8]] },
    { at: 1, points: [[5, 7], [5, 5.75], [4.1, 5.75]] },
  ],

  // ---- parachute

  'frost-cross': [{ at: 0, points: [[1.6, 5.6]] }, { at: 1, points: [], frost: [4.6, 3.5] }],
  'frost-step': [{ at: 0, points: [[1.3, 5]] }, { at: 2.5, points: [], frost: [4.05, 3.1] }],
  'frost-plunge': [{ at: 0, points: [[1.65, 4.8], [2.65, 4.8]] }, { at: 2.1, points: [], frost: [5.2, 3.5] }],
  'frost-two': [{ at: 0, points: [[9.4, 4.5], [7.7, 3.55], [9.4, 3.55], [9.4, 4.5]] }, { at: 1.2, points: [], frost: [3.8, 7.8] }, { at: 4.4, points: [], frost: [5.3, 3.1] }],
  'frost-thaw': [{ at: 0, points: [], frost: [4.6, 3.6] }, { at: 2.5, points: [], frost: [4.6, 3.6] }],
  'frost-boss': [{ at: 0, points: [[9.7, 4.9], [7.8, 3.7]] }, { at: 2.1, points: [], frost: [5.1, 7.8] }, { at: 5, points: [], frost: [5.1, 7.8] }, { at: 5.8, points: [], frost: [5.4, 3.1] }],

  // A dot sets her rolling at once, where a hop on the spot would have her come down first.
  'hop-gap': [{ at: 0, points: [[0.4, 12]] }, hop(2.25, 4.88, 6.31)],
  // A carpet.
  'hop-stairs': [{ at: 0, points: [[4.75, 1.3], [7.5, 1.3]] }, hop(1.76, 3.2, 0.46), hop(2.98, 6.1, 1.73)],
  // The dot rides along in the house.
  'hop-cart': [{ at: 0, points: [[2.2, 3.7]] }, hop(1.61, 8, 0.45)],
  // Off the end of a longer bridge, and all the way over.
  'hop-lid': [{ at: 0, points: [[3.45, 7.9], [5.85, 7.9]] }, hop(2.8, 5.8, 8.2), hop(6.5, 9.2, 8.36)],
  // The big one goes up while the little one is still on her way down.
  'hop-nest': [{ at: 0, points: [[0.5, 2], [1.5, 2]] }, hop(1.6, 5.2, 6.2), hop(2.22, 5.75, 6.31)],
  // Through the lid as soon as she is on it.
  'hop-boss': [{ at: 0, points: [[4.05, 11.9], [5.75, 11.9]] }, hop(5.65, 5.9, 8.72), hop(9.66, 6.05, 5.23), hop(12.1, 9.2, 6.03)],

  'chute-first': [{ at: 0, points: loop(1.3, 12.2, 0.6) }],
  'chute-egg': [{ at: 0, points: [[3, 2.5], [5.9, 2]] }],
  'chute-geyser': [{ at: 0, points: [[1.5, 3]] }],
  'chute-fold': [
    { at: 0, points: [[1.6, 13.6], [2.8, 12.6]] },
    { at: 2.8, points: [[4.1, 10.9], [4.9, 10.9]] },
  ],
  'chute-bellows': [
    { at: 0, points: [[2.8, 13.5], [4.1, 12.5]] },
    { at: 5.6, points: [[0.3, 9], [2.2, 9]] },
  ],
  'chute-boss': [
    { at: 0, points: [[5.25, 2.6], [4.85, 2.2]] },
    { at: 8.3, points: [[3.3, 8.2], [4, 8.2]] },
  ],

  'pens-slot': [{ at: 0, pen: 'thin', points: [[5, 4.75], [5, 3.85]] }],
  'pens-feather': [
    { at: 0, pen: 'thin', points: [[6.1, 5.35], [8.3, 5.35]] },
    { at: 0.5, pen: 'thin', points: [[2.8, 5.7]] },
  ],
  'pens-snap': [{ at: 0, pen: 'thin', points: [[3.4, 7.35], [8.55, 6.78]] }],
  'pens-draught': [
    { at: 0, pen: 'thick', points: [[3.8, 6.25], [6.1, 6.15]] },
    { at: 1.2, pen: 'thick', points: [[4.8, 2.6], [4.8, 1.4]] },
  ],
  'pens-spread': [
    { at: 0, pen: 'thin', points: [[5.6, 8.9], [8.3, 8.35]] },
    { at: 1.6, pen: 'normal', points: [[2.95, 9.2], [5.1, 8.9]] },
  ],
  'pens-boss': [
    { at: 0, pen: 'thin', points: [[5.8, 10.6], [8.32, 10.1]] },
    { at: 1.6, pen: 'thick', points: [[2.42, 12.2], [4.58, 12.1]] },
    { at: 4, pen: 'normal', points: [[6, 6.75], [2.9, 6.38]] },
  ],

  'triplets-first': [{ at: 0, points: [[3.3, 4.35], [8.4, 3.25]] }],
  'triplets-hill': [{ at: 0, points: [[3.05, 4.5], [5.55, 4.3]] }],
  'triplets-crowd': [{ at: 0, points: [[3, 3.35], [6.6, 2.6]] }],
  'triplets-turvy': [{ at: 0, points: [[1.5, 9.2], [3.1, 7.2]], pins: [[1.85, 8.76], [2.75, 7.64]] }],
  // Two lines nearly end to end, so that she rolls from the one on to the other.
  'triplets-turns': [
    { at: 0, points: [[3.15, 4.44], [5.5, 3.94]] },
    { at: 2.4, points: [[5.95, 3.84], [8.15, 3.37]] },
  ],
  'triplets-circus': [
    { at: 0, points: [[2.8, 3.35], [5.8, 2.75]] },
    { at: 1.9, points: [[7.25, 2.3], [7.55, 2.3]] },
    { at: 2.8, points: [[6.2, 2.65], [8.2, 2.25]] },
  ],

  'sprout-little': [{ at: 0, points: [[8.5, 5.6], [7.2, 5.6]] }],
  'sprout-room': [{ at: 0, points: [[2.6, 0.6], [2.6, 1.3]] }],
  'sprout-after': [{ at: 0, points: [[5.5, 8], [4.75, 8]] }],
  'sprout-ahead': [{ at: 0, points: [[1.75, 9.32], [3.23, 9.32]] }],
  'sprout-both': [
    { at: 0, ink: 'sprout', points: [[3.4, 10.95], [2.9, 10.95]] },
    { at: 1, ink: 'sprout', points: [[7.45, 7.8], [6.3, 7.8]] },
  ],
  'sprout-drawbridge': [{ at: 0, points: [[1.5, 6.8], [1.83, 8.26]], pins: [[1.52, 6.9]] }],

  // On the floor of the gap the line is as near, and the key comes off the ledge all the same.
  'magnetink-key': [{ at: 0, points: [[4.4, 0.3], [6.2, 0.3]] }],
  // A dot pulls next to nothing, but it is pulled: every one of them flies up to the weight and weighs with it.
  'magnetink-scale': [
    { at: 0, points: [[6.1, 3.7]] },
    { at: 0.3, points: [[6.4, 3.7]] },
    { at: 0.6, points: [[6.7, 3.7]] },
    { at: 0.9, points: [[7, 3.7]] },
    { at: 1.2, points: [[6.3, 3.4]] },
    { at: 1.5, points: [[6.8, 3.4]] },
  ],
  // The bolts fetch it up themselves.
  'magnetink-bridge': [{ at: 0, points: [[3.75, 2.3], [5.95, 2.3]] }],
  // A short line pulls little: it slows the ball just enough, and nothing has to be rubbed out.
  'magnetink-brake': [{ at: 0, points: [[2.4, 3.9], [3.1, 3.9]] }],
  // Up a ramp the key needn't be lifted: two metres pull hard enough.
  'magnetink-ramp': [
    { at: 0, ink: 'normal', points: [[3.5, 0.3], [5.45, 1]] },
    { at: 0.8, ink: 'magnet', points: [[6, 1.3], [8, 1.3]] },
  ],
  // As on the bridge before it: drawn down in the pit, the line is fetched up.
  'magnetink-boss': [
    { at: 0, points: [[3.45, 9.2], [5.8, 9.2]] },
    { at: 1.5, points: [[5.2, 6.3], [7.7, 6.3]] },
  ],

  'scarecrow-shoo': [scare(0, 7.3, 1.8), { at: 0, points: [[1, 3], [2, 3]] }],
  'scarecrow-guard': [scare(0, 4.6, 0.4), { at: 0, points: [[4.9, 0.35], [5.25, 2.65]] }],
  'scarecrow-chick': [scare(0, 8.6, 4.4), { at: 0, points: [[3.3, 7.15], [6.35, 6.45]] }],
  'scarecrow-cart': [scare(0, 2.2, 3.6), { at: 0, points: [[1.7, 4.6], [1.7, 4.61]] }],
  'scarecrow-topple': [{ at: 0, points: [[5.6, 1.8], [6.5, 3.9]] }],
  'scarecrow-boss': [scare(0, 8.4, 1.8), scare(0, 4.8, 2), { at: 0, points: [[5.5, 1.85], [5.25, 4.5]] }],

  // The nine that came after those, each in a place of its own, under its name.
  // ---- portal ink
  'portal-hedge': [{ at: 0, points: [[1.4, 2.4], [3.2, 2.4]] }, { at: 0, points: [[6.6, 2.6], [8.4, 2.6]] }],
  'portal-stall': [{ at: 0, points: [[1.1, 4], [2.1, 4]] }, { at: 0, points: [[5.3, 6], [5.3, 7.1]] }],
  'portal-loft': [{ at: 0, points: [[0.5, 2.7], [2.5, 2.7]] }, { at: 0, points: [[9.3, 2.7], [7.3, 2.7]] }],
  'portal-ball': [{ at: 0, points: [[5.4, 10.1], [5.4, 11.6]] }, { at: 0, points: [[0.7, 3], [1.9, 3]] }],
  'portal-sieve': [{ at: 0, points: [[0.9, 9.5], [2.1, 9.5]] }, { at: 0, points: [[6.5, 2.6], [8.5, 2.6]] }],
  'portal-round': [{ at: 0, points: [[0.8, 8], [1.85, 8]] }, { at: 0, points: [[4, 7.4], [4, 9.2]] }],

  // ---- clay ink
  // A table, whose top comes down with the egg.
  'clay-catch': [{ at: 0, points: [[4.3, 0.15], [4, 0.15], [4, 2.8], [6, 2.8], [6, 0.15], [5.7, 0.15]] }],
  'clay-wait': [
    { at: 0, points: [[0.6, 6.35], [3.4, 6.3], [6.8, 5.65]] },
    { at: 1.8, points: [[7.7, 1], [8.3, 1]] },
  ],
  'clay-kiln': [{ at: 0, points: [[1, 5.1], [1.8, 5.7], [3.2, 5.7], [6.9, 4.4]] }],
  'clay-cosy': [{ at: 0, points: [[2.85, 6.15], [7.2, 6.15]] }],
  'clay-lower': [{ at: 0, points: [[2.7, 4.5], [3.28, 5.38], [3.85, 6.13], [4.42, 6.62], [5, 6.8], [5.58, 6.62], [6.15, 6.13], [6.72, 5.38], [7.3, 4.5]], pins: [[2.7, 4.5]] }],
  'clay-feats': [
    { at: 0, points: [[0.5, 9.1], [1.5, 9.7], [3, 9.8], [6.5, 8.5]] },
    { at: 5.5, points: [[3.1, 2.05], [8.7, 2.05]] },
  ],

  // ---- motor ink
  // A stick gets up the hill as well, end over end.
  'motor-uphill': [{ at: 0, points: [[0.6, 1], [2.6, 1]] }],
  // A large wheel is a fast one.
  'motor-hamster': [{ at: 0, points: loop(1.65, 2.4, 1.35).reverse() }],
  'motor-stairs': [{ at: 0, points: [[0.3, 1], [3.1, 1]] }],
  'motor-bat': [{ at: 0, points: [[8.35, 3.2], [5.35, 3.2]], pins: [[6.85, 3.2]] }],
  // As large as just gets under the bridge.
  'motor-paddle': [{ at: 0, points: loop(1.6, 4.4, 0.9).reverse() }],
  // The wheel on the hub comes last.
  'motor-boss': [
    { at: 0, points: loop(1.3, 4, 0.85).reverse() },
    { at: 0, points: [[9.6, 9.3], [7.3, 9.3]] },
    { at: 7, points: loop(5, 6.2, 0.8).reverse() },
  ],

  // ---- rewind
  'rewind-first': [{ at: 0, points: [[2.5, 1.4]] }, rewind(3.75, 4.1, 4.46)],
  'rewind-lid': [{ at: 0, points: [[8.65, 6.9], [6.65, 6.42]] }, rewind(4.5, 6, 4.5), { at: 4.8, points: [[5.45, 6.45], [6.5, 6.6]] }],
  'rewind-small': [{ at: 0, points: [[5.26, 9.52], [6.82, 8.97]] }, rewind(4.5, 8.05, 8.6)],
  'rewind-hammer': [{ at: 0, points: loop(2.2, 11.65, 0.45) }, rewind(4, 2.2, 4.9)],
  'rewind-step': [{ at: 0, points: [[6.4, 9.08], [2.8, 8.55]] }, rewind(7, 8.19, 11.31), rewind(10.6, 8.19, 11.31), rewind(11.3, 5.9, 12.31)],
  'rewind-boss': [{ at: 0, points: [[1.25, 4.82], [2.75, 4.64]] }, { at: 1, points: [[8.65, 0.95], [8.65, 0.1]] }, rewind(6, 4.95, 8), rewind(13, 0.7, 8.2)],

  // ---- gust
  // Slantwise: it lifts her off the shelf, and she still has speed enough for the gap.
  'gust-sweep': [gust(0, [1.4, 6.75], [2.35, 7.97])],
  // Nearly straight down, which only just sets her rolling: so she drops off the perch instead of flying at the wall.
  'gust-drift': [gust(0, [1.2, 11.7], [1.8, 10.2]), gust(5, [3, 5.7], [4.8, 5.7])],
  // The same wait over the fan, and then a slant upwards.
  'gust-lift': [{ at: 0, points: [[0.6, 7], [1.7, 6]] }, gust(7, [3.4, 7.6], [4.4, 8.95])],
  // Off she goes as soon as the snowball is in the gap.
  'gust-lee': [gust(0, [5.2, 5.9], [7, 5.9]), gust(2, [0.5, 1.15], [2.3, 1.15])],
  // A short bar, hit right at its end.
  'gust-sail': [{ at: 0, points: [[3.2, 6.1], [3.2, 4.3]] }, gust(1, [2.2, 6.1], [4, 6.1])],
  // No waiting for her to lie still: each gust as soon as she is down, or nearly.
  'gust-boss': [{ at: 0, points: [[3.9, 12.8], [3.1, 12.2]] }, gust(4.6, [1, 9.45], [2.8, 9.45]), gust(8.3, [9, 6.5], [7.2, 6.5]), gust(10.8, [0.8, 4.6], [2.6, 4.6])],

  // ---- lever
  // She waits at the door for it.
  'lever-door': [{ at: 0, points: [[5.35, 7.75], [7.9, 7.1]] }, flip(3, 2, 4.3)],
  // The upper hatch is out of the way before anything moves.
  'lever-lock': [flip(0, 1.2, 0.5), { at: 0, points: [[2.7, 4.1], [7.6, 1.95]] }, flip(1.4, 1.2, 0.5)],
  'lever-sort': [{ at: 0, points: [[5.76, 5.05], [6.48, 4.64], [7.55, 2.88]] }, flip(2.3, 1.4, 4.3), flip(5, 1.4, 4.3)],
  'lever-lift': [{ at: 0, points: [[4.65, 5.4], [7.6, 4.15]] }, flip(0.5, 5.8, 0.5), flip(4.6, 5.8, 0.5)],
  // As soon as she is on the middle belt.
  'lever-belts': [{ at: 0, points: [[2.4, 6], [2.4, 8]] }, flip(4.2, 3.6, 0.5)],
  'lever-boss': [{ at: 0, points: [[5, 9.05], [6.7, 8.65]] }, flip(2.4, 1, 6.3), flip(4.7, 1, 6.3), flip(7.8, 2.8, 6.3)],

  // ---- double
  'clone-first': [{ at: 0, points: [], clone: [7.4, 1.05] }, { at: 0, points: [[2, 3], [3, 3]] }],
  'clone-line': [{ at: 0, points: [[2.38, 6.78], [4.7, 6.65]] }, { at: 1.5, points: [], clone: [4.68, 6.55] }],
  'clone-key': [{ at: 0, points: [], clone: [5.05, 11.55] }, { at: 0, points: [[0.6, 1.2], [1.9, 1.2]] }],
  'clone-mat': [{ at: 0, points: [[3.05, 6.1], [7.5, 5.45]] }, { at: 1.5, points: [], clone: [2, 10.2] }],
  'clone-pair': [{ at: 0, points: [[0.6, 0.6]] }, { at: 3.5, points: [], clone: [2.66, 11.26] }],
  'clone-boss': [{ at: 0, points: [[3.9, 7.4], [5.75, 7.2]] }, { at: 0.6, points: [], clone: [5.7, 7.1] }, { at: 1, points: [], clone: [1.9, 11.75] }, { at: 1.3, points: [], clone: [2.95, 4.65] }, { at: 3.3, points: [], clone: [2.95, 4.65] }, { at: 5.3, points: [], clone: [2.95, 4.65] }],

  // ---- yoked hens
  'yoke-first': [{ at: 0, points: [[4.35, 8], [6.45, 7.4]] }],
  'yoke-weight': [{ at: 0, points: [[2, 9.2], [4.6, 9.2]] }],
  'yoke-honey': [{ at: 0, points: [[3.3, 10.25]] }],
  // A line has to be held up at both ends or stand by itself: two of them stand side by side.
  'yoke-prop': [
    { at: 0, points: [[4.7, 4.5], [4.7, 7.1]] },
    { at: 0, points: [[5.3, 4.5], [5.3, 7.1]] },
  ],
  // On her first way back, without waiting until she hangs still.
  'yoke-crane': [{ at: 0, points: [[4, 11.8], [6.8, 12.1]] }, cut(9, [7.2, 8], [9.9, 8])],
  'yoke-boss': [{ at: 0, points: [[3.65, 4.1], [6, 3.45]] }, cut(2, [5.3, 9], [6.5, 9])],

  // ---- talents
  'talent-heavy': [{ at: 0, points: [[0.8, 11.5], [6.4, 9.5]] }],
  'talent-feather': [{ at: 0, points: [[1.2, 8.6], [2.2, 5.6]] }],
  'talent-sticky': [{ at: 0, points: [[1.1, 5.5], [1.1, 0.5]] }],
  'talent-pond': [{ at: 0, points: [[0.3, 8], [2, 5.8]] }],
  'talent-lids': [{ at: 0, points: [[0.3, 11.8], [5.4, 9.3]] }],
  'talent-show': [{ at: 0, points: [[6, 12], [2, 9.3]] }, { at: 0, points: [[5.6, 9.3], [6.7, 9.3], [6.7, 8.5]] }],
};
