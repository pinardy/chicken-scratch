import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TallyBoard from '../src/components/stats/TallyBoard';
import { dayOf } from '../src/game/daily/calendar';
import { LEVELS, SECTIONS, sectionOf } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { Attempt, Rewinder } from '../src/game/undo';
import { CARRIED, checked } from '../src/save/carried';
import { LULL, PlayClock, runClock, takeTime } from '../src/stats/clock';
import { DAYS, figuresOf, loadSources, nextToFill } from '../src/stats/figures';
import { addStats, cleanStats, cleanStatsCarried, clearStats, loadStats, mergeStats, withMore, type More, type Stats } from '../src/stats/store';
import { Visit, countsOf } from '../src/stats/visit';
import { dayText, inkText, sinceText, timeText } from '../src/stats/words';
import { cleanStickers, reloadStickers } from '../src/stickers/store';
import { act, isDue } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

// She is painted on a canvas, and only in a browser.
vi.mock('../src/components/Hen', () => ({ useOutfit: () => ({}), HenPicture: () => null }));

const KEY = 'chicken-scratch.stats.v1';
const device = new Map<string, string>();
/** Set to make the device refuse to save, as a full or locked one does. */
let full = false;

beforeEach(() => {
  device.clear();
  full = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => device.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('quota');
      device.set(k, v);
    },
  });
  clearStats(0);
  device.clear();
  reloadStickers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const level = (id: string) => LEVELS.find((l) => l.id === id)!;
const NONE = cleanStats(null);
const stats = (more: Partial<Stats>): Stats => ({ ...NONE, ...more });

/** Play a script to the end of the attempt, or for so many seconds. */
function play(game: Attempt, script: ScriptedShape[], seconds = 30): Attempt {
  const pending = [...script];
  const over = () => game.status === 'won' || game.status === 'lost';
  for (let i = 0; i < seconds * 60 && !over(); i++) {
    while (pending.length && isDue(game, pending[0]) && !over()) {
      if (act(game, pending[0]) === 'wait') break;
      for (const p of pending.shift()!.pins ?? []) game.tapPin(p);
    }
    game.start();
    game.step();
  }
  return game;
}

/** Everything a visit has to say, added up. */
function tallier(id: string, mode: ConstructorParameters<typeof Visit>[1] = 'barn', fresh = true) {
  const visit = new Visit(id, mode, fresh);
  let sum = NONE;
  const settle = (game: Attempt): More | null => {
    const more = visit.settle(game);
    if (more) sum = withMore(sum, more, 5);
    return more;
  };
  return { visit, settle, sum: () => sum };
}

const FOX = LEVELS.find((l) => l.pieces.some((p) => p.shape.kind === 'fox') && !l.tall && !l.pins)!;

