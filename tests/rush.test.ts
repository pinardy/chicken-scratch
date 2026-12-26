import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rushBest, scoreText, waits } from '../src/fair/rush/best';
import { BOSSES, beatenIn, bossOf, fullRun, levelAt, opens, orderOn, parOf, playable, rowOf, shortRun } from '../src/fair/rush/draw';
import {
  MEDALS,
  OPENS_AT,
  OVER,
  PENALTY,
  SHORT,
  beaten,
  beats,
  begin,
  comeBack,
  isOver,
  lineFor,
  medalOf,
  newRun,
  outpaces,
  pass,
  scoreOf,
  slip,
  slipsOf,
  slipsText,
  splitOf,
  tenths,
  timeText,
  totalOf,
  type Run,
} from '../src/fair/rush/run';
import { runText } from '../src/fair/rush/share';
import { cleanBook, loadBook, saveBook, settle, withRun, without } from '../src/fair/rush/store';
import { LEVELS, SECTIONS, sectionOf } from '../src/game/levels';
import { SOLUTIONS } from '../src/game/solutions';
import type { Progress } from '../src/game/storage';
import type { LevelDef } from '../src/game/types';
import { Attempt } from '../src/game/undo';
import { replay } from './replay';

const solved = (bosses: readonly LevelDef[]): Progress => Object.fromEntries(bosses.map((b) => [b.id, { stars: 1, time: 30, shapes: 3 }]));
const ids = (bosses: readonly LevelDef[]) => bosses.map((b) => b.id);
/** How long the known solution of each boss takes, in tenths of a second. */
const TIMES = new Map<string, number>();

describe('the bosses', () => {
  it('are the last level of every row that has one', () => {
    expect(BOSSES.length).toBe(LEVELS.filter((l) => l.boss).length);
    expect(BOSSES.length).toBeGreaterThanOrEqual(52);
    expect(new Set(BOSSES.map(sectionOf)).size).toBe(BOSSES.length);
    for (const boss of BOSSES) {
      expect(LEVELS.filter((l) => sectionOf(l) === sectionOf(boss)).at(-1), boss.id).toBe(boss);
      expect(rowOf(boss)).toBe(SECTIONS.find((s) => s.id === boss.chapter)!.label);
    }
  });

  it.each(BOSSES.map((b) => [b.id, b] as [string, LevelDef]))('%s can be played in a run, and beaten inside the time for gold', (id, boss) => {
    const run = newRun([id]);
    const level = playable(run);
    expect(level).toMatchObject({ id, boss: true, goal: boss.goal });
    expect(level.bonus).toBeUndefined();
    // The game takes it as it is, and nothing moves before the player does.
    const idle = new Attempt(level);
    for (let i = 0; i < 30; i++) idle.step();
    expect(idle).toMatchObject({ status: 'ready', time: 0 });
    const { game, drawable } = replay(level, SOLUTIONS[id], 60);
    expect(drawable).toBe(true);
    expect(game.status).toBe('won');
    const done = pass(begin(run), tenths(game.time));
    expect(isOver(done)).toBe(true);
    expect(medalOf(scoreOf(done, parOf(done.bosses)))).toBe('gold');
    TIMES.set(id, tenths(game.time));
  });

  it('leave room under gold for a slip now and then, but not for one at every boss', () => {
    expect(TIMES.size).toBe(BOSSES.length);
    const all = pass(newRun(['x']), [...TIMES.values()].reduce((a, b) => a + b, 0));
    const score = { ...scoreOf(all, parOf(ids(BOSSES))), bosses: BOSSES.length };
    const spare = (lineFor('gold', score) - score.time) / PENALTY;
    expect(spare).toBeGreaterThan(BOSSES.length / 5);
    expect(spare).toBeLessThan(BOSSES.length / 2);
    // Silver takes about a slip at every boss, and bronze two.
    const slips = (medal: 'silver' | 'bronze') => (lineFor(medal, score) - score.time) / PENALTY / BOSSES.length;
    expect(slips('silver')).toBeGreaterThan(0.75);
    expect(slips('silver')).toBeLessThan(1.25);
    expect(slips('bronze')).toBeGreaterThan(1.5);
    expect(slips('bronze')).toBeLessThan(2.5);
  });
});

