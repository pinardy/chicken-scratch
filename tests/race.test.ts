import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { holdsUp, keep, runToRace } from '../src/game/race/keep';
import { WAYS, pack, unpack } from '../src/game/race/pack';
import { Pace } from '../src/game/race/pace';
import {
  CAP,
  RUN_CAP,
  beats,
  bestRun,
  betterKept,
  clean,
  fingerprintOf,
  forgetRuns,
  keepRun,
  keptRun,
  raceLine,
  racing,
  rereadRuns,
  setRacing,
  starsOf,
  subscribeRuns,
  sureRun,
  trustRun,
  type Run,
} from '../src/game/race/runs';
import { Shadow, proves } from '../src/game/race/shadow';
import { raceSpot } from '../src/game/race/spot';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { OLD_RUNS, OLD_RUNS_2 } from './oldFormats';
import { act, isDue, rubDue } from './replay';
import { SOLUTIONS } from './solutions';

const KEY = 'chicken-scratch.runs.v1';
const levelOf = (id: string) => LEVELS.find((l) => l.id === id)!;
const over = (g: Game) => g.status === 'won' || g.status === 'lost';

/** Play a level's solution the way a player would, into an attempt that notes what was done. `each` is told before every step. */
function play(level: LevelDef, each: (g: Attempt, step: number) => Attempt | void = () => {}, until = Infinity): Attempt {
  let g = new Attempt(level);
  const script = SOLUTIONS[level.id];
  const pending = [...script];
  for (let i = 0; i < (level.tall ? 90 : 20) * 60 && !over(g) && g.steps < until; i++) {
    g = each(g, i) ?? g;
    while (pending.length && isDue(g, pending[0])) {
      if (act(g, pending[0]) === 'wait') break;
      for (const p of pending.shift()!.pins ?? []) g.tapPin(p);
    }
    rubDue(g, script);
    g.start();
    g.step();
  }
  return g;
}

/** A won attempt as a run. */
const runOf = (g: Attempt): Run => ({ steps: Math.round(g.time * 60), shapes: g.shapes.length, inputs: [...g.inputs] });

function win(id: string): { level: LevelDef; game: Attempt; run: Run } {
  const level = levelOf(id);
  const game = play(level);
  expect(game.status, id).toBe('won');
  return { level, game, run: runOf(game) };
}

/** Where everything on a board is and how it moves, in full. */
function digest(g: Game): string {
  const bodies = [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)];
  return `${g.status} ${g.time} ${bodies.map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle(), b.getLinearVelocity().x, b.getLinearVelocity().y, b.getAngularVelocity()].join()).join(' ')}`;
}

let saved: Map<string, string>;
/** How many characters the browser has room for. */
let room: number;
beforeEach(() => {
  saved = new Map();
  room = Infinity;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > room) throw new Error('QuotaExceededError');
      saved.set(k, v);
    },
    removeItem: (k: string) => void saved.delete(k),
  });
  forgetRuns();
});
afterEach(() => vi.unstubAllGlobals());

/** One level for each kind of thing a player can do, and for boards that take three rounds to a step. */
const KINDS = ['first-drop', 'pin-hang', 'rope-well', 'elastic-pick-up', 'tilt-tip', 'tall-way-down', 'stamp-pole-position', 'mirror-double', 'sling-take-flight', 'eraser-halfway', 'vanish-wait', 'snips-above', 'hatch-toasty', 'chick-mind-the-gap', 'yard-foxtrot', 'belt-tow', 'mill-run', 'fire-beacon'];

