import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { TWILIGHT, describeDayNight, warnOfNight } from '../src/game/daynight';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { clearTop } from '../src/game/noteSpot';
import { sunOf } from '../src/game/render/backdrop';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const ball = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const hen = (x: number, y: number): PieceDef => ball('hen', x, y, { skin: 'hen' });
const flower = (blooms: 'day' | 'night', x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => box(blooms, x, y, 2, 0.4, { blooms, ...more });
const firefly = (x: number, y: number): PieceDef => ({ id: 'fly', shape: { kind: 'ball', r: 0.25 }, x, y, fixed: true, firefly: true });
const fox = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w: 1.6 }, x, y, fixed: true, ...more });
const TURNS = { daynight: { day: 2, night: 3 } };
/** Something that starts the clock and lies out of the way. */
const DOT: Vec[] = [[0.3, 0.3]];
const isOpen = (g: Game, id: string) => g.daynight!.blooms.find((b) => b.def.id === id)!.open;
const y = (g: Game, id: string) => g.body(id)!.getPosition().y;

function start(pieces: PieceDef[], extra: Partial<LevelDef> = TURNS): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(DOT)).toBe(true);
  return g;
}

afterEach(() => vi.restoreAllMocks());

describe('the clock', () => {
  it('waits for the first shape, and then day and night take turns', () => {
    const g = board([], TURNS);
    run(g, 5);
    expect([g.daynight!.now, g.daynight!.wait]).toEqual(['day', { left: 120, of: 120 }]);
    g.drawShape(DOT);
    const seen: string[] = [];
    run(g, 10, () => seen.push(g.daynight!.now));
    const turned = seen.flatMap((now, i) => (i && now !== seen[i - 1] ? [i + 1] : []));
    expect(turned).toEqual([120, 300, 420, 600]);
    expect(g.daynight!.count).toEqual({ dawns: 2, dusks: 2 });
  });

  it('can begin at night', () => {
    const g = start([], { daynight: { day: 2, night: 3, from: 'night' } });
    expect(g.daynight!.wait).toEqual({ left: 180, of: 180 });
    run(g, 2.9);
    expect(g.daynight!.now).toBe('night');
    run(g, 0.2);
    expect(g.daynight!.now).toBe('day');
  });

  it('stands still once it is over', () => {
    const g = start([hen(5, 5)], { ...TURNS, win: [{ type: 'below', a: 'hen', y: 3 }], hold: 0 });
    run(g, 1.5);
    expect(g.status).toBe('won');
    const { age } = g.daynight!;
    run(g, 4);
    expect([g.daynight!.age, g.daynight!.now]).toEqual([age, 'day']);
  });

  it('shows in the sky before and after, but never at the start', () => {
    const g = start([]);
    expect(g.daynight!.twilight).toBe(0);
    const seen: number[] = [];
    run(g, 3, () => seen.push(g.daynight!.twilight));
    expect(seen[120 - TWILIGHT - 5]).toBe(0);
    expect(seen[115]).toBeGreaterThan(0.3);
    expect(seen[125]).toBeGreaterThan(0.3);
    expect(seen[170]).toBe(0);
  });

  it('is not there on other levels', () => {
    expect(board([hen(5, 5), fox(2, 0.4)]).daynight).toBeNull();
    // It is always day, or always night.
    const pieces = [flower('day', 3, 5), flower('night', 7, 5)];
    const [light, dark] = [run(start(pieces, {}), 4), run(start(pieces, { dark: true }), 4)];
    expect([isOpen(light, 'day'), isOpen(light, 'night'), isOpen(dark, 'day'), isOpen(dark, 'night')]).toEqual([true, false, false, true]);
  });
});