describe('the bosses of a rush', () => {
  const some = [BOSSES[3], BOSSES[7], BOSSES[11], BOSSES[20], BOSSES[30], BOSSES[41], BOSSES[50]];

  it('are those that are beaten in the barn, and the booth opens with three of them', () => {
    expect(beatenIn({})).toEqual([]);
    expect(beatenIn(solved(LEVELS.filter((l) => !l.boss)))).toEqual([]);
    expect(beatenIn(solved([BOSSES[9], BOSSES[2]]))).toEqual([BOSSES[2], BOSSES[9]]);
    expect([2, 3, 5, 6].map((n) => opens('short', BOSSES.slice(0, n)))).toEqual([false, true, true, true]);
    expect([3, 5, 6].map((n) => opens('full', BOSSES.slice(0, n)))).toEqual([false, false, true]);
    expect([OPENS_AT, SHORT]).toEqual([3, 5]);
  });

  it('are the same on a day for everybody who has beaten them all', () => {
    for (let day = 0; day < 400; day++) {
      const order = orderOn(day);
      expect(order).toEqual(orderOn(day));
      expect(new Set(order).size).toBe(BOSSES.length);
      const run = shortRun(day, BOSSES);
      expect(run).toMatchObject({ day, bosses: ids(order.slice(0, SHORT)), times: [], slips: [0, 0, 0, 0, 0], trying: false });
    }
  });

  it('are the first five of the day among those that one has, in the order of the day', () => {
    for (let day = 0; day < 200; day++) {
      const mine = BOSSES.filter((_, i) => (i * 7 + day) % 3 === 0);
      const run = shortRun(day, mine);
      expect(run.bosses).toEqual(ids(orderOn(day).filter((b) => mine.includes(b))).slice(0, SHORT));
      // Two players with the same bosses beaten have the same rush, whatever order they beat them in.
      expect(shortRun(day, [...mine].reverse()).bosses).toEqual(run.bosses);
    }
    expect(shortRun(3, some.slice(0, 3)).bosses.slice().sort()).toEqual(ids(some.slice(0, 3)).sort());
    expect(shortRun(3, []).bosses).toEqual([]);
  });

  it('change from day to day, and every boss has its turn', () => {
    const days = Array.from({ length: 400 }, (_, day) => shortRun(day, BOSSES).bosses);
    expect(new Set(days.map((b) => b.join())).size).toBe(400);
    expect(new Set(days.flat()).size).toBe(BOSSES.length);
    const firsts = new Set(days.map((b) => b[0]));
    expect(firsts.size).toBeGreaterThan(BOSSES.length * 0.9);
  });

  it('stay what they were when the game gets another boss, unless it is drawn itself', () => {
    const more = [...BOSSES, { ...BOSSES[0], id: 'new-boss' }];
    for (let day = 0; day < 100; day++) {
      expect(ids(orderOn(day, more).filter((b) => b.id !== 'new-boss'))).toEqual(ids(orderOn(day)));
    }
  });

  it('are all of them in the full rush, in the order of the barn', () => {
    expect(fullRun(beatenIn(solved([...some].reverse())))).toEqual(newRun(ids(some)));
    expect(fullRun(BOSSES).bosses).toEqual(ids(BOSSES));
    expect(fullRun(BOSSES).day).toBeNull();
    expect(levelAt(fullRun(some), 2)).toBe(some[2]);
  });

  it('set the time for gold by their own time targets', () => {
    expect(parOf(ids(some))).toBe(some.reduce((sum, b) => sum + b.par.time * 10, 0));
    expect(parOf(['tall-clucktower', 'no-such-boss'])).toBe(850);
    expect(playable(newRun(['yard-foxtrot'])).intro).toBe(bossOf('yard-foxtrot')!.intro);
    expect(playable(newRun(['yard-foxtrot']), 'Hello.').intro).toBe('Hello.');
  });
});