describe('a run written down', () => {
  it('reads back as it was, in every way of writing it', () => {
    for (const id of ['pin-hang', 'rope-well', 'tilt-tip', 'stamp-pole-position', 'sling-take-flight', 'eraser-halfway']) {
      const { game, run } = win(id);
      for (const way of WAYS) {
        const back = unpack(JSON.parse(JSON.stringify(pack(run.inputs, game.inks, way))) as unknown[], game.inks);
        expect(back, `${id} ${way}`).not.toBeNull();
        expect(back!.map((i) => [i.type, i.step, i.picked]), `${id} ${way}`).toEqual(run.inputs.map((i) => [i.type, i.step, i.picked]));
        if (way === 'whole') expect(back, id).toEqual(run.inputs);
        back!.forEach((input, n) => {
          const was = run.inputs[n];
          if (input.type === 'pin') expect(back!.indexOf(input.aim)).toBe(run.inputs.indexOf((was as typeof input).aim));
          if (input.type !== 'shape' || was.type !== 'shape') return;
          expect([input.ink, input.length, input.cost, input.stamp]).toEqual([was.ink, was.length, was.cost, was.stamp]);
          // The ends of a line are always among its corners.
          for (const end of [0, -1]) for (const k of [0, 1]) expect(input.points.at(end)![k]).toBeCloseTo(was.points.at(end)![k], way === 'fine' ? 4 : 12);
        });
      }
    }
  });

  it('reads what was saved by older versions exactly as it did then, and writes it the same', () => {
    for (const [id, packed, inputs] of [...OLD_RUNS, ...OLD_RUNS_2]) {
      const { inks } = new Attempt(levelOf(id));
      const back = unpack(JSON.parse(JSON.stringify(packed)) as unknown[], inks);
      expect(back, id).not.toBeNull();
      // A pin's aim is the aim itself when it is read, and its place in the list in what was noted down.
      expect(JSON.parse(JSON.stringify(back!.map((i) => (i.type === 'pin' ? { ...i, aim: back!.indexOf(i.aim) } : i)))), id).toEqual(inputs);
      expect(JSON.parse(JSON.stringify(pack(back!, inks, 'fine'))), id).toEqual(packed);
    }
  });

  it('is small', () => {
    const { game, run } = win('first-drop');
    expect(JSON.stringify(pack(run.inputs, game.inks, 'fine')).length).toBeLessThan(80);
    const well = win('rope-well');
    expect(JSON.stringify(pack(well.run.inputs, well.game.inks, 'fine')).length).toBeLessThan(600);
  });

  it('is not read if it makes no sense', () => {
    const inks = ['normal', 'rope'] as const;
    const line = '=' + btoa(String.fromCharCode(...new Uint8Array(new Float64Array([1, 2, 3, 4]).buffer)));
    expect(unpack([['s', 0, 0, 1, line, 2, 0]], inks)).toHaveLength(1);
    expect(unpack([['s', 0, 0, 0, '1 2 3 4', 2, 0], ['g', 0, 1]], inks)).toHaveLength(2);
    const junk: unknown[][] = [
      [null],
      ['s'],
      [['?', 0, 0]],
      [['g', -1, 0]],
      [['g', 0.5, 0]],
      [['g', 0, 2]],
      [['g', 5, 0], ['g', 4, 0]],
      [['s', 0, 0, 2, line, 2, 0]],
      [['s', 0, 0, 0, '', 2, 0]],
      [['s', 0, 0, 0, '1 2 3', 2, 0]],
      [['s', 0, 0, 0, '1 2 # 4', 2, 0]],
      [['s', 0, 0, 0, '=AAAA', 2, 0]],
      [['s', 0, 0, 0, '=!!!', 2, 0]],
      [['s', 0, 0, 0, line, 'long', 0]],
      [['s', 0, 0, 0, line, 2, 0, 99]],
      [['s', 0, 0, 0, Array.from({ length: 5000 }, () => '1').join(' '), 2, 0]],
      [['p', 0, 0, 0]],
      [['g', 0, 0], ['p', 0, 0, 0]],
      [['a', 0, 0, 1, 'x', 0.4]],
      [['r', 0, 0, -1]],
      [['x', 0, 0, 0, 1]],
      [['t', 0, 0, Infinity]],
      [['c', 0, 0, 1, 2, 3]],
      [['w', 0, 0, 1]],
      [['l', 0, 0, 'x', 1]],
    ];
    for (const packed of junk) expect(() => expect(unpack(packed, inks), JSON.stringify(packed).slice(0, 60)).toBeNull()).not.toThrow();
  });
});

