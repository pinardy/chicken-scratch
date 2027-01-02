import { DRAWN, type Bonus, type Cond, type LevelDef, type Rect } from './types';

/*
 * The extra challenge of every built-in level, by level id. Each should ask for a different idea from the one
 * in the level's hint, or for real finesse, and never be met by the usual solution.
 *
 * To add one: a line here, and a script that meets it in tests/bonusSolutions.ts. `npm test` checks both, and
 * `npm run robust -- --bonus <id>` shows whether a shaky hand can still do it.
 */

const touch = (a: string, b: string): Cond => ({ type: 'touch', a, b });
const ink = (max: number): Bonus => ({ type: 'ink', max });
const time = (max: number): Bonus => ({ type: 'time', max });
const pins = (max: number): Bonus => ({ type: 'pins', max });
const area = (text: string, x: number, y: number, w: number, h: number): Bonus => {
  const rect: Rect = { x, y, w, h };
  return { type: 'area', rect, text };
};
const avoid = (text: string, cond: Cond | Cond[]): Bonus => ({ type: 'avoid', cond, text });
const also = (text: string, cond: Cond | Cond[]): Bonus => ({ type: 'also', cond, text });
const dots: Bonus = { type: 'dots' };
const straight: Bonus = { type: 'straight' };
const circles: Bonus = { type: 'circles' };
const offTheFloor = avoid('Don\u2019t let anything you draw touch the floor.', touch(DRAWN, 'floor'));

