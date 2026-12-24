import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/game/levels';
import type { Progress } from '../src/game/storage';
import type { ChapterId, Difficulty } from '../src/game/types';
import { matches, nearestTo, nextUp } from '../src/game/whatsLeft';

/** Two short sections, so these tests don't depend on what the game has: a0 to a4 and r0 to r4. Only r4 has no challenge. */
const level = (id: string, chapter?: ChapterId) => ({
  id,
  chapter,
  difficulty: 'easy' as Difficulty,
  bonus: id === 'r4' ? undefined : LEVELS[0].bonus,
});
const levels = [0, 1, 2, 3, 4].map((i) => level(`a${i}`)).concat([0, 1, 2, 3, 4].map((i) => level(`r${i}`, 'rope')));
const ids = levels.map((l) => l.id);
const none = new Set<string>();

const solved = (which: string[], stars = 3): Progress => Object.fromEntries(which.map((id) => [id, { stars, time: 5, shapes: 1 }]));
const next = (progress: Progress, last: string | null = null, feathers = none) => {
  const up = nextUp(levels, progress, feathers, last);
  return up && `${up.why} ${ids[up.index]}`;
};

describe('the next level worth playing', () => {
  it('starts a new player at the first level', () => {
    expect(next({})).toBe('start a0');
    expect(next({}, 'gone')).toBe('start a0');
    expect(nextUp([], {}, none, null)).toBeNull();
  });

  it('goes on from the last level played, not from the first gap', () => {
    expect(next(solved(['a0', 'a2', 'a3']), 'a3')).toBe('solve a4');
    expect(next(solved(['a0', 'a2', 'a3', 'a4']), 'a4')).toBe('solve r0');
  });

  it('offers a level again that was left unsolved', () => {
    expect(next(solved(['a0']), 'a1')).toBe('solve a1');
    expect(next({}, 'r1')).toBe('solve r1');
  });

  it('skips locked levels and starts over at the end', () => {
    expect(next(solved(['a0', 'a1', 'a2', 'a3', 'a4', 'r4']), 'a0')).toBe('solve r0');
    expect(next(solved(['a0', 'a2', 'r3', 'r4']), 'r4')).toBe('solve a1');
    // A last level that is locked (progress was wiped, say) is no place to go.
    expect(next({}, 'a4')).toBe('solve r0');
  });

  it('goes by the furthest level solved when the last one is not known', () => {
    expect(next(solved(['a0', 'a2']))).toBe('solve a3');
    expect(next(solved(['a0', 'a2']), 'gone')).toBe('solve a3');
  });

  it('looks for stars, then feathers, once everything is solved', () => {
    const some = { ...solved(ids), ...solved(['a1', 'a3'], 2) };
    expect(next(some, 'a1')).toBe('stars a3');
    expect(next(some, 'a4')).toBe('stars a1');
    expect(next({ ...solved(ids), ...solved(['a1'], 2) }, 'a1')).toBe('stars a1');
    expect(next(solved(ids), 'a1', new Set(['a2']))).toBe('feather a3');
    expect(next(solved(ids), 'r3', new Set(ids.filter((id) => id !== 'a0' && id !== 'r4')))).toBe('feather a0');
  });

  it('has nothing to offer when all is done', () => {
    expect(next(solved(ids), 'a1', new Set(ids.slice(0, 9)))).toBeNull();
  });
});

describe('the filter', () => {
  const progress = { ...solved(['a0']), ...solved(['a1', 'r4'], 1) };
  const left = (filter: Parameters<typeof matches>[0]) => ids.filter((_, i) => matches(filter, levels[i], progress, new Set(['a1'])));

  it('keeps what is left to do', () => {
    expect(left('all')).toEqual(ids);
    expect(left('unsolved')).toEqual(['a2', 'a3', 'a4', 'r0', 'r1', 'r2', 'r3']);
    expect(left('stars')).toEqual(['a1', 'r4']);
    expect(left('feathers')).toEqual(['a0']);
  });

  it('puts a returning player at the nearest level that is shown', () => {
    expect(nearestTo(4, [1, 4, 6])).toBe(4);
    expect(nearestTo(2, [1, 4, 6])).toBe(4);
    expect(nearestTo(9, [1, 4, 6])).toBe(6);
    expect(nearestTo(9, [])).toBeUndefined();
  });
});

describe('the last level played', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('is saved, and remembered for the visit where saving fails', async () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
    const first = await import('../src/game/whatsLeft');
    expect(first.loadLastLevel()).toBeNull();
    first.rememberLevel('a3');
    vi.resetModules();
    expect((await import('../src/game/whatsLeft')).loadLastLevel()).toBe('a3');

    const refuse = () => {
      throw new Error('no storage');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    vi.resetModules();
    const blocked = await import('../src/game/whatsLeft');
    expect(blocked.loadLastLevel()).toBeNull();
    blocked.rememberLevel('a4');
    expect(blocked.loadLastLevel()).toBe('a4');
  });
});