const THREE = ['ink-circus', 'pond-ark', 'rope-swing'];
const fresh = (day: number | null = null) => newRun(THREE, day);
/** Beat the next boss in so many tenths, after so many slips. */
const beat = (run: Run, time: number, slips = 0): Run => {
  for (let i = 0; i < slips; i++) run = slip(begin(run));
  return pass(begin(run), time);
};

describe('a run', () => {
  it('adds up the times of its bosses, and so much for every slip', () => {
    let run = fresh();
    expect([beaten(run), totalOf(run), isOver(run)]).toEqual([0, 0, false]);
    run = beat(run, 123);
    expect(run).toMatchObject({ times: [123], slips: [0, 0, 0], trying: false });
    run = slip(begin(run));
    expect(run).toMatchObject({ times: [123], slips: [0, 1, 0], trying: false });
    expect(totalOf(run)).toBe(123 + PENALTY);
    run = beat(run, 80, 2);
    expect([splitOf(run, 0), splitOf(run, 1), splitOf(run, 2)]).toEqual([123, 80 + 3 * PENALTY, 0]);
    expect([beaten(run), slipsOf(run), totalOf(run)]).toEqual([2, 3, 203 + 3 * PENALTY]);
    run = beat(run, 51);
    expect(isOver(run)).toBe(true);
    expect(totalOf(run)).toBe(splitOf(run, 0) + splitOf(run, 1) + splitOf(run, 2));
    // Nothing more can come of it.
    expect(pass(run, 10)).toBe(run);
    expect(slip(run)).toBe(run);
    expect(begin(run)).toBe(run);
  });

  it('costs nothing for an attempt whose clock never ran', () => {
    const run = fresh();
    expect(slip(run)).toBe(run);
    expect(comeBack(run)).toBe(run);
    expect(begin(begin(run))).toEqual(begin(run));
  });

  it('that was left while the clock ran has given that attempt up', () => {
    const run = comeBack(begin(beat(fresh(), 100)));
    expect(run).toMatchObject({ times: [100], slips: [0, 1, 0], trying: false });
    expect(comeBack(run)).toBe(run);
  });

  it('takes the time as the game counts it, to the tenth that it shows', () => {
    expect([tenths(12.34), tenths(12.39), tenths(0), tenths(59.96), tenths(60)]).toEqual([123, 123, 0, 599, 600]);
    expect(pass(fresh(), 12.6).times).toEqual([13]);
    expect([0, 7, 599, 600, 613, 6000, 35999, 36000, 371234].map(timeText)).toEqual(['0.0\u00a0s', '0.7\u00a0s', '59.9\u00a0s', '1:00.0', '1:01.3', '10:00.0', '59:59.9', '1:00:00.0', '10:18:43.4']);
    expect([0, 1, 2].map(slipsText)).toEqual(['no slips', '1 slip', '2 slips']);
  });

  it('earns a medal by how far over the time targets it is for each boss', () => {
    const score = (time: number, bosses = 5, par = 1000) => ({ time, bosses, par });
    expect(MEDALS.map((m) => lineFor(m, score(0)))).toEqual([1000, 1000 + 5 * OVER.silver, 1000 + 5 * OVER.bronze]);
    expect(MEDALS.map((m) => lineFor(m, score(0)))).toEqual([1000, 1500, 2500]);
    expect([1000, 1001, 1500, 1501, 2500, 2501].map((t) => medalOf(score(t)))).toEqual(['gold', 'silver', 'silver', 'bronze', 'bronze', null]);
    // With more bosses there is more room, by as much for each.
    expect(medalOf(score(5200, 52, 5000))).toBe('silver');
    expect(lineFor('bronze', score(0, 52, 11190))).toBe(11190 + 52 * 300);
    // A slip for every other boss at the pace for gold is silver, and one and a half for each is bronze.
    expect(OVER).toEqual({ gold: 0, silver: PENALTY / 2, bronze: 1.5 * PENALTY });
  });

  it('beats another with more bosses, or with the same in less time', () => {
    expect(beats({ bosses: 12, time: 9000, par: 1 }, { bosses: 11, time: 100, par: 1 })).toBe(true);
    expect(beats({ bosses: 12, time: 899, par: 1 }, { bosses: 12, time: 900, par: 1 })).toBe(true);
    expect(beats({ bosses: 12, time: 900, par: 1 }, { bosses: 12, time: 900, par: 1 })).toBe(false);
    // Other bosses on another day: it is the time against their targets that tells.
    expect(outpaces({ bosses: 5, time: 1300, par: 1200 }, { bosses: 5, time: 1000, par: 800 })).toBe(true);
    expect(outpaces({ bosses: 3, time: 700, par: 600 }, { bosses: 5, time: 1100, par: 1000 })).toBe(false);
  });

  it('can be told to a friend', () => {
    const run = beat(beat(beat(fresh(4), 100), 90, 1), 80, 4);
    expect(runText(run)).toBe(
      'Boss rush, 3 bosses of 25 December: 2:07.0, bronze medal.\n\u{1F7E9}\u{1F7E8}\u{1F7E5} 5 slips\nChicken Scratch, https://pinardy.github.io/chicken-scratch/',
    );
    let full = fullRun(BOSSES.slice(0, 12));
    for (let i = 0; i < 12; i++) full = beat(full, 50);
    const lines = runText(full).split('\n');
    expect(lines[0]).toBe('Boss rush, all 12 bosses I have beaten: 1:00.0, gold medal.');
    expect(lines.slice(1, 3).map((l) => [...l].filter((c) => c === '\u{1F7E9}').length)).toEqual([10, 2]);
    expect(lines[2]).toMatch(/ no slips$/);
    expect(runText(beat(newRun(['pond-ark']), 5000))).toMatch(/^Boss rush, all 1 boss I have beaten: 8:20\.0\.\n/);
  });

  it('is played with the clock of the game, whatever the clock on the wall does', () => {
    let run = fresh();
    for (const id of THREE) {
      const { game } = replay(playable(run), SOLUTIONS[id], 60);
      // Whole steps of a sixtieth of a second, however long they took to work out.
      expect(game.time * 60).toBeCloseTo(Math.round(game.time * 60), 6);
      run = pass(begin(run), tenths(game.result().time));
    }
    expect(totalOf(run)).toBe(THREE.reduce((sum, id) => sum + TIMES.get(id)!, 0));
  });
});

