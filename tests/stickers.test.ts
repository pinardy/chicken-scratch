import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StickerArt from '../src/components/stickers/StickerArt';
import { MEDALS } from '../src/fair/chain/medals';
import { loadChain, saveChain, withScore } from '../src/fair/chain/store';
import { saveClimb } from '../src/fair/climb/best';
import { solvedTogether } from '../src/fair/duo/best';
import { LIVES, STAGES, newRun, type Run } from '../src/fair/gauntlet/run';
import { cleanBook as cleanGauntlet, saveBook as saveGauntlet } from '../src/fair/gauntlet/store';
import { loadBook as loadGolf, saveBook as saveGolf } from '../src/fair/golf/book';
import { HOLES, parOf } from '../src/fair/golf/score';
import { cleanLog as cleanDaily, saveLog, withWin } from '../src/game/daily/calendar';
import { LEGS, STOPS } from '../src/game/journey';
import { LEVELS, SECTIONS, sectionOf } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { saveProgress, type Progress } from '../src/game/storage';
import type { Result, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { mischiefOf, talliesOf, winFeats } from '../src/stickers/feats';
import { award, backdate, dueFor } from '../src/stickers/judge';
import { BUTTS, CRAMP, HOARD, MANY_SHAPES, MANY_UNDOS, PAGES, QUICK, STICKERS, TOYS } from '../src/stickers/list';
import { loadSaved, ofProgress, type Saved } from '../src/stickers/saved';
import { Sitting } from '../src/stickers/sitting';
import {
  STICKERS_IN_ALL,
  addTallies,
  cleanStickers,
  earnStickers,
  mergeStickers,
  nudgeStickers,
  reloadStickers,
  seenStickers,
  stickerLog,
  stickerNews,
  subscribeStickers,
  takeStickerNews,
  type Tallies,
} from '../src/stickers/store';
import { settle, sight } from '../src/stickers/watch';

/** The rows of the barn that have levels. A chapter that is still being built has none, and is no row yet. */
const ROWS = SECTIONS.filter((s) => LEVELS.some((l) => sectionOf(l) === s.id)).length;
import { act, isDue } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

const KEY = 'chicken-scratch.stickers.v1';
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
  reloadStickers();
  takeStickerNews();
});
afterEach(() => vi.unstubAllGlobals());

const level = (id: string) => LEVELS.find((l) => l.id === id)!;
const DOT = (x: number, y: number, at = 0): ScriptedShape => ({ at, points: [[x, y]] });

