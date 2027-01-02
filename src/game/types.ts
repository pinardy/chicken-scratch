/** World units are metres. The board is BOARD_W wide and BOARD_H tall, floor at y = 0, y points up. */
export const BOARD_W = 10;
export const BOARD_H = 14;

export type Vec = [number, number];

/**
 * How a piece is dressed. Purely cosmetic; physics comes from the other fields.
 * Every skin is drawn exactly inside its collision shape, so what you see is what collides.
 *  - hen, chick: for `ball` (a round bird that rolls)
 *  - egg: for `ball`; give it `fragile` so that it can break
 *  - basket: for `cup`
 *  - snow: for `ball` (a snowball, which grows as it rolls over snow)
 *  - kernel: for `ball` with `pops` (a kernel of popcorn)
 *  - domino: for `box` that can move (a tall thin tile)
 *  - hay: for `box` (a bale)
 *  - glass: for `box` with `breaks` (a pane, which shatters)
 *  - plank: light wood, for things that move
 *  - timber: dark wood nailed to the board, the default for fixed pieces
 * Fans, trampolines, foxes, magnets, metal things, buttons, gates and crates are dressed by what they do,
 * and ignore `skin`.
 */
export type Skin = 'hen' | 'chick' | 'egg' | 'basket' | 'hay' | 'plank' | 'timber' | 'snow' | 'glass' | 'kernel' | 'domino';

export type ShapeDef =
  | { kind: 'ball'; r: number }
  | { kind: 'box'; w: number; h: number }
  | { kind: 'poly'; points: Vec[] }
  /** Open-topped container: a floor and two walls of thickness t. Origin is the centre of its bounding box. */
  | { kind: 'cup'; w: number; h: number; t: number }
  /** A beam with an optional raised lip at each end (stops things sliding off). */
  | { kind: 'plank'; w: number; h: number; lip?: number }
  /** A target (drawn as a kernel of corn) that shapes pass through; it only detects touch. */
  | { kind: 'star'; r: number }
  /** The fox, w long and 0.66 w tall. If a hen or chick touches him the attempt is over; no `lose` needed. */
  | { kind: 'fox'; w: number }
  /** A windmill: this many sails (2 to 6) of length r on a hub. Give it `turn`. It is always nailed to the board by the hub. */
  | { kind: 'mill'; r: number; sails: number }
  /** A hen house on two wheels, w long and h tall with its wheels, open at the top. Its inside is the zone `<id>.inside`, as with a cup. */
  | { kind: 'cart'; w: number; h: number }
  /** A goat, w long. He butts whatever comes close in front of him (see `butts`), and does no harm otherwise. */
  | { kind: 'goat'; w: number }
  /** A crow, w long. He fetches the nearest small thing and drops it somewhere else (see `drops`). */
  | { kind: 'crow'; w: number }
  /** A pig, w long. He trots to any corn he can reach and eats it (see `trots`). */
  | { kind: 'pig'; w: number }
  /** A sheepdog, w long. He runs along the lines the player draws (see `herds`), unless he is asleep (see `naps`). */
  | { kind: 'dog'; w: number }
  /** A sheep, w long. It runs from any dog or fox that comes near (see `shies`). */
  | { kind: 'sheep'; w: number }
  /** A tractor: a chassis w long that can move, with an axle at each end. What is drawn round an axle is its wheel (see `drives`). */
  | { kind: 'tractor'; w: number };

