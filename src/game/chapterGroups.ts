import type { SectionId } from './levels';

/** The floors of the barn sorted by what they are about, for the overview. Within a group they keep the order of the barn. */
export const CHAPTER_GROUPS: Array<{ label: string; ids: SectionId[] }> = [
  { label: 'First steps', ids: ['easy', 'medium', 'hard', 'expert'] },
  { label: 'Inks', ids: ['inks', 'thrift', 'mix', 'honey', 'vanish', 'mirror', 'elastic', 'paint', 'glide', 'echo', 'drops', 'magnetink', 'sprout', 'pens', 'triplets', 'portal', 'clay', 'motor'] },
  { label: 'Tools in your hand', ids: ['pins', 'rope', 'eraser', 'sling', 'snips', 'stamps', 'tilt', 'knife', 'whistle', 'place', 'hop', 'swap', 'frost', 'scarecrow', 'rewind', 'gust', 'lever', 'clone'] },
  { label: 'Animals', ids: ['yard', 'eggs', 'chicks', 'animals', 'hatch', 'bees', 'molepig', 'sheep', 'hush', 'walk', 'rival', 'yoke', 'talent'] },
  { label: 'Machines', ids: ['magnets', 'belts', 'mills', 'cart', 'tall', 'lifts', 'circuits', 'gears', 'scales', 'tractor', 'zip', 'grain', 'jelly', 'bellows'] },
  { label: 'Doors, crashes and bangs', ids: ['gates', 'crates', 'burrows', 'rockets', 'glass', 'oneway', 'popcorn', 'bells', 'tiles', 'cannon', 'keys'] },
  { label: 'Land and weather', ids: ['pond', 'fire', 'snow', 'seasons', 'flood', 'storm', 'grow', 'vines', 'geysers', 'beams', 'whirl', 'dusk', 'fog'] },
  { label: 'Up is down', ids: ['moon', 'flip', 'bubbles', 'planets', 'hotair', 'chute'] },
  { label: 'All mixed up', ids: ['county', 'harvest', 'barnyard', 'night'] },
];