/** Play a script on an attempt, as tests/replay.ts does on a bare game. With `on` it goes on after the level is over. */
function play(id: string, script: ScriptedShape[], seconds = 30, on = false, game = new Attempt(level(id))): Attempt {
  const pending = [...script];
  const over = () => !on && (game.status === 'won' || game.status === 'lost');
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

/** The level's own solution, which wins. */
function solve(id: string): { game: Attempt; result: Result } {
  const game = play(id, SOLUTIONS[id]);
  expect(game.status, id).toBe('won');
  return { game, result: game.result() };
}

const NO_TALLIES: Tallies = { kernels: 0, burrows: 0, splashes: 0, ink: 0 };
const NOTHING: Saved = {
  solved: 0,
  bossStars: 0,
  rows: 0,
  rowsInAll: ROWS,
  sweeps: 0,
  firstLeg: false,
  journey: false,
  dailies: 0,
  streak: 0,
  ownLevel: false,
  booths: 0,
  boothsInAll: 6,
  golfRound: false,
  golfUnderPar: false,
  gauntletClean: false,
  chainGold: false,
  climb: 0,
  duo: false,
};

describe('the stickers there are', () => {
  it('are as many as the barn says, each with a name, a page, a way to earn it and a picture of its own', () => {
    expect(STICKERS).toHaveLength(STICKERS_IN_ALL);
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
    expect(new Set(STICKERS.map((s) => s.name)).size).toBe(STICKERS.length);
    const pictures = new Set<string>();
    for (const s of STICKERS) {
      expect(PAGES.some((p) => p.id === s.page), s.id).toBe(true);
      expect(s.how, s.id).toMatch(/^[A-Z].*\.$/);
      // What the store would throw out as rubbish can't be kept.
      expect(cleanStickers({ earned: [s.id] }).earned, s.id).toEqual([s.id]);
      const picture = renderToStaticMarkup(createElement(StickerArt, { id: s.id, on: true }));
      expect(picture, s.id).toMatch(/<g class="sticker-motif"[^>]*><[a-z]/);
      pictures.add(picture);
    }
    expect(pictures.size).toBe(STICKERS.length);
    for (const page of PAGES) expect(STICKERS.filter((s) => s.page === page.id).length, page.id).toBeGreaterThanOrEqual(6);
  });

  it('go by one thing each: what is saved, a running total, or something done there and then', () => {
    for (const s of STICKERS) expect(Number(Boolean(s.proof)) + Number(Boolean(s.tally)), s.id).toBeLessThanOrEqual(1);
    // Only one that counts something has a "so far", and it counts up to where the rule is met.
    for (const s of STICKERS.filter((x) => x.soFar)) {
      expect(s.proof, s.id).toBeDefined();
      const [, of] = s.soFar!(NOTHING);
      expect(of, s.id).toBeGreaterThan(0);
    }
  });

  it('keep a few to themselves until they are earned, and show those as a question mark', () => {
    const secrets = STICKERS.filter((s) => s.secret);
    expect(secrets.map((s) => s.id).sort()).toEqual(['art-thief', 'balloon', 'cramp', 'encore', 'kitchen-sink', 'undo-stars']);
    for (const s of secrets) {
      const dark = renderToStaticMarkup(createElement(StickerArt, { id: s.id, on: false }));
      expect(dark, s.id).toContain('?');
      expect(dark, s.id).not.toContain('sticker-motif');
      expect(renderToStaticMarkup(createElement(StickerArt, { id: s.id, on: true })), s.id).toContain('sticker-motif');
    }
    // One that is no secret shows what it will be, as an outline.
    expect(renderToStaticMarkup(createElement(StickerArt, { id: 'first-win', on: false }))).toContain('sticker-motif');
  });

  it('ask for nothing that takes luck or losing', () => {
    for (const s of STICKERS) expect(s.how.toLowerCase(), s.id).not.toMatch(/\b(lose|lost|fail|break an egg|times in a row)\b/);
  });
});

describe('stickers that what is saved proves', () => {
  /** For each: the least that earns it, and the most that still doesn't. */
  const CASES: Record<string, [earns: Partial<Saved>, not: Partial<Saved>]> = {
    'first-win': [{ solved: 1 }, {}],
    'first-daily': [{ dailies: 1 }, { solved: 9 }],
    'first-fair': [{ booths: 1 }, { solved: 9 }],
    'own-level': [{ ownLevel: true }, { solved: 9 }],
    'leg-one': [{ firstLeg: true }, { solved: 9 }],
    'boss-stars': [{ bossStars: 5 }, { bossStars: 4, solved: 99 }],
    clubhouse: [{ golfRound: true }, { booths: 5 }],
    'under-par': [{ golfRound: true, golfUnderPar: true }, { golfRound: true }],
    unscathed: [{ gauntletClean: true }, { booths: 5 }],
    gold: [{ chainGold: true }, { booths: 5 }],
    clouds: [{ climb: 100 }, { climb: 99 }],
    company: [{ duo: true }, { booths: 4 }],
    'grand-tour': [{ booths: 6 }, { booths: 5 }],
    roost: [{ journey: true }, { firstLeg: true }],
    week: [{ streak: 7 }, { streak: 6, dailies: 300 }],
    rows: [{ rows: ROWS }, { rows: ROWS - 1 }],
    sweep: [{ sweeps: 1 }, { solved: 300, rows: ROWS }],
  };

  it('has a case here for every one of them', () => {
    expect(Object.keys(CASES).sort()).toEqual(
      STICKERS.filter((s) => s.proof)
        .map((s) => s.id)
        .sort(),
    );
  });

  it('gives nothing to somebody who has done nothing', () => {
    expect(dueFor(NOTHING, NO_TALLIES)).toEqual([]);
  });

  it.each(Object.entries(CASES))('%s is earned when it should be, and not before', (id, [earns, not]) => {
    expect(dueFor({ ...NOTHING, ...earns }, NO_TALLIES)).toContain(id);
    expect(dueFor({ ...NOTHING, ...not }, NO_TALLIES)).not.toContain(id);
  });

  it('counts the booths that there are, so a new one is part of the grand tour', () => {
    expect(dueFor({ ...NOTHING, booths: 5 }, NO_TALLIES)).not.toContain('grand-tour');
  });
});

describe('what the saved progress proves', () => {
  const three = { stars: 3, time: 1, shapes: 1 };
  const one = { stars: 1, time: 99, shapes: 9 };
  const all = (ids: readonly string[], best = one): Progress => Object.fromEntries(ids.map((id) => [id, best]));

  it('is nothing for an empty book, and for a broken one', () => {
    expect(loadSaved()).toEqual(NOTHING);
    for (const key of ['progress', 'daily', 'golf', 'gauntlet', 'chain', 'climb', 'duo', 'my-levels']) device.set(`chicken-scratch.${key}.v1`, '{"oops');
    expect(loadSaved()).toEqual(NOTHING);
    for (const key of ['progress', 'daily', 'golf', 'gauntlet', 'chain', 'climb', 'duo', 'my-levels']) device.set(`chicken-scratch.${key}.v1`, '[[1,null,"x"]]');
    expect(loadSaved()).toEqual(NOTHING);
  });

  it('counts levels, rows and bosses', () => {
    expect(ofProgress({})).toMatchObject({ solved: 0, rows: 0, sweeps: 0, bossStars: 0, rowsInAll: ROWS });
    expect(ofProgress({ 'first-drop': one })).toMatchObject({ solved: 1, rows: 1, sweeps: 0 });
    // A level that is not in the game counts for nothing, nor do words that every object knows.
    expect(ofProgress({ 'no-such-level': three, constructor: three } as Progress)).toMatchObject({ solved: 0, rows: 0 });
    const row = LEVELS.filter((l) => sectionOf(l) === sectionOf(LEVELS[0])).map((l) => l.id);
    expect(ofProgress(all(row, three)).sweeps).toBe(1);
    expect(ofProgress({ ...all(row, three), [row[1]]: { ...three, stars: 2 } }).sweeps).toBe(0);
    const everyRow = [...new Map(LEVELS.map((l) => [sectionOf(l), l.id])).values()];
    expect(ofProgress(all(everyRow))).toMatchObject({ rows: ROWS, rowsInAll: ROWS });
    expect(ofProgress(all(everyRow.slice(1))).rows).toBe(ROWS - 1);
    const bosses = LEVELS.filter((l) => l.boss).map((l) => l.id);
    expect(ofProgress(all(bosses.slice(0, 5), three)).bossStars).toBe(5);
    expect(ofProgress({ ...all(bosses.slice(0, 4), three), [bosses[4]]: { ...three, stars: 2 } }).bossStars).toBe(4);
  });

  it('knows the first leg of the journey from all of it', () => {
    const first = LEGS[0].stops;
    expect(ofProgress(all(first))).toMatchObject({ firstLeg: true, journey: false });
    expect(ofProgress(all(first.slice(1)))).toMatchObject({ firstLeg: false, journey: false });
    expect(ofProgress(all(STOPS))).toMatchObject({ firstLeg: true, journey: true });
    expect(ofProgress(all(STOPS.slice(0, -1))).journey).toBe(false);
  });

  it('reads the daily puzzle, the fairground and the workshop through their own stores', () => {
    saveProgress({ 'first-drop': one });
    const win: Result = { time: 5, shapes: 1, stars: 2, underTime: true, underShapes: false };
    let days = cleanDaily(null);
    for (let day = 100; day < 107; day++) days = withWin(days, day, win, false);
    saveLog(days);
    expect(loadSaved()).toMatchObject({ solved: 1, dailies: 7, streak: 7, booths: 0 });

    const pars = Array.from({ length: HOLES }, (_, hole) => parOf('front', hole));
    saveGolf({ ...loadGolf(), best: { front: pars } });
    expect(loadSaved()).toMatchObject({ golfRound: true, golfUnderPar: false, booths: 1 });
    saveGolf({ ...loadGolf(), best: { front: pars.map((par, i) => par - (i ? 0 : 1)) } });
    expect(loadSaved().golfUnderPar).toBe(true);

    const run = (lives: number, passed = STAGES): Run => ({ ...newRun(['a', 'b', 'c', 'd', 'e'], 300), lives, passed, used: Array.from({ length: passed }, () => 10) });
    saveGauntlet({ ...cleanGauntlet(null), runs: { random: run(LIVES - 1) }, best: { passed: STAGES, ink: 50, lives: LIVES - 1 } });
    expect(loadSaved()).toMatchObject({ gauntletClean: false, booths: 2 });
    saveGauntlet({ ...cleanGauntlet(null), runs: { random: run(LIVES, STAGES - 1) }, best: { passed: STAGES - 1, ink: 50, lives: LIVES } });
    expect(loadSaved().gauntletClean).toBe(false);
    saveGauntlet({ ...cleanGauntlet(null), runs: { random: run(LIVES) }, best: { passed: STAGES, ink: 50, lives: LIVES } });
    expect(loadSaved().gauntletClean).toBe(true);

    const line: Vec[] = [[1, 1], [2, 2]];
    saveChain(withScore(loadChain(), 'knock', MEDALS.knock[2] - 1, line));
    expect(loadSaved()).toMatchObject({ chainGold: false, booths: 3 });
    saveChain(withScore(loadChain(), 'knock', MEDALS.knock[2], line));
    expect(loadSaved().chainGold).toBe(true);

    saveClimb(99, 3);
    expect(loadSaved()).toMatchObject({ climb: 99, booths: 4 });
    saveClimb(100, 0);
    expect(loadSaved().climb).toBe(100);

    solvedTogether('meet', 1);
    expect(loadSaved()).toMatchObject({ duo: true, booths: 5, boothsInAll: 6 });

    device.set('chicken-scratch.rush.v1', JSON.stringify({ runs: {}, best: { short: { bosses: 5, time: 1200, par: 1000 } }, today: null }));
    expect(loadSaved()).toMatchObject({ booths: 6, boothsInAll: 6 });

    device.set('chicken-scratch.my-levels.v1', JSON.stringify({ levels: [{ id: 'a', code: 'x', at: 1 }] }));
    expect(loadSaved().ownLevel).toBe(false);
    device.set('chicken-scratch.my-levels.v1', JSON.stringify({ levels: [{ id: 'a', code: 'x', at: 1, solved: { rules: 'x', time: 4.2, shapes: 1 } }] }));
    expect(loadSaved().ownLevel).toBe(true);

    expect(dueFor(loadSaved(), NO_TALLIES).sort()).toEqual(['clouds', 'clubhouse', 'company', 'first-daily', 'first-fair', 'first-win', 'gold', 'grand-tour', 'own-level', 'under-par', 'unscathed', 'week'].sort());
  });
});

describe('stickers for a running total', () => {
  it.each(STICKERS.filter((s) => s.tally).map((s) => [s.id, ...s.tally!] as const))('%s comes with the last of them, and not one sooner', (id, tally, n) => {
    expect(dueFor(NOTHING, { ...NO_TALLIES, [tally]: n })).toEqual([id]);
    expect(dueFor(NOTHING, { ...NO_TALLIES, [tally]: n - 0.01 })).toEqual([]);
  });

  it('are four', () => {
    expect(STICKERS.filter((s) => s.tally).map((s) => s.id)).toEqual(['movie-night', 'rabbit-hole', 'splash', 'ink-mile']);
  });

  it('counts corn, burrows, splashes and ink off an attempt', () => {
    const corn = solve('popcorn-fuse').game;
    expect(talliesOf(corn)).toMatchObject({ kernels: 2, burrows: 0, splashes: 0 });
    expect(talliesOf(solve('burrow-hatch').game).burrows).toBe(1);
    expect(talliesOf(solve('pond-boat').game).splashes).toBe(1);
    // A line of 0.6 m, and a dot is no ink to speak of.
    expect(talliesOf(solve('first-drop').game).ink).toBeCloseTo(0.6, 5);
    expect(talliesOf(solve('tilt-maze').game).ink).toBe(0);
    expect(talliesOf(new Attempt(level('first-drop')))).toEqual(NO_TALLIES);
  });
});

describe('stickers for how a level is won', () => {
  it('on the dot: one dot and nothing else', () => {
    const { game, result } = solve('tilt-maze');
    expect(winFeats(game, result, 'barn', 0)).toContain('one-dot');
    const line = solve('first-drop');
    expect(winFeats(line.game, line.result, 'barn', 0)).not.toContain('one-dot');
    // Two dots are one too many.
    const two = play('tilt-maze', [DOT(0.4, 13.2), ...SOLUTIONS['tilt-maze']]);
    expect(two.status).toBe('won');
    expect(winFeats(two, two.result(), 'barn', 0)).not.toContain('one-dot');
  });

  it('short and sweet: a hard level, and no line over a metre', () => {
    const hard = solve('thrift-pass-it-on');
    expect(hard.game.level.difficulty).toBe('hard');
    expect(winFeats(hard.game, hard.result, 'barn', 0)).toContain('short-lines');
    // Short lines on an easy level.
    const easy = solve('first-drop');
    expect(winFeats(easy.game, easy.result, 'barn', 0)).not.toContain('short-lines');
    // A hard level with a long line.
    const long = solve('hole-in-one');
    expect(long.game.level.difficulty).toBe('hard');
    expect(winFeats(long.game, long.result, 'barn', 0)).not.toContain('short-lines');
  });

  it('in a blink: under a second and a half on the clock', () => {
    const quick = solve('yard-spring-corn');
    expect(quick.result.time).toBeLessThan(QUICK);
    expect(winFeats(quick.game, quick.result, 'barn', 0)).toContain('blink');
    // The first level as its hint has it: quick, and not that quick.
    const slow = solve('first-drop');
    expect(slow.result.time).toBeGreaterThanOrEqual(QUICK);
    expect(winFeats(slow.game, slow.result, 'barn', 0)).not.toContain('blink');
    expect(winFeats(quick.game, { ...quick.result, time: QUICK }, 'barn', 0)).not.toContain('blink');
    // On the same level, with the line right over the basket.
    const low = play('first-drop', [{ at: 0, points: [[4.7, 2.2], [5.3, 2.2]] }]);
    expect(low.status).toBe('won');
    expect(winFeats(low, low.result(), 'barn', 0)).toContain('blink');
  });

  it('to the last drop: the level\u2019s own pot run dry, which the gauntlet\u2019s pot is not', () => {
    const dry = solve('thrift-featherweight');
    expect(dry.game.inkOut).toBe(true);
    expect(winFeats(dry.game, dry.result, 'barn', 0)).toContain('last-drop');
    expect(winFeats(dry.game, dry.result, 'daily', 0)).toContain('last-drop');
    expect(winFeats(dry.game, dry.result, 'gauntlet', 0)).not.toContain('last-drop');
    const plenty = solve('thrift-chicken-feed');
    expect(plenty.game.inkOut).toBe(false);
    expect(winFeats(plenty.game, plenty.result, 'barn', 0)).not.toContain('last-drop');
    const none = solve('first-drop');
    expect(winFeats(none.game, none.result, 'barn', 0)).not.toContain('last-drop');
  });

  it('everything but the sink: twenty shapes in the win', () => {
    const { game, result } = solve('first-drop');
    expect(winFeats(game, { ...result, shapes: MANY_SHAPES }, 'barn', 0)).toContain('kitchen-sink');
    expect(winFeats(game, { ...result, shapes: MANY_SHAPES - 1 }, 'barn', 0)).not.toContain('kitchen-sink');
    // For real: nineteen dots out of the way, and then the line that does it.
    const dots = Array.from({ length: MANY_SHAPES - 1 }, (_, i) => DOT(0.4 + (i % 5) * 0.3, 0.4 + Math.floor(i / 5) * 0.3));
    const busy = play('first-drop', [...dots, ...SOLUTIONS['first-drop']]);
    expect(busy.status).toBe('won');
    expect(busy.result().shapes).toBe(MANY_SHAPES);
    expect(winFeats(busy, busy.result(), 'barn', 0)).toContain('kitchen-sink');
  });

  it('second thoughts: ten undos, and three stars all the same', () => {
    const { game, result } = solve('first-drop');
    expect(result.stars).toBe(3);
    expect(winFeats(game, result, 'barn', MANY_UNDOS)).toContain('undo-stars');
    expect(winFeats(game, result, 'barn', MANY_UNDOS - 1)).not.toContain('undo-stars');
    expect(winFeats(game, { ...result, stars: 2 }, 'barn', MANY_UNDOS)).not.toContain('undo-stars');
    // Where there are no stars to take, there is nothing to it.
    expect(winFeats(game, result, 'golf', MANY_UNDOS)).not.toContain('undo-stars');
  });

  it('gives a plain win nothing at all', () => {
    const { game, result } = solve('nudge');
    expect(winFeats(game, result, 'barn', 0)).toEqual([]);
    expect(mischiefOf(game)).toEqual([]);
  });
});

describe('stickers for mischief', () => {
  it('back to front: the notes of the tune the other way round', () => {
    // Three, one, five, one is the tune. The mole plays the ones; a dot on five and then one on three come in between.
    const game = play('bells-beat', [DOT(0.3, 0.6), DOT(8.1, 7.5, 3.3), DOT(2.1, 7.5, 6.3)], 10, true);
    expect(game.bells!.log.map((ring) => ring.note).slice(0, 4)).toEqual([1, 5, 1, 3]);
    expect(mischiefOf(game)).toContain('encore');
    // Played as written.
    expect(mischiefOf(solve('bells-beat').game)).not.toContain('encore');
    // A tune of two notes turns round by accident.
    const two = play('bells-cuckoo', [...SOLUTIONS['bells-cuckoo']].reverse(), 12, true);
    expect(mischiefOf(two)).not.toContain('encore');
  });

  it('writer\u2019s cramp: a line as long as the pen goes', () => {
    const game = new Attempt(level('first-drop'));
    const zigzag = Array.from({ length: 12 }, (_, i): Vec => [0.4 + (i % 2) * 9.2, 13.5 - i * 0.25]);
    game.drawShape(zigzag);
    expect(talliesOf(game).ink).toBeGreaterThanOrEqual(CRAMP);
    expect(mischiefOf(game)).toEqual(['cramp']);
    // Five times across the board is a long line, and not that.
    const long = new Attempt(level('first-drop'));
    long.drawShape(zigzag.slice(0, 6));
    expect(talliesOf(long).ink).toBeGreaterThan(40);
    expect(mischiefOf(long)).toEqual([]);
  });

  it('up, up and away: a balloon line that leaves by the top', () => {
    const game = new Attempt(level('ink-circus'));
    game.inkPick = 'balloon';
    expect(game.drawShape([[0.4, 13], [0.7, 13]])).toBe(true);
    game.start();
    game.step();
    expect(mischiefOf(game)).toEqual([]);
    for (let i = 0; i < 60 * 12; i++) game.step();
    expect(game.drawn[0].gone).toBe(true);
    expect(mischiefOf(game)).toEqual(['balloon']);
    // A line rubbed out is gone as well, and went nowhere.
    const erased = new Attempt(level('eraser-catapult'));
    erased.drawShape([[0.4, 13], [0.7, 13]]);
    erased.start();
    for (let i = 0; i < 30; i++) erased.step();
    if (erased.shapes[0] && !erased.shapes[0].gone) erased.rubOut(erased.shapes[0]);
    expect(mischiefOf(erased)).toEqual([]);
  });

  it(`art thief: the crow makes off with ${HOARD} things that were drawn`, () => {
    // Fetching one is what the level is about.
    const solved = solve('crow-flies').game;
    expect(solved.crows!.had.size).toBe(1);
    expect(mischiefOf(solved)).toEqual([]);
    const dots = play('crow-flies', [DOT(4.4, 3), DOT(4.9, 3, 0.3), DOT(5.4, 3, 0.6)], 40, true);
    expect(dots.drawn.filter((d) => dots.crows!.had.has(d.body))).toHaveLength(HOARD);
    expect(mischiefOf(dots)).toEqual(['art-thief']);
    const fewer = play('crow-flies', [DOT(4.4, 3), DOT(4.9, 3, 0.3)], 40, true);
    expect(mischiefOf(fewer)).toEqual([]);
  });

  it(`got your goat: ${BUTTS} butts in one go`, () => {
    const dots = (n: number) => Array.from({ length: n }, (_, i) => DOT(2, 4.2, i * 2));
    const eight = play('goat-butt', dots(BUTTS), BUTTS * 2 + 4, true);
    expect(eight.goats!.count.butts).toBe(BUTTS);
    expect(mischiefOf(eight)).toEqual(['goat']);
    const seven = play('goat-butt', dots(BUTTS - 1), BUTTS * 2 + 4, true);
    expect(seven.goats!.count.butts).toBe(BUTTS - 1);
    expect(mischiefOf(seven)).toEqual([]);
    expect(mischiefOf(solve('goat-butt').game)).toEqual([]);
  });

  it(`toy box: ${TOYS} toys on a free play board that is saved`, async () => {
    const { saveBoard } = await import('../src/free/store');
    const { blank } = await import('../src/free/toys');
    const yard = (n: number) => ({
      level: { ...blank(14), pieces: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, shape: { kind: 'ball' as const, r: 0.3 }, x: 0.6 + (i % 8), y: 1 + Math.floor(i / 8) * 2 })) },
      lines: [],
    });
    saveBoard(yard(TOYS - 1));
    expect(device.has('chicken-scratch.free.v1')).toBe(true);
    expect(stickerNews()).toEqual([]);
    saveBoard(yard(TOYS));
    expect(takeStickerNews()).toEqual(['toy-box']);
  });
});