describe('what a level being played adds', () => {
  it('counts a try once things move, a win once, and nothing for watching it again', () => {
    const { visit, settle, sum } = tallier('nudge');
    const game = new Attempt(level('nudge'));
    visit.see(game, false);
    expect(settle(game)).toBeNull();
    play(game, SOLUTIONS.nudge);
    expect(game.status).toBe('won');
    expect(settle(game)).toMatchObject({ counts: { tries: 1, wins: 1, shapes: SOLUTIONS.nudge.length }, level: { id: 'nudge', tries: 1, won: true } });
    expect(settle(game)).toBeNull();
    const again = new Playback(game, () => {}, true);
    visit.see(again, false);
    for (let i = 0; i < 1200; i++) again.step();
    expect(again.status).toBe('won');
    expect(settle(again)).toBeNull();
    visit.see(game, false);
    expect(settle(game)).toBeNull();
    expect(sum().counts).toEqual({ tries: 1, wins: 1, shapes: SOLUTIONS.nudge.length });
  });

  it('goes on with the same try after an undo, and counts no shape twice', () => {
    const { visit, settle, sum } = tallier('nudge');
    const rewinder = new Rewinder();
    let game = new Attempt(level('nudge'));
    visit.see(game, false);
    for (let i = 0; i < 3; i++) {
      game.drawShape([[1 + i, 11]]);
      for (let k = 0; k < 30; k++) game.step();
    }
    settle(game);
    expect(sum().counts).toEqual({ tries: 1, shapes: 3 });
    // Taking back the last leaves two that were counted long ago.
    for (let left = 2; left >= 0; left--) {
      // On screen, the next one is seen before the last is settled.
      const next = rewinder.undo(game)!;
      visit.see(next, true);
      settle(game);
      game = next;
      expect(game.shapes).toHaveLength(left);
      settle(game);
    }
    expect(sum().counts).toEqual({ tries: 1, shapes: 3, undos: 3 });
    play(game, SOLUTIONS.nudge);
    settle(game);
    expect(sum().counts).toEqual({ tries: 1, wins: 1, shapes: 3 + SOLUTIONS.nudge.length, undos: 3 });
    expect(sum().toughest).toEqual({ id: 'nudge', tries: 1 });
  });

  it('counts every fresh start, and how many it took until the first win', () => {
    const { visit, settle, sum } = tallier('nudge');
    for (let i = 0; i < 4; i++) {
      const game = new Attempt(level('nudge'));
      visit.see(game, false);
      game.drawShape([[1, 11]]);
      for (let k = 0; k < 20; k++) game.step();
      settle(game);
      expect(sum().open).toEqual({ nudge: i + 1 });
    }
    // Opened and left alone: no try.
    const idle = new Attempt(level('nudge'));
    visit.see(idle, false);
    expect(settle(idle)).toBeNull();
    for (let i = 0; i < 2; i++) {
      const game = new Attempt(level('nudge'));
      visit.see(game, false);
      settle(play(game, SOLUTIONS.nudge));
    }
    expect(sum()).toMatchObject({ counts: { tries: 6, wins: 2 }, open: {}, toughest: { id: 'nudge', tries: 5 } });
  });

  it('tells tries apart when one is settled only after the next has come', () => {
    const { visit, settle, sum } = tallier('nudge');
    let last: Attempt | null = null;
    for (let i = 0; i < 3; i++) {
      const game = new Attempt(level('nudge'));
      visit.see(game, false);
      if (last) settle(last);
      game.drawShape([[1, 11]]);
      for (let k = 0; k < 20; k++) game.step();
      last = game;
      if (i === 1) settle(game);
    }
    settle(last!);
    expect(sum().counts).toEqual({ tries: 3, shapes: 3 });
    expect(sum().open).toEqual({ nudge: 3 });
  });

  it('says how a try was lost, by what happened first, also when it is taken back and lost again', () => {
    const { visit, settle, sum } = tallier(FOX.id);
    const game = new Attempt(FOX);
    visit.see(game, false);
    game.drawShape([[0.5, 13]]);
    game.step();
    // Whatever it takes: the engine says so by these two.
    game.status = 'lost';
    settle(game);
    expect(sum().counts).toMatchObject({ tries: 1, 'end.other': 1 });
    Object.assign(game.yard!, { caught: { skin: 'hen' } });
    expect(settle(game)).toBeNull();

    const next = new Rewinder().undo(game)!;
    visit.see(next, true);
    next.drawShape([[0.5, 13]]);
    next.step();
    next.status = 'lost';
    Object.assign(next.yard!, { caught: { skin: 'hen' } });
    settle(next);
    expect(sum().counts).toEqual({ tries: 1, shapes: 2, undos: 1, 'end.other': 1, 'end.fox': 1 });
  });

  it('knows an egg that cracked in a real attempt', () => {
    const eggs = LEVELS.filter((l) => l.chapter === 'eggs').flatMap((l) => {
      const game = play(new Attempt(l), [{ at: 0, points: [[0.4, 13.5]] }], 20);
      return game.status === 'lost' && game.eggs?.spill ? [countsOf(game)] : [];
    });
    expect(eggs.length).toBeGreaterThan(0);
    for (const counts of eggs) expect(counts['end.egg']).toBe(1);
  });

  it('asks for a favourite ink only where there is a choice', () => {
    const choice = LEVELS.find((l) => l.inks && l.inks.length > 1 && !l.stamps && !l.pins)!;
    const game = new Attempt(choice);
    game.inkPick = choice.inks![1];
    game.drawShape([[0.4, 13.5]]);
    expect(countsOf(game)).toEqual({ shapes: 1, [`ink.${choice.inks![1]}`]: 1 });
    const plain = new Attempt(level('nudge'));
    plain.drawShape([[1, 11]]);
    expect(countsOf(plain)).toEqual({ shapes: 1 });
  });

  it('leaves out levels that players build, and keeps tries per level for the barn', () => {
    const won = () => play(new Attempt(level('nudge')), SOLUTIONS.nudge);
    const run = (mode: 'custom' | 'golf' | 'barn', fresh: boolean) => {
      const { visit, settle } = tallier('nudge', mode, fresh);
      const game = new Attempt(level('nudge'));
      visit.see(game, false);
      return settle(play(game, SOLUTIONS.nudge));
    };
    expect(won().status).toBe('won');
    expect(run('custom', true)).toBeNull();
    expect(run('golf', true)).toEqual({ counts: { tries: 1, wins: 1, shapes: 1 } });
    expect(run('barn', false)).not.toHaveProperty('level');
  });
});

