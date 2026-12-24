import { describe, expect, it } from 'vitest';
import { cleanLog, dateText, dayOf, streakOf, weekTo, weekdayText, withWin, type DailyLog } from '../src/game/daily/calendar';
import { ROWS, dailyLevel, isDaily, levelOf } from '../src/game/daily/rows';
import { mirrored, nameOf, noteOf, twisted } from '../src/game/daily/twist';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { SOLUTIONS } from '../src/game/solutions/daily';
import type { Result, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { Playback } from '../src/game/playback';
import { boast, fileName } from '../src/share/words';
import { replay } from './replay';

const byId = (id: string) => LEVELS.find((l) => l.id === id)!;
const win = (stars: 1 | 2 | 3 = 3, time = 4, shapes = 1): Result => ({ stars, time, shapes, underTime: true, underShapes: true });

describe('the table of daily puzzles', () => {
  it('is made of whole weeks, each row from a level that exists, with a solution', () => {
    expect(ROWS.length).toBeGreaterThanOrEqual(60);
    expect(ROWS.length % 7).toBe(0);
    for (const { base } of ROWS) expect(byId(base), base).toBeDefined();
    expect(Object.keys(SOLUTIONS)).toEqual(ROWS.map((_, i) => levelOf(i).id));
    expect(Object.keys(SOLUTIONS).every(isDaily)).toBe(true);
    expect(LEVELS.some((l) => isDaily(l.id))).toBe(false);
  });

  it('never has the same puzzle twice, the same level within three weeks, or the same twist two days running', () => {
    const keys = ROWS.map(({ base, twist }) => `${base} ${JSON.stringify(twist)}`);
    expect(new Set(keys).size).toBe(keys.length);
    ROWS.forEach(({ base, twist }, i) => {
      for (let n = 1; n <= 21; n++) expect(ROWS[(i + n) % ROWS.length].base, `rows ${i} and ${i + n}`).not.toBe(base);
      expect(nameOf(ROWS[(i + 1) % ROWS.length].twist), `rows ${i} and ${i + 1}`).not.toBe(nameOf(twist));
    });
  });

  it('is the same on the same day, and starts again after the last row', () => {
    expect(dailyLevel(3)).toEqual(levelOf(3));
    expect(dailyLevel(ROWS.length + 3)).toEqual(levelOf(3));
    expect(dailyLevel(-1)).toEqual(levelOf(ROWS.length - 1));
  });
});

describe.each(ROWS.map((row, i) => [`${i + 1}: ${row.base}, ${nameOf(row.twist)}`, i] as const))('daily %s', (_name, i) => {
  const level = levelOf(i);

  it('is solved by its scripted solution, for three stars', () => {
    const { game, drawable } = replay(level, SOLUTIONS[level.id]);
    expect(drawable, 'every stroke of the solution can be drawn').toBe(true);
    expect(game.status).toBe('won');
    expect(game.result().stars).toBe(3);
  });

  it('does not solve itself', () => {
    const row = (y: number) => Array.from({ length: 48 }, (_, k): Vec => [0.3 + k * 0.2, y]);
    const spots = [...row(13), [0.3, 0.3] as Vec, ...Array.from({ length: 12 }, (_, k) => row(12 - k)).flat()];
    const corner = spots.find((p) => new Game(level).beginStroke(p))!;
    const { game } = replay(level, [{ at: 0, points: [corner] }], 12);
    expect(game.time, 'the clock started').toBeGreaterThan(0);
    expect(game.status).not.toBe('won');
  });

  it('says what is different', () => {
    expect(level.intro).toBe(noteOf(ROWS[i].twist));
    expect(level.intro).not.toBe('');
    expect(level.hint.length).toBeGreaterThan(10);
    expect(level.bonus ?? level.guide ?? level.pinGuide).toBeUndefined();
  });
});

describe('twists', () => {
  it('leave the level itself alone', () => {
    const before = JSON.stringify(byId('yard-headwind'));
    twisted(byId('yard-headwind'), { mirror: true, egg: true, wire: { x: 0, y: 0, w: 1, h: 1 } });
    expect(JSON.stringify(byId('yard-headwind'))).toBe(before);
  });

  it('mirror everything that has a side', () => {
    const level = mirrored(byId('nudge'));
    expect(level.goal).toBe('Make the hen touch the left wall.');
    expect(level.win).toContainEqual({ type: 'touch', a: 'ball', b: 'leftWall' });
    // What any other text calls left or right would now be wrong.
    for (const l of LEVELS) for (const text of [mirrored(l).goal, l.lost ?? '']) expect(text, l.id).not.toMatch(/\b(left|right)(-hand)?\b(?! wall)/);
    const fan = byId('yard-windbreak').pieces.find((p) => p.wind)!;
    const flipped = mirrored(byId('yard-windbreak')).pieces.find((p) => p.wind)!;
    expect(flipped.x).toBeCloseTo(10 - fan.x);
    expect(Math.cos((flipped.angle! * Math.PI) / 180)).toBeCloseTo(-Math.cos(((fan.angle ?? 0) * Math.PI) / 180));
    const [zone] = mirrored({ ...byId('nudge'), zones: [{ id: 'z', x: 3, y: 1, w: 2, h: 1 }] }).zones!;
    expect(zone.x).toBe(7);
  });

  it('turn the hen into an egg, words and all', () => {
    const level = twisted(byId('yard-windbreak'), { egg: true });
    expect(level.pieces.find((p) => p.id === 'hen')).toMatchObject({ skin: 'egg', fragile: 5 });
    expect(level.goal).toBe('Keep the egg on its perch for 5 seconds.');
    expect(level.lost).toBe('The egg was blown off its perch.');
  });

  it('put more wire up, and say so', () => {
    const level = twisted(byId('guard'), { wire: { x: 0, y: 5, w: 10, h: 9 } });
    expect(level.goal).toBe('Keep the hay bale off the floor for 5 seconds. No drawing behind the chicken wire.');
    expect(new Game(level).beginStroke([1, 6])).toBe(false);
  });

  it('are named in a few words', () => {
    expect(nameOf({ ink: 'ice', mirror: true })).toBe('Ice ink only, mirror image');
    expect(nameOf({ inkLimit: 1 })).toBe('Just 1 metre of ink');
  });
});

describe('dots only', () => {
  const level = twisted(byId('reach'), { dots: true });

  it('makes a dot of any line, and undo and replay know it', () => {
    const attempt = new Attempt(level);
    expect(attempt.drawShape([[1, 9], [4, 9]])).toBe(true);
    attempt.drawShape([[6, 9]]);
    for (let i = 0; i < 60; i++) attempt.step();
    expect(attempt.drawn.map((d) => d.points.length)).toEqual([1, 1]);
    const undone = new Rewinder().undo(attempt)!;
    expect(undone.drawn.map((d) => d.points.length)).toEqual([1]);
    const again = new Playback(attempt);
    // The replay takes a moment to draw each line first.
    while (again.steps < attempt.steps) again.step();
    expect(again.drawn.map((d) => d.body.getPosition())).toEqual(attempt.drawn.map((d) => d.body.getPosition()));
  });
});

describe('hints for a daily', () => {
  it('lead through its own solution', () => {
    const i = ROWS.findIndex((r) => r.twist.mirror && !byId(r.base).pins && SOLUTIONS[`daily:${ROWS.indexOf(r) + 1}`].length === 1);
    const level = levelOf(i);
    const plan = planOf(level, SOLUTIONS[level.id]);
    const attempt = new Attempt(level);
    expect(todo(plan, attempt)).toEqual({ type: 'draw', at: 0 });
    attempt.drawShape(plan[0].points);
    expect(todo(plan, attempt).type).toBe('restart');
  });
});

describe('which day it is', () => {
  it('goes by the calendar on the wall, from midnight to midnight', () => {
    const day = dayOf(new Date(2026, 11, 24, 0, 0, 0));
    expect(day).toBe(3);
    expect(dayOf(new Date(2026, 11, 24, 23, 59, 59))).toBe(day);
    expect(dayOf(new Date(2026, 11, 25, 0, 0, 0))).toBe(day + 1);
    // Through both changes of the clocks, wherever the tests are run.
    for (let i = 0; i < 400; i++) expect(dayOf(new Date(2026, 11, 21 + i, 12))).toBe(i);
  });

  it('has names for the days', () => {
    expect(dateText(3)).toBe('24 December');
    expect(weekdayText(0)).toBe('Mon');
    expect(weekdayText(-1)).toBe('Sun');
  });
});

describe('the streak', () => {
  const empty: DailyLog = { days: {}, longest: 0 };
  const after = (...wins: Array<[day: number, late?: boolean]>) => wins.reduce((log, [day, late = false]) => withWin(log, day, win(), late), empty);

  it('counts days in a row, and lasts until the day after is over', () => {
    const log = after([4], [5], [6]);
    expect(streakOf(log, 6)).toBe(3);
    expect(streakOf(log, 7)).toBe(3);
    expect(streakOf(log, 8)).toBe(0);
    expect(log.longest).toBe(3);
  });

  it('begins again after a gap, and remembers the longest', () => {
    const log = after([4], [5], [6], [8]);
    expect(streakOf(log, 8)).toBe(1);
    expect(log.longest).toBe(3);
  });

  it('does not count a puzzle that was made up for later', () => {
    const log = after([4], [6], [5, true]);
    expect(streakOf(log, 6)).toBe(1);
    expect(weekTo(log, 6).map((d) => d.done)).toEqual([false, false, false, false, true, true, true]);
    // Solving it again late takes nothing away from a day that counted.
    expect(streakOf(after([5], [6], [5, true]), 6)).toBe(2);
  });

  it('survives a clock that is set back and put right again', () => {
    const log = after([4], [5], [6], [2], [7]);
    expect(streakOf(log, 7)).toBe(4);
    expect(streakOf(after([4], [5], [6]), 5)).toBe(2);
  });

  it('keeps the best run of each day', () => {
    const log = withWin(withWin(empty, 3, win(2, 5, 2), false), 3, win(1, 4, 3), false);
    expect(log.days[3]).toEqual({ stars: 2, time: 4, shapes: 2 });
  });

  it('takes nothing on trust from the store', () => {
    for (const junk of [null, 7, 'x', [], { days: 3, longest: -1 }, { days: [1], longest: 'many' }]) expect(cleanLog(junk)).toEqual(empty);
    const good = { stars: 3, time: 2.5, shapes: 1 };
    const days = { 3: { ...good, extra: 1 }, 4: { ...good, stars: 9 }, 5: { ...good, time: null }, 6: { ...good, late: true }, x: good, 7: null };
    expect(cleanLog({ days, longest: 12 })).toEqual({ days: { 3: good, 6: { ...good, late: true } }, longest: 12 });
    const log = after([4], [5, true]);
    expect(cleanLog(JSON.parse(JSON.stringify(log)))).toEqual(log);
  });
});

describe('sharing a daily', () => {
  it('gives the date and the stars, but not the level', () => {
    const text = boast({ result: win(3, 2.34, 1), title: 'Shoo', daily: dateText(3) });
    expect(text).toBe('I solved the daily puzzle for 24 December in Chicken Scratch: 3 stars with 1 shape in 2.3 s. https://pinardy.github.io/chicken-scratch/');
    expect(fileName(undefined, dateText(3))).toBe('chicken-scratch-daily-24-december.png');
  });
});
