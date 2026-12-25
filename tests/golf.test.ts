import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { begin, cleanBook, comeBack, giveUp, goBack, holeOut, isOver, loadBook, practised, saveBook, teeOff, type GolfBook } from '../src/fair/golf/book';
import { golfBest } from '../src/fair/golf/best';
import { COURSES } from '../src/fair/golf/courses';
import { COURSE_NAMES, HOLES, against, inkText, mostOf, parOf, parTo, scoreOf, sum, tenths, termOf, type CourseId } from '../src/fair/golf/score';
import { cardText } from '../src/fair/golf/share';
import { SOLUTIONS } from '../src/fair/golf/solutions';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import type { LevelDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { replay } from './replay';

const HOLES_BY_ID: Array<[string, LevelDef, CourseId, number]> = (Object.keys(COURSES) as CourseId[]).flatMap((course) =>
  COURSES[course].map((level, i): [string, LevelDef, CourseId, number] => [`${level.id} ${level.title}`, level, course, i]),
);

describe('the courses', () => {
  it('are nine holes each, with names of their own', () => {
    expect(Object.keys(COURSES)).toEqual(Object.keys(COURSE_NAMES));
    for (const holes of Object.values(COURSES)) expect(holes.map((h) => h.hole)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const all = HOLES_BY_ID.map(([, level]) => level);
    const others = new Set(LEVELS.map((l) => l.title));
    expect(new Set(all.map((l) => l.title)).size).toBe(all.length);
    for (const { title, id } of all) {
      expect(others.has(title), title).toBe(false);
      expect(LEVELS.some((l) => l.id === id)).toBe(false);
    }
    expect(Object.keys(SOLUTIONS)).toEqual(all.map((l) => l.id));
  });
});

describe.each(HOLES_BY_ID)('%s', (_name, level, course, hole) => {
  const par = parOf(course, hole);

  it('has a solution within par', () => {
    const { game, drawable } = replay(level, SOLUTIONS[level.id]);
    expect(drawable, 'every stroke of the solution can be drawn').toBe(true);
    expect(game.status).toBe('won');
    expect(tenths(game.bonus!.ink)).toBeLessThanOrEqual(par);
  });

  it('does not play itself, nor with the first dot that comes to mind', () => {
    // Out of the way, over the hen, and over the nest.
    const hen = level.pieces.find((p) => p.id === 'hen')!;
    const nest = level.pieces.find((p) => p.id === 'nest')!;
    const dots: Vec[] = [[9.8, 13.8], [hen.x, hen.y + 1], [hen.x - 0.4, hen.y + 1.5], [hen.x, 13.5], [nest.x, nest.y + 3]];
    for (const dot of dots) {
      const game = new Game(level);
      if (!game.drawShape([dot])) continue;
      for (let i = 0; i < 15 * 60 && !['won', 'lost'].includes(game.status); i++) game.step();
      expect(game.status, `a dot at ${dot}`).not.toBe('won');
    }
  });

  it('says what it is about', () => {
    expect(level.hint.length).toBeGreaterThan(10);
    expect(par % 5).toBe(0);
  });
});

describe('a hole', () => {
  const level = COURSES.front[0];
  const play = (game: Game) => {
    for (const { points } of SOLUTIONS[level.id]) game.drawShape(points);
    for (let i = 0; i < 15 * 60 && game.status !== 'won'; i++) game.step();
  };

  it('gives the ink of an undone shape back', () => {
    const attempt = new Attempt(level);
    attempt.drawShape([[9, 12], [9.5, 12]]);
    for (let i = 0; i < 30; i++) attempt.step();
    expect(attempt.inkSpent).toBeGreaterThan(0.4);
    const back = new Rewinder().undo(attempt)!;
    expect(back.inkSpent).toBe(0);
    play(back);
    const straight = new Attempt(level);
    play(straight);
    expect(back.status).toBe('won');
    expect(back.bonus!.ink).toBeCloseTo(straight.bonus!.ink, 9);
  });

  it('is shown again just as it went', () => {
    const attempt = new Attempt(level);
    play(attempt);
    const again = new Playback(attempt);
    for (let i = 0; i < 15 * 60 && again.status !== 'won'; i++) again.step();
    expect(again.status).toBe('won');
    expect(again.time).toBe(attempt.time);
    expect(again.bonus!.ink).toBe(attempt.bonus!.ink);
  });
});

describe('the score', () => {
  it('is the ink, half a metre for going back, and never more than twice par', () => {
    expect(scoreOf(17, 0, 20)).toBe(17);
    expect(scoreOf(17, 2, 20)).toBe(27);
    expect(scoreOf(17, 9, 20)).toBe(40);
    expect(mostOf(25)).toBe(50);
    expect(inkText(24)).toBe('2.4\u00a0m');
  });

  it('has a word for everything', () => {
    const words = (par: number, ...scores: number[]) => scores.map((s) => termOf(s, par));
    expect(words(20, 3, 4, 10, 11, 15, 16, 20, 21, 25, 26, 40)).toEqual(['ace', 'eagle', 'eagle', 'birdie', 'birdie', 'par', 'par', 'bogey', 'bogey', 'double', 'double']);
    expect(against(24, 30)).toBe('0.6\u00a0m under par');
    expect(against(31, 30)).toBe('0.1\u00a0m over par');
    expect(against(30, 30)).toBe('on par');
  });

  it('adds up over a course', () => {
    for (const course of Object.keys(COURSE_NAMES) as CourseId[]) {
      expect(parTo(course)).toBe(sum(Array.from({ length: HOLES }, (_, i) => parOf(course, i))));
      expect(parTo(course, 2)).toBe(parOf(course, 0) + parOf(course, 1));
      expect(parTo(course, 0)).toBe(0);
    }
  });

  it('can be told to a friend', () => {
    const scores = Array.from({ length: HOLES }, (_, i) => parOf('front', i) - 5);
    expect(cardText('front', scores)).toMatch(/^Ink golf, front paddock: \d+\.\d\sm, 4\.5\sm under par\.\n(\u{1F424}){9}\n/u);
  });
});

describe('a round', () => {
  const empty = cleanBook(null);
  const holesOut = (book: GolfBook, ...inks: number[]) => inks.reduce((b, ink) => holeOut(b, 'front', ink), book);

  it('goes from hole to hole, and starts each with a clean slate', () => {
    let book = teeOff(empty, 'front');
    book = begin(book, 'front');
    expect(begin(book, 'front')).toBe(book);
    book = goBack(book, 'front', true);
    expect(book.rounds.front).toEqual({ scores: [], fines: 1, begun: true });
    book = holeOut(book, 'front', 10);
    expect(book.rounds.front).toEqual({ scores: [15], fines: 0, begun: false });
    expect(book.holes.front[0]).toBe(15);
    expect(book.rounds.back).toBeUndefined();
  });

  it('counts leaving a hole with ink on the board as starting it again', () => {
    const fresh = teeOff(empty, 'front');
    expect(comeBack(fresh, 'front')).toBe(fresh);
    const back = comeBack(begin(fresh, 'front'), 'front');
    expect(back.rounds.front).toEqual({ scores: [], fines: 1, begun: false });
    expect(comeBack(back, 'front')).toBe(back);
  });

  it('takes twice par for a hole that is given up, which is no record', () => {
    const book = giveUp(teeOff(empty, 'front'), 'front');
    expect(book.rounds.front!.scores).toEqual([mostOf(parOf('front', 0))]);
    expect(book.holes.front[0]).toBeNull();
  });

  it('is kept as the best when it is', () => {
    const first = holesOut(teeOff(empty, 'front'), ...Array(8).fill(12));
    expect(first.best.front).toBeUndefined();
    const done = holeOut(first, 'front', 12);
    expect(isOver(done.rounds.front!)).toBe(true);
    expect(done.best.front).toEqual(Array(9).fill(12));
    expect(holesOut(teeOff(done, 'front'), ...Array(9).fill(13)).best).toEqual(done.best);
    const better = holesOut(teeOff(done, 'front'), 9, ...Array(8).fill(12));
    expect(sum(better.best.front!)).toBe(105);
    expect(better.holes.front.slice(0, 2)).toEqual([9, 12]);
  });

  it('is not touched by practice', () => {
    const book = practised(teeOff(empty, 'front'), 'front', 4, 11);
    expect(book.rounds.front!.scores).toEqual([]);
    expect(book.holes.front[4]).toBe(11);
    expect(practised(book, 'front', 4, 12)).toBe(book);
  });
});

describe('the store', () => {
  const shelf = new Map<string, string>();
  beforeEach(() => {
    shelf.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('gives back what was saved, and the hub its line', () => {
    expect(golfBest()).toBeNull();
    let book = begin(holeOut(teeOff(loadBook(), 'back'), 'back', 14), 'back');
    saveBook(book);
    expect([...shelf.keys()]).toEqual(['chicken-scratch.golf.v1']);
    expect(loadBook()).toEqual(book);
    expect(golfBest()).toBe('A round is under way');
    for (let i = 1; i < HOLES; i++) book = holeOut(book, 'back', parOf('back', i));
    saveBook(book);
    expect(golfBest()).toBe(`Best round: ${inkText(sum(book.best.back!))}, ${against(14, parOf('back', 0))}`);
  });

  it('reads nonsense as nothing', () => {
    const none = cleanBook(null);
    for (const junk of ['{', '[]', '7', '"x"', '{"rounds":7,"best":{"front":"x"},"holes":{"front":{"0":3}}}']) {
      shelf.set('chicken-scratch.golf.v1', junk);
      expect(loadBook(), junk).toEqual(none);
    }
    const odd = cleanBook({
      rounds: { front: { scores: [10, -3] }, back: { scores: [12], fines: -4, begun: 'yes' }, moon: { scores: [] } },
      best: { front: [1, 2, 3], back: Array(9).fill(20) },
      holes: { front: [10, 2.5, 'x', null, 1e9], back: 3 },
    });
    expect(odd.rounds).toEqual({ back: { scores: [12], fines: 0, begun: false } });
    expect(odd.best).toEqual({ back: Array(9).fill(20) });
    expect(odd.holes.front).toEqual([10, null, null, null, null, null, null, null, null]);
  });
});
