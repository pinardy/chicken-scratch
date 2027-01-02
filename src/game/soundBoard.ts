import { playBars, stopBars } from './music';
import { listenTo, sfx } from './sound';

/**
 * Every sound the game can make, in an order and with names for a player to browse (SoundBoard.tsx). A sound added
 * to `sfx` has to be given a line here, which tests/soundBoard.test.ts sees to.
 */

type Sfx = typeof sfx;

export interface BoardSound {
  /** What a player would call it. */
  name: string;
  /** Which of the game's sounds it is. */
  from: keyof Sfx | 'music';
  /** Make it heard, whatever the sound setting says. Returns how many seconds it runs: 0 if there is no sound to be had. */
  play: () => number;
  /** For the music: which bars of the tune, and whether the drums join in. */
  bars?: { first: number; count: number; drums: boolean };
}

/** One of the sound effects, played as the game would with these arguments. */
const fx = <K extends keyof Sfx>(name: string, from: K, ...args: Parameters<Sfx[K]>): BoardSound => ({
  name,
  from,
  play: () => {
    stopBars();
    return listenTo(() => (sfx[from] as (...a: unknown[]) => void)(...args));
  },
});

const music = (name: string, first: number, count: number, drums = false): BoardSound => ({
  name,
  from: 'music',
  bars: { first, count, drums },
  play: () => playBars(first, count, drums),
});

const NTH = ['the lowest', 'the second', 'the third', 'the fourth', 'the fifth', 'the sixth', 'the seventh', 'the highest'];