describe('the best run of a level', () => {
  it('is kept, and wins on another visit exactly as it did', async () => {
    for (const id of KINDS) {
      const { level, game, run } = win(id);
      expect(await keep(level, run, game, Infinity), id).not.toBeNull();
      expect(bestRun(level), id).toEqual({ steps: run.steps, shapes: run.shapes });

      forgetRuns();
      expect(sureRun(level)).toBeNull();
      const back = await runToRace(level, game, Infinity);
      expect(back, id).not.toBeNull();
      const shadow = new Shadow(level, back!);
      shadow.chase(Infinity);
      expect([shadow.status, shadow.steps, shadow.time, shadow.shapes.length], id).toEqual(['won', run.steps, game.time, run.shapes]);
      expect({ ...shadow.result(), bonus: false }, id).toEqual({ ...game.result(), bonus: false });
      expect(starsOf(back!, level), id).toBe(game.result().stars);
    }
  });

  it('is written in the smallest way that plays the same', async () => {
    const easy = win('first-drop');
    expect(await keep(easy.level, easy.run, easy.game, Infinity)).toBe('fine');
    // To a tenth of a millimetre this one comes out a step off, so its corners are kept in full.
    const { level, game, run } = win('belt-tow');
    const fine = unpack(pack(run.inputs, game.inks, 'fine'), game.inks)!;
    expect(proves(new Shadow(level, { ...run, inputs: fine }))).toBe(false);
    expect(await keep(level, run, game, Infinity)).toBe('true');
    expect(await holdsUp(level, { ...run, inputs: unpack(keptRun(level)!.i, game.inks)! }, Infinity)).toBe(true);
  });

  it('can be played through a little at a time', async () => {
    const { level, run } = win('rope-well');
    const shadow = new Shadow(level, run);
    let goes = 0;
    while (proves(shadow, performance.now()) === null) goes++;
    expect(goes).toBeGreaterThan(50);
    expect(shadow.faithful).toBe(true);
    expect(await holdsUp(level, run, 0)).toBe(true);
  });

  it('goes by what the level is like, not by what it says', () => {
    const level = levelOf('first-drop');
    const print = fingerprintOf(level);
    expect(fingerprintOf({ ...level, title: 'Other', goal: 'Do it.', hint: 'So.', par: { time: 1, shapes: 1 }, difficulty: 'expert' })).toBe(print);
    expect(fingerprintOf({ ...level, hold: level.hold + 0.5 })).not.toBe(print);
    expect(fingerprintOf({ ...level, pieces: level.pieces.map((p, i) => (i ? p : { ...p, x: p.x + 0.01 })) })).not.toBe(print);
    expect(new Set(LEVELS.map(fingerprintOf)).size).toBe(LEVELS.length);
  });

  it('is dropped without a word once the level has changed', async () => {
    const { level, game, run } = win('first-drop');
    await keep(level, run, game, Infinity);
    forgetRuns();
    const changed = { ...level, pieces: level.pieces.map((p, i) => (i ? p : { ...p, x: p.x + 0.3 })) };
    expect(keptRun(changed)).toBeNull();
    expect(bestRun(changed)).toBeNull();
    expect(JSON.parse(saved.get(KEY)!)).toEqual({});
  });

  it('is dropped once it no longer wins as it did, but not before it is wanted', async () => {
    const { level, game, run } = win('nudge');
    await keep(level, run, game, Infinity);
    // As if the engine had changed since: the same line now takes a step longer.
    const book = JSON.parse(saved.get(KEY)!) as Record<string, { w: number }>;
    book[level.id].w++;
    saved.set(KEY, JSON.stringify(book));
    forgetRuns();
    expect(bestRun(level)).toEqual({ steps: run.steps + 1, shapes: 1 });
    expect(await runToRace(level, game, Infinity)).toBeNull();
    expect(bestRun(level)).toBeNull();
    expect(JSON.parse(saved.get(KEY)!)).toEqual({});
  });

  it('is not dropped for a kept one that fails if it was made in the meantime', async () => {
    const { level, game, run } = win('nudge');
    await keep(level, run, game, Infinity);
    const book = JSON.parse(saved.get(KEY)!) as Record<string, { w: number }>;
    book[level.id].w++;
    saved.set(KEY, JSON.stringify(book));
    forgetRuns();
    const looking = runToRace(level, game, 0);
    trustRun(level, run);
    expect(await looking).toBe(run);
    expect(sureRun(level)).toBe(run);
  });

  it('makes room by throwing out the oldest, and never the one that has just come', () => {
    const fat = Array.from({ length: 1000 }, (_, i) => ['s', 0, 0, 0, `${i} `.repeat(8).trim(), 1, 0]);
    const size = JSON.stringify(fat).length;
    expect(size).toBeLessThan(RUN_CAP);
    const many = Math.ceil(CAP / size) + 5;
    for (let n = 0; n < many; n++) expect(keepRun({ ...levelOf('first-drop'), id: `level-${n}` }, { steps: 100, shapes: 1 }, fat)).toBe(true);
    const text = saved.get(KEY)!;
    expect(text.length).toBeLessThanOrEqual(CAP);
    const kept = Object.keys(JSON.parse(text) as object);
    expect(kept.length).toBeGreaterThan(many - 10);
    expect(kept.length).toBeLessThan(many);
    // The first ones went, and all the later ones are there.
    expect(kept).toEqual(Array.from({ length: kept.length }, (_, i) => `level-${many - kept.length + i}`));
  });

  it('is not kept if it is too big by itself, or took too long', async () => {
    const level = levelOf('first-drop');
    expect(keepRun(level, { steps: 100, shapes: 1 }, [['s', 0, 0, 0, 'a '.repeat(RUN_CAP / 2), 1, 0]])).toBe(false);
    expect(saved.has(KEY)).toBe(false);
    const { game, run } = win('first-drop');
    expect(await keep(level, { ...run, steps: 80_000 }, game, Infinity)).toBeNull();
    expect(saved.has(KEY)).toBe(false);
  });

  it('copes with a browser that is full', async () => {
    const one = win('first-drop');
    const two = win('nudge');
    await keep(one.level, one.run, one.game, Infinity);
    room = saved.get(KEY)!.length + 20;
    // There is room for one of them: the new one.
    expect(await keep(two.level, two.run, two.game, Infinity)).not.toBeNull();
    expect(Object.keys(JSON.parse(saved.get(KEY)!) as object)).toEqual(['nudge']);
    // And with none at all, nothing breaks.
    room = 0;
    const three = win('hands-off');
    trustRun(three.level, three.run);
    await expect(keep(three.level, three.run, three.game, Infinity)).resolves.not.toBeNull();
    expect(sureRun(three.level)).toBe(three.run);
  });

  it('copes with a browser that keeps nothing, and with what is not a list of runs', async () => {
    const { level, game, run } = win('first-drop');
    for (const junk of ['not json', '[]', 'null', '{"first-drop":7}', '{"first-drop":{"f":"x"}}', `{"first-drop":{"f":"${fingerprintOf(level)}","w":1.5,"n":1,"o":1,"i":[]}}`]) {
      saved.set(KEY, junk);
      forgetRuns();
      expect(bestRun(level), junk).toBeNull();
    }
    // Whole, but it is nobody's run.
    saved.set(KEY, JSON.stringify({ 'first-drop': { f: fingerprintOf(level), w: 60, n: 1, o: 1, i: [['r', 0, 0, 7], ['x', 0, 0, 3, 1, 1]] } }));
    forgetRuns();
    expect(bestRun(level)).not.toBeNull();
    expect(await runToRace(level, game, Infinity)).toBeNull();
    expect(bestRun(level)).toBeNull();

    vi.stubGlobal('localStorage', undefined);
    forgetRuns();
    expect(bestRun(level)).toBeNull();
    expect(racing()).toBe(false);
    setRacing(true);
    expect(racing()).toBe(true);
    trustRun(level, run);
    expect(await keep(level, run, game, Infinity)).not.toBeNull();
    expect(bestRun(level)).toEqual({ steps: run.steps, shapes: 1 });
  });

  it('can be cleaned up when it comes from somewhere else', async () => {
    const book: Record<string, unknown> = {};
    for (const id of ['first-drop', 'pin-hang', 'rope-well', 'tilt-tip', 'sling-take-flight', 'eraser-halfway', 'stamp-pole-position', 'belt-tow']) {
      const { level, game, run } = win(id);
      await keep(level, run, game, Infinity);
    }
    const mine = JSON.parse(saved.get(KEY)!) as Record<string, { f: string; w: number; n: number; o: number; i: unknown[][] }>;
    // What the game itself saves is clean as it is, and comes out as it went in.
    expect(clean(mine)).toEqual(mine);
    expect(clean(JSON.parse(JSON.stringify(clean(mine))))).toEqual(mine);
    expect(clean({})).toEqual({});

    for (const junk of [null, undefined, 7, 'runs', [], [mine]]) expect(clean(junk)).toBeNull();
    const good = mine['first-drop'];
    Object.assign(book, {
      'first-drop': { ...good, extra: 'no', i: good.i.map((deed) => [...deed]) },
      'pin-hang': { ...mine['pin-hang'], w: 1.5 },
      'rope-well': { ...mine['rope-well'], w: -4 },
      'tilt-tip': { ...mine['tilt-tip'], f: '<script>' },
      'sling-take-flight': { ...mine['sling-take-flight'], i: [['s', 0, 0, { x: 1 }]] },
      'eraser-halfway': { ...mine['eraser-halfway'], i: 'none' },
      'stamp-pole-position': { ...mine['stamp-pole-position'], o: Infinity },
      'belt-tow': { ...mine['belt-tow'], i: [['s', 0, 0, 0, 'x'.repeat(RUN_CAP), 1, 1]] },
      'Not An Id': good,
      nothing: null,
      number: 3,
    });
    // Only what is right is left, and nothing that was not asked for.
    expect(clean(book)).toEqual({ 'first-drop': good });
    expect(Object.keys(clean(JSON.parse(`{"__proto__":${JSON.stringify(good)},"constructor":${JSON.stringify(good)}}`))!)).toEqual(['constructor']);

    // More than fit: the newest stay.
    const big = { ...good, i: [['s', 0, 0, 0, '1 '.repeat(RUN_CAP / 2 - 100), 1, 1]] };
    const many = Object.fromEntries(Array.from({ length: 40 }, (_, k) => [`level-${k}`, { ...big, o: k + 1 }]));
    const fits = clean(many)!;
    expect(JSON.stringify(fits).length).toBeLessThanOrEqual(CAP);
    expect(Object.keys(fits).length).toBeGreaterThan(20);
    expect(Object.keys(fits).length).toBeLessThan(40);
    expect(fits['level-39']).toEqual({ ...big, o: 40 });
    expect(fits['level-0']).toBeUndefined();
  });

  it('can be weighed against another saved run of the same level', () => {
    const level = levelOf('first-drop');
    const f = fingerprintOf(level);
    const within = Math.floor(level.par.time * 60) - 30;
    const kept = (w: number, n: number, print = f) => ({ f: print, w, n, o: 1, i: [] });
    const [quick, slow, late, busy, old] = [kept(within - 60, 1), kept(within, 1), kept(within + 600, 1), kept(within - 90, level.par.shapes + 1), kept(10, 1, 'before')];
    expect(betterKept(slow, quick, level)).toBe(quick);
    expect(betterKept(quick, slow, level)).toBe(quick);
    // Stars before time.
    expect(betterKept(slow, busy, level)).toBe(slow);
    expect(betterKept(late, slow, level)).toBe(slow);
    // Fewer shapes if all else is the same, and the first of two that are as good.
    expect(betterKept(kept(within, 1), kept(within, 0), level).n).toBe(0);
    const twin = kept(within, 1);
    expect(betterKept(slow, twin, level)).toBe(slow);
    expect(betterKept(twin, slow, level)).toBe(twin);
    // A run of the level as it used to be is of no use, however quick.
    expect(betterKept(old, late, level)).toBe(late);
    expect(betterKept(late, old, level)).toBe(late);
    // With no level to go by, the quicker one.
    expect(betterKept(slow, quick)).toBe(quick);
    expect(betterKept(busy, quick)).toBe(busy);
    expect(betterKept(slow, kept(within, 0)).n).toBe(0);
  });

  it('is read again when somebody else has written what is saved', async () => {
    const { level, game, run } = win('first-drop');
    await keep(level, run, game, Infinity);
    trustRun(level, run);
    let told = 0;
    const stop = subscribeRuns(() => told++);
    const theirs = { ...(JSON.parse(saved.get(KEY)!) as Record<string, { w: number }>)['first-drop'], w: run.steps - 7 };
    saved.set(KEY, JSON.stringify({ 'first-drop': theirs }));
    expect(bestRun(level)!.steps).toBe(run.steps);
    rereadRuns();
    stop();
    expect(told).toBe(1);
    expect(bestRun(level)!.steps).toBe(run.steps - 7);
    // It says it wins seven steps sooner than it does, so it goes when it is wanted.
    expect(await runToRace(level, game, Infinity)).toBeNull();
    expect(bestRun(level)).toBeNull();
  });

  it('is the one with more stars, else the quicker one, else the one with fewer shapes', () => {
    const level = { ...levelOf('first-drop'), par: { time: 4, shapes: 2 } };
    const run = (seconds: number, shapes: number) => ({ steps: seconds * 60, shapes });
    expect(starsOf(run(4, 2), level)).toBe(3);
    expect(starsOf(run(4.5, 2), level)).toBe(2);
    expect(beats(run(4, 2), run(3, 3), level)).toBe(true);
    expect(beats(run(3, 3), run(4, 2), level)).toBe(false);
    expect(beats(run(3, 2), run(3.5, 1), level)).toBe(true);
    expect(beats(run(3, 1), run(3, 2), level)).toBe(true);
    expect(beats(run(3, 2), run(3, 2), level)).toBe(false);
  });

  it('is compared in a line on the win card', () => {
    const level = { ...levelOf('first-drop'), par: { time: 4, shapes: 2 } };
    const run = (seconds: number, shapes = 1) => ({ steps: Math.round(seconds * 60), shapes });
    expect(raceLine(run(2.2), run(3), level)).toBe('0.8\u00a0s ahead of your best. This run is the one to beat now.');
    expect(raceLine(run(3.2), run(2), level)).toBe('1.2\u00a0s behind your best.');
    expect(raceLine(run(3.02), run(3), level)).toBe('Neck and neck with your best.');
    expect(raceLine(run(3), run(3, 2), level)).toBe('Neck and neck with your best. This run is the one to beat now.');
    expect(raceLine(run(3.5), run(3, 3), level)).toBe('0.5\u00a0s behind your best, but with more stars. This run is the one to beat now.');
    expect(raceLine(run(2, 3), run(3), level)).toBe('1.0\u00a0s ahead of your best, but with fewer stars.');
  });

  it('is only raced once the player has said so, and that is remembered', () => {
    expect(racing()).toBe(false);
    setRacing(true);
    forgetRuns();
    expect(racing()).toBe(true);
    setRacing(false);
    forgetRuns();
    expect(racing()).toBe(false);
    expect(saved.has('chicken-scratch.race.v1')).toBe(false);
  });
});

