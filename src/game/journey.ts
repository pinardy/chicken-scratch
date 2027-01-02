import type { Neighbour, Way } from './neighbours';
import type { Progress } from './storage';
import type { LevelDef } from './types';

/*
 * The journey: a route through some of the best levels, one new idea at a time, for whoever doesn't know where to start.
 * It has no levels and no progress of its own: a stop is a level of the barn, and solving it in one place counts in both.
 *
 * To add a stop, put its id where it belongs. What is new at a stop follows from the levels before it (see mechanics.ts),
 * and tests/journey.test.ts says so if that is too much at once.
 */

export interface Leg {
  id: string;
  name: string;
  blurb: string;
  /** Level ids. The last one is a boss, who asks for what the leg has taught. */
  stops: string[];
}

export const LEGS: Leg[] = [
  {
    id: 'yard',
    name: 'Round the yard',
    blurb: 'A pencil, a hen and a fox. Everything starts here.',
    stops: ['first-drop', 'nudge', 'catch', 'tip-in', 'yard-good-fences', 'yard-spring-corn', 'yard-windbreak', 'place-over-the-hill', 'yard-updraft', 'yard-foxtrot'],
  },
  {
    id: 'ink',
    name: 'Pots of ink',
    blurb: 'Not every line is as stiff as the next.',
    stops: ['ink-spring-chicken', 'ink-up-and-in', 'ink-slippery-slope', 'elastic-pick-up', 'mix-up-and-down', 'mix-hop-and-stop', 'thrift-chicken-feed', 'echo-one-each', 'magnetink-bridge', 'sprout-little', 'portal-stall', 'motor-hamster', 'pens-snap', 'glide-paper-round', 'drops-rounds', 'mix-obstacle-course'],
  },
  {
    id: 'pond',
    name: 'Down by the pond',
    blurb: 'Hens can\u2019t swim, eggs don\u2019t bounce, and houses roll.',
    stops: ['pond-boat', 'egg-touchdown', 'jelly-landing', 'clay-cosy', 'pond-sail', 'frost-cross', 'bubble-soap', 'vine-trellis', 'eraser-halfway', 'cart-push-off', 'cart-no-brakes', 'cart-moving-day'],
  },
  {
    id: 'machines',
    name: 'In the machine shed',
    blurb: 'Ropes, buttons and belts. Mind your tail feathers.',
    stops: ['pin-hang', 'gates-open-sesame', 'scales-fair', 'grain-chute', 'lever-lock', 'bellows-first', 'tiles-pushover', 'rope-tether', 'knife-bridge', 'swap-drop', 'clone-first', 'zip-gap', 'belt-gap', 'mill-run', 'mill-winch', 'gear-ride', 'tractor-first', 'snips-above', 'snips-madness'],
  },
  {
    id: 'sparks',
    name: 'Sparks and bangs',
    blurb: 'Things to smash, to shoot and to set alight.',
    stops: ['crate-expectations', 'whistle-overshoot', 'hop-gap', 'sling-take-flight', 'bells-door', 'cannon-light-lunch', 'fire-beacon', 'fire-crossing', 'hotair-off', 'popcorn-quiz', 'rocket-fuse', 'rocket-cannon', 'rocket-finale'],
  },
  {
    id: 'weather',
    name: 'Wild weather',
    blurb: 'Dress for thunder, high water, mud and snow.',
    stops: ['storm-heads-down', 'flood-rising-damp', 'fog-gone-gap', 'chute-first', 'gust-drift', 'geyser-liftoff', 'whirl-ride', 'snow-mudlark', 'snow-effect', 'snow-thaw', 'snow-avalanche'],
  },
  {
    id: 'neighbours',
    name: 'Meet the neighbours',
    blurb: 'They all want something. Mostly, it is in your way.',
    stops: ['chick-mind-the-gap', 'walk-to-bed', 'rival-post', 'scarecrow-shoo', 'yoke-weight', 'talent-sticky', 'goat-butt', 'sheep-pen', 'hush-lie', 'honey-stay', 'bees-line', 'bees-trap', 'mole-hill', 'pig-fence', 'pig-back', 'pig-fly'],
  },
  {
    id: 'beyond',
    name: 'Past the last fence',
    blurb: 'Out here even up and down can\u2019t be trusted.',
    stops: ['burrow-hatch', 'paint-coat', 'keys-first', 'night-light', 'dusk-nodding-off', 'harvest-night-flight', 'beam-first', 'mirror-double', 'rewind-first', 'triplets-first', 'moon-featherlight', 'planets-fall', 'flip-upstairs', 'flip-ceiling', 'tall-way-down', 'tall-clucktower'],
  },
];