describe('stickers for one sitting', () => {
  const lv = (id: string) => level(id);

  it('hat trick: three stars on three different levels, one after the other', () => {
    const s = new Sitting();
    expect(s.won(lv('first-drop'), 3, 'barn')).toEqual([]);
    // The same level again is neither one more nor the end of it.
    expect(s.won(lv('first-drop'), 3, 'barn')).toEqual([]);
    expect(s.won(lv('nudge'), 3, 'daily')).toEqual([]);
    expect(s.won(lv('timber'), 3, 'barn')).toEqual(['hat-trick']);
  });

  it('hat trick: two stars in between and it starts again; other games neither help nor harm', () => {
    const s = new Sitting();
    s.won(lv('first-drop'), 3, 'barn');
    s.won(lv('nudge'), 3, 'barn');
    expect(s.won(lv('timber'), 2, 'barn')).toEqual([]);
    expect(s.won(lv('reach'), 3, 'barn')).toEqual([]);
    expect(s.won(lv('timber'), 3, 'barn')).toEqual([]);
    // Golf has no stars to give, and a level that the player built could be built for it.
    expect(s.won(lv('hands-off'), 3, 'golf')).toEqual([]);
    expect(s.won(lv('hands-off'), 3, 'custom')).toEqual([]);
    expect(s.won(lv('hands-off'), 3, 'gauntlet')).toEqual([]);
    expect(s.won(lv('hole-in-one'), 3, 'barn')).toEqual(['hat-trick']);
  });

  it('whatever the weather: the moon, a storm and upside down, in any order and with anything in between', () => {
    const [moon, storm, upside] = [LEVELS.find((l) => l.moon)!, LEVELS.find((l) => l.storm)!, LEVELS.find((l) => l.upside?.length)!];
    const s = new Sitting();
    expect(s.won(storm, 1, 'barn')).toEqual([]);
    expect(s.won(lv('first-drop'), 1, 'barn')).toEqual([]);
    expect(s.won(moon, 1, 'gauntlet')).toEqual([]);
    expect(s.won(storm, 2, 'barn')).toEqual([]);
    expect(s.won(upside, 1, 'daily')).toEqual(['all-weather']);
    const custom = new Sitting();
    for (const l of [moon, storm, upside]) expect(custom.won(l, 3, 'custom')).toEqual([]);
  });

  it('there is a level of each kind to win it on', () => {
    expect(LEVELS.filter((l) => l.moon).length).toBeGreaterThan(2);
    expect(LEVELS.filter((l) => l.storm).length).toBeGreaterThan(2);
    expect(LEVELS.filter((l) => l.upside?.length).length).toBeGreaterThan(2);
  });
});

