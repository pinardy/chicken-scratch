import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanFavourites } from '../src/game/favourites';
import { LEVELS } from '../src/game/levels';
import { matches } from '../src/game/whatsLeft';
import { makeCode, load, openCode, undo } from '../src/save/code';

const KEY = 'chicken-scratch.favourites.v1';

/** A device with this saved on it. */
function shelf(saved: Record<string, string> = {}) {
  const kept = new Map(Object.entries(saved));
  return {
    kept,
    store: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    },
  };
}

/** The module as it is after the page has been opened anew. */
async function fresh() {
  vi.resetModules();
  return import('../src/game/favourites');
}

afterEach(() => vi.unstubAllGlobals());

describe('favourites', () => {
  let device: ReturnType<typeof shelf>;
  beforeEach(() => {
    device = shelf();
    vi.stubGlobal('localStorage', device.store);
  });

  it('gives a heart, takes it back, and tells whoever shows it', async () => {
    const f = await fresh();
    const told = vi.fn();
    const stop = f.subscribeFavourites(told);
    expect(f.toggleFavourite('nudge')).toBe(true);
    expect(f.toggleFavourite('shoo')).toBe(true);
    expect([...f.currentFavourites()]).toEqual(['nudge', 'shoo']);
    // The same one until something changes, or React would never stop painting.
    expect(f.currentFavourites()).toBe(f.currentFavourites());
    expect(f.toggleFavourite('nudge')).toBe(false);
    expect(told).toHaveBeenCalledTimes(3);
    stop();
    f.toggleFavourite('nudge');
    expect(told).toHaveBeenCalledTimes(3);
    expect([...(await fresh()).currentFavourites()]).toEqual(['shoo', 'nudge']);
  });

  it('survives whatever it finds', async () => {
    for (const [saved, good] of [
      ['', []],
      ['{', []],
      ['null', []],
      ['{"nudge":true}', []],
      ['"nudge"', []],
      ['["nudge",7,null,["shoo"],"nudge","No Such Name","__proto__","a-level-to-come"]', ['nudge', 'a-level-to-come']],
    ] as const) {
      device.kept.set(KEY, saved);
      const f = await fresh();
      expect([...f.currentFavourites()], saved).toEqual(good);
      f.toggleFavourite('shoo');
      expect(JSON.parse(device.kept.get(KEY)!)).toEqual([...good, 'shoo']);
    }
    expect(cleanFavourites(Array.from({ length: 9000 }, (_, i) => `l${i}`))).toHaveLength(5000);
  });

  it('keeps the hearts another tab has given', async () => {
    const f = await fresh();
    f.toggleFavourite('nudge');
    device.kept.set(KEY, '["nudge","shoo"]');
    f.toggleFavourite('rope-well');
    expect(JSON.parse(device.kept.get(KEY)!)).toEqual(['nudge', 'shoo', 'rope-well']);
  });

  it('works for as long as the page is open where nothing can be saved', async () => {
    const no = () => {
      throw new Error('no');
    };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no });
    const f = await fresh();
    f.toggleFavourite('nudge');
    f.toggleFavourite('shoo');
    expect([...f.currentFavourites()]).toEqual(['nudge', 'shoo']);
    f.toggleFavourite('nudge');
    expect([...f.currentFavourites()]).toEqual(['shoo']);
  });

  it('are a filter of their own, whether solved or not', () => {
    const loved = new Set([LEVELS[3].id]);
    const best = { [LEVELS[3].id]: { stars: 1, time: 5, shapes: 1 } };
    for (const progress of [{}, best]) {
      expect(LEVELS.filter((l) => matches('favourites', l, progress, new Set(), loved))).toEqual([LEVELS[3]]);
    }
    expect(LEVELS.some((l) => matches('favourites', l, best, new Set()))).toBe(false);
  });

  it('go along with a save code: the hearts of both, and undoing the load brings back those from before', async () => {
    const now = 1_700_000_000_000;
    const there = shelf({ [KEY]: '["nudge","shoo"]' });
    const { code } = await makeCode(there.store, now);
    for (const [how, after] of [
      ['add', ['rope-well', 'nudge', 'shoo']],
      ['replace', ['nudge', 'shoo']],
    ] as const) {
      const here = shelf({ [KEY]: '["rope-well","nudge"]' });
      const opened = openCode(code, now);
      if (!opened.ok) throw new Error(opened.why);
      expect(await load(here.store, opened.values, how, now + 1)).toBe('done');
      expect(JSON.parse(here.kept.get(KEY)!)).toEqual(after);
      expect(undo(here.store)).toBe(true);
      expect(JSON.parse(here.kept.get(KEY)!)).toEqual(['rope-well', 'nudge']);
    }
  });
});
