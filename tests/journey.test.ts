import { afterEach, describe, expect, it, vi } from 'vitest';
import { layRoad } from '../src/components/journeyPath';
import { LEGS, STOPS, arrive, isStopOpen, legOf, neighbourStop, nextStop, stopsDone } from '../src/game/journey';
import { LEVELS, SECTIONS, sectionOf } from '../src/game/levels';
import { mechanicsOf, newAt } from '../src/game/mechanics';
import { isUnlocked, type Progress } from '../src/game/storage';
import type { Difficulty } from '../src/game/types';

const solved = (which: string[]): Progress => Object.fromEntries(which.map((id) => [id, { stars: 1, time: 9, shapes: 1 }]));
/** Every stop but the ones at these places. */
const allBut = (...places: number[]) => solved(STOPS.filter((_, i) => !places.includes(i)));
const at = (id: string) => LEVELS.find((l) => l.id === id)!;
const LAST = STOPS.length - 1;

describe('the route', () => {
  it('goes by levels that exist, and never by one twice', () => {
    expect(STOPS.filter((id) => !LEVELS.some((l) => l.id === id))).toEqual([]);
    expect(new Set(STOPS).size).toBe(STOPS.length);
    expect(new Set(LEGS.map((l) => l.id)).size).toBe(LEGS.length);
    expect(STOPS[0]).toBe(LEVELS[0].id);
    expect(LEGS.length).toBeGreaterThanOrEqual(6);
    expect(LEGS.length).toBeLessThanOrEqual(8);
  });

  it('ends every leg with a boss, and has no others', () => {
    for (const { name, stops } of LEGS) expect(stops.filter((id) => at(id).boss), name).toEqual([stops.at(-1)]);
  });

  it('brings in one new thing at a time, with a level from the row that teaches it', () => {
    const levels = STOPS.map(at);
    newAt(levels).forEach((fresh, i) => {
      const level = levels[i];
      const names = fresh.map((m) => m.name).join(' and ');
      expect(fresh.length, `${level.id} brings in ${names}`).toBeLessThanOrEqual(1);
      for (const m of fresh) expect(m.home, `${level.id} is where ${m.name} would be met first`).toContain(sectionOf(level));
    });
  });

  it('shows most of what there is', () => {
    const count = (levels: typeof LEVELS) => new Set(levels.flatMap(mechanicsOf)).size;
    expect(count(STOPS.map(at)) / count(LEVELS)).toBeGreaterThan(0.6);
  });

  it('has a boss at the end of each leg who asks for something the leg has taught', () => {
    let from = 0;
    const news = newAt(STOPS.map(at));
    for (const { name, stops } of LEGS) {
      const taught = news.slice(from, from + stops.length - 1).flat();
      from += stops.length;
      const asked = mechanicsOf(at(stops.at(-1)!)).filter((m) => taught.includes(m));
      expect(asked.length, name).toBeGreaterThanOrEqual(2);
    }
  });

  it('gets harder in gentle waves', () => {
    const rank: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
    LEGS.forEach(({ name, stops }, leg) => {
      const ranks = stops.slice(0, -1).map((id) => rank.indexOf(at(id).difficulty));
      // Nothing hard, bosses aside, until the player has seen half of the road.
      expect(Math.max(...ranks), name).toBeLessThanOrEqual(leg < LEGS.length / 2 ? 1 : 2);
      expect(ranks.slice(0, 2), name).toEqual([0, 0]);
      for (let i = 1; i < ranks.length; i++) expect(ranks[i] + ranks[i - 1], `${name}, ${stops[i]}`).toBeLessThanOrEqual(3);
    });
  });
});