describe('time played', () => {
  it('runs while something happens, and stops a minute after the last of it', () => {
    const clock = new PlayClock();
    clock.touch(500);
    expect(clock.take(9000)).toBe(0);
    clock.start(10_000);
    clock.touch(30_000);
    expect(clock.take(40_500)).toBe(30);
    // Left on the table for an hour, and picked up again.
    expect(clock.take(30_000 + LULL + 3_600_000)).toBe(50);
    clock.touch(5_000_000);
    expect(clock.take(5_010_000)).toBe(10);
    clock.stop(5_011_000);
    clock.touch(5_100_000);
    expect(clock.take(5_200_000)).toBe(1);
  });

  it('loses nothing to rounding, however often it is asked, nor to a clock that is set back', () => {
    const clock = new PlayClock();
    clock.start(0);
    let sum = 0;
    for (let t = 0; t <= 30_000; t += 370) sum += clock.take(t);
    expect(sum).toBe(29);
    expect(clock.take(5000)).toBe(0);
    expect(clock.take(31_000)).toBe(2);
  });

  it('stops while the page is hidden, and is saved then', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 26, 12));
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', new EventTarget());
    const hide = (hidden: boolean) => {
      page.hidden = hidden;
      page.dispatchEvent(new Event('visibilitychange'));
    };
    const done = runClock();
    vi.advanceTimersByTime(20_000);
    expect(device.has(KEY)).toBe(false);
    hide(true);
    expect(loadStats()).toMatchObject({ since: 5, counts: { time: 20 }, days: { 5: [20, 0] } });
    vi.advanceTimersByTime(50_000);
    window.dispatchEvent(new Event('pagehide'));
    hide(false);
    vi.advanceTimersByTime(10_000);
    window.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(5_000);
    done();
    expect(loadStats().counts.time).toBe(35);
    // Nothing is left running.
    window.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(5_000);
    expect(takeTime()).toBe(0);
  });
});