/** The ids of all stops, in order. A stop is known by its place in this list, from 0. */
export const STOPS: string[] = LEGS.flatMap((leg) => leg.stops);

export const legOf = (place: number): number => {
  let from = 0;
  return LEGS.findIndex((leg) => place < (from += leg.stops.length));
};

export const stopsDone = (progress: Progress, stops: string[] = STOPS): number => stops.filter((id) => progress[id]).length;

/**
 * As in the barn, solving a stop opens the next two, so that one can always be skipped. Whatever was solved in the barn
 * counts, and is open here as well.
 */
export function isStopOpen(place: number, progress: Progress, stops: string[] = STOPS): boolean {
  return place < 2 || [place, place - 1, place - 2].some((i) => progress[stops[i]]);
}

/**
 * Where to go on: the first stop not solved yet, looking onwards from `from` and then from the start again, so that what
 * was skipped comes up in the end. Null once they are all done.
 */
export function nextStop(progress: Progress, from: string | null, stops: string[] = STOPS): number | null {
  const at = Math.max(0, stops.indexOf(from ?? ''));
  const places = stops.map((_, i) => (at + i) % stops.length);
  return places.find((i) => !progress[stops[i]] && isStopOpen(i, progress, stops)) ?? null;
}

/** What a win at a stop has brought about. */
export interface Arrival {
  /** Where "Next" leads. Null if there is nothing there. */
  next: number | null;
  /** That is back to a stop that was passed by. */
  skipped: boolean;
  /** The leg that is done now and wasn't before. */
  leg: number | null;
  /** Every last stop is done now, and wasn't before. */
  end: boolean;
}

export function arrive(place: number, before: Progress, after: Progress): Arrival {
  const id = STOPS[place];
  const leg = legOf(place);
  const left = nextStop(after, id);
  return {
    // On the way for the first time it goes past what has been solved already. Coming back to a stop, it is simply the one after it.
    next: !before[id] ? left : place + 1 < STOPS.length ? place + 1 : null,
    skipped: !before[id] && left !== null && left < place,
    leg: !before[id] && LEGS[leg].stops.every((s) => after[s]) ? leg : null,
    end: !before[id] && left === null,
  };
}

/** The stop before or after this one, for the arrows beside the level's name. */
export function neighbourStop(from: number, way: Way, progress: Progress, levels: Array<Pick<LevelDef, 'id' | 'title'>>): Neighbour {
  const index = way === 'next' ? from + 1 : from - 1;
  const id = STOPS[index];
  if (!id) return { index, open: false, label: way === 'next' ? 'Next stop: none, this is the last one' : 'Previous stop: none, this is the first one' };
  const open = isStopOpen(index, progress);
  const what = open ? levels.find((l) => l.id === id)!.title : 'closed. Solve this one or the one before it to open it';
  return { index, open, label: `${way === 'next' ? 'Next' : 'Previous'} stop: ${index + 1}, ${what}` };
}

const KEY = 'chicken-scratch.journey.v1';

/** Where the player was last on the journey, and whether that is also what they played last. */
export interface Whereabouts {
  at: string | null;
  on: boolean;
}

/** For when there is no saving: good until the page closes. */
let whereabouts: Whereabouts | null = null;

export function loadWhereabouts(): Whereabouts {
  if (whereabouts) return whereabouts;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Whereabouts> | null;
    return { at: typeof saved?.at === 'string' ? saved.at : null, on: saved?.on === true };
  } catch {
    return { at: null, on: false };
  }
}

/** The same from something that may be anything, such as a save code. Null if it is no place. */
export function cleanWhereabouts(data: unknown): Whereabouts | null {
  const { at, on } = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return typeof at === 'string' && STOPS.includes(at) ? { at, on: on === true } : null;
}

/** A stop of the journey was opened, or with null a level of the barn. */
export function rememberStop(id: string | null): void {
  const was = loadWhereabouts();
  // Whoever never set out has nothing to remember.
  if (!id && !was.at) return;
  whereabouts = { at: id ?? was.at, on: id !== null };
  try {
    localStorage.setItem(KEY, JSON.stringify(whereabouts));
  } catch {
    /* remembered for this visit only */
  }
}