describe('the sticker book on the device', () => {
  it('starts empty, and makes the best of rubbish', () => {
    const empty = { earned: [], fresh: [], tallies: NO_TALLIES };
    expect(stickerLog()).toEqual(empty);
    for (const junk of [null, 7, 'x', [], { earned: 'all' }, { earned: {}, fresh: 4, tallies: [] }]) expect(cleanStickers(junk)).toEqual(empty);
    expect(cleanStickers({ earned: ['blink', 3, null, 'Not An Id', 'blink', 'x'.repeat(99), 'goat'], fresh: ['goat', 'never-earned', {}], tallies: { kernels: -4, burrows: '9', splashes: Infinity, ink: 12.5, more: 1 } })).toEqual({
      earned: ['blink', 'goat'],
      fresh: ['goat'],
      tallies: { ...NO_TALLIES, ink: 12.5 },
    });
    for (const broken of ['{"earned":["bli', 'null', '[]', '']) {
      device.set(KEY, broken);
      expect(reloadStickers()).toEqual(empty);
    }
  });

  it('keeps what is earned, says only once that it is new, and saves it', () => {
    expect(earnStickers(['blink', 'goat'])).toEqual(['blink', 'goat']);
    expect(earnStickers(['goat', 'cramp', 'cramp'])).toEqual(['cramp']);
    expect(earnStickers(['goat'])).toEqual([]);
    expect(earnStickers(['Not An Id'])).toEqual([]);
    expect(stickerLog().earned).toEqual(['blink', 'goat', 'cramp']);
    expect(JSON.parse(device.get(KEY)!).earned).toEqual(['blink', 'goat', 'cramp']);
    expect(reloadStickers().earned).toEqual(['blink', 'goat', 'cramp']);
  });

  it('never takes a sticker away: not when its rule no longer holds, and not when the game no longer knows it', () => {
    saveProgress({ 'first-drop': { stars: 3, time: 1, shapes: 1 } });
    expect(backdate()).toEqual(['first-win']);
    device.delete('chicken-scratch.progress.v1');
    expect(dueFor(loadSaved(), NO_TALLIES)).toEqual([]);
    expect(award()).toEqual([]);
    expect(stickerLog().earned).toEqual(['first-win']);
    // One from a version of the game that had it, or from a later one, is kept as it is.
    device.set(KEY, JSON.stringify({ earned: ['long-gone', 'first-win'], fresh: [], tallies: {} }));
    reloadStickers();
    earnStickers(['blink']);
    expect(JSON.parse(device.get(KEY)!).earned).toEqual(['long-gone', 'first-win', 'blink']);
  });

  it('marks new ones until the book has been opened at them', () => {
    earnStickers(['blink', 'goat']);
    expect(stickerLog().fresh).toEqual(['blink', 'goat']);
    seenStickers(['blink']);
    expect(stickerLog().fresh).toEqual(['goat']);
    expect(reloadStickers().fresh).toEqual(['goat']);
    seenStickers(['goat', 'never']);
    expect(stickerLog().fresh).toEqual([]);
    expect(stickerLog().earned).toEqual(['blink', 'goat']);
  });

  it('adds up running totals, and takes no nonsense for them', () => {
    expect(addTallies({ kernels: 3, ink: 1.234 })).toEqual({ ...NO_TALLIES, kernels: 3, ink: 1.234 });
    expect(addTallies({ kernels: 2, splashes: 1 }).kernels).toBe(5);
    expect(addTallies({ kernels: -9, burrows: NaN, splashes: Infinity, ink: -1 })).toMatchObject({ kernels: 5, burrows: 0, splashes: 1 });
    expect(reloadStickers().tallies).toMatchObject({ kernels: 5, splashes: 1, burrows: 0 });
    expect(reloadStickers().tallies.ink).toBeCloseTo(1.23, 2);
  });

  it('goes on in memory where nothing can be saved, and loses nothing that another tab has saved', () => {
    full = true;
    expect(earnStickers(['blink'])).toEqual(['blink']);
    addTallies({ kernels: 4 });
    expect(stickerLog()).toMatchObject({ earned: ['blink'], tallies: { kernels: 4 } });
    expect(device.has(KEY)).toBe(false);
    // Meanwhile, somewhere else.
    device.set(KEY, JSON.stringify({ earned: ['goat'], fresh: ['goat'], tallies: { kernels: 9, burrows: 2 } }));
    full = false;
    expect(earnStickers(['cramp'])).toEqual(['cramp']);
    expect([...stickerLog().earned].sort()).toEqual(['blink', 'cramp', 'goat']);
    expect(stickerLog().tallies).toMatchObject({ kernels: 9, burrows: 2 });
    expect([...JSON.parse(device.get(KEY)!).earned].sort()).toEqual(['blink', 'cramp', 'goat']);
  });

  it('puts two books together without losing anything from either', () => {
    const mine = { earned: ['blink', 'goat'], fresh: ['goat'], tallies: { kernels: 4, burrows: 9, splashes: 0, ink: 12.5 } };
    const theirs = { earned: ['cramp', 'goat'], fresh: ['cramp', 'goat'], tallies: { kernels: 7, burrows: 2, splashes: 1, ink: 3 } };
    expect(mergeStickers(mine, theirs)).toEqual({
      earned: ['blink', 'goat', 'cramp'],
      // New only where neither has looked at it.
      fresh: ['goat', 'cramp'],
      tallies: { kernels: 7, burrows: 9, splashes: 1, ink: 12.5 },
    });
    expect(mergeStickers(theirs, { ...mine, fresh: [] }).fresh).toEqual(['cramp']);
    // The same whichever way round, but for the order they are kept in, and with itself or with nothing it stays as it is.
    expect([...mergeStickers(theirs, mine).earned].sort()).toEqual(['blink', 'cramp', 'goat']);
    expect(mergeStickers(theirs, mine).tallies).toEqual(mergeStickers(mine, theirs).tallies);
    expect(mergeStickers(mine, mine)).toEqual(mine);
    expect(mergeStickers(mine, null)).toEqual(mine);
    expect(mergeStickers('rubbish', { earned: [7] })).toEqual({ earned: [], fresh: [], tallies: NO_TALLIES });
  });

  it('tells whoever shows it when it changes, and only then', () => {
    let told = 0;
    const stop = subscribeStickers(() => told++);
    earnStickers(['blink']);
    expect(told).toBe(1);
    const before = stickerLog();
    earnStickers(['blink']);
    expect(told).toBe(1);
    expect(stickerLog()).toBe(before);
    stop();
    earnStickers(['goat']);
    expect(told).toBe(1);
  });
});