describe('what is in a level', () => {
  it('is found for every row that has a mechanic of its own', () => {
    // The rest are tiers, scenery and mixtures.
    const mixed = ['easy', 'medium', 'hard', 'expert', 'county', 'harvest', 'barnyard'];
    for (const { id } of SECTIONS) {
      const levels = LEVELS.filter((l) => sectionOf(l) === id);
      if (mixed.includes(id) || !levels.length) continue;
      expect(levels.some((l) => mechanicsOf(l).some((m) => m.home.includes(id))), id).toBe(true);
      if (id !== 'seasons') expect(mechanicsOf(levels[0]).some((m) => m.home.includes(id)), levels[0].id).toBe(true);
    }
  });

  it('is nothing in the classic levels', () => {
    for (const l of LEVELS.filter((l) => !l.chapter)) expect(mechanicsOf(l).map((m) => m.name), l.id).toEqual([]);
  });

  it('has a word for everything a level can hold', () => {
    /** Fields that are plain to see, only for show, or part of something that is in the list. */
    const plain = {
      level: 'id title difficulty chapter goal hint pieces zones noDraw win hold lose lost par intro guide pinGuide bonus boss season checkpoints'.split(' '),
      piece: 'id shape x y angle fixed skin density friction bounce pivot pivotLimit pivotFriction metal patrol faces'.split(' '),
    };
    const has = (l: Partial<(typeof LEVELS)[number]>) => mechanicsOf({ ...LEVELS[0], pieces: [], ...l }).length > 0;
    for (const l of LEVELS) {
      for (const [k, v] of Object.entries(l)) if (!plain.level.includes(k)) expect(has({ [k]: v }), `${k} in ${l.id}`).toBe(true);
      for (const p of l.pieces) {
        for (const [k, v] of Object.entries(p)) {
          if (!plain.piece.includes(k)) expect(has({ pieces: [{ id: 'p', shape: p.shape, x: 0, y: 0, [k]: v }] }), `${k} in ${l.id}`).toBe(true);
        }
      }
    }
  });
});

describe('stops', () => {
  it('open two at a time, so that one can be skipped', () => {
    const open = (p: Progress) => STOPS.map((_, i) => i).filter((i) => isStopOpen(i, p));
    expect(open({})).toEqual([0, 1]);
    expect(open(solved(STOPS.slice(0, 1)))).toEqual([0, 1, 2]);
    expect(open(solved([STOPS[1]]))).toEqual([0, 1, 2, 3]);
    // From one leg to the next as well.
    const boss = LEGS[0].stops.length - 1;
    expect(open(solved(STOPS.slice(0, boss)))).toContain(boss + 1);
  });

  it('count when they were solved in the barn', () => {
    const p = solved([STOPS[20]]);
    expect(stopsDone(p)).toBe(1);
    expect([19, 20, 21, 22, 23].map((i) => isStopOpen(i, p))).toEqual([false, true, true, true, false]);
  });

  it('leave the locks of the barn alone, but a level solved here can be played there', () => {
    const index = LEVELS.findIndex((l) => l.id === 'cart-moving-day');
    expect(isUnlocked(index, LEVELS, solved([STOPS[0]]))).toBe(false);
    expect(isStopOpen(STOPS.indexOf('cart-moving-day'), solved(['cart-no-brakes']))).toBe(true);
    expect(isUnlocked(index, LEVELS, solved(['cart-no-brakes']))).toBe(false);
    expect(isUnlocked(index, LEVELS, solved(['cart-moving-day']))).toBe(true);
    expect(isUnlocked(index - 1, LEVELS, solved(['cart-moving-day']))).toBe(false);
  });

  it('belong to a leg', () => {
    expect([legOf(0), legOf(LEGS[0].stops.length - 1), legOf(LEGS[0].stops.length), legOf(LAST)]).toEqual([0, 0, 1, LEGS.length - 1]);
  });
});

describe('where to go on', () => {
  it('starts at the start, and goes onwards from the last stop', () => {
    expect(nextStop({}, null)).toBe(0);
    expect(nextStop(solved(STOPS.slice(0, 5)), null)).toBe(5);
    expect(nextStop(solved(STOPS.slice(0, 5)), STOPS[4])).toBe(5);
    expect(nextStop({}, 'gone')).toBe(0);
  });

  it('stays with a stop that was not solved, and does not send anyone back to one that was skipped', () => {
    expect(nextStop(solved(STOPS.slice(0, 5)), STOPS[6])).toBe(6);
    expect(nextStop(solved([0, 1, 2, 4].map((i) => STOPS[i])), STOPS[4])).toBe(5);
  });

  it('comes back to what was skipped in the end', () => {
    expect(nextStop(allBut(3), STOPS[LAST])).toBe(3);
    expect(nextStop(allBut(), STOPS[LAST])).toBeNull();
  });

  it('never leads to a closed stop', () => {
    const p = solved([STOPS[0], STOPS[30]]);
    for (const id of STOPS) expect(isStopOpen(nextStop(p, id)!, p)).toBe(true);
    // Its last stop closed again, say because progress was wiped.
    expect(nextStop({}, STOPS[30])).toBe(0);
  });
});