describe('the store', () => {
  const shelf = new Map<string, string>();
  beforeEach(() => {
    shelf.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());
  const KEY = 'chicken-scratch.rush.v1';
  const none = { runs: {}, best: {}, today: null };
  const through = (run: Run, time: number) => {
    while (!isOver(run)) run = beat(run, time);
    return run;
  };
  /** Play a run of that kind from the start to the end. */
  const played = (book = cleanBook(null), kind: 'short' | 'full', run: Run, time: number) => withRun(withRun(book, kind, run), kind, through(run, time));

  it('gives back what was saved, after every boss', () => {
    let book = cleanBook(null);
    expect(book).toEqual(none);
    let run = fullRun(BOSSES.slice(0, 8));
    for (let i = 0; i < 5; i++) {
      run = beat(run, 100 + i, i % 2);
      book = withRun(book, 'full', run);
      saveBook(book);
      expect([...shelf.keys()]).toEqual([KEY]);
      expect(loadBook()).toEqual(book);
    }
    expect(loadBook().runs.full).toMatchObject({ times: [100, 101, 102, 103, 104], slips: [0, 1, 0, 1, 0, 0, 0, 0] });
    expect(loadBook().best).toEqual({});
  });

  it('settles a boss that was left with the clock running, once', () => {
    const book = withRun(cleanBook(null), 'full', begin(beat(fullRun(BOSSES.slice(0, 6)), 90)));
    saveBook(book);
    const back = settle(loadBook());
    expect(back.runs.full).toMatchObject({ times: [90], slips: [0, 1, 0, 0, 0, 0], trying: false });
    expect(settle(back)).toBe(back);
    // Left between two bosses, or before the first shape, there is nothing to settle.
    const calm = withRun(cleanBook(null), 'full', beat(fullRun(BOSSES.slice(0, 6)), 90));
    expect(settle(calm)).toBe(calm);
  });

  it('keeps the best full rush, the best of the day, and the best against the time targets', () => {
    let book = played(undefined, 'full', fullRun(BOSSES.slice(0, 6)), 300);
    expect(book.best.full).toEqual({ bosses: 6, time: 1800, par: parOf(ids(BOSSES.slice(0, 6))) });
    book = played(book, 'full', fullRun(BOSSES.slice(0, 6)), 400);
    expect(book.best.full).toMatchObject({ bosses: 6, time: 1800 });
    book = played(book, 'full', fullRun(BOSSES.slice(0, 6)), 200);
    expect(book.best.full).toMatchObject({ bosses: 6, time: 1200 });
    // More bosses is the greater feat, however long it took.
    book = played(book, 'full', fullRun(BOSSES.slice(0, 7)), 900);
    expect(book.best.full).toMatchObject({ bosses: 7, time: 6300 });
    expect(book.today).toBeNull();

    book = played(book, 'short', shortRun(7, BOSSES), 150);
    expect(book.today).toMatchObject({ day: 7, best: { bosses: 5, time: 750 } });
    book = played(book, 'short', shortRun(7, BOSSES), 180);
    expect(book.today).toMatchObject({ day: 7, best: { time: 750 } });
    book = played(book, 'short', shortRun(8, BOSSES), 400);
    expect(book.today).toMatchObject({ day: 8, best: { time: 2000 } });
    expect(book.best.short).toMatchObject({ time: 750, par: parOf(shortRun(7, BOSSES).bosses) });
    expect(book.best.full).toMatchObject({ bosses: 7 });
    // The end counts once, however often the finished run is put back.
    expect(withRun(book, 'short', { ...book.runs.short! })).toMatchObject({ best: book.best, today: book.today });
  });

  it('lets a run be given up, but keeps one that is over', () => {
    const under = withRun(cleanBook(null), 'full', beat(fullRun(BOSSES.slice(0, 6)), 90));
    expect(without(under, 'full')).toEqual(none);
    expect(without(under, 'short')).toBe(under);
    const over = played(undefined, 'full', fullRun(BOSSES.slice(0, 6)), 90);
    expect(without(over, 'full')).toBe(over);
  });

  it('tells the hub how to open the booth, the best there, and whether a run is waiting', () => {
    const progress = (n: number) => shelf.set('chicken-scratch.progress.v1', JSON.stringify(solved(BOSSES.slice(0, n))));
    expect(rushBest(3)).toBe('Opens with 3 bosses beaten in the barn. You have none');
    progress(2);
    expect(rushBest(3)).toBe('Opens with 3 bosses beaten in the barn. You have 2');
    progress(3);
    expect(rushBest(3)).toBeNull();
    // A run that was started but not begun is nothing to go on with.
    let book = withRun(cleanBook(null), 'short', shortRun(3, BOSSES.slice(0, 3)));
    saveBook(book);
    expect(rushBest(3)).toBeNull();
    book = withRun(book, 'short', beat(book.runs.short!, 100, 1));
    saveBook(book);
    expect(rushBest(3)).toBe('A run is waiting');
    // Not the bosses of a day gone by.
    expect(rushBest(4)).toBeNull();
    expect(waits(book.runs.short, 3)).toBe(true);
    expect(waits(book.runs.short, 4)).toBe(false);
    expect(waits(undefined, 3)).toBe(false);
    book = withRun(book, 'short', through(book.runs.short!, 100));
    saveBook(book);
    const par = parOf(book.runs.short!.bosses);
    expect(rushBest(3)).toBe(`Best: 3 bosses in ${timeText(500)}, ${medalOf({ bosses: 3, time: 500, par })}`);
    book = played(book, 'full', fullRun(BOSSES.slice(0, 12)), 900);
    book = withRun(book, 'full', begin(fullRun(BOSSES.slice(0, 12))));
    saveBook(book);
    expect(rushBest(9)).toBe('Best: 12 bosses in 18:00.0. A run is waiting');
    expect(scoreText({ bosses: 1, time: 55, par: 100 })).toBe('1 boss in 5.5\u00a0s, gold');
  });

  it('goes on without a boss that is gone from the game, or is no boss any more', () => {
    const run = { ...begin(beat(beat(fullRun(BOSSES.slice(0, 6)), 111), 222, 2)), slips: [0, 2, 1, 0, 0, 3] };
    const swap = (at: number, id: string) => ({ ...run, bosses: run.bosses.map((b, i) => (i === at ? id : b)) });
    // One that was beaten: its time and its slips go with it.
    expect(cleanBook({ runs: { full: swap(1, 'no-such-level') } }).runs.full).toEqual({
      day: null,
      bosses: [0, 2, 3, 4, 5].map((i) => BOSSES[i].id),
      times: [111],
      slips: [0, 1, 0, 0, 3],
      trying: true,
    });
    // The one that was up: the next one is, and nothing is running.
    const next = cleanBook({ runs: { full: swap(2, 'nudge') } }).runs.full!;
    expect(next).toMatchObject({ bosses: [0, 1, 3, 4, 5].map((i) => BOSSES[i].id), times: [111, 222], slips: [0, 2, 0, 0, 3], trying: false });
    expect(playable(next).id).toBe(BOSSES[3].id);
    // One still to come.
    expect(cleanBook({ runs: { full: swap(5, 'x') } }).runs.full).toMatchObject({ bosses: ids(BOSSES.slice(0, 5)), times: [111, 222], slips: [0, 2, 1, 0, 0], trying: true });
    // All of them, and there is no run. All that were left, and it is over.
    expect(cleanBook({ runs: { full: { ...run, bosses: ['a', 'b', 'c', 'd', 'e', 'f'] } } }).runs).toEqual({});
    const rest = cleanBook({ runs: { full: { ...run, bosses: [...run.bosses.slice(0, 2), 'c', 'd', 'e', 'f'] } } }).runs.full!;
    expect(rest).toMatchObject({ times: [111, 222], trying: false });
    expect(isOver(rest)).toBe(true);
  });

  it('reads nonsense as nothing, and never breaks on it', () => {
    for (const junk of ['{', '[]', '7', '"x"', 'null', '{"runs":7,"best":[],"today":{"day":"x"}}', '{"runs":{"full":[],"short":"x"},"best":{"full":{"bosses":0}}}']) {
      shelf.set(KEY, junk);
      expect(loadBook(), junk).toEqual(none);
      expect(rushBest(1), junk).toMatch(/^Opens with/);
    }
    const good = beat(fresh(), 100, 1);
    expect(cleanBook({ runs: { full: good } }).runs.full).toEqual(good);
    for (const odd of [
      { bosses: 'ink-circus' },
      { bosses: [...THREE, 'pond-ark'], slips: [0, 0, 0, 0] },
      { times: [1, 2, 3, 4] },
      { times: [1.5] },
      { times: [-1] },
      { times: 'x' },
      { slips: [0, 0] },
      { slips: [0, -1, 0] },
      { slips: [0, 1e9, 0] },
      { day: 3 },
    ])
      expect(cleanBook({ runs: { full: { ...good, ...odd } } }).runs, JSON.stringify(odd)).toEqual({});
    // Only the bosses of a day have a day, and only `true` is a running clock.
    expect(cleanBook({ runs: { short: good } }).runs).toEqual({});
    expect(cleanBook({ runs: { short: { ...good, day: 3, trying: 1 } } }).runs.short).toEqual({ ...good, day: 3, trying: false });
    expect(cleanBook({ best: { full: { bosses: 3, time: 10, par: 20 }, short: { bosses: 3, time: -1, par: 20 } }, today: { day: 2, best: { bosses: 3, time: 10, par: 20 } } })).toEqual({
      runs: {},
      best: { full: { bosses: 3, time: 10, par: 20 } },
      today: { day: 2, best: { bosses: 3, time: 10, par: 20 } },
    });
  });
});

describe('what it looks like', () => {
  it('says on the restart button what a slip costs', () => {
    const css = readFileSync(new URL('../src/styles/rush.css', import.meta.url), 'utf8');
    const prices = css.match(/content: '[^']*'/g)!;
    expect(prices.length).toBeGreaterThan(1);
    expect(new Set(prices)).toEqual(new Set([`content: '+${PENALTY / 10} s'`]));
  });
});
