import { afterEach, describe, expect, it, vi } from 'vitest';
import { BONUSES } from '../src/game/bonuses';
import {
  BREEDS,
  HATS,
  ITEMS,
  PLAIN,
  isEarned,
  nextPrize,
  rewardFor,
  starsNeeded,
  totalStars,
  validOutfit,
} from '../src/game/flock';
import { LEVELS } from '../src/game/levels';
import { mergeResult, type Progress } from '../src/game/storage';

/** A stand-in for the level list, so these tests don't depend on how many levels the game has. */
const levels = Array.from({ length: 48 }, (_, i) => ({ id: `level-${i}` }));
const ALL = levels.length * 3;

/** Progress with this many stars, three to a level. */
function withStars(n: number): Progress {
  const p: Progress = {};
  for (let i = 0; n > 0; i++, n -= 3) p[levels[i].id] = { stars: Math.min(3, n), time: 5, shapes: 1 };
  return p;
}
/** What stars buy. The rest takes feathers or golden eggs. */
const starry = ITEMS.filter((i) => !i.feathers && !i.eggs);
const fixed = starry.filter((i) => i.stars !== 'all');
const names = (stars: number) => ITEMS.filter((i) => isEarned(i, stars, levels)).map((i) => i.id);

describe('collection', () => {
  it('has unique ids and names across breeds and hats', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    expect(new Set(ITEMS.map((i) => i.name)).size).toBe(ITEMS.length);
  });

  it('starts with one plain breed and a bare head, both free', () => {
    expect(names(0)).toEqual([PLAIN.breed, PLAIN.hat]);
  });

  it('opens with an early prize and never two at the same price', () => {
    const prices = fixed.map((i) => starsNeeded(i, levels)).filter((n) => n > 0);
    expect(Math.min(...prices)).toBeLessThanOrEqual(3);
    expect(new Set(prices).size).toBe(prices.length);
    expect(Math.max(...prices)).toBeLessThanOrEqual(132);
  });

  it('keeps the golden hen for every star there is', () => {
    const golden = BREEDS.find((b) => b.id === 'golden')!;
    expect(starsNeeded(golden, levels)).toBe(ALL);
    expect(starsNeeded(golden)).toBe(LEVELS.length * 3);
    expect(isEarned(golden, ALL - 1, levels)).toBe(false);
    expect(names(ALL)).toHaveLength(starry.length);
    expect(starry.filter((i) => starsNeeded(i, levels) >= ALL)).toEqual([golden]);
  });

  it('leaves more than half of the prizes for players who go back for more than one star', () => {
    const prizes = ITEMS.filter((i) => i.stars !== 0);
    const won = prizes.filter((i) => isEarned(i, levels.length, levels));
    expect(won.length).toBeGreaterThan(0);
    expect(won.length).toBeLessThan(prizes.length / 2);
  });
});

describe('star total', () => {
  it('adds up the best stars and ignores levels that do not exist', () => {
    const p = { ...withStars(7), 'removed-level': { stars: 3, time: 1, shapes: 1 } };
    expect(totalStars(p, levels)).toBe(7);
  });

  it('survives damaged entries', () => {
    const p = { [levels[0].id]: { stars: 99 }, [levels[1].id]: null, [levels[2].id]: { stars: 'x' } };
    expect(totalStars(p as unknown as Progress, levels)).toBe(3);
  });
});

describe('next prize', () => {
  it('names the cheapest locked item and the distance to it', () => {
    expect(nextPrize(0, levels)).toMatchObject({ item: { id: 'straw' }, toGo: 3 });
    expect(nextPrize(4, levels)).toMatchObject({ item: { id: 'rhode' }, toGo: 5 });
    expect(nextPrize(ALL - 1, levels)).toMatchObject({ item: { id: 'golden' }, toGo: 1 });
    expect(nextPrize(ALL, levels)).toBeNull();
  });
});

describe('reward for a solve', () => {
  const solve = (before: Progress, id: string, stars: 1 | 2 | 3) =>
    rewardFor(
      before,
      mergeResult(before, id, { stars, time: 9, shapes: 2, underTime: false, underShapes: false }),
      levels,
    );

  it('lists what the new stars unlocked', () => {
    expect(solve({}, levels[0].id, 3)?.unlocked.map((i) => i.id)).toEqual(['straw']);
    expect(solve(withStars(6), levels[2].id, 3)?.unlocked.map((i) => i.id)).toEqual(['rhode']);
  });

  it('unlocks on the star that crosses the line, when a replay improves on a level', () => {
    const before = withStars(8); // three, three and two
    expect(solve(before, levels[2].id, 2)).toBeNull();
    expect(solve(before, levels[2].id, 3)?.unlocked.map((i) => i.id)).toEqual(['rhode']);
  });

  it('points to the next prize when the stars unlocked nothing', () => {
    const reward = solve(withStars(3), levels[1].id, 2);
    expect(reward?.unlocked).toEqual([]);
    expect(reward?.next).toMatchObject({ item: { id: 'rhode' }, toGo: 4 });
  });

  it('is nothing at all when a replay earns no new stars', () => {
    expect(solve(withStars(9), levels[0].id, 3)).toBeNull();
    expect(solve(withStars(9), levels[0].id, 1)).toBeNull();
  });
});

