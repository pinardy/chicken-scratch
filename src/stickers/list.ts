import type { Saved } from './saved';
import type { Tally } from './store';

/*
 * The stickers: feats and discoveries across the whole game. They are not stars, feathers or hens over again: none is
 * about one level, and none can be bought.
 *
 * A sticker is earned in one of three ways:
 *  - `proof`: what the game has saved shows it, so it also goes to whoever did it before there were stickers;
 *  - `tally`: a running total, kept in the sticker book itself, has got that far;
 *  - neither: the player has done the thing, which is noticed there and then (feats.ts, sitting.ts).
 *
 * The rules for a new one: funny or fair, checkable, no luck, no hundreds of hours, and never a reward for losing.
 */

export type PageId = 'firsts' | 'skill' | 'mischief' | 'fair' | 'haul';

export const PAGES: Array<{ id: PageId; name: string; blurb: string }> = [
  { id: 'firsts', name: 'First steps', blurb: 'A first time for everything.' },
  { id: 'skill', name: 'Clever clucks', blurb: 'For a steady hand and a quick head.' },
  { id: 'mischief', name: 'Mischief', blurb: 'Nobody asked for any of this.' },
  { id: 'fair', name: 'The fairground', blurb: 'Won at the booths.' },
  { id: 'haul', name: 'The long haul', blurb: 'These take a while.' },
];

export interface Sticker {
  id: string;
  page: PageId;
  name: string;
  /** How it is earned, as the book says it. */
  how: string;
  /** Kept dark until it is earned. */
  secret?: true;
  proof?: (s: Saved) => boolean;
  /** How far along that is, for the ones that count something: so many of so many. */
  soFar?: (s: Saved) => [number, number];
  tally?: [Tally, number];
}

/** A line as long as this (m) is as long as the pen goes. The pen stops at 70. */
export const CRAMP = 69;
/** Quicker than a first level is by itself (s): the shape has to go down right where it is wanted. */
export const QUICK = 1.5;
export const SHORT = 1;
export const MANY_SHAPES = 20;
export const MANY_UNDOS = 10;
export const BUTTS = 8;
/** Fetching one thing is what the crow is there for. */
export const HOARD = 3;
export const TOYS = 15;