describe('the store', () => {
  it('makes do with anything', () => {
    for (const junk of [null, 7, 'x', [], {}, { counts: 3, open: [], days: 'x', toughest: 1, since: '2' }, { counts: { time: 'a', tries: -4, wins: NaN, 'x y': 3, ['a'.repeat(40)]: 1 } }]) expect(cleanStats(junk)).toEqual(NONE);
    expect(
      cleanStats({
        since: 3,
        counts: { time: 61.7, tries: 1e300, 'ink.rope': 2, 'ink.': 2, 'ink.a.b': 1 },
        open: { nudge: 4, 'Not an id': 4, seesaw: 0 },
        toughest: { id: 'nudge', tries: 9, more: 1 },
        days: { 3: [100, 2], 4: [1e9, 0], x: [1, 1], 5: 'no', 6: [0, 0], 7: [NaN, 3] },
        else: 1,
      }),
    ).toEqual({ since: 3, counts: { time: 61, tries: 1e9, 'ink.rope': 2 }, open: { nudge: 4 }, toughest: { id: 'nudge', tries: 9 }, days: { 3: [100, 2], 4: [86_400, 0], 7: [0, 3] } });
    device.set(KEY, '{"counts":');
    expect(loadStats()).toEqual(NONE);
    expect(cleanStats({ counts: { time: 5 }, days: { 8: [5, 0], 9: [5, 0] } }).since).toBe(8);
    expect(Object.keys(cleanStats({ days: Object.fromEntries(Array.from({ length: 500 }, (_, i) => [i, [1, 1]])) }).days)).toHaveLength(30);
  });

  it('adds to what is there, also from another tab, and begins on the first day there is something', () => {
    expect(loadStats().since).toBeNull();
    addStats({ counts: { time: 60, tries: 1 } }, 4);
    // Another tab has been at it.
    device.set(KEY, JSON.stringify({ ...loadStats(), counts: { time: 100, tries: 2 } }));
    addStats({ counts: { time: 30, wins: 1 } }, 5);
    expect(loadStats()).toEqual(stats({ since: 4, counts: { time: 130, tries: 2, wins: 1 }, days: { 4: [60, 0], 5: [30, 1] } }));
  });

  it('drops days that are yet to come, as the clock was wrong then', () => {
    const odd = withMore(withMore(NONE, { counts: { time: 9 } }, 900), { counts: { time: 9 } }, 5);
    expect(odd.days).toEqual({ 5: [9, 0] });
    expect(odd.counts.time).toBe(18);
  });

  it('lasts as long as the page where nothing can be saved', () => {
    full = true;
    addStats({ counts: { time: 5 } }, 1);
    addStats({ counts: { time: 5 } }, 1);
    expect(loadStats().counts.time).toBe(10);
    full = false;
    addStats({ counts: { time: 5 } }, 1);
    expect(JSON.parse(device.get(KEY)!).counts.time).toBe(15);
  });

  it('starts again without touching anything else', () => {
    device.set('chicken-scratch.progress.v1', '{"nudge":{"stars":3,"time":4,"shapes":1}}');
    const before = device.get('chicken-scratch.progress.v1');
    addStats({ counts: { time: 60, tries: 4 }, level: { id: 'nudge', tries: 4, won: false } }, 4);
    clearStats(9);
    expect(loadStats()).toEqual(stats({ since: 9 }));
    expect(device.get('chicken-scratch.progress.v1')).toBe(before);
  });
});

describe('two boards put together', () => {
  const a = stats({ since: 3, counts: { time: 300, tries: 9, wins: 4, 'end.fox': 2 }, open: { nudge: 3 }, toughest: { id: 'seesaw', tries: 4 }, days: { 3: [200, 2], 4: [100, 2] } });
  const b = stats({ since: 6, counts: { time: 250, tries: 20, wins: 3, shapes: 8 }, open: { nudge: 1, hop: 2 }, toughest: { id: 'hop', tries: 7 }, days: { 4: [150, 1], 6: [100, 2] } });

  it('keep the higher of each, and the days of both', () => {
    expect(mergeStats(a, b)).toEqual({
      since: 3,
      // The three days together: 200, 150 and 100 seconds, with two wins on each.
      counts: { time: 450, tries: 20, wins: 6, 'end.fox': 2, shapes: 8 },
      open: { nudge: 3, hop: 2 },
      toughest: { id: 'hop', tries: 7 },
      days: { 3: [200, 2], 4: [150, 2], 6: [100, 2] },
    });
  });

  it('never double anything: the same one twice, an earlier copy, or the other way round', () => {
    const once = mergeStats(a, b);
    expect(mergeStats(once, b)).toEqual(once);
    expect(mergeStats(once, a)).toEqual(once);
    expect(mergeStats(a, a)).toEqual(a);
    expect(mergeStats(b, a)).toEqual(once);
    const later = withMore(a, { counts: { time: 50, tries: 2, wins: 1 } }, 7);
    expect(mergeStats(later, a)).toEqual(later);
    expect(mergeStats(a, later)).toEqual(later);
    expect(mergeStats(NONE, a)).toEqual(a);
  });

  it('go into the save code, checked, unless there is nothing on them', () => {
    const entry = CARRIED.find((c) => c.key === KEY)!;
    expect(checked(entry, JSON.parse(JSON.stringify(a)))).toEqual(a);
    expect(checked(entry, 'x')).toBeNull();
    expect(cleanStatsCarried({ days: {} })).toBeNull();
    // The longest there can be fits in.
    const long = stats({ since: 1, counts: { time: 1e9 }, open: Object.fromEntries(LEVELS.map((l) => [l.id, 99_999])), days: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, [86_400, 999] as const])) });
    expect(checked(entry, long)).toEqual(long);
  });
});

