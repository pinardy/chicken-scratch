import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gauntletBest } from '../src/fair/gauntlet/best';
import { aboutOf, costOf, dailyRun, drawLevels, fits, levelAt, playable, potFor, randomRun } from '../src/fair/gauntlet/draw';
import { DREGS, LIVES, STAGES, beats, comeBack, endIfLost, endOf, fateOf, inkLeft, lose, newRun, pass, pointsOf, scoreOf, spend, tenths, type Run } from '../src/fair/gauntlet/run';
import { runText } from '../src/fair/gauntlet/share';
import { cleanBook, loadBook, saveBook, settle, withRun } from '../src/fair/gauntlet/store';
import { LEVELS, sectionOf } from '../src/game/levels';
import { SOLUTIONS } from '../src/game/solutions';
import { DOT_INK } from '../src/game/stroke';
import type { LevelDef } from '../src/game/types';
import { replay } from './replay';

const POOL = LEVELS.filter(fits);
const RUNS: Run[] = [...Array.from({ length: 3000 }, (_, i) => randomRun(i * 7919)), ...Array.from({ length: 1000 }, (_, i) => dailyRun(i))];
const TIERS = ['easy', 'medium', 'hard', 'expert'];

describe('the levels a run can have', () => {
  it('are enough of every difficulty, from many rows', () => {
    for (const tier of ['easy', 'medium', 'hard']) {
      const rows = new Set(POOL.filter((l) => l.difficulty === tier).map(sectionOf));
      // Two of one tier at the most, and a row less for each of the four others.
      expect(rows.size, tier).toBeGreaterThan(8);
    }
  });

  it('are short, share a pot well, and are not the ones that teach by showing', () => {
    expect(POOL.some((l) => l.boss || l.tall || l.stamps || l.erasers || l.guide || l.inkLimit !== undefined || l.difficulty === 'expert')).toBe(false);
  });

  it('all say something about what is new in them, but for the classic ones', () => {
    for (const level of POOL) if (level.chapter) expect(aboutOf(level), level.id).toMatch(/\w.*[.!]$/);
  });

  // The pot charges for a line while it grows, which can come to a little more than its length in the end.
  it.each(POOL.map((l) => [l.id, l] as [string, LevelDef]))('%s takes the ink that it is reckoned at', (id, level) => {
    const cost = costOf(level) / 10;
    const inkLimit = cost * 1.1 + 0.3;
    const { game, drawable } = replay({ ...level, bonus: undefined, inkLimit }, SOLUTIONS[id]);
    expect(drawable).toBe(true);
    expect(game.status).toBe('won');
    expect(inkLimit - game.inkLeft).toBeGreaterThan(cost * 0.9 - 0.2);
  });
});

describe('the draw', () => {
  it('always finds five levels, none twice, and none easier than the one before', () => {
    for (const { levels } of RUNS) {
      const drawn = levels.map((id) => LEVELS.find((l) => l.id === id)!);
      expect(new Set(levels).size).toBe(STAGES);
      expect(drawn.every(fits)).toBe(true);
      const tiers = drawn.map((l) => TIERS.indexOf(l.difficulty));
      expect(tiers).toEqual([...tiers].sort());
      expect(tiers.slice(0, 3)).toEqual([0, 0, 1]);
      expect(tiers[4]).toBe(2);
      expect(new Set(drawn.map(sectionOf)).size, levels.join()).toBe(STAGES);
    }
  });

  it('gives every level its turn, and the same seed the same run', () => {
    const seen = new Set(RUNS.flatMap((r) => r.levels));
    expect(POOL.filter((l) => !seen.has(l.id)).map((l) => l.id)).toEqual([]);
    expect(randomRun(12345)).toEqual(randomRun(12345));
    expect(dailyRun(4)).toEqual(dailyRun(4));
    expect(dailyRun(4).day).toBe(4);
    expect(new Set(RUNS.slice(-1000).map((r) => r.levels.join())).size).toBe(1000);
  });

  it('mostly stays as it was when the game gets more levels', () => {
    const more = [...POOL, ...Array.from({ length: 20 }, (_, i): LevelDef => ({ ...POOL[i * 5], id: `new-${i}`, chapter: undefined }))];
    const same = Array.from({ length: 300 }, (_, i) => `day ${i}`).filter((seed) => drawLevels(seed).map((l) => l.id).join() === drawLevels(seed, more).map((l) => l.id).join());
    expect(same.length).toBeGreaterThan(120);
  });

  it('makes do with rows used twice where there are too few', () => {
    const few = POOL.filter((l) => !l.chapter);
    expect(new Set(drawLevels('x', few)).size).toBe(STAGES);
  });

  it('leaves ink to spare for every run, also after the dearest level was got wrong once', () => {
    for (const run of RUNS) {
      const costs = run.levels.map((_, i) => costOf(levelAt(run, i)));
      expect(run.pot % 50).toBe(0);
      expect(run.pot).toBe(potFor(run.levels.map((_, i) => levelAt(run, i))));
      let now = run;
      for (const cost of costs) {
        if (cost === Math.max(...costs) && now.lives === LIVES) now = lose(spend(now, cost));
        now = pass(spend(now, cost));
      }
      expect(endOf(now), run.levels.join()).toBe('passed');
      expect(inkLeft(now)).toBeGreaterThanOrEqual(0);
      // Without that, a third of the pot is left.
      expect(3 * costs.reduce((a, b) => a + b)).toBeLessThanOrEqual(2 * run.pot);
    }
  });

  it('can be played through on one pot', () => {
    for (let run of RUNS.slice(0, 12)) {
      while (!endOf(run)) {
        const level = playable(run);
        expect(level.inkLimit).toBeCloseTo(inkLeft(run) / 10, 9);
        const { game } = replay(level, SOLUTIONS[level.id]);
        expect(game.status, level.id).toBe('won');
        run = pass(spend(run, tenths(level.inkLimit!) - tenths(game.inkLeft)));
      }
      expect(endOf(run)).toBe('passed');
      expect(pointsOf(scoreOf(run))).toBeGreaterThan(530);
    }
  });
});