export const STICKERS: Sticker[] = [
  { id: 'first-win', page: 'firsts', name: 'First scratch', how: 'Solve a level.', proof: (s) => s.solved > 0 },
  { id: 'first-daily', page: 'firsts', name: 'Early bird', how: 'Solve a daily puzzle.', proof: (s) => s.dailies > 0 },
  { id: 'first-fair', page: 'firsts', name: 'Roll up, roll up', how: 'Play a game at the fairground.', proof: (s) => s.booths > 0 },
  { id: 'own-level', page: 'firsts', name: 'Home-made', how: 'Build a level of your own and win it.', proof: (s) => s.ownLevel },
  { id: 'replay', page: 'firsts', name: 'Action replay', how: 'Watch one of your wins again.' },
  { id: 'toy-box', page: 'firsts', name: 'Toy box', how: `Have ${TOYS} toys out in the free play yard.` },
  { id: 'leg-one', page: 'firsts', name: 'On the road', how: 'Finish the first leg of the journey.', proof: (s) => s.firstLeg },

  { id: 'one-dot', page: 'skill', name: 'On the dot', how: 'Win a level with a single dot.' },
  { id: 'short-lines', page: 'skill', name: 'Short and sweet', how: 'Win a hard or expert level without a line longer than a metre.' },
  { id: 'blink', page: 'skill', name: 'In a blink', how: 'Win a level in under a second and a half.' },
  { id: 'boss-stars', page: 'skill', name: 'Boss of bosses', how: 'Take three stars on five bosses.', proof: (s) => s.bossStars >= 5, soFar: (s) => [s.bossStars, 5] },
  { id: 'undo-stars', page: 'skill', name: 'Second thoughts', how: `Undo ${MANY_UNDOS} times in one level and still take three stars.`, secret: true },
  { id: 'hat-trick', page: 'skill', name: 'Hat trick', how: 'Take three stars on three levels in a row.' },
  { id: 'last-drop', page: 'skill', name: 'To the last drop', how: 'Win with the ink pot run dry.' },
  { id: 'all-weather', page: 'skill', name: 'Whatever the weather', how: 'Win on the moon, in a storm and upside down in one sitting.' },

  { id: 'movie-night', page: 'mischief', name: 'Movie night', how: 'Pop twenty kernels of corn in all.', tally: ['kernels', 20] },
  { id: 'encore', page: 'mischief', name: 'Back to front', how: 'Play a tune back to front.', secret: true },
  { id: 'cramp', page: 'mischief', name: 'Writer\u2019s cramp', how: 'Draw a line so long that the pen gives up.', secret: true },
  { id: 'balloon', page: 'mischief', name: 'Up, up and away', how: 'Let a balloon line drift off the top of the board.', secret: true },
  { id: 'kitchen-sink', page: 'mischief', name: 'Everything but the sink', how: `Win with ${MANY_SHAPES} shapes or more.`, secret: true },
  { id: 'art-thief', page: 'mischief', name: 'Art thief', how: `Let the crow make off with ${HOARD} things you drew in one go.`, secret: true },
  { id: 'goat', page: 'mischief', name: 'Got your goat', how: `Have the goat butt ${BUTTS} times in one go.` },

  { id: 'clubhouse', page: 'fair', name: 'Nineteenth hole', how: 'Finish a round of ink golf.', proof: (s) => s.golfRound },
  { id: 'under-par', page: 'fair', name: 'Under par', how: 'Finish a round of ink golf under par.', proof: (s) => s.golfUnderPar },
  { id: 'unscathed', page: 'fair', name: 'Not a scratch', how: 'Get through a gauntlet without losing a life.', proof: (s) => s.gauntletClean },
  { id: 'gold', page: 'fair', name: 'Gold rush', how: 'Win a gold medal at chain reaction.', proof: (s) => s.chainGold },
  { id: 'clouds', page: 'fair', name: 'Head in the clouds', how: 'Climb 100 metres in the endless climb.', proof: (s) => s.climb >= 100, soFar: (s) => [s.climb, 100] },
  { id: 'company', page: 'fair', name: 'Two\u2019s company', how: 'With two players, solve a board together or finish a match.', proof: (s) => s.duo },
  { id: 'grand-tour', page: 'fair', name: 'Grand tour', how: 'Play at every booth of the fairground.', proof: (s) => s.booths >= s.boothsInAll, soFar: (s) => [s.booths, s.boothsInAll] },

  { id: 'roost', page: 'haul', name: 'Home to roost', how: 'Reach the end of the journey.', proof: (s) => s.journey },
  { id: 'week', page: 'haul', name: 'Seven-day week', how: 'Solve the daily puzzle seven days running.', proof: (s) => s.streak >= 7, soFar: (s) => [s.streak, 7] },
  { id: 'rows', page: 'haul', name: 'Been everywhere', how: 'Solve a level in every row of the barn.', proof: (s) => s.rows >= s.rowsInAll, soFar: (s) => [s.rows, s.rowsInAll] },
  { id: 'sweep', page: 'haul', name: 'Clean sweep', how: 'Take three stars on every level of one row.', proof: (s) => s.sweeps > 0 },
  { id: 'rabbit-hole', page: 'haul', name: 'Down the rabbit hole', how: 'Send things down burrows 25 times in all.', tally: ['burrows', 25] },
  { id: 'splash', page: 'haul', name: 'Cannonball', how: 'Make fifty splashes in all.', tally: ['splashes', 50] },
  { id: 'ink-mile', page: 'haul', name: 'The long line', how: 'Draw a kilometre of ink in all.', tally: ['ink', 1000] },
];

export const stickerOf = (id: string): Sticker | undefined => STICKERS.find((s) => s.id === id);