describe('flowers', () => {
  it('hold things up at their own time only', () => {
    const g = start([flower('day', 3, 5), flower('night', 7, 5), ball('a', 3, 5.65), ball('b', 7, 5.65)]);
    run(g, 1.9);
    expect(y(g, 'a')).toBeGreaterThan(5.6);
    expect(y(g, 'b')).toBeLessThan(1);
    run(g, 1.5);
    expect(y(g, 'a')).toBeLessThan(1);
  });

  it('let go even of what has long been asleep on them', () => {
    const g = start([flower('day', 3, 5), ball('a', 3, 5.65)], { daynight: { day: 12, night: 3 } });
    run(g, 11.5);
    expect(g.body('a')!.isAwake()).toBe(false);
    run(g, 2);
    expect(y(g, 'a')).toBeLessThan(1);
  });

  it('wait until nothing is in the way, and never push', () => {
    // It lies half in the place of the flower, on a shelf below it.
    const g = start([flower('night', 5, 5), box('shelf', 5, 4.4, 3, 0.4), ball('a', 5, 5.05)]);
    run(g, 2.5);
    expect(isOpen(g, 'night')).toBe(false);
    expect(y(g, 'a')).toBeCloseTo(5.05, 1);
    g.body('a')!.setPosition({ x: 1, y: 1 });
    run(g, 0.1);
    expect(isOpen(g, 'night')).toBe(true);
  });

  it('are kept shut by a line drawn across them', () => {
    const g = start([flower('night', 5, 5), box('a', 5, 3, 1, 3), box('b', 5, 5.5, 0.2, 0.2)]);
    expect(g.drawShape([[4.6, 4.7], [4.6, 5.6]])).toBe(true);
    expect(g.drawn).toHaveLength(2);
    run(g, 3);
    expect(isOpen(g, 'night')).toBe(false);
  });

  it('open under what just lies on them', () => {
    const g = start([flower('night', 5, 5), box('l', 3.6, 5, 0.6, 0.4), box('r', 6.4, 5, 0.6, 0.4), box('plank', 5, 5.35, 3.6, 0.3, { fixed: undefined })]);
    run(g, 2.5);
    expect(isOpen(g, 'night')).toBe(true);
    expect(y(g, 'plank')).toBeCloseTo(5.35, 1);
  });

  it('stop a line only while they are open', () => {
    const across = (id: 'day' | 'night') => {
      const g = start([flower(id, 5, 5)]);
      g.beginStroke([5, 6]);
      g.extendStroke([5, 4]);
      g.endStroke();
      return Math.min(...g.drawn[1].points.map(([, v]) => v + g.drawn[1].body.getPosition().y));
    };
    expect(across('night')).toBeCloseTo(4, 1);
    expect(across('day')).toBeGreaterThan(5.1);
  });

  it('cut off a line that is being drawn as they open', () => {
    const g = start([flower('night', 5, 5)]);
    run(g, 1.8);
    g.beginStroke([5, 7]);
    g.extendStroke([5, 3]);
    run(g, 0.5);
    expect(isOpen(g, 'night')).toBe(true);
    g.endStroke();
    const line = g.drawn[g.drawn.length - 1];
    expect(Math.min(...line.points.map(([, v]) => v + line.body.getPosition().y))).toBeGreaterThan(5.1);
  });

  it('touch nothing while they are shut', () => {
    const g = start([flower('night', 5, 5), box('shelf', 5, 4.4, 3, 0.4), ball('a', 5, 5.05)]);
    run(g, 0.5);
    expect(g.check({ type: 'touch', a: 'a', b: 'night' })).toBe(false);
    expect(g.check({ type: 'touch', a: 'night', b: 'a' })).toBe(false);
    const h = start([flower('day', 5, 5), ball('a', 5, 5.65)]);
    run(h, 0.5);
    expect(h.check({ type: 'touch', a: 'a', b: 'day' })).toBe(true);
  });

  it('keep hold of a rope', () => {
    const g = start([flower('day', 5, 9), ball('a', 5, 6.5)], { ...TURNS, inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    expect(g.drawShape([[5, 8.76], [5, 7.1]])).toBe(true);
    run(g, 4);
    expect(isOpen(g, 'day')).toBe(false);
    expect(y(g, 'a')).toBeGreaterThan(5.5);
    run(g, 1.5);
    expect(isOpen(g, 'day')).toBe(true);
  });
});

describe('fireflies', () => {
  const hay = box('hay', 5, 0.5, 1.4, 1, { fixed: undefined, skin: 'hay', burns: 2 });

  it('light what can burn by night, and nothing by day', () => {
    const g = start([hay, firefly(5, 1.2)]);
    run(g, 1.9);
    expect(g.fires!.isBurning(g.body('hay')!)).toBe(false);
    run(g, 1);
    expect(g.fires!.isBurning(g.body('hay')!)).toBe(true);
  });

  it('light a line that has lain across them all day', () => {
    const g = start([box('a', 3, 2, 0.4, 4), box('b', 7, 2, 0.4, 4), firefly(5, 4.1)]);
    g.drawShape([[2.8, 4.1], [7.2, 4.1]]);
    run(g, 1.9);
    expect(g.fires!.fuses).toHaveLength(0);
    run(g, 0.4);
    expect(g.fires!.fuses).toHaveLength(1);
  });

  it('harm no hen', () => {
    const pieces = [hen(5, 0.45), firefly(5, 0.9)];
    const g = start(pieces);
    run(g, 6);
    expect(g.status).toBe('running');
    // As a fire in the same place would.
    const h = start([hen(5, 0.45), { ...firefly(5, 0.9), firefly: undefined, fire: true }]);
    run(h, 1);
    expect(h.status).toBe('lost');
  });

  it('go out in the water for good', () => {
    const g = start([firefly(5, 1)], { ...TURNS, water: [{ x: 3, y: 0, w: 4, h: 2 }] });
    run(g, 3);
    expect(g.daynight!.isGlowing(g.body('fly')!)).toBe(false);
    g.body('fly')!.setPosition({ x: 9, y: 5 });
    run(g, 5);
    expect([g.daynight!.now, g.daynight!.isGlowing(g.body('fly')!)]).toEqual(['night', false]);
    const dry = run(start([firefly(5, 1)]), 3);
    expect(dry.daynight!.isGlowing(dry.body('fly')!)).toBe(true);
  });
});

describe('meetings', () => {
  it('has a firefly pop a kernel, warm an egg and light a rocket, all of them by night only', () => {
    const kernel = ball('corn', 2, 0.22, { shape: { kind: 'ball', r: 0.22 }, skin: 'kernel', pops: 0.6 });
    const egg = ball('egg', 5, 0.35, { shape: { kind: 'ball', r: 0.35 }, skin: 'egg', fragile: 5, hatches: 0.6 });
    const rocket: PieceDef = { id: 'rocket', shape: { kind: 'box', w: 0.6, h: 1.5 }, x: 8, y: 1.15, density: 1, rocket: { push: 24, lasts: 1 } };
    const flies = [2, 5, 8].map((x, i) => ({ ...firefly(x + (i < 2 ? 0.55 : 0), i < 2 ? 0.3 : 0.2), id: `fly${i}` }));
    const g = start([kernel, egg, rocket, box('pad', 7.4, 0.2, 0.4, 0.4), box('pad2', 8.6, 0.2, 0.4, 0.4), ...flies]);
    const state = () => [g.popcorn!.kernels[0].popped, g.hatching!.count.hatched > 0, g.rockets!.rockets[0].flying || y(g, 'rocket') > 2];
    run(g, 1.95);
    expect(state()).toEqual([false, false, false]);
    run(g, 2);
    expect(state()).toEqual([true, true, true]);
  });

  it('has lightning pass over a flower that is shut', () => {
    const g = start([flower('night', 3, 9), box('post', 7, 2, 0.4, 4)], { ...TURNS, storm: { every: 1.5 } });
    expect(g.storm!.peak!.def!.id).toBe('post');
    run(g, 2.5);
    expect(g.storm!.peak!.def!.id).toBe('night');
  });

  it('gives a vine nothing to hold on to on a flower', () => {
    const pot: PieceDef = { id: 'pot', shape: { kind: 'box', w: 0.9, h: 0.7 }, x: 5, y: 0.35, fixed: true, vine: 6 };
    const g = start([pot, flower('day', 5, 3)]);
    expect((g.vines as unknown as { noHold: Set<unknown> }).noHold.has(g.body('day'))).toBe(true);
  });
});

describe('foxes', () => {
  it('sleep by day, and wake up at night', () => {
    // She comes to lie against him.
    const pieces = [box('ramp', 3, 0.6, 3, 0.2, { angle: -12 }), hen(2.4, 1.5), fox(6, 0.45)];
    const g = start(pieces, { daynight: { day: 6, night: 3 } });
    run(g, 5.9);
    expect(g.status).toBe('running');
    expect(g.yard!.foxes[0].asleep).toBe(true);
    run(g, 0.2);
    expect([g.status, g.yard!.caught?.id]).toEqual(['lost', 'hen']);
    expect(run(start(pieces, {}), 5).status).toBe('lost');
  });

  it('pace only by night', () => {
    const g = start([fox(3, 0.45, { patrol: { to: 7, speed: 1.5 } })]);
    const x = () => g.body('fox')!.getPosition().x;
    run(g, 1.9);
    expect([x(), g.yard!.patrolled]).toEqual([3, false]);
    run(g, 2);
    expect(x()).toBeGreaterThan(4);
    run(g, 1.2);
    const asleep = x();
    run(g, 1);
    expect(x()).toBeCloseTo(asleep, 2);
  });
});

describe('waiting', () => {
  it('goes on for one whole turn of the clock after all else is still', () => {
    const g = start([flower('day', 5, 5)]);
    run(g, 4);
    expect([g.isMoving(), g.settledFor]).toEqual([true, 0]);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(0);
    // Though the clock runs on, and so does what goes by it.
    expect(g.restless).toBe(true);
  });

  it('is for nothing if nothing goes by the clock', () => {
    const g = start([hen(5, 0.45)]);
    run(g, 4);
    expect(g.isMoving()).toBe(false);
  });

  it('asks for few repaints', () => {
    const g = start([]);
    const seen = new Set<number>();
    const { daynight } = start([], { daynight: { day: 20, night: 20 } });
    run(g, 0);
    for (let i = 0; i < 600; i++) daynight!.before(true), seen.add(daynight!.notch);
    expect(seen.size).toBeLessThan(45);
  });
});

describe('undo and replay', () => {
  const pieces = [flower('day', 3, 5), flower('night', 7, 5), ball('a', 3, 5.65, { metal: true }), ball('b', 7, 8, { metal: true }), fox(5, 0.45, { patrol: { to: 8, speed: 1 } }), firefly(1, 1.2)];
  const level = bare(pieces, { daynight: { day: 2, night: 2.5 } });
  const spots = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()].join());

  it('come back to the same time of day', () => {
    const g = new Attempt(level);
    g.drawShape(DOT);
    run(g, 3.3);
    const was = [spots(g), g.daynight!.age];
    expect(g.drawShape([[5, 10], [6, 10]])).toBe(true);
    run(g, 2);
    const back = new Rewinder().undo(g)!;
    expect([back.daynight!.age, back.daynight!.now]).toEqual([was[1], 'night']);
    expect(spots(back)).toEqual(was[0]);
    // And it waits for the next line, as the clock would run on.
    expect(back.waiting).toBe(true);
  });

  it('are the same every time', () => {
    const once = () => {
      const g = start(pieces, { daynight: level.daynight });
      g.drawShape([[6, 9], [8, 9.4]]);
      return spots(run(g, 11));
    };
    expect(once()).toEqual(once());
  });
});

