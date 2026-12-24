import { SECTIONS, sectionOf } from './levels';
import { isUnlocked, type Progress } from './storage';
import type { LevelDef } from './types';

export type Way = 'prev' | 'next';

export interface Neighbour {
  /** Its place in the list. Off the end of it where there is no such level. */
  index: number;
  open: boolean;
  /** Where the arrow leads, or why it doesn't. */
  label: string;
}

/** The level before or after this one, in the order they are numbered. */
export function neighbour(levels: LevelDef[], from: number, way: Way, progress: Progress): Neighbour {
  const index = way === 'next' ? from + 1 : from - 1;
  const level = levels[index];
  if (!level) return { index, open: false, label: way === 'next' ? 'Next level: none, this is the last one' : 'Previous level: none, this is the first one' };
  const open = isUnlocked(index, levels, progress);
  const section = SECTIONS.find((s) => s.id === sectionOf(level))!.label;
  const what = open ? level.title : `locked. Solve an earlier ${section} level to open it`;
  return { index, open, label: `${way === 'next' ? 'Next' : 'Previous'} level: ${index + 1}, ${what}` };
}