export interface PieceDef {
  id: string;
  shape: ShapeDef;
  x: number;
  y: number;
  /** Degrees, counter-clockwise. */
  angle?: number;
  /** Fixed pieces never move. */
  fixed?: boolean;
  skin?: Skin;
  density?: number;
  friction?: number;
  bounce?: number;
  /** Pin the piece to the board at this world point so it can only rotate around it. */
  pivot?: Vec;
  /** Limit rotation around the pivot to +/- this many degrees. */
  pivotLimit?: number;
  /** Resistance of the pivot (N·m). Keeps a balanced beam from drifting. */
  pivotFriction?: number;
  /**
   * Makes a fixed box a fan. It blows out of its right-hand face (turn it with `angle`) in a stream
   * as wide as the box is tall, `reach` metres long. `push` is how hard a hen close to it is blown,
   * in m/s^2: gravity is 10, so a fan pointing up needs more than that to lift her.
   */
  wind?: { reach: number; push: number };
  /** Makes a fixed box a trampoline: the first bounce always reaches this many metres above the mat. */
  spring?: number;
  /**
   * Makes a piece breakable: a knock harder than this many m/s cracks it, which ends the attempt.
   * No `lose` needed.
   */
  fragile?: number;
  /** Makes a moving box, ball or cup metal: a weight, a cannonball or a bucket. Magnets act on nothing else. */
  metal?: boolean;
  /**
   * Makes a fixed box a magnet. Metal whose centre is within `reach` metres of the magnet's is pulled towards
   * it, straight through anything in between. `pull` is how hard close by, in m/s^2: gravity is 10. A
   * negative pull pushes away.
   */
  magnet?: { reach: number; pull: number };
  /**
   * Makes a fixed box a button, pressed by enough weight resting on its top face. While it is down, the gate
   * with the id `opens` is open (or the belt with that id runs the other way, or the silo with that id pours); with `stays` it never comes up again. `load` is the weight it takes, in
   * metres of drawn line (default 1).
   */
  button?: { opens?: string; load?: number; stays?: boolean };
  /** Makes a fixed box a gate. Its centre slides to this point when a button opens it, and back when it closes. */
  gate?: { to: Vec };
  /**
   * Makes a box a crate, fixed or not: solid until a knock harder than this many m/s smashes it, and then it
   * is out of the way. Unlike `fragile`, the attempt goes on. It is the speed of a full-size hen that would
   * just do it: something with four times her weight only has to go half as fast (see crates.ts). With `skin: 'glass'` it is a
   * pane, and only speed counts: whatever hits it faster than this shatters it, however light it is.
   */
  breaks?: number;
  /**
   * Makes a fixed box a burrow: a hole in its top face (turn it with `angle`). Whatever goes in comes out of the
   * top face of the burrow with the id `to`, as fast as it went in. Two that lead to each other work both ways.
   */
  burrow?: { to?: string };
  /**
   * Makes a fixed box a conveyor belt. Its surface runs at this many m/s, clockwise as seen from the front, so that
   * things on top go to its right (its own +x); negative runs the other way. A button whose `opens` names a belt turns
   * it round while it is down.
   */
  belt?: number;
  /** Mill only: how fast it turns, in degrees per second, counter-clockwise like angles. Negative turns clockwise. */
  turn?: number;
  /** This box or ball is on fire for good, fixed or not: it sets alight what can burn, and is the end of any bird. */
  fire?: boolean;
  /** Can catch fire. Once alight it lasts this many seconds, and then it is gone. Water puts it out. */
  burns?: number;
  /** Chicks only (skin `chick`): it walks after the nearest hen at this many m/s, for as long as it stands on something (see followers.ts). */
  follows?: number;
  /** Fox only: pace between his starting x and this one. Speed is in m/s. */
  patrol?: { to: number; speed?: number };
  /** Fox only, with `patrol`: when something is in his way he doesn't just turn round, but looks for another way. */
  cunning?: boolean;
  /** Fox only: a big one, who runs off for good once he has been hit hard this many times. Until then he is as dangerous as any. */
  nerve?: number;
  /**
   * Makes a fixed box a slingshot. Whatever lies in its pouch flies off when the player pulls back and lets go, this many m/s
   * fast at the most.
   */
  sling?: number;
  /**
   * Makes a fixed box a pair of scissors, as long as the box and opening along its +x. They snap shut every `every` seconds, for
   * the first time after `first` (left out: after `every`), and cut any drawn line or rope that is between the blades.
   */
  snips?: { every: number; first?: number };
  /** On a fixed box or poly: `ice` makes it slippery, `snow` lets snowballs grow on it. */
  coat?: 'ice' | 'snow';
  /** Gives light this many metres around on `dark` levels, and keeps the fog as far away on those with `fog`. For a box: a lantern. */
  lamp?: number;
  /**
   * Makes a moving box a lift: a platform that hangs level under a wheel, straight above it at the height `top`, and only goes up and
   * down. The rope goes on over the wheel of the lift with the id `to` (which names this one in turn), so that one goes up as the other
   * goes down. Without `to` it is tied to its wheel and stays where it is.
   */
  lift?: { top: number; to?: string };
  /**
   * Makes a moving box a rocket. Once fire has reached it, it is driven towards its own +y for `lasts` seconds, by `push` m/s^2 for its
   * own weight (gravity is 10), and then it is spent.
   */
  rocket?: { push: number; lasts: number };
  /** This box, fixed or not, breaks in two where a knock harder than this many m/s hits it (as with `breaks`). Both halves stay in play. */
  snaps?: number;
  /** Makes a box, fixed or not, a block of ice: slippery, and gone after this many seconds next to a fire. */
  melts?: number;
  /** Goat only: how fast he sends a hen off, in m/s. */
  butts?: number;
  /** Crow only: where he drops what he has fetched. */
  drops?: Vec;
  /** A battery: whatever is joined to it by copper is under power. Boxes only, fixed or loose. */
  battery?: boolean;
  /** A light bulb, and how far it shines while it is under power. Boxes only, fixed or loose. */
  bulb?: number;
  /** This fan, magnet, mill, driven hub or belt only works, and this gate also opens, while it is under power. */
  wired?: boolean;
  /** A lightning rod: takes any stroke of lightning without harm. Fixed boxes only. */
  rod?: boolean;
  /** A patch of mushrooms: what passes through it comes out half as big, or twice as big. Fixed boxes only. */
  mushroom?: 'shrink' | 'grow';
  /** Can be passed from below, and stood on from above. Turned round, the way through turns with it. Fixed boxes only. */
  oneway?: boolean;
  /** A turnstile: a mill that nothing drives. It can be pushed round this way (left is anticlockwise) and not the other. */
  ratchet?: 'left' | 'right';
  /** Eggs only: seconds of warmth it takes for it to hatch. */
  hatches?: number;
  /** A bee hive, and for how many seconds the swarm chases whoever bumps into it. Fixed boxes only. */
  bees?: number;
  /** A molehill: every so many seconds the mole pops up, and throws what rests on it upwards at `kick` metres per second. Fixed boxes only. */
  mole?: { every: number; first?: number; kick: number };
  /** Pigs only: how fast he trots, in metres per second. */
  trots?: number;
  /** A pot with a seed in it. Once it has been watered, a vine this many metres long climbs out of it, up whatever it finds to hold on to. Fixed boxes only. */
  vine?: number;
  /** A watering can, and how many seconds it pours for once it has been tipped. Boxes that can move only. */
  pours?: number;
  /**
   * Makes a fixed box a hub, as round as it is wide: whatever is drawn over its middle turns on it. It turns at `turn` degrees per second,
   * anticlockwise if positive. With 0 it turns freely, and only as something else drives it. While it goes round, it winds open the gate with the id `opens`.
   */
  hub?: { turn: number; opens?: string };
  /**
   * Makes a fixed box a geyser. Every so many seconds, for the first time after `first` (left out: after `every`), a jet of water shoots out of its
   * top face (turn it with `angle`) for `lasts` seconds, and carries things `high` metres away from it.
   */
  geyser?: { every: number; first?: number; lasts: number; high: number };
  /** Kernels only (skin `kernel`): seconds next to a fire until it pops, and is popcorn from then on. */
  pops?: number;
  /** Dogs only: how fast he runs, in metres per second. */
  herds?: number;
  /** Sheep only: how fast it runs from a dog, in metres per second. */
  shies?: number;
  /** Makes a fixed box a bell, and which note it has: 1 is the lowest. A knock rings it. */
  bell?: number;
  /**
   * Makes a fixed box the post of a pair of scales: a beam pivots on top of it, `arm` metres to either side, with a pan hanging
   * `drop` metres below each end. Fixed boxes only.
   */
  scale?: { arm: number; drop: number };
  /**
   * Makes a fixed box a spotlight: a beam of light leaves its top face (turn it with `angle`) and travels this many metres in all,
   * bouncing off whatever the player draws. Fixed boxes only. Not to be confused with `lamp`, which lights up the dark.
   */
  beam?: number;
  /** A sunflower bud, and how many seconds of light from a beam it needs before it opens. Fixed boxes only. */
  bud?: number;
  /** Tractors only: degrees per second its axles turn, anticlockwise if positive (as `hub.turn`). Left out, they turn freely. */
  drives?: number;
  /**
   * Dogs only, and only without `herds`: he is asleep, and this is how hard a knock near him he sleeps through, from 1 (a light sleeper) to
   * 10 (the deepest sleep). He takes no notice of lines.
   */
  naps?: number;
  /**
   * Makes a fixed box a bubble wand. Every so many seconds, for the first time after `first` (left out: after `every`), it lets go of a
   * bubble with a radius of `size` metres, from its top face (turn it with `angle`).
   */
  wand?: { every: number; first?: number; size: number };
  /** Makes a fixed box a paint shower, and which colour it has, 1 to 4 (see paint.ts): it colours whatever passes through or under it. */
  dye?: number;
  /** Cups only, and not of metal: it only takes things of this colour, 1 to 4 (see paint.ts). Left out, it takes anything. */
  takes?: number;
  /**
   * Makes a fixed box a cannon, with its mouth at its +x end (turn it with `angle`). Whatever gets into its mouth is fired `fuse` seconds
   * after the first of it got there. `power` is how fast next to nothing would leave, in m/s: two metres of line are half as fast, and
   * four a third (see cannon.ts).
   */
  cannon?: { power: number; fuse: number };
  /**
   * Makes a fixed ball a little planet: it pulls everything within `reach` metres of its centre towards itself. `pull` is how hard at its
   * surface, in m/s^2: gravity is 10.
   */
  planet?: { reach: number; pull: number };
  /**
   * Makes a fixed box the post of a zip line: a wire runs from the middle of its top to the point `to`. What `hangs` can ride along it.
   */
  cable?: { to: Vec };
  /**
   * Makes a cup that can move a gondola: it hangs from a wheel, this many metres above its rim. The wheel runs along a `cable`, or along
   * whatever the player draws.
   */
  hangs?: number;
  /**
   * Makes a cup that can move the basket of a hot-air balloon, with a fire tray and the cloth above it (hotair.ts). While it is hot, it carries
   * itself and `lift` metres of plain line. A flame heats it, and once it has left that it stays hot for `cools` seconds.
   */
  soars?: { lift: number; cools: number };
  /**
   * Makes a fixed box a whirlwind, as wide and as high as the box. It goes to and fro between where it starts and x = `to`, at `speed` m/s
   * (0 stays put), and picks up whatever weighs no more than `lifts` metres of plain line.
   */
  whirl?: { to: number; speed: number; lifts: number };
  /**
   * Makes a fixed box a silo: it lets go of so many `grains`, one by one, from its bottom face (which turns with `angle`). There is one
   * every `every` seconds, the first after `first` (left out: at once). If a button names it in `opens`, it only pours while that is down.
   */
  silo?: { grains: number; every: number; first?: number };
  /** Makes a box or ball that can move a key, with this sign on it (1 to 4, see keys.ts). It opens whatever is `locked` or a `cage` with the same sign. A box has a ring at its left end, or at its right one if it `faces` left. */
  key?: number;
  /** Makes a fixed box a door with a padlock on it, with this sign (1 to 4). It is gone once a `key` with the same sign touches it. */
  locked?: number;
  /** Makes a fixed box a cage of bars around what is inside it, hollow, with this sign (1 to 4). A `key` with the same sign springs it open. */
  cage?: number;
  /** Makes a fixed ball a firefly: by night (see `daynight`) it glows and sets things alight as a flame does, by day it is nothing. */
  firefly?: boolean;
  /** Makes a fixed box a flower that holds things up by day only, or by night only. At the other time it is closed and out of the way. */
  blooms?: 'day' | 'night';
  /** Makes a box that can move wobble like jelly: 1 is the firmest and 10 the softest. */
  jelly?: number;
  /** Makes a hen that can move walk in her sleep: at this speed in m/s, to the right, or to the left if it is below 0. */
  walks?: number;
  /**
   * Makes a fixed box a pair of bellows: whatever lands on them squeezes out one puff of air, that pushes what is up to `reach` metres in
   * front of the nozzle with `force` (as a fan's `push`). The nozzle is at the right end, or at the left one with `left`, and turns with `angle`.
   */
  bellows?: { reach: number; force: number; left?: boolean };
  /** Makes a fixed ball a drop of ink: so many metres of line for the player once something touches it. Only on levels with an `inkLimit`. */
  inkDrop?: number;
  /**
   * Makes a ball that can move a rival rooster (rival.ts): from the first shape on he walks at `speed` m/s towards the piece with the id `to`.
   * He is no hen, whatever he looks like.
   */
  rival?: { speed: number; to: string };
  /** A piece that can move has a parachute (chutes.ts): it falls slowly, and the wind takes it a long way. */
  chute?: boolean;
  /**
   * Makes a box a scarecrow that stands there from the start (scarecrows.ts): foxes and crows keep this many metres away from it. Loose, it
   * can be knocked over, and then it scares nobody. With `fixed` it is nailed to the board.
   */
  scarecrow?: number;
  /**
   * Makes a fixed box a lever, which the player flips with a tap (levers.ts): gates, belts, fans and the like, by their ids, change over.
   * An empty list moves nothing. How often it can be done is the level's `flips`. `off` names those of them that stand still until it is
   * flipped (fans, magnets, mills, motors and silos), or for lifts, that are held until then.
   */
  lever?: { to: string[]; off?: string[] };
  /**
   * A hen is tied to another one, `to`, by a string of this many metres (yokes.ts). Only one of the two says so. With `over`, the string has been
   * thrown over the top of everything nailed down that is higher than they are, anywhere between them. Otherwise it only goes round what is right between them.
   */
  yoke?: { to: string; length: number; over?: boolean };
  /** What is special about a hen (talents.ts): five times the weight, next to none, or she clings to what she touches. */
  talent?: Talent;
  /**
   * What a thin plank leaves behind (see snaps.ts): which end is the broken one, whether it is longer than it is high, and whether
   * it hangs from a nail at its other end. The engine makes these; they are never in a level or a link.
   */
  half?: { broken: 1 | -1; along: boolean; hangs?: boolean };
  /** Foxes, goats, pigs, dogs and sheep only: which way he faces when he stands still. And for a watering can, which side its spout is on, and for a key, its plate. */
  faces?: 'left' | 'right';
}