describe('a win', () => {
  const win = (place: number, before: Progress) => arrive(place, before, { ...before, ...solved([STOPS[place]]) });

  it('leads to the next stop, past those that are solved already', () => {
    expect(win(0, {})).toEqual({ next: 1, skipped: false, leg: null, end: false });
    expect(win(4, solved([0, 1, 2, 3, 5, 6].map((i) => STOPS[i]))).next).toBe(7);
  });

  it('leads simply one further when it is not the first', () => {
    expect(win(2, solved(STOPS.slice(0, 20))).next).toBe(3);
    expect(win(LAST, allBut()).next).toBeNull();
  });

  it('completes a leg once, whichever of its stops comes last', () => {
    const { length } = LEGS[0].stops;
    expect(win(length - 1, solved(STOPS.slice(0, length - 1)))).toEqual({ next: length, skipped: false, leg: 0, end: false });
    expect(win(length - 1, solved(STOPS.slice(1, length - 1))).leg).toBeNull();
    expect(win(0, solved(STOPS.slice(1, length))).leg).toBe(0);
    expect(win(length - 1, solved(STOPS.slice(0, length))).leg).toBeNull();
  });

  it('completes the journey once, also when a skipped stop is the last', () => {
    expect(win(LAST, allBut(LAST))).toEqual({ next: null, skipped: false, leg: LEGS.length - 1, end: true });
    expect(win(3, allBut(3))).toMatchObject({ next: null, end: true });
    expect(win(LAST, allBut(3, LAST))).toEqual({ next: 3, skipped: true, leg: LEGS.length - 1, end: false });
    expect(win(LAST, allBut()).end).toBe(false);
  });
});

describe('the arrows on a stop', () => {
  it('go along the journey', () => {
    expect(neighbourStop(0, 'next', {}, LEVELS)).toEqual({ index: 1, open: true, label: `Next stop: 2, ${at(STOPS[1]).title}` });
    expect(neighbourStop(1, 'next', {}, LEVELS)).toMatchObject({ index: 2, open: false });
    expect(neighbourStop(0, 'prev', {}, LEVELS).open).toBe(false);
    expect(neighbourStop(LAST, 'next', allBut(), LEVELS).open).toBe(false);
  });
});

describe('remembering the way', () => {
  afterEach(() => vi.unstubAllGlobals());
  const load = async (saved: string | null = null) => {
    let kept = saved;
    vi.stubGlobal('localStorage', { getItem: () => kept, setItem: (_: string, v: string) => (kept = v) });
    vi.resetModules();
    return import('../src/game/journey');
  };

  it('knows the last stop, and whether the player has gone elsewhere since', async () => {
    let game = await load();
    expect(game.loadWhereabouts()).toEqual({ at: null, on: false });
    game.rememberStop(null);
    expect(localStorage.getItem('')).toBeNull();
    game.rememberStop('catch');
    game = await load(localStorage.getItem(''));
    expect(game.loadWhereabouts()).toEqual({ at: 'catch', on: true });
    game.rememberStop(null);
    expect(game.loadWhereabouts()).toEqual({ at: 'catch', on: false });
  });

  it('puts up with nonsense', async () => {
    for (const saved of ['no', '3', '[]', '{"at":7,"on":"yes"}']) expect((await load(saved)).loadWhereabouts()).toEqual({ at: null, on: false });
  });
});

describe('the road on the map', () => {
  it('has a place for every stop, none on top of another', () => {
    for (const across of [3, 5]) {
      for (let n = 3; n <= 14; n++) {
        const { spots, height, legs } = layRoad(n, across);
        expect(spots).toHaveLength(n);
        expect(legs).toHaveLength(n);
        spots.forEach((a, i) => {
          expect(a.x).toBeGreaterThan(9);
          expect(a.x).toBeLessThan(91);
          expect(a.y).toBeLessThan(height);
          for (const b of spots.slice(0, i)) expect(Math.abs(a.x - b.x) >= 100 / across - 0.1 || Math.abs(a.y - b.y) > 100).toBe(true);
        });
      }
    }
  });
});