export const SOUND_BOARD: Array<{ heading: string; sounds: BoardSound[] }> = [
  {
    heading: 'Drawing',
    sounds: [
      fx('A shape lands', 'draw'),
      fx('Undo', 'undo'),
      fx('No drawing there', 'deny'),
      fx('A shape is rubbed out', 'rub'),
      fx('A whistle, and it stands still', 'toot'),
      fx('It lets go again', 'tootOff'),
      fx('A pin goes in', 'pin'),
      fx('A pin comes out', 'unpin'),
      fx('Let go', 'letGo'),
      fx('A rope is tied on', 'tie'),
      fx('Honey takes hold', 'stick'),
      fx('Elastic lets go, a little', 'boing', 0.5),
      fx('Elastic lets go, a lot', 'boing', 1.6),
      fx('Vanishing ink goes', 'vanish'),
      fx('An echo comes', 'echo'),
      fx('The mirror draws along', 'reflect'),
      fx('A stamp is picked up', 'lift'),
      fx('A stamp is turned', 'notch'),
      fx('A stamp goes down', 'stamp'),
      fx('The hen is put where she starts', 'setDown'),
      fx('She touches the star on her way', 'starOnTheWay'),
    ],
  },
  {
    heading: 'Winning and losing',
    sounds: [
      fx('Solved, one star', 'win', 1),
      fx('Solved, two stars', 'win', 2),
      fx('Solved, three stars', 'win', 3),
      fx('A feather for the challenge', 'feather'),
      fx('A golden egg is found', 'goldenEgg'),
      fx('A new sticker', 'sticker'),
      fx('A level becomes a favourite', 'heart'),
      fx('The attempt is lost', 'lose'),
      fx('A flag goes up', 'flag'),
      fx('Chain reaction, first link', 'link', 1),
      fx('Chain reaction, fifth link', 'link', 5),
      fx('Chain reaction, tenth link', 'link', 10),
    ],
  },
  {
    heading: 'Hens, chicks and eggs',
    sounds: [
      fx('The hen clucks', 'cluck'),
      fx('Corn is pecked up', 'peck'),
      fx('The hen hops, on the endless climb', 'hop'),
      fx('A chick sets off', 'peep'),
      fx('A chick catches up', 'peepHome'),
      fx('A sleepwalker turns round', 'mumble'),
      fx('An egg takes a knock', 'chip'),
      fx('An egg breaks', 'crack'),
      fx('A tap from inside an egg', 'pip'),
      fx('An egg hatches', 'hatch'),
      fx('A bird goes under', 'gulp'),
      fx('A bird gets singed', 'singe'),
    ],
  },
  {
    heading: 'Other animals',
    sounds: [
      fx('The fox hops over something', 'leap'),
      fx('The fox is hit', 'yelp', false),
      fx('The fox runs off', 'yelp', true),
      fx('The goat lowers his horns', 'bleat'),
      fx('The goat butts', 'butt'),
      fx('The crow takes off', 'caw'),
      fx('The crow\u2019s wings', 'flap'),
      fx('Bees come out', 'swarm'),
      fx('Bees about', 'hum'),
      fx('The mole is coming', 'tremble'),
      fx('The mole pops up', 'moleUp', false),
      fx('The mole throws something', 'moleUp', true),
      fx('The mole bumps his head', 'moleBonk'),
      fx('The pig smells corn', 'oink'),
      fx('The pig eats', 'munch'),
      fx('The pig is content', 'snort'),
      fx('The sheepdog barks', 'bark'),
      fx('A sheep takes fright', 'baa'),
      fx('The sleeping dog snores', 'snore'),
      fx('Something disturbs him', 'stir'),
      fx('A soft knock near him', 'knock', 0.2),
      fx('And a loud one', 'knock', 0.9),
    ],
  },
  {
    heading: 'Water, mud and ice',
    sounds: [
      fx('Into the pond, something small', 'splash', 0.2),
      fx('Into the pond, something big', 'splash', 1),
      fx('Into the mud, something small', 'splat', 0.2),
      fx('Into the mud, something big', 'splat', 1),
      fx('Onto jelly, gently', 'plop', 0.2),
      fx('Onto jelly, hard', 'plop', 1),
      fx('High water is on its way', 'countDown'),
      fx('The water rises', 'gurgle'),
      fx('A snowball grows', 'crunch'),
      fx('Ice drips', 'drip'),
      fx('Ice melts away', 'meltedAway'),
      fx('A watering can pours', 'pour'),
      fx('A silo lets go of a few grains', 'grainRun', 0.1),
      fx('A lot of grain on the run', 'grainRun', 1),
      fx('A geyser comes to the boil', 'rumble'),
      fx('A geyser goes off', 'spout'),
      fx('A bubble leaves its wand', 'blowBubble'),
      fx('Somebody floats inside', 'fillBubble'),
      fx('A bubble bursts', 'burstBubble'),
      fx('Something gets painted', 'daub'),
      fx('Paint is washed off', 'rinse'),
    ],
  },
  {
    heading: 'Fire and weather',
    sounds: [
      fx('Something catches fire', 'ignite'),
      fx('It burns', 'crackle'),
      fx('A fire is put out', 'hiss'),
      fx('A balloon bursts', 'pop'),
      fx('The fuse of a rocket or a cannon', 'fizz'),
      fx('A rocket takes off', 'whoosh'),
      fx('A rocket goes bang', 'bang'),
      fx('A hot-air balloon fills', 'fillCloth'),
      fx('It has gone cold', 'airSigh'),
      fx('Kernels in the heat', 'sizzle'),
      fx('A kernel pops', 'popCorn'),
      fx('Lightning is on its way', 'brew'),
      fx('Thunder', 'thunder'),
      fx('Fog comes in', 'fogIn'),
      fx('Night falls', 'crickets'),
      fx('The sun comes up', 'cockcrow'),
    ],
  },
  {
    heading: 'Machines',
    sounds: [
      fx('A button goes down', 'press'),
      fx('A button comes up', 'release'),
      fx('A gate opens', 'gate', true),
      fx('A gate closes', 'gate', false),
      fx('A gate drops shut', 'shut'),
      fx('Metal meets a magnet, gently', 'clank', 0.2),
      fx('Metal meets a magnet, hard', 'clank', 1),
      fx('Something flies into the ring of a little planet', 'pullIn', 0.7),
      fx('The power comes on', 'powerUp'),
      fx('The power goes off', 'powerDown'),
      fx('A wire gets wet', 'shortOut'),
      fx('A conveyor belt turns round', 'turnRound'),
      fx('A windmill\u2019s sail goes by', 'sweep'),
      fx('A windmill is held up', 'jam'),
      fx('A wheel goes on its hub', 'mountUp'),
      fx('Two wheels mesh', 'meshUp'),
      fx('A hub winds up a gate', 'windUp'),
      fx('A lift moves', 'creak'),
      fx('The scales go over', 'sway'),
      fx('The scales hang level', 'trueUp'),
      fx('A lift\u2019s rope gives way', 'part'),
      fx('The house on wheels rolls', 'axle'),
      fx('A tractor starts up', 'crank'),
      fx('The tractor drives', 'putter'),
      fx('The tractor cuts out', 'conk'),
      fx('The board tips', 'tipBoard'),
      fx('A turnstile clicks', 'ratchet'),
      fx('A gondola rolls along', 'whirr'),
      fx('A gondola takes hold of a line', 'hookOn'),
      fx('A gondola runs into its stop', 'buffer'),
      fx('A paper glider takes off', 'glide'),
      fx('A paper glider turns round', 'about'),
      fx('A nest with a colour stays shut', 'lidShut'),
      fx('A drop of ink goes in the pot', 'topUp'),
      fx('A key opens a door', 'unlock'),
      fx('A key opens a cage', 'springCage'),
      fx('The wrong key', 'rattle'),
      fx('Through a one-way platform', 'slipThrough'),
      fx('A trampoline', 'spring'),
      fx('A whirlwind picks something up', 'whirlUp'),
      fx('A whirlwind lets go', 'whirlDown'),
      fx('Something heavy turns a whirlwind round', 'whirlBump'),
      fx('Something lands on the bellows', 'gust'),
      fx('Something leans on the bellows', 'sigh'),
      fx('The bellows are full again', 'breatheIn'),
      fx('Something goes into the cannon', 'ram'),
      fx('The cannon goes off', 'boom'),
      fx('A slingshot is pulled a little', 'stretch', 0.3),
      fx('A slingshot is pulled far', 'stretch', 1),
      fx('A slingshot lets fly', 'twang', 1),
      fx('Through a burrow, slowly', 'burrow', 0.2),
      fx('Through a burrow, fast', 'burrow', 1),
      fx('Scissors are about to snap', 'tick'),
      fx('Scissors snap shut', 'snip'),
      fx('Scissors cut a line', 'cut'),
    ],
  },
  {
    heading: 'Breaking',
    sounds: [
      fx('Glass cracks', 'chink'),
      fx('Glass shatters', 'shatter'),
      fx('A thin plank snaps', 'snapPlank'),
      fx('A crate splits', 'split'),
      fx('A crate is smashed', 'smash'),
    ],
  },
  {
    heading: 'Growing',
    sounds: [
      fx('A mushroom makes something big', 'swell'),
      fx('A mushroom makes something small', 'shrink'),
      fx('A seed wakes up', 'sprout'),
      fx('A leaf unfolds', 'rustle'),
      fx('A vine flowers', 'bloom'),
      fx('A vine is cut', 'snapStem'),
      fx('Light falls on a bud', 'shimmer'),
      fx('A sunflower opens', 'sunflower'),
    ],
  },
  {
    heading: 'Bells',
    sounds: [...NTH.map((nth, i) => fx(`Bell ${i + 1}, ${nth}`, 'bell', i + 1, 0.6)), fx('A wrong note in a tune', 'bell', 3, 0.6, 0, true)],
  },
  {
    heading: 'Dominoes',
    sounds: [fx('The first domino falls', 'clack', 1), fx('The eighth', 'clack', 8), fx('The fifteenth', 'clack', 15), fx('The last of a long row', 'clack', 24)],
  },
  // The ten that came in together have a heading each, so that nobody has to share a line. A heading without sounds is not shown.
  { heading: 'Hop', sounds: [fx('A hen is told to hop', 'henHop')] },
  { heading: 'Swap', sounds: [fx('The first of two is picked', 'swapPick'), fx('Two things change places', 'swap')] },
  { heading: 'Frost', sounds: [fx('A pond freezes over', 'freeze'), fx('The ice thaws', 'thaw')] },
  { heading: 'Scarecrow', sounds: [fx('A scarecrow is put down', 'scarecrow'), fx('A scarecrow falls over', 'strawFall')] },
  { heading: 'Magnet ink', sounds: [] },
  { heading: 'Growing ink', sounds: [fx('A bud sets out', 'shootUp'), fx('A line grows', 'growOn', 3), fx('A line grows, further on', 'growOn', 12), fx('A bud opens', 'leafOut')] },
  { heading: 'Pens', sounds: [fx('A thin line cracks', 'crackLine'), fx('A thin line snaps', 'snapLine')] },
  { heading: 'Triplets', sounds: [fx('A line lands on the other board', 'copied'), fx('A line lands on two other boards', 'copied', 2)] },
  { heading: 'Rival rooster', sounds: [fx('The rooster sets off', 'strut'), fx('He got there first', 'gloat'), fx('A fox takes the rooster', 'squawk')] },
  { heading: 'Parachute', sounds: [fx('A parachute opens', 'chuteOpen'), fx('A parachute folds', 'chuteFold')] },
  { heading: 'Portals', sounds: [fx('Two lines become a pair', 'portalPair'), fx('Something goes through slowly', 'portalPass', 0.1), fx('Something goes through fast', 'portalPass', 1)] },
  { heading: 'Clay', sounds: [fx('Clay dries hard', 'clayHard'), fx('Fire bakes clay', 'clayBaked')] },
  { heading: 'Motor ink', sounds: [fx('A motor turns', 'motorPurr', 2), fx('A motor is held up', 'motorStall')] },
  { heading: 'Rewind', sounds: [fx('Something goes back to where it was', 'tapeBack')] },
  { heading: 'Gust', sounds: [fx('The wind blows where you swipe', 'rushBy')] },
  { heading: 'Levers', sounds: [fx('A lever is flipped', 'lever')] },
  { heading: 'Double', sounds: [fx('Now there are two', 'doublePop')] },
  { heading: 'Yoked hens', sounds: [fx('The string runs out', 'yokeTug'), fx('The string is cut', 'yokePart')] },
  { heading: 'Talents', sounds: [fx('Honey boots stick', 'bootCling'), fx('Honey boots let go', 'bootPop'), fx('The heavy hen comes down', 'heavyThud')] },

  {
    heading: 'Music',
    sounds: [music('The tune, how it begins', 0, 4), music('The whistled part', 16, 4), music('With drums, for a boss', 0, 4, true)],
  },
].filter((group) => group.sounds.length > 0);