/** What a hen can have that others have not (talents.ts). */
export type Talent = 'heavy' | 'feather' | 'sticky';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A rectangle (x, y = centre). With `on`, it is expressed in that piece's local frame and moves with it. */
export interface ZoneDef extends Rect {
  id: string;
  on?: string;
  /** Hide the outline (cup interiors are obvious without one). */
  hidden?: boolean;
}

/** A piece id, or `drawn` meaning "any shape the player has drawn". */
export type Target = string;
export const DRAWN: Target = 'drawn';
/** In `toppled`, in place of a piece: all the dominoes there are. */
export const ROW = 'dominoes';
export type Boundary = 'floor' | 'leftWall' | 'rightWall';

export type Cond =
  | { type: 'touch'; a: Target; b: Target | Boundary }
  | { type: 'inZone'; a: Target; zone: string }
  | { type: 'above'; a: Target; y: number }
  | { type: 'below'; a: Target; y: number }
  | { type: 'tilted'; a: string; min: number }
  /** The crate or pane `a` has been smashed, or the thin plank `a` has snapped (which is still there then, in two halves). Nothing else is ever true of it from then on. */
  | { type: 'broken'; a: string }
  /** The piece `a` is alight right now. */
  | { type: 'burning'; a: string }
  /** The piece `a` has burnt away. As with `broken`, nothing else is ever true of it from then on. */
  | { type: 'burnt'; a: string }
  /** `a` is in the light of a lamp or a fire. */
  | { type: 'lit'; a: Target }
  /** The big fox `a` has lost his nerve and run off. */
  | { type: 'fled'; a: string }
  /** The block of ice `a` has melted away. As with `broken`, nothing else is ever true of it from then on. */
  | { type: 'melted'; a: string }
  /** The piece `a` is under power right now. */
  | { type: 'powered'; a: string }
  /** The egg `a` has hatched. The chick goes by the same name. */
  | { type: 'hatched'; a: string }
  /** A pig has eaten the corn `a`. Nothing can touch it from then on. */
  | { type: 'eaten'; a: string }
  /** Lightning has struck the piece `a` at least once. */
  | { type: 'struck'; a: string }
  /** The vine in the pot `a` has grown to its full length. */
  | { type: 'grown'; a: string }
  /** The hub `a` is going round right now, or for a free one: something is driving it round. */
  | { type: 'spinning'; a: string }
  /** The kernel `a` has popped. The popcorn goes by the same name. */
  | { type: 'popped'; a: string }
  /** The bell `a` has rung as often as it comes in the level's `tune`, each time in its turn. Without a tune: it has rung at all. */
  | { type: 'rung'; a: string }
  /** The scales `a` hang level, with something on both pans. */
  | { type: 'balanced'; a: string }
  /** The bud `a` has opened. */
  | { type: 'bloomed'; a: string }
  /** The sleeping dog `a` has woken up. */
  | { type: 'woken'; a: string }
  /** The piece `a` has this colour now, 1 to 4 (see paint.ts). */
  | { type: 'dyed'; a: string; colour: number }
  /** The domino `a` has fallen over, at some time. With ROW for `a`: every domino has that isn't meant to stay up (see dominoes.ts). */
  | { type: 'toppled'; a: string }
  /** At least so many grains (see `silo`) lie in the cup, cart or zone `a`. */
  | { type: 'filled'; a: string; grains: number }
  /** The door or cage `a` has been opened with its key (see `locked` and `cage`). */
  | { type: 'unlocked'; a: string }
  | { type: 'not'; cond: Cond };