describe('sky, sound and words', () => {
  it('keeps the sun clear of the pieces, and the opening note clear of the sun', () => {
    const roof = box('roof', 5, 12, 6, 1.5);
    const { level } = board([roof], TURNS);
    const [x, h] = sunOf(level);
    expect(Math.abs(x - 5) - 3 >= 0.9 || Math.abs(h - 12) - 0.75 >= 0.9).toBe(true);
    // Everywhere else it is where it was.
    expect(sunOf({ ...level, daynight: undefined })).toEqual(sunOf({ ...level, daynight: undefined, pieces: [] }));
    // A note as wide as the board can only be below it.
    const note = { top: 13.7, w: 10, h: 1.2 };
    expect(clearTop(board([]), 5, note)).toBe(13.7);
    const top = clearTop(board([], TURNS), 5, note);
    expect(top).toBeLessThanOrEqual(sunOf(board([], TURNS).level)[1] - 1);
  });

  it('sounds once at dusk and once at dawn', () => {
    const night = vi.spyOn(sfx, 'crickets').mockImplementation(() => {});
    const day = vi.spyOn(sfx, 'cockcrow').mockImplementation(() => {});
    const g = start([]);
    const listen = gameSounds(g);
    run(g, 5.5, listen);
    expect([night, day].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });

  it('is told in words', () => {
    const g = board([flower('day', 3, 5), firefly(5, 5), fox(8, 0.5)], TURNS);
    expect(describeDayNight(g.daynight!, g.level)).toBe('A day lasts 2 seconds and a night 3 seconds. Now it is day. One flower is open by day, and holds things up then. Fireflies glow by night, and light what can burn. The fox sleeps by day and is awake by night.');
    expect(warnOfNight({ day: 2, night: 3 })).toBe('Nothing moves until your first shape lands. 2 seconds later night falls.');
    expect(warnOfNight({ day: 2, night: 1, from: 'night' })).toBe('Nothing moves until your first shape lands. 1 second later the sun comes up.');
  });

  it('cannot be night for good as well', () => {
    const level = { ...LEVELS[0], ...TURNS, dark: true };
    expect(cleanLevel(level)).toMatchObject(TURNS);
    expect(cleanLevel(level)).not.toHaveProperty('dark');
  });
});

describe('free play', () => {
  it('begins with a day when it is turned on, and stops when it is turned off', () => {
    const pieces = [flower('night', 5, 5), firefly(2, 6), ball('a', 5, 8)];
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    run(g, 3);
    const now = g.board();
    const on = g.changed({ now, next: { ...now, ...TURNS } });
    expect(on.daynight!.wait.left).toBe(120);
    run(on, 2.5);
    expect([on.daynight!.now, isOpen(on, 'night'), on.daynight!.isGlowing(on.body('fly')!)]).toEqual(['night', true, true]);
    // Something else changes, and it stays night.
    const here = on.board();
    const same = on.changed({ now: here, next: { ...here, moon: true } });
    expect([same.daynight!.age, same.daynight!.now, isOpen(same, 'night')]).toEqual([on.daynight!.age, 'night', true]);
    const last = same.board();
    const off = same.changed({ now: last, next: { ...last, daynight: undefined } });
    expect([off.daynight!.now, isOpen(off, 'night'), off.daynight!.isGlowing(off.body('fly')!)]).toEqual(['day', false, false]);
  });
});

describe('the chapter', () => {
  /** Three wait for one half of the clock, or have to be done before it is over: whether a day, or a night, without an end wins them. The rest need both halves. */
  const ONE_HALF: Record<string, [boolean, boolean]> = {
    'dusk-nodding-off': [false, true],
    'dusk-early-bird': [true, false],
    'dusk-sleeping-fox': [true, false],
  };

  it('needs the sun or the moon every time', () => {
    const levels = LEVELS.filter((l) => l.chapter === 'dusk');
    for (const level of levels) {
      expect(level.daynight, level.id).toBeDefined();
      expect(decodeLevel(encodeLevel(level))).toMatchObject({ ok: true, level: { daynight: level.daynight } });
      const always = (from: 'day' | 'night') => replay({ ...level, daynight: { day: 1000, night: 1000, from } }, SOLUTIONS[level.id]).game.status === 'won';
      expect([always('day'), always('night')], level.id).toEqual(ONE_HALF[level.id] ?? [false, false]);
    }
  });
});

it('costs next to nothing', () => {
  const pieces = [...Array.from({ length: 8 }, (_, i) => ({ ...flower(i % 2 ? 'day' : 'night', 1 + i * 1.1, 3 + i), id: `f${i}` })), firefly(2, 1), firefly(4, 1)].map((p, i) => ({ ...p, id: `${p.id}${i}` }));
  const watch = stopwatch();
  for (let k = 0; k < 3; k++) {
    const g = start(pieces);
    watch.time(() => run(g, 20));
  }
  expect(watch.best / 1200).toBeLessThan(0.3);
});