describe('the shadow', () => {
  it('leaves the real board exactly as it would have been', () => {
    for (const id of ['rope-well', 'fire-beacon', 'pin-hang', 'tilt-tip']) {
      const { level, run } = win(id);
      const alone: string[] = [];
      play(level, (g) => void alone.push(digest(g)));
      const pace = new Pace(run);
      const raced: string[] = [];
      let seen = 0;
      const game = play(level, (g) => {
        raced.push(digest(g));
        if (pace.follow(g, 0, Infinity)) seen++;
      });
      expect(raced, id).toEqual(alone);
      expect(game.status, id).toBe('won');
      expect(runOf(game), id).toEqual(run);
      expect(seen, id).toBeGreaterThan(run.steps - 5);
      // It was the same run, so the two were side by side all the way, and got home together.
      pace.follow(game, 0, Infinity);
      expect(pace.shadow!.done, id).toBe(true);
      expect(digest(pace.shadow!), id).toBe(digest(game));
    }
  });

  it('waits for the clock to start, keeps step with it, and stops when it is home', () => {
    const { level, run } = win('pin-hang');
    const pace = new Pace(run);
    const game = new Attempt(level);
    expect(pace.follow(game, 0, Infinity)).toBeNull();
    // On a level with pins, drawing is not yet the start.
    game.drawShape([[2, 9], [3, 9]]);
    for (let i = 0; i < 10; i++) game.step();
    expect(game.steps).toBe(0);
    expect(pace.follow(game, 0, Infinity)).toBeNull();
    game.start();
    expect(pace.follow(game, 0, Infinity)?.steps).toBe(0);
    expect(pace.shadow!.drawn.length).toBe(1);
    expect(pace.shadow!.pins.length).toBe(1);
    for (let i = 1; i <= run.steps + 100; i++) {
      game.step();
      // Three steps to the frame, as when time flies.
      if (i % 3) continue;
      const shadow = pace.follow(game, 0, Infinity)!;
      expect(shadow.steps).toBe(Math.min(i, run.steps));
    }
    expect(pace.shadow!.status).toBe('won');
    expect(game.status).not.toBe('won');
  });

  it('starts over after an undo and a restart, and is where it was at that time', () => {
    const { level, run } = win('yard-foxtrot');
    expect(run.inputs.length).toBeGreaterThan(1);
    const late = run.inputs.at(-1)!.step;
    const pace = new Pace(run);
    // Play on to a little after the last shape, with the shadow alongside.
    let game = play(level, (g) => void pace.follow(g, 0, Infinity), late + 30);
    expect(pace.follow(game, 0, Infinity)!.steps).toBe(late + 30);
    const first = pace.shadow!;

    const back = new Rewinder().undo(game)!;
    expect(back.steps).toBe(late);
    expect(back.waiting).toBe(true);
    const shadow = pace.follow(back, 0, Infinity)!;
    expect(shadow).not.toBe(first);
    expect(shadow.steps).toBe(late);
    const straight = new Shadow(level, run);
    straight.chase(late);
    expect(digest(shadow)).toBe(digest(straight));
    // Held still, the clock stands, and so does the shadow.
    for (let i = 0; i < 20; i++) back.step();
    expect(pace.follow(back, 0, Infinity)).toBe(shadow);
    expect(shadow.steps).toBe(late);

    // With only a little time to the frame it is behind for a while, and not shown until it is back.
    game = play(level, undefined, late + 30);
    const slowly = new Pace(run);
    let frames = 0;
    while (!slowly.follow(game, 0, 0)) frames++;
    expect(frames).toBeGreaterThan(late - 10);
    expect(game.steps - slowly.shadow!.steps).toBeLessThanOrEqual(6);

    const again = new Attempt(level);
    expect(pace.follow(again, 0, Infinity)).toBeNull();
    expect(pace.shadow).toBeNull();
  });

  it('is put away on a device that is too slow for two boards', () => {
    const { level, run } = win('rope-well');
    expect(run.steps).toBeGreaterThan(150);
    /** Play with a shadow, each frame taking as long as `frame` says, and tell at which step it was put away. */
    const race = (frame: (n: number) => number) => {
      const pace = new Pace(run);
      let now = 0;
      let away = -1;
      const game = play(level, (g, n) => {
        now += frame(n);
        pace.follow(g, now, Infinity);
        if (pace.slow && away < 0) away = n;
      });
      expect(game.status).toBe('won');
      if (away >= 0) expect(pace.shadow).toBeNull();
      return away;
    };
    // Smooth: never.
    expect(race(() => 16.7)).toBe(-1);
    // Every frame takes two: after eighty of those, which is under three seconds.
    expect(race(() => 33.4)).toBeGreaterThan(60);
    expect(race(() => 33.4)).toBeLessThan(100);
    // One frame in three, as well. One in six is put up with, and so is a second of trouble that passes.
    expect(race((n) => (n % 3 ? 16.7 : 34))).toBeGreaterThan(0);
    expect(race((n) => (n % 6 ? 16.7 : 34))).toBe(-1);
    expect(race((n) => (n > 5 && n < 26 ? 50 : 16.7))).toBe(-1);

    // Once it is away it stays away, whatever the frames are like.
    const easy = win('first-drop');
    const pace = new Pace(easy.run);
    const game = new Attempt(easy.level);
    game.drawShape([[4.7, 5], [5.3, 5]]);
    for (let i = 0; i < 30; i++) {
      game.step();
      pace.follow(game, i * 40, Infinity);
    }
    // Not after so short a while.
    expect(pace.slow).toBe(false);
    expect(pace.shadow).not.toBeNull();
    pace.slow = true;
    game.step();
    expect(pace.follow(game, 141 * 16, Infinity)).toBeNull();
    expect(pace.shadow).toBeNull();
  });

  it('is not there for a replay', () => {
    const { level, game, run } = win('first-drop');
    const pace = new Pace(run);
    expect(pace.follow(game, 0, Infinity)).not.toBeNull();
    expect(pace.follow(Object.create(game, { playback: { value: true } }) as Attempt, 0, Infinity)).toBeNull();
    expect(new Shadow(level, run).playback).toBe(false);
  });

  it('remembers where each shape landed, for those who would rather it kept still', () => {
    const { level, run } = win('rope-well');
    const shadow = new Shadow(level, run);
    shadow.chase(0);
    expect(shadow.landed.size).toBe(shadow.drawn.length);
    const before = [...shadow.landed.values()].map((lines) => JSON.stringify(lines));
    const rope = shadow.drawn.find((d) => d.rope)!;
    expect(shadow.landed.get(rope)![0].length).toBe(rope.rope!.links.length + 1);
    shadow.chase(run.steps);
    expect([...shadow.landed.values()].map((lines) => JSON.stringify(lines))).toEqual(before);
  });
});

describe('the switch for racing', () => {
  it('goes in the bottom left corner if that is empty, and out of the way of the pieces if not', () => {
    const empty = new Attempt({ ...levelOf('first-drop'), pieces: [] });
    expect(raceSpot(empty, 4.8, 0.9)).toEqual({ right: false, y: -0.35 });
    // A hen in the well, bottom left.
    const well = new Attempt(levelOf('rope-well'));
    const spot = raceSpot(well, 4.8, 0.9);
    expect(spot).not.toEqual({ right: false, y: -0.35 });
    const x = spot.right ? 10 - 0.3 - 4.8 : 0.3;
    for (const { body } of well.pieces) {
      for (let f = body.getFixtureList(); f; f = f.getNext()) {
        const { lowerBound: a, upperBound: b } = f.getAABB(0);
        expect(b.x < x || a.x > x + 4.8 || b.y < spot.y || a.y > spot.y + 0.9).toBe(true);
      }
    }
    // On a tall board it goes by what is on screen.
    const tall = new Attempt(levelOf('tall-way-down'));
    expect(raceSpot(tall, 4.8, 0.9, 20).y).toBeGreaterThanOrEqual(20 - 0.35);
  });
});