/** Difficulty tiers, easiest first. Levels are listed, numbered and unlocked by tier. */
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

/** Chapters sit below the tiers in the barn. Each teaches one new mechanic, gentlest level first. */
export type ChapterId = 'inks' | 'yard' | 'pins' | 'thrift' | 'mix' | 'eggs' | 'pond' | 'rope' | 'magnets' | 'gates' | 'crates' | 'burrows' | 'honey' | 'belts' | 'mills' | 'fire' | 'chicks' | 'eraser' | 'sling' | 'snips' | 'snow' | 'cart' | 'seasons' | 'tall' | 'lifts' | 'moon' | 'vanish' | 'mirror' | 'rockets' | 'glass' | 'animals' | 'flood' | 'stamps' | 'circuits' | 'storm' | 'flip' | 'grow' | 'oneway' | 'hatch' | 'bees' | 'molepig' | 'tilt' | 'vines' | 'gears' | 'elastic' | 'geysers' | 'popcorn' | 'sheep' | 'bells' | 'county' | 'scales' | 'beams' | 'tractor' | 'hush' | 'bubbles' | 'paint' | 'tiles' | 'cannon' | 'planets' | 'zip' | 'hotair' | 'whirl' | 'grain' | 'glide' | 'keys' | 'dusk' | 'jelly' | 'walk' | 'echo' | 'knife' | 'whistle' | 'bellows' | 'fog' | 'drops' | 'place' | 'harvest' | 'barnyard' | 'night' | 'hop' | 'swap' | 'frost' | 'scarecrow' | 'magnetink' | 'sprout' | 'pens' | 'triplets' | 'rival' | 'chute' | 'portal' | 'clay' | 'motor' | 'rewind' | 'gust' | 'lever' | 'clone' | 'yoke' | 'talent';