describe('giving them out', () => {
  it('gives a feat once, with whatever else has been saved since the last look', () => {
    backdate();
    expect(award(['blink'])).toEqual(['blink']);
    expect(award(['blink'])).toEqual([]);
    saveProgress({ 'first-drop': { stars: 3, time: 1, shapes: 1 } });
    expect(award(['goat'])).toEqual(['first-win', 'goat']);
    // Something that no sticker is for.
    expect(award(['no-such-feat'])).toEqual([]);
    expect(stickerLog().earned).toEqual(['blink', 'first-win', 'goat']);
  });

  it('adds to the running totals, and hands over the sticker when one is full', () => {
    backdate();
    expect(award([], { kernels: 19 })).toEqual([]);
    expect(award([], { kernels: 1 })).toEqual(['movie-night']);
    expect(award([], { kernels: 5 })).toEqual([]);
    expect(stickerLog().tallies.kernels).toBe(25);
    expect(award([], { ink: 999.5 })).toEqual([]);
    expect(award([], { ink: 0.5 })).toEqual(['ink-mile']);
  });

  it('shows what other parts of the game report as a note, once', () => {
    backdate();
    nudgeStickers('toy-box');
    expect(takeStickerNews()).toEqual(['toy-box']);
    nudgeStickers('toy-box');
    nudgeStickers();
    expect(stickerNews()).toEqual([]);
    saveClimb(120, 0);
    expect(takeStickerNews()).toEqual(['first-fair', 'clouds']);
  });
});

