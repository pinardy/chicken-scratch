import { loop, zigzag, type ScriptedShape } from './shapes';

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
};