/** Ready-made shapes, for levels where nothing else can be drawn. What they look like is in stamps.ts. */
export type StampId = 'dot' | 'stick' | 'pole' | 'vee' | 'hook' | 'bowl' | 'ring' | 'zigzag';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Special inks. Physics in inks.ts, colours in render/theme.ts. */
export type InkId = 'bouncy' | 'ice' | 'balloon' | 'rope' | 'honey' | 'vanish' | 'copper' | 'elastic' | 'glider' | 'echo' | 'magnet' | 'sprout' | 'portal' | 'clay' | 'motor';
/** What a player can be offered where a level has a choice of inks. */
export type InkChoice = InkId | 'normal';

/** How thick a line is drawn, on levels with `pens` (pens.ts). Not an ink: any ink can be drawn with any pen. */
export type PenId = 'normal' | 'thin' | 'thick';

/**
 * An extra challenge on a level, for players who have solved it. It is met by a winning attempt that kept to
 * it from start to finish, whatever stars that attempt gets.
 */
export type Bonus =
  /** Nothing but dots. */
  | { type: 'dots' }
  /** At most this many metres of ink, all shapes together. A dot counts as DOT_INK. */
  | { type: 'ink'; max: number }
  /** Won within this many seconds. */
  | { type: 'time'; max: number }
  /** At most this many shapes. */
  | { type: 'shapes'; max: number }
  /** At most this many pins, counting every one put in. */
  | { type: 'pins'; max: number }
  /** Never drew with this ink. */
  | { type: 'without'; ink: InkChoice }
  /** Every shape is one straight line. */
  | { type: 'straight' }
  /** Every shape is a closed, roundish loop. */
  | { type: 'circles' }
  /** Nothing was drawn outside this area. `text` says where that is, in terms of things on the board. */
  | { type: 'area'; rect: Rect; text: string }
  /** None of these ever became true. `text` tells the player what to avoid, e.g. "Don't let the hen touch the floor." */
  | { type: 'avoid'; cond: Cond | Cond[]; text: string }
  /** At some moment before the win, all of these were true. `text` asks for it, e.g. "Send her to the left wall first." */
  | { type: 'also'; cond: Cond | Cond[]; text: string };