describe('players who were here before the stickers', () => {
  const three = { stars: 3, time: 1, shapes: 1 };

  it('get what their progress proves, quietly: in the book and marked as new, with no note about it', () => {
    saveProgress(Object.fromEntries([...STOPS, ...LEVELS.filter((l) => l.boss).map((l) => l.id)].map((id) => [id, three])));
    const given = backdate();
    expect(given).toEqual(expect.arrayContaining(['first-win', 'leg-one', 'boss-stars', 'roost']));
    expect(given).not.toContain('blink');
    expect(stickerNews()).toEqual([]);
    expect(stickerLog().fresh).toEqual(given);
    expect(JSON.parse(device.get(KEY)!).earned).toEqual(given);
    // Only the first time.
    expect(backdate()).toEqual([]);
    expect(reloadStickers().earned).toEqual(given);
  });

  it('get it before anything else, so that their next win is not buried under it', async () => {
    saveProgress(Object.fromEntries(STOPS.map((id) => [id, three])));
    // As the game starts: nothing has looked at the saved progress yet.
    vi.resetModules();
    const judge = await import('../src/stickers/judge');
    const store = await import('../src/stickers/store');
    expect(judge.award(['blink'])).toEqual(['blink']);
    expect(store.stickerLog().earned).toEqual(expect.arrayContaining(['first-win', 'leg-one', 'roost', 'blink']));
    expect(store.stickerNews()).toEqual([]);
  });

  it('get nothing that was never saved, and somebody new gets nothing at all', () => {
    expect(backdate()).toEqual([]);
    expect(device.has(KEY)).toBe(false);
    saveProgress({ 'first-drop': three });
    expect(backdate()).toEqual(['first-win']);
  });
});