describe('saved outfit', () => {
  it('is kept while it is unlocked', () => {
    const outfit = { breed: 'barred', hat: 'daisy' };
    expect(validOutfit(outfit, 28, levels)).toEqual(outfit);
    for (const b of BREEDS.filter((breed) => !breed.eggs))
      for (const h of HATS.filter((hat) => !hat.feathers && !hat.eggs)) expect(validOutfit({ breed: b.id, hat: h.id }, ALL, levels)).toEqual({ breed: b.id, hat: h.id });
  });

  it('falls back, half by half, when it is locked or unknown', () => {
    expect(validOutfit({ breed: 'golden', hat: 'straw' }, 3, levels)).toEqual({ breed: PLAIN.breed, hat: 'straw' });
    expect(validOutfit({ breed: 'rhode', hat: 'fez' }, 9, levels)).toEqual({ breed: 'rhode', hat: PLAIN.hat });
    // A hat is not a breed.
    expect(validOutfit({ breed: 'straw', hat: 'rhode' }, ALL, levels)).toEqual(PLAIN);
  });

  it('falls back when what was saved is not an outfit', () => {
    for (const junk of [null, undefined, 7, 'crown', [], {}]) expect(validOutfit(junk, ALL, levels)).toEqual(PLAIN);
  });

  it('can all be reached with the levels there are', () => {
    for (const item of fixed) expect(item.stars, item.name).toBeLessThan(LEVELS.length * 3);
  });
});

describe('prizes already earned', () => {
  const KEPT = 'chicken-scratch.flock-kept.v1';
  const perfect = (n: number): Progress =>
    Object.fromEntries(LEVELS.filter((l) => !l.boss).slice(0, n).map((l) => [l.id, { stars: 3, time: 5, shapes: 1 }]));

  /** Open the game on a device with these things saved. */
  async function open(saved: Record<string, unknown>) {
    const store = new Map(Object.entries(saved).map(([k, v]) => [k, JSON.stringify(v)]));
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    vi.resetModules();
    const flock = await import('../src/game/flock');
    const golden = flock.BREEDS.find((b) => b.id === 'golden')!;
    return { flock, golden, kept: () => JSON.parse(store.get(KEPT)!) as string[] };
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('keeps the golden hen, and lets her be worn, for whoever had every star when there were 48 levels', async () => {
    const { flock, golden } = await open({
      'chicken-scratch.progress.v1': perfect(48),
      'chicken-scratch.outfit.v1': { breed: 'golden', hat: 'crown' },
    });
    expect(flock.isEarned(golden, 144)).toBe(true);
    expect(flock.nextPrize(144)).toBeNull();
    expect(flock.currentOutfit()).toEqual({ breed: 'golden', hat: 'crown' });
  });

  it('does not give her to anyone who was a star short, or who starts now', async () => {
    const short = perfect(48);
    short[LEVELS[7].id].stars = 2;
    const almost = await open({ 'chicken-scratch.progress.v1': short });
    expect(almost.flock.isEarned(almost.golden, 143)).toBe(false);

    const fresh = await open({});
    expect(fresh.kept()).toEqual([]);
    const later = await open({ [KEPT]: fresh.kept(), 'chicken-scratch.progress.v1': perfect(48) });
    expect(later.flock.isEarned(later.golden, 144)).toBe(false);
  });

  it('remembers what a solve unlocks, and shrugs off a damaged list', async () => {
    const { flock, kept } = await open({ [KEPT]: { nonsense: true } });
    flock.keepEarned(LEVELS.length * 3 - 1);
    expect(kept()).not.toContain('golden');
    flock.keepEarned(LEVELS.length * 3);
    expect(kept()).toContain('golden');
  });

  it('gives the feathered cap for feathers, whatever the stars, and only announces it once', async () => {
    const { flock, kept } = await open({});
    const cap = flock.HATS.find((h) => h.feathers)!;
    expect(cap.feathers).toBeLessThan(Object.keys(BONUSES).length / 2);
    flock.keepEarned(LEVELS.length * 3);
    expect(flock.isEarned(cap, LEVELS.length * 3)).toBe(false);
    expect(flock.nextPrize(LEVELS.length * 3)).toBeNull();
    expect(flock.keepFeathered(cap.feathers! - 1)).toEqual([]);
    expect(flock.keepFeathered(cap.feathers!)).toEqual([cap]);
    expect(flock.keepFeathered(cap.feathers! + 1)).toEqual([]);
    expect(flock.isEarned(cap, 0)).toBe(true);
    expect(kept()).toContain(cap.id);
  });

  it('works the cap out again from the feathers if the list of prizes was lost', async () => {
    const feathers = LEVELS.filter((l) => l.bonus).slice(0, 12).map((l) => l.id);
    const { flock } = await open({ 'chicken-scratch.feathers.v1': feathers, 'chicken-scratch.outfit.v1': { breed: 'leghorn', hat: 'feathered' } });
    expect(flock.currentOutfit().hat).toBe('feathered');
  });
});