const FIVE = ['nudge', 'catch', 'bridge', 'liftoff', 'lean'];
const fresh = (day: number | null = null) => newRun(FIVE, 200, day);

describe('a run', () => {
  it('takes the ink of every attempt, and a life for those that fail', () => {
    let run = spend(fresh(), 30);
    expect(inkLeft(run)).toBe(170);
    run = lose(run);
    expect(run).toMatchObject({ lives: 2, passed: 0, used: [30, 0, 0, 0, 0], trying: null });
    run = pass(spend(spend(run, 10), 25));
    expect(run).toMatchObject({ lives: 2, passed: 1, used: [55, 0, 0, 0, 0], trying: null });
    expect(inkLeft(run)).toBe(145);
    expect(endOf(run)).toBeNull();
    expect(spend(run, 0).trying).toBe(0);
  });

  it('is over with the last level, the last life or the last of the ink', () => {
    let through = fresh();
    for (let i = 0; i < STAGES; i++) through = pass(spend(through, 20));
    expect(endOf(through)).toBe('passed');
    expect(scoreOf(through)).toEqual({ passed: 5, ink: 50, lives: 3 });
    expect(pass(through)).toBe(through);
    expect(lose(through)).toBe(through);

    expect(endOf(lose(lose(fresh())))).toBeNull();
    expect(endIfLost(lose(lose(fresh())))).toBe('lives');
    expect(endOf(lose(lose(lose(fresh()))))).toBe('lives');

    // An attempt that has emptied the pot may still make it.
    const dry = spend(fresh(), 198);
    expect(endOf(dry)).toBeNull();
    expect(endIfLost(dry)).toBe('ink');
    expect(endOf(lose(dry))).toBe('ink');
    expect(endOf(pass(dry))).toBe('ink');
    expect(pass(dry).passed).toBe(1);
    expect(FIVE.map((_, i) => fateOf(pass(dry), i))).toEqual(['passed', 'unseen', 'unseen', 'unseen', 'unseen']);
    expect(fateOf(lose(dry), 0)).toBe('failed');
    expect(fateOf(lose(lose(lose(fresh()))), 0)).toBe('failed');
  });

  it('ends where the engine has no ink left for a dot', () => {
    expect(DREGS / 10).toBeLessThan(DOT_INK);
    expect((DREGS + 1) / 10).toBeGreaterThan(DOT_INK);
  });

  it('that was left with something on the board has lost that attempt', () => {
    expect(comeBack(spend(fresh(), 12))).toMatchObject({ lives: 2, used: [12, 0, 0, 0, 0], trying: null });
    const calm = fresh();
    expect(comeBack(calm)).toBe(calm);
  });

  it('counts levels first, then ink, then lives', () => {
    const [most, least] = [{ passed: 2, ink: 100, lives: 3 }, { passed: 3, ink: 0, lives: 0 }];
    expect(pointsOf(most)).toBe(299);
    expect(beats(least, most)).toBe(true);
    expect(beats({ passed: 3, ink: 1, lives: 1 }, { passed: 3, ink: 0, lives: 3 })).toBe(true);
    expect(beats({ passed: 3, ink: 0, lives: 1 }, least)).toBe(true);
    expect(beats(least, least)).toBe(false);
    expect(pointsOf({ passed: 0, ink: 100, lives: 3 })).toBe(0);
  });

  it('can be told to a friend', () => {
    const run = lose(lose(lose(spend(pass(spend(fresh(4), 50)), 30))));
    expect(runText(run)).toBe('Gauntlet, the five of 25 December: 160 points.\n\u2705\u274C\u2B1C\u2B1C\u2B1C 60% of the ink and no lives left\nChicken Scratch, https://pinardy.github.io/chicken-scratch/');
  });

  it('hands its levels over with the ink that is left, and without their extra challenge', () => {
    const level = playable(pass(spend(fresh(), 33)));
    expect(level).toMatchObject({ id: 'catch', inkLimit: 16.7 });
    expect(level.bonus).toBeUndefined();
    expect(playable(fresh(), 'Hello.').intro).toBe('Hello.');
  });
});

