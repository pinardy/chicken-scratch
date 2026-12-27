import { describe, expect, it } from 'vitest';
import { findLevels, indexLevels, plain } from '../src/game/findLevel';
import { LEVELS, SECTIONS } from '../src/game/levels';
import type { ChapterId, Difficulty } from '../src/game/types';

const level = (title: string, chapter?: ChapterId) => ({ title, chapter, difficulty: 'easy' as Difficulty });
/** A few levels with names that are easily mistyped or mixed up. */
const levels = [
  level('Shoo'),
  level('Mother hen'),
  level('Hen pong'),
  level('The bee\u2019s knees', 'bees'),
  level('Honey trap', 'bees'),
  level('Cr\u00e8me br\u00fbl\u00e9e', 'honey'),
  level('Flypaper', 'honey'),
  level('Hen-durance test', 'mix'),
  level('Storm the henhouse', 'sling'),
  level('Born in a barn?', 'sling'),
  level('The long way home', 'pond'),
  level('12 angry hens', 'pond'),
];
const index = indexLevels(levels);
const find = (query: string, of = index, from: Array<{ title: string }> = levels) => findLevels(of, query).map((f) => (f.kind === 'level' ? from[f.index].title : `[${f.label}]`));

describe('finding a level', () => {
  it('finds nothing while nothing is typed', () => {
    for (const none of ['', '   ', '?!', '\u2019']) expect(find(none)).toEqual([]);
  });

  it('does not mind how it is written', () => {
    for (const typed of ['the bee\u2019s knees', "The Bee's Knees", 'BEES KNEES', 'the bee`s knees', '  bees   knees!', 'knees bees', 'kne bee']) expect(find(typed)[0], typed).toBe('The bee\u2019s knees');
    expect(find('creme brulee')).toEqual(['Cr\u00e8me br\u00fbl\u00e9e']);
    expect(find('cr\u00e9me BR\u00dbLEE')).toEqual(['Cr\u00e8me br\u00fbl\u00e9e']);
    expect(find('born in a barn')).toEqual(['Born in a barn?']);
    expect(find('home long')).toEqual(['The long way home']);
  });

  it('does not mind where words are joined', () => {
    for (const typed of ['hendurance', 'hen durance', 'hen-durance', 'Hen\u2019durance']) expect(find(typed)[0], typed).toBe('Hen-durance test');
    expect(find('hen house')).toEqual(['Storm the henhouse']);
    expect(find('fly paper')).toEqual(['Flypaper']);
  });

  it('puts what starts with it before what has it further on', () => {
    expect(find('hen')).toEqual(['Hen pong', 'Hen-durance test', 'Mother hen', 'Storm the henhouse', '12 angry hens']);
    // In the middle of a word, only from three letters on.
    expect(find('ouse')).toEqual(['Storm the henhouse']);
    expect(find('us')).toEqual([]);
  });

  it('goes by number', () => {
    expect(find('4')).toEqual(['The bee\u2019s knees']);
    expect(find('level 4')).toEqual(['The bee\u2019s knees']);
    expect(find('#4')).toEqual(['The bee\u2019s knees']);
    // The one with that number, then a name with it, then the other numbers that start with it.
    expect(find('12')).toEqual(['12 angry hens']);
    expect(find('1')).toEqual(['Shoo', 'Born in a barn?', 'The long way home', '12 angry hens']);
    expect(find('99')).toEqual([]);
  });

  it('offers the chapter, and the levels in it', () => {
    expect(find('honey')).toEqual(['[Honey ink]', 'Honey trap', 'Cr\u00e8me br\u00fbl\u00e9e', 'Flypaper']);
    expect(find('ink honey')).toEqual(['[Honey ink]', 'Cr\u00e8me br\u00fbl\u00e9e', 'Flypaper']);
    // Its name and the name of its chapter together.
    expect(find('honey fly')).toEqual(['Flypaper']);
    // A chapter with the word further on comes after the names that start with it.
    expect(find('the')).toEqual(['[The pond]', 'The bee\u2019s knees', 'The long way home', 'Storm the henhouse', 'Mother hen', '12 angry hens']);
  });

  it('puts a level first that is just what was typed', () => {
    const twins = [level('Crates', 'bees'), level('Smash', 'crates')];
    expect(find('crates', indexLevels(twins), twins)).toEqual(['Crates', '[Crates]', 'Smash']);
  });

  it('leaves out chapters that have no levels yet', () => {
    expect(find('magnets')).toEqual([]);
    expect(findLevels(indexLevels([]), 'hen')).toEqual([]);
  });

  it('makes plain words of anything', () => {
    expect(plain('  Rock-a-bye,  DOGGY! ')).toBe('rock a bye doggy');
    expect(plain('\u00c9t\u00e9 \u2019n\u2019 all')).toBe('ete n all');
  });
});

describe('finding the levels there are', () => {
  const all = indexLevels(LEVELS);
  const first = (query: string) => findLevels(all, query)[0];

  it('finds every one by its name and by its number', () => {
    for (const [i, l] of LEVELS.entries()) {
      const same = LEVELS.findIndex((o) => plain(o.title) === plain(l.title));
      expect(first(l.title), l.title).toEqual({ kind: 'level', index: same });
      expect(first(String(i + 1))).toEqual({ kind: 'level', index: i });
    }
  });

  it('finds every chapter that has levels', () => {
    for (const s of SECTIONS.filter((s) => all.chapters.some((c) => c.id === s.id))) {
      expect(findLevels(all, s.label).slice(0, 3)).toContainEqual({ kind: 'chapter', id: s.id, label: s.label, count: all.chapters.find((c) => c.id === s.id)!.count });
    }
  });
});
