import { SECTIONS, sectionOf, type SectionId } from './levels';
import type { LevelDef } from './types';

/*
 * Finding a level again by what a player remembers of it: some of its name, its number, or the chapter it is in.
 * Nobody types a title quite as it is written, so case, accents, punctuation and the order of the words don't count.
 */

type Listed = Pick<LevelDef, 'title' | 'difficulty' | 'chapter'>;

export type Found = { kind: 'chapter'; id: SectionId; label: string; /** How many levels it has. */ count: number } | { kind: 'level'; /** Place in the full level list. */ index: number };

/** A name, ready to be looked at. */
interface Name {
  text: string;
  words: string[];
}

export interface LevelIndex {
  levels: Array<{ index: number; number: string; title: Name; chapter: Name }>;
  chapters: Array<{ id: SectionId; label: string; count: number; name: Name }>;
}

/** Plain small letters and digits, with single spaces between the words. An apostrophe is no gap: "bee's" is "bees". */
export const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'\u2018\u2019\u02bc`\u00b4]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const nameOf = (label: string): Name => {
  const text = plain(label);
  return { text, words: text ? text.split(' ') : [] };
};

/** Everything there is to find. Made when somebody starts looking, not when the game starts. */
export function indexLevels(levels: Listed[]): LevelIndex {
  const names = new Map(SECTIONS.map((s) => [s.id, { id: s.id, label: s.label, count: 0, name: nameOf(s.label) }]));
  const listed = levels.map((level, index) => {
    const chapter = names.get(sectionOf(level))!;
    chapter.count++;
    return { index, number: String(index + 1), title: nameOf(level.title), chapter: chapter.name };
  });
  // A chapter that is still being built has nowhere to go to.
  return { levels: listed, chapters: [...names.values()].filter((c) => c.count > 0) };
}

/** How well a name fits, 0 being best: the whole of it, how it starts, a word in it, all the words in any order, or just some letters in the middle. */
const EXACT = 0;
const STARTS = 1;
const HAS = 2;
const WORDS = 3;
const MIDDLE = 4;
/** Only together with the name of the chapter, or by that alone. */
const CHAPTER = 5;
const NO = 9;

const everyWord = (typed: string[], words: string[]) => typed.every((t) => words.some((w) => w.startsWith(t)));

function fit(typed: Name, name: Name): number {
  if (name.text === typed.text) return EXACT;
  if (name.text.startsWith(typed.text)) return STARTS;
  if (` ${name.text}`.includes(` ${typed.text}`)) return HAS;
  if (everyWord(typed.words, name.words)) return WORDS;
  // "henhouse" for "hen house", and the other way round.
  const run = typed.words.join('');
  if (run.length > 2 && name.words.some((_, i) => name.words.slice(i).join('').startsWith(run))) return MIDDLE;
  // One or two letters are in the middle of nearly everything.
  return typed.text.length > 2 && name.text.includes(typed.text) ? MIDDLE : NO;
}

/** The best first. Among equals a chapter comes before its levels, unless a level is just what was typed, and the rest are as they are in the barn. */
export function findLevels(index: LevelIndex, query: string): Found[] {
  // "Level 12" is what the game calls it.
  const typed = nameOf(plain(query).replace(/^(?:level|no|number) (?=\d+$)/, ''));
  if (!typed.text) return [];

  const chapters = index.chapters.map((c) => ({ rank: fit(typed, c.name) || STARTS, found: { kind: 'chapter', id: c.id, label: c.label, count: c.count } as Found }));
  const levels = index.levels.map((l) => {
    const byNumber = l.number === typed.text ? EXACT : l.number.startsWith(typed.text) ? STARTS : NO;
    const byChapter = everyWord(typed.words, [...l.title.words, ...l.chapter.words, l.number]) || fit(typed, l.chapter) < NO ? CHAPTER : NO;
    return { rank: Math.min(byNumber, fit(typed, l.title), byChapter), found: { kind: 'level', index: l.index } as Found };
  });
  // Sorting leaves equals in the order they come in.
  return [...chapters, ...levels]
    .filter((f) => f.rank < NO)
    .sort((a, b) => a.rank - b.rank)
    .map((f) => f.found);
}