describe('the figures', () => {
  const TODAY = 40;
  const sources = (more: Partial<ReturnType<typeof loadSources>> = {}) => ({ progress: {}, feathers: new Set<string>(), daily: { days: {}, longest: 0 }, stickers: cleanStickers(null), stats: NONE, ...more });

  it('of a new player are blank', () => {
    const f = figuresOf(sources(), TODAY);
    expect(f.blank).toBe(true);
    expect(f.stars).toEqual({ now: 0, of: LEVELS.length * 3 });
    expect(f.chapters.map((c) => c.id)).toEqual(SECTIONS.map((s) => s.id).filter((id) => LEVELS.some((l) => sectionOf(l) === id)));
    expect([f.quickest, f.favourite, f.toughest, f.standing, f.since]).toEqual([null, null, null, null, null]);
    expect(f.days).toHaveLength(DAYS);
    expect(f.days.every((d) => d.seconds === null)).toBe(true);
  });

  it('come from what was saved, for a player who was there before the board', () => {
    const row = LEVELS.filter((l) => l.chapter === 'rope');
    const progress = {
      ...Object.fromEntries(row.map((l, i) => [l.id, { stars: 3, time: 10 + i, shapes: 1 }])),
      nudge: { stars: 1, time: 2.5, shapes: 1 },
      'gone-level': { stars: 3, time: 0.1, shapes: 1 },
    };
    const f = figuresOf(
      sources({ progress, feathers: new Set(['nudge', 'gone-level']), daily: { days: { 1: { stars: 3, time: 1, shapes: 1 }, 2: { stars: 1, time: 1, shapes: 1 } }, longest: 12 }, stickers: cleanStickers({ earned: ['a', 'b'], tallies: { ink: 720.5, kernels: 3 } }) }),
      TODAY,
    );
    expect(f).toMatchObject({
      blank: false,
      counted: false,
      stars: { now: row.length * 3 + 1 },
      solved: { now: row.length + 1, of: LEVELS.length },
      feathers: { now: 1 },
      stickers: { now: 2 },
      bosses: { now: 1 },
      daily: { longest: 12, solved: 2 },
      quickest: { title: level('nudge').title, time: 2.5, number: LEVELS.indexOf(level('nudge')) + 1 },
      ink: 720.5,
      kernels: 3,
    });
    expect(f.chapters.find((c) => c.id === 'rope')).toMatchObject({ now: row.length * 3, of: row.length * 3 });
    // The rope is full, so what is worth a look is the row that was begun.
    expect(f.chapters[nextToFill(f.chapters)].id).toBe(sectionOf(level('nudge')));
  });

  it('cope with progress that makes no sense', () => {
    const progress = { nudge: { stars: 99, time: NaN, shapes: 1 }, seesaw: null, hop: 4 } as never;
    const f = figuresOf(sources({ progress }), TODAY);
    expect(f.stars.now).toBe(3);
    expect(f.quickest).toBeNull();
  });

  it('count the rest from the day it began', () => {
    const f = figuresOf(
      sources({
        progress: { nudge: { stars: 1, time: 3, shapes: 1 } },
        stats: stats({
          since: 36,
          counts: { time: 7500, tries: 20, wins: 8, undos: 5, shapes: 60, 'ink.rope': 9, 'ink.normal': 4, 'ink.unheard': 99, 'end.fox': 3, 'end.egg': 7 },
          open: { nudge: 30, [LEVELS[4].id]: 6, 'gone-level': 50 },
          toughest: { id: LEVELS[2].id, tries: 17 },
          days: { 36: [600, 1], 39: [300, 2], 40: [60, 0] },
        }),
      }),
      TODAY,
    );
    expect(f).toMatchObject({ since: 36, counted: true, time: 7500, tries: 20, wins: 8, undos: 5, shapes: 60, favourite: { ink: 'rope', now: 9, of: 13 }, toughest: { number: 3, tries: 17 } });
    // The one that was won meanwhile, and the one that is no more, don't stand.
    expect(f.standing).toMatchObject({ number: 5, tries: 6 });
    expect(f.ends).toEqual([
      { cause: 'egg', times: 7 },
      { cause: 'fox', times: 3 },
    ]);
    expect(f.days.map((d) => d.seconds)).toEqual([...Array(9).fill(null), 600, 0, 0, 300, 60]);
  });

  it('read well', () => {
    expect([10, 60, 125, 3600, 3660, 12_240, 720_060].map((s) => timeText(s).replaceAll('\u00a0', ' '))).toEqual(['under a minute', '1 minute', '2 minutes', '1 hour', '1 h 1 min', '3 h 24 min', '200 hours']);
    expect([1, 40, 60, 125, 720, 2999, 3000, 7600].map(inkText)).toEqual([
      'As long as one hen.',
      'As long as 50 hens in a row, beak to tail.',
      'From the barn to the pond and back.',
      'From the barn to the pond and back twice.',
      'From the barn to the pond and back 12 times.',
      'From the barn to the pond and back 49 times.',
      'Round the whole farm twice.',
      'Round the whole farm 5 times.',
    ]);
    const now = new Date(2027, 11, 30);
    expect(sinceText(5, 20, now)).toBe('26 December');
    expect(sinceText(5, dayOf(now), now)).toBe('26 December 2026');
    expect(dayText({ day: 4, seconds: 600, wins: 1 }, 5)).toBe('Yesterday: 10 minutes, 1 win');
    expect(dayText({ day: 5, seconds: 0, wins: 0 }, 5)).toBe('Today: nothing so far');
    expect(dayText({ day: 1, seconds: null, wins: 0 }, 5)).toBe('22 December: not counted yet');
  });
});