export interface LevelDef {
  id: string;
  title: string;
  difficulty: Difficulty;
  /** Set on levels that belong to a mechanic's chapter instead of the classic tiers. */
  chapter?: ChapterId;
  /** The ink every shape in this level is drawn with. Leave out for the normal kind. */
  ink?: InkId;
  /** Two or more inks the player picks between, shape by shape. The first is picked to begin with. Replaces `ink`. */
  inks?: InkChoice[];
  /** Metres of line the player has for the whole attempt, across all shapes. */
  inkLimit?: number;
  /** The instruction shown to the player. */
  goal: string;
  hint: string;
  pieces: PieceDef[];
  zones?: ZoneDef[];
  /** Areas where the player may not draw (corner-based: x, y = bottom-left). */
  noDraw?: Rect[];
  /** Ponds (corner-based: x, y = bottom-left). The surface is the top edge. Lines can be drawn through water. */
  water?: Rect[];
  /** Mud (corner-based: x, y = bottom-left). It slows down whatever moves through it. Lines can be drawn through mud. */
  mud?: Rect[];
  /** It is night: only what is near a lamp or a fire can be made out. */
  dark?: boolean;
  /** The scenery and the weather. Only for show. Leave out for the usual summer's day. */
  season?: Season;
  /** On the moon: everything falls slowly, and the scenery is to match (see moon.ts). */
  moon?: boolean;
  /** Whatever is drawn also appears the other way round on the other half of the board, as part of the same shape's cost (see mirror.ts). */
  mirror?: boolean;
  /**
   * A flood, all across the board: `after` seconds into the attempt (default 0) the water starts to rise from the floor, at `speed` m/s, until it is
   * `to` metres deep.
   */
  flood?: { to: number; speed: number; after?: number };
  /** Nothing can be drawn freely here. Instead there are these ready-made shapes, each to be placed and turned once. */
  stamps?: StampId[];
  /** A thunderstorm: lightning strikes the highest thing on the board every so many seconds, the first time after `first` (or `every`). */
  storm?: { every: number; first?: number };
  /** Day and night take turns, and last so many seconds each. It begins with `from` (or by day). See `firefly` and `blooms`. */
  daynight?: { day: number; night: number; from?: 'day' | 'night' };
  /** Parts of the board where everything falls upwards. */
  upside?: Rect[];
  /** The player can tip the board, by this many degrees at most to either side. */
  tilt?: number;
  /** The bells to ring, by their ids and in this order. The same one may come more than once. */
  tune?: string[];
  /** How tall the board is, in metres, if that is more than BOARD_H. Then only part of it is on screen (see camera.ts). Never in a link. */
  tall?: number;
  /** Areas (corner-based) to get the hen to on the way. After a loss the player can go on from the last one. For `tall` levels. */
  checkpoints?: Rect[];
  /** The last level of a chapter, and more of a challenge than the rest. Never in a link. */
  boss?: boolean;
  /** All must be true at once... */
  win: Cond[];
  /** ...for this many seconds. */
  hold: number;
  /** Any of these ends the attempt. */
  lose?: Cond[];
  /** What to tell the player when a lose condition fires. With no `lose`, it replaces the fox's message. */
  lost?: string;
  /** Replaces the usual opening note on the board. Used to teach on the first level. */
  intro?: string;
  /** A dashed "draw here" line shown until the player draws something. */
  guide?: Vec[];
  /**
   * How many pins the player has to fix drawn shapes to the board with. On these levels the board
   * stays frozen after drawing, until the player lets go.
   */
  pins?: number;
  /** A pulsing "tap here" ring shown once something is drawn, until the first pin goes in. */
  pinGuide?: Vec;
  /** How many drawn shapes the player may rub out again during the attempt, by tapping them. Not together with `pins`. */
  erasers?: number;
  /** How many times the player may cut through what they have drawn, with a swipe across it. */
  knives?: number;
  /** How many times the player may whistle: whatever they tap then holds still for three seconds. */
  whistles?: number;
  /** How many times the player may have a hen hop, by tapping her (hop.ts). */
  hops?: number;
  /** How many times the player may have two things change places, by tapping one and then the other (swap.ts). */
  swaps?: number;
  /** How many times the player may freeze a pond for a while, by tapping it (frost.ts). */
  frosts?: number;
  /** How many scarecrows the player has to put on the board (scarecrows.ts). Those that stand there from the start are pieces with `scarecrow`. */
  scarecrows?: number;
  /**
   * The pens the player can pick from for each shape (pens.ts), in the order they are offered. With one, every shape is drawn with that.
   * Left out, all lines are `normal`.
   */
  pens?: PenId[];
  /**
   * The board is cut into so many equal parts, side by side, or one above the other with `stacked`. One line is drawn, and it lands in the
   * same place in each of them (panels.ts).
   */
  panels?: { n: 2 | 3; stacked?: boolean };
  /** How many times the player may send one thing back to where it was a few seconds ago, by tapping it (rewind.ts). */
  rewinds?: number;
  /** How many times the player may have the wind blow, with a swipe the way it is to go (gusts.ts). */
  gusts?: number;
  /** How many times the player may make a second one of something, by tapping it (clones.ts). */
  clones?: number;
  /** How many times the player may flip a lever, all levers together (levers.ts). Left out, as often as they like. */
  flips?: number;
  /** Fog comes in, this many seconds after the level is opened. Until then the player can look at what it is going to hide. */
  fog?: number;
  /** Lines that are on the board from the start, as if the player had drawn them. They cost no ink and count as no shapes. */
  sketch?: Array<{ points: Vec[]; ink?: InkChoice; /** Nailed up: at its middle, round which it can turn, or at both ends, so that it stays put. */ held?: 'middle' | 'ends' }>;
  /**
   * Before anything starts, the player puts this piece (by its id, one that can move) anywhere in this area (corner-based: x, y = bottom-left).
   * Nothing is drawn then. The third star is for touching the one that hangs at `star` on the way.
   */
  placing?: { piece: string; x: number; y: number; w: number; h: number; star?: Vec };
  /** Every shape is a dot, however far the pointer goes. For the daily puzzle only: never in a link. */
  dots?: boolean;
  /** Ink golf only: which hole of its course this is. It gives the ground a coat of turf and the nest a flag. Never in a link. */
  hole?: number;
  /** Free play: nothing to win or lose, whatever `win` says. Never in a link. */
  free?: boolean;
  /** An extra challenge. Built-in levels only: the editor doesn't offer it and links don't carry it. */
  bonus?: Bonus;
  /** Where the golden egg is hidden (golden.ts), and whether it can't be seen yet. Never in a level itself: only the barn and the journey add it. */
  golden?: { at: Vec; secret: boolean };
  /** Star thresholds: finish within `time` seconds, using at most `shapes` shapes. */
  par: { time: number; shapes: number };
}

export type Status = 'ready' | 'running' | 'won' | 'lost';

export interface Result {
  time: number;
  /** On levels with `placing` nothing is drawn, and this is how many stars were missed on the way: 0 or 1. */
  shapes: number;
  /** Whether the star that hangs on such a level was touched. Left out where there is none. */
  star?: boolean;
  stars: 1 | 2 | 3;
  underTime: boolean;
  underShapes: boolean;
  /** The level's extra challenge was met. */
  bonus?: boolean;
  /** The golden egg was found on the way. */
  golden?: boolean;
}