describe('the store', () => {
  const shelf = new Map<string, string>();
  beforeEach(() => {
    shelf.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());
  const ended = (run: Run, passed: number) => {
    for (let i = 0; i < passed; i++) run = pass(spend(run, 10));
    while (!endOf(run)) run = lose(run);
    return run;
  };

  it('gives back what was saved, and the hub its line', () => {
    expect(gauntletBest()).toBeNull();
    let book = withRun(loadBook(), 'random', spend(randomRun(3), 12));
    saveBook(book);
    expect([...shelf.keys()]).toEqual(['chicken-scratch.gauntlet.v1']);
    expect(loadBook()).toEqual(book);
    expect(gauntletBest()).toBe('A run is under way');
    book = withRun(book, 'random', ended(fresh(), 3));
    saveBook(book);
    expect(loadBook()).toEqual(book);
    expect(gauntletBest()).toBe('Best run: 385 points');
  });

  it('keeps the best of all, and the best of the day', () => {
    let book = cleanBook(null);
    const play = (day: number | null, passed: number) => {
      const kind = day === null ? 'random' : 'daily';
      book = withRun(withRun(book, kind, fresh(day)), kind, ended(fresh(day), passed));
    };
    play(null, 4);
    expect(book).toMatchObject({ best: { passed: 4 }, today: null });
    play(7, 2);
    expect(book).toMatchObject({ best: { passed: 4 }, today: { day: 7, best: { passed: 2 } } });
    play(7, 1);
    expect(book.today).toMatchObject({ day: 7, best: { passed: 2 } });
    play(8, 1);
    expect(book.today).toMatchObject({ day: 8, best: { passed: 1 } });
  });

  it('settles what was left halfway, which can be the end of it', () => {
    const book = withRun(cleanBook(null), 'random', spend(lose(lose(fresh())), 40));
    const after = settle(book);
    expect(endOf(after.runs.random!)).toBe('lives');
    expect(after.best).toEqual({ passed: 0, ink: 80, lives: 0 });
    expect(settle(after)).toBe(after);
  });

  it('drops a run with levels that are gone, and reads nonsense as nothing', () => {
    const none = cleanBook(null);
    expect(none).toEqual({ runs: {}, best: null, today: null });
    const gone = { ...fresh(), levels: [...FIVE.slice(1), 'no-such-level'] };
    const book = cleanBook({ runs: { random: gone, daily: fresh(3) }, best: { passed: 2, ink: 30, lives: 1 } });
    expect(book.runs).toEqual({ daily: fresh(3) });
    expect(book.best).toEqual({ passed: 2, ink: 30, lives: 1 });
    for (const junk of ['{', '[]', '7', '"x"', '{"runs":7,"best":[],"today":{"day":"x"}}']) {
      shelf.set('chicken-scratch.gauntlet.v1', junk);
      expect(loadBook(), junk).toEqual(none);
    }
    for (const odd of [{ pot: 0 }, { pot: -5 }, { lives: 4 }, { passed: 1.5 }, { used: [1, 2] }, { levels: 'nudge' }, { day: 3 }])
      expect(cleanBook({ runs: { random: { ...fresh(), ...odd } } }).runs, JSON.stringify(odd)).toEqual({});
  });
});