describe('the page', () => {
  const page = () => renderToStaticMarkup(createElement(TallyBoard, { onBack: () => {}, onChapter: () => {}, onBegin: () => {} })).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('asks a new player in, without a single nought', () => {
    const text = page();
    expect(text).toContain('Draw the first line');
    expect(text).not.toMatch(/\b0\b|Start counting again/);
  });

  it('tells what was saved and what is counted from now on apart', () => {
    device.set('chicken-scratch.progress.v1', JSON.stringify({ nudge: { stars: 2, time: 4.25, shapes: 1 } }));
    expect(page()).toMatch(/Quickest win 4\.\d s .*From here on Time played, tries/);
    addStats({ counts: { time: 200, tries: 3, wins: 1, 'end.fox': 2 } });
    const text = page();
    expect(text).toMatch(/Since today .*Time played 3 minutes .*Wins 1 in 3 tries .*The fox got there first : 2/);
    // A chart of one day would be mostly question marks.
    expect(text).not.toContain('The last two weeks');
    addStats({ counts: { time: 700, wins: 2 } }, dayOf(new Date()) - 1);
    expect(page()).toMatch(/The last two weeks You played for 15 minutes on 2 days, and 11 minutes on the busiest\. .*Yesterday: 11 minutes, 2 wins \(the most\) Today: 3 minutes, 1 win/);
    expect(text).not.toMatch(/NaN|undefined|Infinity|Taken back|Favourite/);
  });
});