export const BONUSES: Record<string, Bonus> = {
  // ---- easy
  'first-drop': area('Draw only to the left of the basket.', 0, 0, 3.8, 14),
  nudge: circles,
  'hands-off': time(2.3),
  catch: avoid('Keep her up on the slope.', { type: 'below', a: 'ball', y: 5.2 }),
  'meet-up': dots,
  guard: avoid('Don\u2019t let the hen set foot on the bale\u2019s perch.', touch('hen', 'perch')),
  'tip-in': dots,
  dominoes: avoid('Leave the first plank standing.', { type: 'tilted', a: 'd1', min: 45 }),

  // ---- medium
  'off-the-shelf': ink(1.5),
  reach: straight,
  timber: offTheFloor,
  roof: offTheFloor,
  twins: ink(15),
  bridge: avoid('Get her there without touching the ledge itself.', touch('ball', 'right')),
  liftoff: ink(10),
  outweigh: ink(5),
  'tall-order': straight,
  'under-the-bar': ink(1),

  // ---- hard
  'hole-in-one': avoid('Don\u2019t touch the basket with anything you draw.', touch(DRAWN, 'cup')),
  lean: ink(5),
  'over-the-fence': avoid('Don\u2019t let her touch the ground.', touch('hen', 'floor')),
  spill: time(4),
  'slide-home': circles,
  topple: avoid('Don\u2019t touch the post with anything you draw.', touch(DRAWN, 'tower')),
  'bale-stack': avoid('Don\u2019t touch the top bale with anything you draw.', touch(DRAWN, 'b2')),
  'three-bales': circles,

  // ---- expert
  brake: straight,
  'nest-shot': ink(13),
  delivery: ink(8),
  rescue: time(4),

  // ---- special inks
  'ink-spring-chicken': circles,
  'ink-up-and-in': time(2.4),
  'ink-slippery-slope': avoid('Stop it before it hits the wall.', touch(DRAWN, 'rightWall')),
  'ink-hay-ride': avoid('Don\u2019t touch the post with anything you draw.', touch(DRAWN, 'post')),
  'ink-basket-lift': ink(14),
  'ink-hen-pong': ink(5),

  // ---- farm hazards
  'yard-windbreak': area('Draw only to the right of the hen.', 5.4, 0, 4.6, 14),
  'yard-spring-corn': area('Draw only to the left of the trampoline.', 0, 0, 4.8, 14),
  'yard-good-fences': dots,
  'yard-updraft': dots,
  'yard-fox-in-a-box': offTheFloor,
  'yard-headwind': ink(4),

  // ---- pins
  'pin-hang': area('Draw only above the corn.', 0, 9.3, 10, 4.7),
  'pin-swing': also('Knock her all the way to the wall.', touch('hen', 'rightWall')),
  'pin-chute': pins(1),
  'pin-seesaw': pins(0),
  'pin-drawbridge': avoid('Don\u2019t let her bump into the wall.', touch('hen', 'rightWall')),
  'pin-crowbar': ink(2.6),

  // ---- ink limit
  'thrift-chicken-feed': time(2.5),
  'thrift-featherweight': ink(0.9),
  'thrift-doorstop': dots,
  'thrift-leg-up': ink(4.1),
  'thrift-pass-it-on': ink(0.6),
  'thrift-half-bridge': ink(2.3),

  // ---- ink choice
  'mix-up-and-down': time(2.5),
  'mix-lid': { type: 'shapes', max: 1 },
  'mix-hop-and-stop': { type: 'without', ink: 'normal' },
  'mix-ice-breaker': ink(7.5),
  'mix-hold-the-door': time(6.8),
  'mix-top-floor': ink(12),

  // ---- eggs
  'egg-touchdown': ink(1),
  'egg-bodyguard': also('Let the hen give the egg a gentle nudge.', touch('hen', 'egg')),
  'egg-over-easy': straight,
  'egg-brake-fast': avoid('Don\u2019t touch the slope with anything you draw.', touch(DRAWN, 'slope')),
  'egg-going-down': straight,
  'egg-sunny-side-up': pins(1),

  // ---- the pond
  'pond-boat': circles,
  'pond-soggy-bale': ink(5),
  'pond-ballast': avoid('Take it down without tipping it.', { type: 'tilted', a: 'cup', min: 15 }),
  'pond-sail': time(5),
  'pond-pontoon': time(5),
  'pond-pecking-order': ink(9),

  // ---- rope
  'rope-trapeze': also('Dip her feet behind the chicken wire on the way.', { type: 'below', a: 'hen', y: 6.4 }),
  'rope-tether': avoid('Don\u2019t tie anything to the beam.', touch(DRAWN, 'beam')),
  'rope-rug': avoid('Don\u2019t tie anything to the bale.', touch(DRAWN, 'bale')),
  'rope-mooring': avoid('Don\u2019t tie anything to the post.', touch(DRAWN, 'post')),
  'rope-well': avoid('Don\u2019t tie anything to the log.', touch(DRAWN, 'log')),
  'rope-kite': { type: 'shapes', max: 2 },

  // ---- magnets
  'magnet-lift': avoid('Don\u2019t let the bucket touch the magnet.', touch('bucket', 'magnet')),
  'magnet-kick': avoid('Don\u2019t put anything in the bucket.', { type: 'inZone', a: DRAWN, zone: 'bucket.inside' }),
  'magnet-uphill': avoid('Don\u2019t let the ball touch the ledge.', touch('ball', 'ledge')),
  'magnet-shove': avoid('Don\u2019t touch the right wall with anything you draw.', touch(DRAWN, 'rightWall')),
  'magnet-hover': avoid('Don\u2019t touch the chick with anything you draw.', touch(DRAWN, 'chick')),
  'magnet-relay': circles,

  // ---- gates
  'gates-open-sesame': dots,
  'gates-lift': straight,
  'gates-barn-door': area('Draw only to the left of the button.', 0, 0, 6, 14),
  'gates-dont-push': time(5),
  'gates-warm-seat': circles,
  'gates-passing': straight,

  // ---- crates
  'crate-cellar': ink(1.1),
  'crate-expectations': avoid('Don\u2019t touch the basket with anything you draw.', touch(DRAWN, 'cup')),
  'crate-easy-does-it': avoid('Don\u2019t touch the chick with anything you draw.', touch(DRAWN, 'chick')),
  'crate-knees': also('Roll her all the way to the right wall.', touch('hen', 'rightWall')),
  'crate-wrecking-bawk': avoid('Don\u2019t touch the roof with anything you draw.', touch(DRAWN, 'roof')),
  'crate-knock-knock': also('Give her a bounce on the trampoline first.', touch('hen', 'tramp')),

  // ---- belts
  'belt-gap': area('Draw only above the hen.', 0, 7.3, 10, 6.7),
  'belt-treadmill': avoid('Don\u2019t touch the belt with anything you draw.', touch(DRAWN, 'belt')),
  'belt-parcel': circles,
  'belt-change': area('Draw only above the upper belt.', 0, 7.3, 10, 6.7),
  'belt-bus': offTheFloor,
  'belt-tow': ink(7.5),

  // ---- little followers
  'chick-mind-the-gap': ink(4),
  'chick-stay': also('Get it to the hen all the same.', touch('chick', 'hen')),
  'chick-personal-space': time(6),
  'chick-plank': circles,
  'chick-sitting': ink(2.2),
  'chick-change-of-heart': time(8.6),

  // ---- honey
  'honey-stay': avoid('Don\u2019t touch the roof with anything you draw.', touch(DRAWN, 'roof')),
  'honey-flypaper': avoid('Don\u2019t touch the right wall with anything you draw.', touch(DRAWN, 'rightWall')),
  'honey-masthead': avoid('Don\u2019t touch the weight with anything you draw.', touch(DRAWN, 'weight')),
  'honey-express': dots,
  'honey-shelf-life': ink(2.5),
  'honey-beeloon': avoid('Don\u2019t touch the beam with anything you draw.', touch(DRAWN, 'beam')),

  // ---- eraser
  'eraser-halfway': ink(2.3),
  'eraser-plug': circles,
  'eraser-catapult': time(4.2),
  'eraser-balloon': ink(4.2),
  'eraser-lift': straight,
  'eraser-swing': also('Bounce her in off the wall.', touch('hen', 'rightWall')),

  // ---- windmills
  'mill-run': dots,
  'mill-spoke': avoid('Don\u2019t touch the post with anything you draw.', touch(DRAWN, 'post')),
  'mill-winch': ink(6),
  'mill-gap': straight,
  'mill-through': circles,
  'mill-tilt': offTheFloor,

  // ---- scissors
  'snips-above': avoid('Don\u2019t touch the small ledge with anything drawn.', touch(DRAWN, 'landing')),
  'snips-split': ink(6),
  'snips-bale': avoid('Keep the bale off the right wall.', touch('bale', 'rightWall')),
  'snips-fine': area('Draw only below the scissors\u2019 handles.', 0, 0, 10, 6.4),
  'snips-strings': ink(4.1),
  'snips-madness': ink(3.5),

  // ---- barnyard
  'barnyard-soft-boiled': circles,
  'barnyard-bubble-wrap': area('Draw only below the hen.', 0, 0, 10, 3.9),
  'barnyard-sledge-ahoy': straight,
  'barnyard-ferry-tale': avoid('Keep her off the trampoline.', touch('hen', 'tramp')),
  'barnyard-frying-pan': avoid('Don\u2019t let the chick touch the post.', touch('chick', 'post')),
  'barnyard-hat-trick': circles,
  'barnyard-pressing-matter': ink(2.5),
  'barnyard-lid': circles,
  'barnyard-weathercock': avoid('Don\u2019t touch the perch with anything you draw.', touch(DRAWN, 'perch')),
  'barnyard-loose-cannon': dots,
  'barnyard-last-straw': straight,

  // ---- burrows
  'burrow-hatch': avoid('Don\u2019t touch the post with anything you draw.', touch(DRAWN, 'post')),
  'burrow-eeny': avoid('Don\u2019t touch the wall with anything you draw.', touch(DRAWN, 'wall')),
  'burrow-cannon': straight,
  'burrow-vacancy': circles,
  'burrow-egg': ink(6.5),
  'burrow-drop': ink(1.6),

  // ---- fire
  'fire-beacon': area('Draw only above the beacon.', 0, 1.5, 10, 12.5),
  'fire-tin-roof': dots,
  'fire-crossing': avoid('Don\u2019t touch the far side with anything you draw.', touch(DRAWN, 'right')),
  'fire-both-ends': ink(6.7),
  'fire-hot-potato': ink(4.6),
  'fire-lift-off': ink(4.1),

  // ---- four seasons
  'season-splashdown': ink(3),
  'season-roll': straight,
  'season-soft-touch': offTheFloor,
  'season-bottoms-up': time(3),
  'season-kite': straight,
  'season-deep-end': time(5.6),
  'season-combine': ink(4.6),
  'season-hayloft': circles,
  'season-carpet': circles,
  'season-curling': straight,
  'season-ski-lift': ink(9.3),
  'season-boss': ink(10),

  // ---- house on wheels
  'cart-push-off': area('Don\u2019t draw anything to the left of the house.', 2.7, 0, 7.3, 14),
  'cart-no-brakes': area('Draw only above the slope.', 0, 2.2, 3.8, 11.8),
  'cart-engine': time(7.4),
  'cart-handbrake': straight,
  'cart-counterweight': straight,
  'cart-moving-day': avoid('Keep your road off the ledge on the far side.', touch(DRAWN, 'far-ledge')),

  // ---- night
  'night-light': dots,
  'night-tunnel': ink(1.6),
  'night-close': { type: 'without', ink: 'ice' },
  'night-hush': avoid('Don\u2019t touch the basket with your line.', touch(DRAWN, 'cup')),
  'night-hold': avoid('Don\u2019t touch the beam with your honey.', touch(DRAWN, 'beam')),
  'night-slow': ink(8),
  'night-lighthouse': also('Make the lantern bump against the bridge.', touch('lantern', 'bridge')),
  'night-darkest': straight,

  // ---- slingshot
  'sling-take-flight': avoid('Don\u2019t let her bump into the right wall.', touch('hen', 'rightWall')),
  'sling-ammo': dots,
  'sling-catch': ink(1.45),
  'sling-bank': pins(1),
  'sling-relay': { type: 'shapes', max: 0 },
  'sling-castle': { type: 'shapes', max: 1 },

  // ---- mud and snow
  'snow-effect': ink(1.5),
  'snow-mudlark': ink(3.3),
  'snow-slim': avoid('Don\u2019t let the snowball touch the wall.', touch('snowball', 'rightWall')),
  'snow-mudbath': time(5.9),
  'snow-thaw': time(6.3),
  'snow-avalanche': ink(4.7),

  // ---- lifts
  'lift-weight': straight,
  'lift-load': ink(1.1),
  'lift-step': ink(4.9),
  'lift-egg': time(8),
  'lift-chain': time(10),
  'lift-grand': time(12),

  // ---- taller than the screen
  'tall-way-down': avoid('Don\u2019t let her set foot on the second plank.', touch('hen', 'far')),
  'tall-rise-and-shine': ink(11.5),
  'tall-here-we-go-again': also('Let her go round in a circle first.', touch('hen', 'hole')),
  'tall-rube-goldbird': time(32),
  'tall-high-places': { type: 'without', ink: 'normal' },
  'tall-clucktower': ink(23),

  // ---- high water
  'flood-rising-damp': time(10),
  'flood-cold-feet': ink(2),
  'flood-step-up': time(12),
  'flood-egg-timer': ink(3),
  'flood-night-boat': ink(6),
  'flood-high-water': ink(11),

  // ---- Vanishing ink
  'vanish-wait': ink(1.95),
  'vanish-after-you': ink(1.7),
  'vanish-return': straight,
  'vanish-door': circles,
  'vanish-steps': time(11),

  // ---- glass, thin planks and ice
  'glass-houses': dots,
  'glass-snap-decision': circles,
  'glass-let-down': ink(4),
  'glass-hard-landing': ink(4),
  'glass-slippery-customer': ink(5),
  'glass-menagerie': ink(9),

  // ---- bosses, from Crates to Barnyard
  'crate-fort': avoid('Don\u2019t touch the hen with anything you draw.', touch(DRAWN, 'hen')),
  'burrow-warren': ink(5.2),
  'honey-train': ink(2.5),
  'belt-factory': straight,
  'mill-big-wheel': ink(3.3),
  'fire-round-the-houses': avoid('Don\u2019t touch the thatch with anything you draw.', [touch(DRAWN, 'roof1'), touch(DRAWN, 'roof2')]),
  'chick-brood': straight,
  'eraser-avalanche': ink(6.5),
  'vanish-houdini': ink(6.6),
  'barnyard-nine-yards': ink(6.7),

  // ---- stamps
  'stamp-pole-position': avoid('Don\u2019t let the hen touch the lower ledge.', touch('hen', 'ledge')),
  'stamp-hard-hat': also('Send the cannonball to the right wall.', touch('shot', 'rightWall')),
  'stamp-long-short': avoid('Don\u2019t let the hen touch the right-hand slope.', touch('hen', 'c')),
  'stamp-only-way-up': time(8),
  'stamp-weight-and-see': time(6),
  'stamp-collection': time(15),

  // ---- goat and crow
  'goat-butt': avoid('Don\u2019t let your drawing touch the goat\u2019s rock.', touch(DRAWN, 'rock')),
  'crow-flies': ink(0.6),
  'goat-gunner': ink(1.4),
  'crow-view': avoid('Don\u2019t let your drawing touch the little shelf.', touch(DRAWN, 'shelf')),
  'animals-both': ink(2.4),
  'animals-goat': ink(4.2),

  // ---- bosses, first half
  'ink-circus': { type: 'without', ink: 'bouncy' },
  'yard-foxtrot': { type: 'shapes', max: 2 },
  'pin-barnstorming': ink(13),
  'thrift-robber': time(10),
  'mix-obstacle-course': ink(8.5),
  'egg-humpty': ink(11.3),
  'pond-ark': ink(11),
  'rope-swing': ink(5.8),
  'magnet-heavy-metal': ink(6),
  'gates-castle': time(8),

  // ---- rockets
  'rocket-fuse': circles,
  'rocket-cannon': time(3.6),
  'rocket-corner': ink(3),
  'rocket-hoist': ink(5),
  'rocket-relay': ink(5.3),
  'rocket-finale': { type: 'shapes', max: 2 },

  // ---- mirror
  'mirror-double': dots,
  'mirror-far': ink(0.7),
  'mirror-cards': ink(2.7),
  'mirror-pin': ink(2),
  'mirror-sleep': circles,
  'mirror-boss': ink(5),

  // ---- on the moon
  'moon-featherlight': ink(2.8),
  'moon-egg': time(6.5),
  'moon-cheep': ink(1.3),
  'moon-curling': dots,
  'moon-hangtime': straight,
  'moon-landing': ink(3.8),

  // ---- circuits
  'circuits-bright-idea': ink(4.5),
  'circuits-trapdoor': avoid('Don\u2019t touch the door with anything you draw.', touch(DRAWN, 'door')),
  'circuits-missing-link': area('Draw only on the hill side of the battery.', 0, 0, 4, 14),
  'circuits-high-and-dry': avoid('Don\u2019t touch the bank with anything you draw.', touch(DRAWN, 'bank')),
  'circuits-crane': time(6),
  'circuits-boss': ink(8.5),

  // ---- thunderstorm
  'storm-heads-down': ink(1.2),
  'storm-fuse': avoid('Don\u2019t lean anything on the tall post.', touch(DRAWN, 'tall')),
  'storm-pulley': ink(2),
  'storm-umbrella': ink(2.5),
  'storm-foxfire': dots,
  'storm-thunder-cluck': ink(6),

  // ---- upside down
  'flip-upstairs': area('Draw only in the bottom two metres.', 0, 0, 10, 2),
  'flip-thin-air': time(3.8),
  'flip-above': circles,
  'flip-ceiling': ink(2.5),
  'flip-shove': area('Draw only above the walls.', 0, 8.7, 10, 5.3),
  'flip-cake': straight,

  // ---- mushrooms
  'grow-small-fry': avoid('Don\u2019t touch the shelf with anything you draw.', touch(DRAWN, 'shelf')),
  'grow-stretch': area('Draw only above the mushrooms.', 0, 6.45, 10, 7.55),
  'grow-hay': straight,
  'grow-cosy': avoid('Don\u2019t let a hen touch the tall post.', ['h1', 'h2', 'h3'].map((h) => touch(h, 'post'))),
  'grow-jack': area('Draw only in the left half of the mushrooms.', 0, 0, 2.3, 14),
  'grow-boss': ink(3.7),

  // ---- one-way platforms and turnstiles
  'oneway-upstairs': circles,
  'oneway-good-turn': straight,
  'oneway-high-spirits': time(5),
  'oneway-winch': ink(18),
  'oneway-lift-under': straight,
  'oneway-ticket': circles,

  // ---- hatching eggs
  'hatch-toasty': ink(0.6),
  'hatch-sitting': ink(3.15),
  'hatch-service': ink(2.8),
  'hatch-coddled': { type: 'without', ink: 'ice' },
  'hatch-stairway': ink(2.9),
  'hatch-boss': straight,

  // ---- bees
  'bees-line': dots,
  'bees-back': ink(2.2),
  'bees-rewind': time(10),
  'bees-trap': offTheFloor,
  'bees-switch': time(7.5),
  'bees-sting': time(14.8),

  // ---- bells
  'bells-door': circles,
  'bells-mice': ink(2.35),
  'bells-beat': offTheFloor,
  'bells-cuckoo': ink(4),
  'bells-buns': ink(4.1),
  'bells-tower': ink(7.8),

  // ---- mole and pig
  'mole-hill': ink(1.8),
  'pig-fence': circles,
  'mole-lid': straight,
  'pig-button': avoid('Keep your drawing off the ground by the corn.', touch(DRAWN, 'right')),
  'pig-back': straight,
  'pig-fly': { type: 'shapes', max: 2 },

  // ---- tilt
  'tilt-tip': ink(2.2),
  'tilt-maze': time(11.5),
  'tilt-marble': dots,
  'tilt-chick': straight,
  'tilt-plank': { type: 'shapes', max: 1 },
  'tilt-boss': time(14),

  // ---- elastic ink
  'elastic-pick-up': avoid('Don\u2019t tie anything to the beam.', touch(DRAWN, 'beam')),
  'elastic-net': avoid('Don\u2019t touch the posts with anything you draw.', [touch(DRAWN, 'p1'), touch(DRAWN, 'p2')]),
  'elastic-fetch': also('Tie something to the left wall.', touch(DRAWN, 'leftWall')),
  'elastic-toss': also('Tie something to the wall in the middle.', touch(DRAWN, 'wall')),
  'elastic-ejector': also('Tie something to both walls.', [touch(DRAWN, 'leftWall'), touch(DRAWN, 'rightWall')]),
  'elastic-finale': avoid('Don\u2019t touch the post with anything you draw.', touch(DRAWN, 'post')),

  // ---- geysers
  'geyser-liftoff': ink(1.2),
  'geyser-hens': avoid('Don\u2019t let the hens touch each other.', touch('hen', 'hen2')),
  'geyser-shutter': ink(2.6),
  'geyser-hotfoot': dots,
  'geyser-relay': straight,
  'geyser-boss': ink(7.8),

  // ---- bubbles
  'bubble-soap': avoid('Don\u2019t touch the post with anything you draw.', touch(DRAWN, 'post')),
  'bubble-bath': circles,
  'bubble-soft': dots,
  'bubble-draught': ink(3.5),
  'bubble-slide': avoid('Don\u2019t touch the lower peg with anything you draw.', touch(DRAWN, 'peg1')),
  'bubble-boss': ink(5.3),
  // ---- paint
  'paint-coat': ink(2.6),
  'paint-umbrella': circles,
  'paint-order': avoid('Don\u2019t touch the peg with anything you draw.', touch(DRAWN, 'peg')),
  'paint-sort': straight,
  'paint-match': also('Let the shape turn yellow first.', { type: 'dyed', a: DRAWN, colour: 2 }),
  'paint-boss': ink(8.5),

  // ---- gears
  'gear-ride': straight,
  'gear-pair': time(6.8),
  'gear-wind': circles,
  'gear-idler': ink(15.5),
  'gear-power': ink(13.5),
  'gear-clockwork': ink(25),

  // ---- county fair
  'county-power-hog': ink(1.7),
  'county-bees-knees': time(7.2),
  'county-blue': avoid('Don\u2019t touch the beam with anything you draw.', touch(DRAWN, 'sill')),
  'county-marrow': ink(2.1),
  'county-striker': straight,
  'county-coconut': avoid('Keep your lines off the shelf with the mushrooms.', touch(DRAWN, 'shelf1')),
  'county-wheel': time(12.4),
  'county-best': ink(10.6),

  // ---- the sheepdog
  'sheep-pen': dots,
  'sheep-gate': avoid('Don\u2019t touch the button with anything you draw.', touch(DRAWN, 'button')),
  'sheep-bridge': ink(2.7),
  'sheep-leap': ink(2.4),
  'sheep-turn': { type: 'shapes', max: 1 },
  'sheep-trials': time(17),

  // ---- popcorn
  'popcorn-quiz': ink(2.1),
  'popcorn-fuse': avoid('Don\u2019t touch the campfire with anything you draw.', touch(DRAWN, 'fire')),
  'popcorn-jump': ink(0.35),
  'popcorn-cushion': ink(0.45),
  'popcorn-full': straight,
  'popcorn-boss': ink(3.5),

  // ---- vines
  'vine-trellis': also('Have it in full flower at the corn.', { type: 'grown', a: 'pot' }),
  'vine-tip': dots,
  'vine-wire': { type: 'pins', max: 1 },
  'vine-snips': ink(3),
  'vine-bridge': ink(4),
  'vine-boss': straight,

  // ---- scales
  'scales-fair': straight,
  'scales-makeweight': dots,
  'scales-relief': time(3),
  'scales-tipping': { type: 'without', ink: 'vanish' },
  'scales-floor': area('Draw only above the beam.', 0, 9.4, 10, 4.6),
  'scales-weigh-in': ink(6.7),
  // ---- sunbeams
  'beam-first': ink(1),
  'beam-corner': { type: 'shapes', max: 1 },
  'beam-plumb': ink(1.5),
  'beam-belt': area('Draw only above the bud.', 0, 7.4, 2.2, 6.6),
  'beam-lift': straight,
  'beam-boss': { type: 'shapes', max: 2 },
  // ---- the tractor
  'tractor-first': straight,
  'tractor-step': also('Make it rear up like a horse on the way.', { type: 'tilted', a: 'tractor', min: 30 }),
  'tractor-beam': { type: 'shapes', max: 1 },
  'tractor-both': avoid('Keep the tractor from tipping past 25\u00b0.', { type: 'tilted', a: 'tractor', min: 25 }),
  'tractor-tow': { type: 'shapes', max: 4 },
  'tractor-boss': time(8.5),
  // ---- dominoes
  'tiles-pushover': circles,
  'tiles-stand-in': straight,
  'tiles-wedge': ink(2.3),
  'tiles-upstairs': time(5.3),
  'tiles-star': dots,
  'tiles-grand-run': straight,
  // ---- hush
  'hush-lie': ink(3.2),
  'hush-hay': straight,
  'hush-little': { type: 'shapes', max: 4 },
  'hush-call': time(1.2),
  'hush-cart': ink(3),
  'hush-house': avoid('Don\u2019t let the hen touch the top right shelf.', touch('hen', 'landing')),
  'keys-first': ink(3),
  'keys-jail': circles,
  'keys-well': ink(10),
  'keys-nest': ink(8.6),
  'keys-order': time(7.6),
  'keys-keep': ink(11.6),
  // ---- little planets
  'planets-fall': avoid('Keep all your lines off the further peg.', touch(DRAWN, 'off')),
  'planets-stile': ink(0.7),
  'planets-bridge': dots,
  'planets-orbit': avoid('Keep all your lines off the further peg.', touch(DRAWN, 'off')),
  'planets-egg': time(6),
  'planets-boss': straight,
  // ---- cannon
  'cannon-light-lunch': dots,
  'cannon-heavy-post': straight,
  'cannon-hen': also('Fire something of yours into the basket too.', touch(DRAWN, 'cup')),
  'cannon-baggage': ink(1.2),
  'cannon-relay': circles,
  'cannon-salute': time(14.8),

  // ---- hot air
  'hotair-off': straight,
  'hotair-fuel': ink(6),
  'hotair-wind': area('Draw only to the left of the hen.', 0, 0, 2.9, 14),
  'hotair-lid': avoid('Keep all your lines off both stones on the right.', [touch(DRAWN, 'stone1'), touch(DRAWN, 'stone2')]),
  'hotair-twins': ink(5.4),
  'hotair-boss': ink(5.9),

  // ---- zip line
  'zip-gap': ink(2.9),
  'zip-push': straight,
  'zip-slack': straight,
  'zip-egg': time(3.45),
  'zip-change': ink(4.3),
  'zip-boss': ink(7.8),

  // ---- whirlwind
  'whirl-ride': circles,
  'whirl-turn': ink(6),
  'whirl-reach': offTheFloor,
  'whirl-stay': dots,
  'whirl-egg': dots,
  'whirl-boss': circles,

  // ---- grain
  'grain-chute': avoid('Don\u2019t touch the basket with anything you draw.', touch(DRAWN, 'cup')),
  'grain-roof': offTheFloor,
  'grain-press': straight,
  'grain-turns': avoid('Fewer than 15 grains in the basket under the silo.', { type: 'filled', a: 'near', grains: 15 }),
  'grain-weigh': ink(2.6),
  'grain-harvest': ink(7.5),

  // ---- day and night
  'dusk-nodding-off': avoid('Don\u2019t let anything you draw touch the ledge.', touch(DRAWN, 'ledge')),
  'dusk-early-bird': ink(1.6),
  'dusk-sleeping-fox': avoid('Don\u2019t let anything you draw touch the fox.', touch(DRAWN, 'fox')),
  'dusk-make-hay': ink(2.3),
  'dusk-slow-fuse': ink(8.3),
  'dusk-night-shift': time(17),

  // ---- jelly
  'jelly-landing': dots,
  'jelly-breathe-in': circles,
  'jelly-fill-the-gap': time(8.5),
  'jelly-hop-over': ink(2.5),
  'jelly-melting-moment': ink(7),
  'jelly-proof-of-the-pudding': time(10),

  // ---- glider ink
  'glide-paper-round': ink(0.8),
  'glide-air-mail': also('Bump into the right wall first.', touch(DRAWN, 'rightWall')),
  'glide-carry-on': ink(4),
  'glide-about-turn': also('Brush the roof on the way.', touch(DRAWN, 'roof')),
  'glide-in-tow': ink(4.6),
  'glide-wright-bird': time(13),

  // ---- bellows
  'bellows-first': circles,
  'bellows-pair': dots,
  'bellows-shield': ink(4.8),
  'bellows-twice': straight,
  'bellows-side': avoid('Don\u2019t touch the wall with anything you draw.', touch(DRAWN, 'leftWall')),
  'bellows-boss': straight,

  // ---- echo ink
  'echo-come-again': straight,
  'echo-one-each': time(6),
  'echo-spare-plank': time(9),
  'echo-repeat': circles,
  'echo-crow': ink(1),
  'echo-round': time(6.3),

  // ---- ink drops
  'drops-top-up': circles,
  'drops-rounds': ink(3.5),
  'drops-save-some': time(7),
  'drops-penny': straight,
  'drops-rising': circles,
  'drops-boss': time(17.5),

  // ---- sleepwalking
  'walk-to-bed': also('Have her climb a metre above the shelf on the way.', { type: 'above', a: 'hen', y: 7.6 }),
  'walk-wrong-way': circles,
  'walk-upstairs': offTheFloor,
  'walk-door': also('Let her bump into the gate first.', touch('hen', 'gate')),
  'walk-twins': ink(3),
  'walk-night': avoid('Don\u2019t touch the rail with anything you draw.', touch(DRAWN, 'rail')),

  // ---- fog
  'fog-gone-gap': ink(3.8),
  'fog-odd-one-out': straight,
  'fog-join-the-corn': dots,
  'fog-harbour-light': avoid('Don\u2019t touch either peg with anything you draw.', [touch(DRAWN, 'pegA'), touch(DRAWN, 'pegB')]),
  'fog-fox-ahead': pins(0),
  'fog-by-heart': pins(1),

  // ---- where to start
  'place-over-the-hill': time(2.6),
  'place-two-chutes': time(2.8),
  'place-seesaw': avoid('Keep the hen away from the left wall.', touch('hen', 'leftWall')),
  'place-boing-voyage': time(3.3),
  'place-chain-of-events': time(6.5),
  'place-fowl-shot': also('Send the cannonball to the left wall.', touch('shot', 'leftWall')),

  // ---- the knife
  'knife-bridge': also('Let her set foot on the far side first.', touch('hen', 'right')),
  'knife-cast-off': avoid('Don\u2019t tie anything to the post.', touch(DRAWN, 'post')),
  'knife-pole': time(3.5),
  'knife-fox': ink(4.8),
  'knife-trim': time(6),
  'knife-boss': time(8.2),

  'whistle-overshoot': time(6.5),
  'whistle-plank': also('Let the plank tip while she is on it.', { type: 'tilted', a: 'plank', min: 3 }),
  'whistle-crate': ink(2.8),
  'whistle-lift': { type: 'dots' },
  'whistle-mill': time(8.7),
  'whistle-boss': time(11),

  // ---- harvest festival
  'harvest-night-flight': also('Drop a present onto the open sunflower.', touch(DRAWN, 'flower')),
  'harvest-first-class': also('Let the glider touch the hen\u2019s tub as well.', touch(DRAWN, 'tub')),
  'harvest-bath-day': time(15.8),
  'harvest-pudding': ink(5),
  'harvest-lullaby': time(5.6),
  'harvest-world-post': circles,
  'harvest-first-row': time(5.1),
  'harvest-boss': time(18.7),

  // The ten that came in together. Each has a place of its own, under its name.
  // ---- hop

  // ---- swap
  'swap-first': also('Let her roll down the sloping shelf first.', touch('hen', 'loft')),
  'swap-drop': also('Let her roll off the ramp herself.', touch('hen', 'ramp')),
  'swap-key': avoid('Don\u2019t let the hen touch the ground.', touch('hen', 'floor')),
  'swap-chain': also('Let the ball bounce off her cell first.', touch('ball', 'cellLeft')),
  'swap-fox': ink(2),
  'swap-boss': { type: 'shapes', max: 0 },

  // ---- frost

  // ---- scarecrow

  // ---- magnet ink

  // ---- growing ink

  // ---- pens

  // ---- triplets

  // ---- rival rooster
  'rival-post': area('Draw only to the right of the crack.', 7.8, 0, 2.2, 14),
  'rival-detour': avoid('Don\u2019t let him set foot in the attic.', touch('rooster', 'attic')),
  'rival-doorman': also('Give something of yours a ride on the door.', { type: 'above', a: DRAWN, y: 7.2 }),
  'rival-ride': ink(2.2),
  'rival-fox': avoid('Leave the rooster down on the floor.', { type: 'above', a: 'rooster', y: 1.2 }),
  'rival-boss': avoid('Keep your ink out of the cracks.', touch(DRAWN, 'base')),

  // ---- parachute

  'frost-cross': also('Get something you draw to the corn before her.', touch(DRAWN, 'corn')),
  'frost-step': dots,
  'frost-plunge': ink(1.1),
  'frost-two': area('Draw nothing higher than the post.', 7.5, 3.4, 2.5, 1.2),
  'frost-thaw': time(7.1),
  'frost-boss': avoid('Keep the cannonball off the snowball.', touch('ball', 'snowball')),

  'hop-gap': time(3.8),
  'hop-stairs': avoid('Don\u2019t let her touch the low step.', touch('hen', 'low')),
  'hop-cart': offTheFloor,
  'hop-lid': avoid('Don\u2019t let her touch the slope.', touch('hen', 'down')),
  'hop-nest': also('Have both hens in the air at the same time.', [{ type: 'above', a: 'little', y: 6.9 }, { type: 'above', a: 'hen', y: 7 }]),
  'hop-boss': time(14.6),

  'chute-first': circles,
  'chute-egg': ink(3),
  'chute-geyser': dots,
  'chute-fold': time(5.3),
  'chute-bellows': avoid('Don\u2019t let her touch the wall.', touch('hen', 'wall')),
  'chute-boss': avoid('Don\u2019t let anything you draw fall into the basket.', { type: 'inZone', a: DRAWN, zone: 'cup.inside' }),

  'pens-slot': time(1.5),
  'pens-feather': also('Put something on the bale as well.', touch(DRAWN, 'bale')),
  'pens-snap': avoid('Don\u2019t let the chick set foot on the ledge.', touch('chick', 'ledge')),
  'pens-draught': also('Drop something on the blower as well.', touch(DRAWN, 'fan')),
  'pens-spread': ink(3.7),
  'pens-boss': avoid('Don\u2019t let the hen set foot on the last peg.', touch('hen', 'pegB')),

  'triplets-first': avoid('Keep both hens off the far ledges.', [touch('henA', 'ledgeA'), touch('henB', 'ledgeB')]),
  'triplets-hill': ink(2.7),
  'triplets-crowd': offTheFloor,
  'triplets-turvy': time(4.15),
  'triplets-turns': avoid('Keep the upper hen off the middle ledge.', touch('henA', 'midA')),
  'triplets-circus': also('Drop a line into the bottom basket as well.', touch(DRAWN, 'cupC')),

  'sprout-little': area('Draw only to the right of the gap.', 7.1, 0, 2.9, 14),
  'sprout-room': time(7.5),
  'sprout-after': area('Draw only higher up than the hen.', 0, 7.9, 10, 6.1),
  'sprout-ahead': avoid('Don\u2019t let her set foot on the table.', touch('hen', 'table')),
  'sprout-both': ink(1.8),
  'sprout-drawbridge': time(10),

  'magnetink-key': avoid('Don\u2019t let your line touch the shelf.', touch(DRAWN, 'shelf')),
  'magnetink-scale': dots,
  'magnetink-bridge': area('Draw only down in the pit, below the bolts.', 3.5, 0, 2.8, 3),
  'magnetink-brake': time(6),
  'magnetink-ramp': ink(4.4),
  'magnetink-boss': area('Draw only below the bolts.', 0, 0, 10, 9.6),

  'scarecrow-shoo': also('Send the fox running for good.', { type: 'fled', a: 'fox' }),
  'scarecrow-guard': also('Touch the fox with a shape before he runs.', touch(DRAWN, 'fox')),
  'scarecrow-chick': ink(3.3),
  'scarecrow-cart': also('Take a shape along in the cart.', { type: 'inZone', a: DRAWN, zone: 'cart.inside' }),
  'scarecrow-topple': area('Draw only higher up than its hat.', 5.1, 1.7, 1.5, 2.3),
  'scarecrow-boss': { type: 'shapes', max: 1 },

  // The nine that came after those, each in a place of its own, under its name.
  // ---- portal ink
  'portal-hedge': area('Draw only in the lowest quarter of the board.', 0, 0, 10, 3.5),
  'portal-stall': ink(2.3),
  'portal-loft': time(4.5),
  'portal-ball': avoid('Don\u2019t let the ball touch the low step.', touch('ball', 'step')),
  'portal-sieve': time(2),
  'portal-round': area('Draw only in the top half of the board.', 0, 7, 10, 7),

  // ---- clay ink
  'clay-catch': area('Draw only between the two posts.', 3.8, 0, 2.4, 14),
  'clay-wait': time(7.2),
  'clay-kiln': avoid('Don\u2019t let clay touch the tall post.', touch(DRAWN, 'left')),
  'clay-cosy': ink(4.5),
  'clay-lower': pins(1),
  'clay-feats': avoid('Don\u2019t let clay touch the step by the fire.', touch(DRAWN, 'left')),

  // ---- motor ink
  'motor-uphill': straight,
  'motor-hamster': time(3.3),
  'motor-stairs': time(7.5),
  'motor-bat': ink(3.1),
  'motor-paddle': time(8.3),
  'motor-boss': also('Open the first gate before the second one moves.', [{ type: 'above', a: 'sluice', y: 5.3 }, { type: 'below', a: 'door', y: 4.05 }]),

  // ---- rewind
  'rewind-first': time(9.4),
  'rewind-lid': also('Drop a line into the basket as well.', touch(DRAWN, 'cup')),
  'rewind-small': ink(1.7),
  'rewind-hammer': circles,
  'rewind-step': time(17.5),
  'rewind-boss': also('Have the stone bump into something you drew.', touch(DRAWN, 'stone')),

  // ---- gust
  'gust-sweep': also('Lift her well off the shelf before the gap.', { type: 'above', a: 'hen', y: 7.25 }),
  'gust-drift': avoid('Don\u2019t let her touch the wall.', touch('hen', 'wall')),
  'gust-lift': also('First send her up much higher than she hovers.', { type: 'above', a: 'hen', y: 9.8 }),
  'gust-lee': time(3.6),
  'gust-sail': ink(2),
  'gust-boss': time(15),

  // ---- lever
  'lever-door': also('Have her bump into the door first.', touch('hen', 'door')),
  'lever-lock': time(6.2),
  'lever-sort': ink(3.1),
  'lever-lift': also('Have her bump her head on the roof first.', touch('hen', 'roof')),
  'lever-belts': time(14.5),
  'lever-boss': straight,

  // ---- double
  'clone-first': also('Let what you draw land in the basket too.', touch(DRAWN, 'cup')),
  'clone-line': ink(2.4),
  'clone-key': also('Give a hen something of yours to land on.', touch('hen', DRAWN)),
  'clone-mat': avoid('Don\u2019t let the hen touch the ledge beyond the gap.', touch('hen', 'far')),
  'clone-pair': avoid('Don\u2019t let a ball hit the post in between.', touch('ball', 'divide')),
  'clone-boss': time(9),

  // ---- yoked hens
  'yoke-first': ink(2.2),
  'yoke-weight': area('Draw only higher up than both hens.', 0, 8, 10, 6),
  'yoke-honey': dots,
  'yoke-prop': straight,
  'yoke-crane': time(11.5),
  'yoke-boss': time(6.2),

  // ---- talents
  'talent-heavy': ink(6.2),
  'talent-feather': area('Draw only to the left of the basket.', 0, 0, 4.4, 14),
  'talent-sticky': straight,
  'talent-pond': avoid('Don\u2019t touch the small step with anything you draw.', touch(DRAWN, 'step')),
  'talent-lids': avoid('Don\u2019t let the heavy hen set foot on the step.', touch('heavy', 'step')),
  'talent-show': avoid('Keep the sticky hen off the light one\u2019s ledge.', touch('sticky', 'loft')),
};

export function withBonus(level: LevelDef): LevelDef {
  const bonus = BONUSES[level.id];
  return bonus ? { ...level, bonus } : level;
}