describe('counting over undo and replay', () => {
  it('counts what an attempt does once, however often it is looked at', () => {
    const game = new Attempt(level('popcorn-fuse'));
    sight(game);
    play('popcorn-fuse', SOLUTIONS['popcorn-fuse'], 30, false, game);
    expect(game.status).toBe('won');
    const first = settle(game, 'barn');
    expect(first?.more.kernels).toBe(2);
    expect(first?.more.ink).toBeGreaterThan(3);
    expect(settle(game, 'barn')).toBeNull();
    expect(settle(game, 'barn')).toBeNull();
  });

  it('does not count again what an undone attempt brings along', () => {
    // Two lines. The second is taken back while the corn is still popping.
    const game = new Attempt(level('popcorn-fuse'));
    sight(game);
    play('popcorn-fuse', [...SOLUTIONS['popcorn-fuse'], { at: 0.2, points: [[8.6, 12.6], [9.4, 12.6]] }], 2.5, false, game);
    expect(game.status).toBe('running');
    const before = settle(game, 'barn')!;
    expect(before.more.ink).toBeGreaterThan(4);
    const next = new Rewinder().undo(game)!;
    expect(next).not.toBe(game);
    expect(next.shapes).toHaveLength(1);
    sight(next);
    // It is put back to the moment before that line, with all that came before in its counters: the first line.
    const brought = talliesOf(next);
    expect(brought.ink).toBeGreaterThan(3);
    expect(settle(next, 'barn')).toBeNull();
    // After an undo the board waits for the player.
    expect(next.waiting).toBe(true);
    next.start();
    for (let i = 0; i < 60 * 20 && next.status === 'running'; i++) next.step();
    expect(next.status).toBe('won');
    const after = settle(next, 'barn')!;
    // Only what has happened on screen since then is new: the corn popped again, and no ink was drawn.
    expect(after.more.ink).toBeUndefined();
    expect(after.more.kernels).toBe(2 - brought.kernels);
    expect(settle(next, 'barn')).toBeNull();
  });

  it('counts nothing for a replay, a level that a player built, or the free play yard', () => {
    const { game } = solve('popcorn-fuse');
    const again = new Playback(game);
    sight(again);
    for (let i = 0; i < 60 * 40 && again.status !== 'won'; i++) again.step();
    expect(again.status).toBe('won');
    expect(talliesOf(again).kernels).toBe(2);
    expect(settle(again, 'barn')).toBeNull();
    const built = new Attempt(level('popcorn-fuse'));
    sight(built);
    play('popcorn-fuse', SOLUTIONS['popcorn-fuse'], 30, false, built);
    expect(settle(built, 'custom')).toBeNull();
    const yard = new Attempt({ ...level('popcorn-fuse'), free: true });
    sight(yard);
    play('popcorn-fuse', SOLUTIONS['popcorn-fuse'], 30, false, yard);
    expect(settle(yard, 'barn')).toBeNull();
    // The same thing on a level of the game, in a booth as much as in the barn.
    const booth = new Attempt(level('popcorn-fuse'));
    sight(booth);
    play('popcorn-fuse', SOLUTIONS['popcorn-fuse'], 30, false, booth);
    expect(settle(booth, 'golf')?.more.kernels).toBe(2);
    // One that was never seen coming has nothing to count from.
    expect(settle(solve('popcorn-fuse').game, 'barn')).toBeNull();
  });

  it('notes mischief with or without a win', () => {
    const lost = new Attempt(level('goat-butt'));
    sight(lost);
    play('goat-butt', Array.from({ length: BUTTS }, (_, i) => DOT(2, 4.2, i * 2)), BUTTS * 2 + 4, true, lost);
    expect(lost.status).not.toBe('won');
    expect(settle(lost, 'barn')?.feats).toEqual(['goat']);
    expect(settle(lost, 'custom')).toBeNull();
  });
});
