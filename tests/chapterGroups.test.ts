import { describe, expect, it } from 'vitest';
import { CHAPTER_GROUPS } from '../src/game/chapterGroups';
import { SECTIONS } from '../src/game/levels';

describe('the overview of chapters', () => {
  const order = SECTIONS.map((s) => s.id);

  it('has every chapter of the barn, and each of them once', () => {
    expect(CHAPTER_GROUPS.flatMap((g) => g.ids).sort()).toEqual([...order].sort());
  });

  it('keeps the order of the barn within a group', () => {
    for (const { label, ids } of CHAPTER_GROUPS) {
      expect(ids, label).toEqual([...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
    }
  });
});
