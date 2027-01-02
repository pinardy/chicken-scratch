import { Vec2 } from 'planck';
import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { FRIGHT, POST, REACH } from '../src/game/scarecrows';
import { scare } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, id = 'hen'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...extra });
const fox = (x: number, to?: number, id = 'fox'): PieceDef => ({ id, shape: { kind: 'fox', w: 1.4 }, x, y: 0.462, ...(to !== undefined && { patrol: { to } }) });
const crow = (x: number, y: number, drops: [number, number]): PieceDef => ({ id: 'crow', shape: { kind: 'crow', w: 1.2 }, x, y, fixed: true, drops });
const post = (id: string, x: number, y = POST.h / 2, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', ...POST }, x, y, scarecrow: REACH, ...extra });

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, scarecrows: 2, par: { time: 9, shapes: 1 }, ...extra,
});
const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step();
    each?.();
  }
};
/** Set going by a dot in a corner, where it is in nobody's way. */
const go = (g: Game, seconds = 0): Game => {
  expect(g.drawShape([[0.2, 12]])).toBe(true);
  run(g, seconds);
  return g;
};
const at = (g: Game, id: string): [number, number] => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const fled = (g: Game, id = 'fox') => g.yard!.hasFled(g.body(id)!);
/** The least that his nose gets to, over so many seconds. */
const nearest = (g: Game, seconds: number) => {
  let least = Infinity;
  run(g, seconds, () => (least = Math.min(least, g.body('fox')!.getPosition().x - 0.7)));
  return least;
};

describe('putting a scarecrow down', () => {
  it('drops it from the finger onto what is below, before the first shape or after, and starts nothing', () => {
    const g = new Game(yard([box('shelf', 2, 4, 2, 0.3)]));
    expect(g.scare([6, 3])).toBe(true);
    expect([g.status, g.time, g.scarecrows!.left]).toEqual(['ready', 0, 1]);
    const [first] = g.scarecrows!.all;
    expect(first.body.getPosition().y).toBeCloseTo(POST.h / 2, 1);
    expect(first.def.id.startsWith('~')).toBe(true);
    run(g, 1);
    expect([g.status, g.time]).toEqual(['ready', 0]);
    go(g, 0.5);
    expect(g.scare([2, 6])).toBe(true);
    run(g, 1);
    expect(g.scarecrows!.all[1].body.getPosition().y).toBeCloseTo(4.15 + POST.h / 2, 1);
    expect(g.scarecrows!.standing).toHaveLength(2);
    // That was the last one.
    expect(g.scare([8, 1])).toBe(false);
    expect(g.scarecrows!.count.scarecrowsPut).toBe(2);
  });

  it('wants room, level ground under both feet, and no chicken wire', () => {
    const g = new Game(yard([box('block', 3.5, 0.25, 1, 0.5), box('low', 8, 1.5, 2, 0.3)], { noDraw: [{ x: 5, y: 0, w: 1.5, h: 14 }] }));
    const can = (x: number, y: number) => g.scarecrows!.spot([x, y]).ok;
    expect([can(1.5, 1), can(3.5, 2)]).toEqual([true, true]);
    // Half on the block and half beside it.
    expect(can(3, 2)).toBe(false);
    // Behind the wire, and only an arm behind it.
    expect([can(5.8, 1), can(4.85, 1), can(4.7, 1)]).toEqual([false, false, true]);
    // Under a shelf that is lower than it is tall.
    expect(can(8, 0.5)).toBe(false);
    expect(g.scare([8, 0.5])).toBe(false);
    expect(g.scarecrows!.left).toBe(2);
    expect(g.scare([1.5, 1])).toBe(true);
    // Not where one stands already.
    expect(can(1.6, 1)).toBe(false);
  });

  it('hangs from the ceiling where up is down', () => {
    const g = new Game(yard([box('roof', 5, 9, 6, 0.4)], { upside: [{ x: 0, y: 5, w: 10, h: 9 }] }));
    const spot = g.scarecrows!.spot([5, 7]);
    expect(spot.ok).toBe(true);
    expect(spot.y).toBeCloseTo(8.8 - POST.h / 2, 1);
    expect(Math.abs(spot.angle)).toBeCloseTo(Math.PI, 5);
    expect(g.scare([5, 7])).toBe(true);
    go(g, 2);
    const [s] = g.scarecrows!.all;
    expect(s.fallen).toBe(false);
    expect(s.body.getPosition().y).toBeCloseTo(8.8 - POST.h / 2, 1);
  });

  it('has none where the level gives none', () => {
    const g = new Game(yard([], { scarecrows: undefined }));
    expect(g.scarecrows).toBeNull();
    expect(g.scare([5, 1])).toBe(false);
  });
});

describe('a fox and a scarecrow', () => {
  const beat = yard([fox(8.6, 2), hen(1, 0.45)]);

  it('turns him back where its ring begins', () => {
    const g = new Game(beat);
    expect(g.scare([4.5, 1])).toBe(true);
    const nose = nearest(go(g), 14);
    const edge = 4.5 + Math.sqrt(REACH ** 2 - 0.3 ** 2);
    expect(nose).toBeGreaterThan(edge - 0.1);
    expect(nose).toBeLessThan(edge + 0.1);
    expect([g.status, fled(g)]).toEqual(['running', false]);
  });

  it('and without one he gets the hen', () => {
    const g = go(new Game(beat));
    run(g, 14);
    expect(g.status).toBe('lost');
  });

  it('scares through walls and floors', () => {
    const g = new Game(yard([fox(8.6, 2), hen(1, 0.45), box('roof', 5, 1.3, 10, 0.2)]));
    expect(g.scare([4.5, 3])).toBe(true);
    const nose = nearest(go(g), 14);
    expect(nose).toBeGreaterThan(4.5 + 1.7);
    expect(nose).toBeLessThan(4.5 + 1.95);
  });

  it('sends one who only stands there running, and for good', () => {
    const g = new Game(yard([fox(7)]));
    g.scare([5, 1]);
    go(g, FRIGHT - 0.1);
    expect(fled(g)).toBe(false);
    run(g, 0.2);
    expect([fled(g), g.scarecrows!.count.foxesShooed]).toEqual([true, 1]);
    expect(g.check({ type: 'fled', a: 'fox' })).toBe(true);
    run(g, 4);
    expect(g.isMoving()).toBe(false);
    expect(g.body('fox')!.isActive()).toBe(false);
  });

  it('leaves one alone who is out of reach, or on his way out', () => {
    const far = new Game(yard([fox(7.8)]));
    far.scare([5, 1]);
    go(far, 6);
    expect(fled(far)).toBe(false);
    // He starts inside the ring and walks out of it. Coming back, he turns at its edge every time.
    const pacing = new Game(yard([fox(6.2, 9.2)]));
    pacing.scare([5, 1]);
    go(pacing, 20);
    expect(fled(pacing)).toBe(false);
  });

  it('sends one running who has no room left to walk', () => {
    const g = new Game(yard([fox(8.6, 7.6)]));
    g.scare([6.6, 1]);
    go(g, 5);
    expect(fled(g)).toBe(true);
  });

  it('scares nobody before the first shape', () => {
    const g = new Game(yard([fox(7)]));
    g.scare([5, 1]);
    run(g, 5);
    expect(fled(g)).toBe(false);
  });
});

describe('a crow and a scarecrow', () => {
  const nest = yard([crow(3, 9, [1, 12]), { id: 'chick', shape: { kind: 'ball', r: 0.3 }, x: 8, y: 0.3, skin: 'chick' }]);

  it('takes nothing from inside the ring', () => {
    const g = new Game(nest);
    g.scare([6.5, 1]);
    go(g, 10);
    expect(at(g, 'chick')[1]).toBeLessThan(0.5);
    expect(g.crows!.crows[0].mood).toBe('sits');
  });

  it('and without one he does', () => {
    const g = go(new Game(nest), 10);
    expect(at(g, 'chick')[0]).toBeLessThan(3);
  });

  it('flies off for good when his perch is inside it', () => {
    const g = new Game(yard([crow(5, 8, [1, 12]), { id: 'chick', shape: { kind: 'ball', r: 0.3 }, x: 8, y: 0.3, skin: 'chick' }, box('shelf', 6.5, 6.2, 1.2, 0.3)]));
    expect(g.scare([6.5, 6.6])).toBe(true);
    go(g, 8);
    expect(g.crows!.crows[0].mood).toBe('off');
    expect(at(g, 'chick')[1]).toBeLessThan(0.5);
  });
});

describe('one that has fallen', () => {
  it('scares nobody, and stays that way', () => {
    const g = new Game(yard([fox(7)]));
    g.scare([5, 1]);
    go(g, 0.5);
    const [s] = g.scarecrows!.all;
    expect(g.scarecrows!.scares([6, 0.5])).toBe(true);
    s.body.setTransform(new Vec2(5, 0.3), Math.PI / 2);
    run(g, 0.1);
    expect([s.fallen, g.scarecrows!.count.scarecrowsDown, g.scarecrows!.scares([6, 0.5])]).toEqual([true, 1, false]);
    // Even stood up again.
    s.body.setTransform(new Vec2(5, 0.85), 0);
    run(g, 4);
    expect([s.fallen, fled(g)]).toEqual([true, false]);
  });

  it('is what a line does that falls on its hat, but not a hen that rolls into its foot', () => {
    const shoved = new Game(yard([hen(2, 2.2), box('ramp', 1.6, 1, 3, 0.3, { angle: -20 })]));
    shoved.scare([6, 1]);
    go(shoved, 6);
    expect(shoved.scarecrows!.all[0].fallen).toBe(false);
    const hit = new Game(yard([]));
    hit.scare([6, 1]);
    expect(hit.drawShape([[4.7, 0.3], [5.2, 2.9]])).toBe(true);
    run(hit, 5);
    expect(hit.scarecrows!.all[0].fallen).toBe(true);
  });

  it('is never one that is nailed to the board, and can be one of the level\u2019s own', () => {
    const g = go(new Game(yard([post('nailed', 3, 0.8, { fixed: true }), post('loose', 7)], { scarecrows: undefined })), 1);
    const [nailed, loose] = g.scarecrows!.all;
    expect([nailed.body.isStatic(), loose.body.isDynamic(), g.scarecrows!.left]).toEqual([true, true, 0]);
    expect(g.drawShape([[5.7, 0.3], [6.2, 2.9]])).toBe(true);
    expect(g.drawShape([[1.7, 0.3], [2.2, 2.9]])).toBe(true);
    run(g, 5);
    expect([nailed.fallen, loose.fallen]).toEqual([false, true]);
    expect([g.scarecrows!.scares([3, 2]), g.scarecrows!.scares([7, 2])]).toEqual([true, false]);
  });
});

describe('meeting other things', () => {
  it('is blown over by a fan', () => {
    const g = new Game(yard([box('fan', 0.6, 0.8, 0.7, 1.6, { wind: { reach: 9, push: 9 } })]));
    g.scare([5, 1]);
    go(g, 6);
    expect(g.scarecrows!.all[0].fallen).toBe(true);
  });

  it('floats in a pond like a buoy, head up, and goes on scaring', () => {
    const g = new Game(yard([box('left', 2, 2, 0.4, 4), box('right', 8, 2, 0.4, 4)], { water: [{ x: 2.2, y: 0, w: 5.6, h: 3 }] }));
    expect(g.scare([5, 1])).toBe(true);
    go(g, 8);
    const [s] = g.scarecrows!.all;
    expect(s.fallen).toBe(false);
    expect(s.body.getPosition().y).toBeGreaterThan(3);
    expect(g.scarecrows!.scares([5, 4])).toBe(true);
  });

  it('rides along in a cart, and scares from there', () => {
    const level = LEVELS.find((l) => l.id === 'scarecrow-cart')!;
    const ride = replay(level, [scare(0, 2.1, 3.6), { at: 0, points: [[0.4, 1], [1.2, 1]] }], 16).game;
    expect([ride.status, ride.scarecrows!.count.foxesShooed, ride.scarecrows!.all[0].fallen]).toEqual(['won', 2, false]);
    const without = replay(level, [{ at: 0, points: [[0.4, 1], [1.2, 1]] }], 16).game;
    expect(without.status).toBe('running');
  });

  it('never finds a golden egg by itself', () => {
    const g = new Game(yard([], { golden: { at: [5, 0.8], secret: false } }));
    expect(g.scare([5, 1])).toBe(true);
    go(g, 1);
    expect(g.golden!.foundAt).toBeNull();
    const own = go(new Game(yard([post('loose', 5)], { golden: { at: [5, 0.8], secret: false } })), 1);
    expect(own.golden!.foundAt).not.toBeNull();
  });
});

describe('as part of an attempt', () => {
  const level = yard([fox(8.6, 2), hen(0.6, 0.45)]);
  const played = () => {
    const a = new Attempt(level);
    a.scare([5, 1]);
    a.drawShape([[0.2, 12]]);
    run(a, 1);
    a.scare([3, 2]);
    run(a, 3);
    return a;
  };

  it('it can be taken back, one at a time and before the first shape as well', () => {
    const a = played();
    expect(a.inputs.map((i) => i.type)).toEqual(['scare', 'shape', 'scare']);
    const back = new Rewinder().undo(a)!;
    expect([back.scarecrows!.all.length, back.scarecrows!.left, back.status]).toEqual([1, 1, 'running']);
    const twice = new Rewinder().undo(back)!;
    expect([twice.scarecrows!.all.length, twice.status]).toEqual([1, 'ready']);
    const thrice = new Rewinder().undo(twice)!;
    expect([thrice.scarecrows!.all.length, thrice.scarecrows!.left, thrice.status]).toEqual([0, 2, 'ready']);
  });

  it('it is the same in a replay', () => {
    const a = played();
    const film = new Playback(a);
    for (let i = 0; i < 2000 && film.steps < a.steps; i++) film.step();
    expect(film.inputs).toEqual(a.inputs);
    expect(film.scarecrows!.all.map((s) => [s.body.getPosition().x, s.body.getPosition().y, s.body.getAngle()])).toEqual(a.scarecrows!.all.map((s) => [s.body.getPosition().x, s.body.getPosition().y, s.body.getAngle()]));
    expect(at(film, 'fox')).toEqual(at(a, 'fox'));
  });

  it('a hint says where it goes', () => {
    const plan = planOf(level, [scare(0, 5, 1), { at: 0, points: [[0.2, 12]] }]);
    expect(plan).toBeTruthy();
    const a = new Attempt(level);
    expect(todo(plan!, a)).toMatchObject({ type: 'scare' });
    a.scare([5.2, 1.4]);
    expect(todo(plan!, a)).toMatchObject({ type: 'draw' });
  });

  it('goes through the editor, loose or nailed down, and as nothing else', () => {
    const made = cleanLevel({ ...yard([post('p0', 3), post('p1', 7, 0.8, { fixed: true })], { scarecrows: 3 }), id: 'my:1', win: [{ type: 'above', a: 'p0', y: 5 }] })!;
    expect(made.pieces.map((p) => [p.fixed, p.scarecrow])).toEqual([[undefined, REACH], [true, REACH]]);
    expect(made.scarecrows).toBe(3);
    expect(decodeLevel(encodeLevel(made))).toMatchObject({ ok: true, level: made });
    const odd = cleanLevel({ ...made, pieces: [{ ...made.pieces[0], burns: 3, metal: true, breaks: 4, scarecrow: 99 }] })!;
    expect(odd.pieces[0]).toEqual({ ...made.pieces[0], scarecrow: 6 });
  });

  it('costs next to nothing', () => {
    const g = new Game(yard([fox(8.6, 2), fox(1.5, 4, 'fox2'), crow(5, 9, [1, 12]), post('a', 3), post('b', 6.5, 0.8, { fixed: true })], { scarecrows: 2 }));
    g.scare([5, 1]);
    go(g, 0.5);
    const watch = stopwatch();
    watch.time(() => {
      for (let i = 0; i < 2000; i++) {
        g.scarecrows!.before(1 / 60, true);
        g.scarecrows!.after(1 / 60, true);
      }
    });
    expect(watch.best / 2000).toBeLessThan(0.02);
    const aim = stopwatch();
    aim.time(() => {
      for (let i = 0; i < 500; i++) g.scarecrows!.spot([1 + (i % 8), 1 + (i % 5)]);
    });
    expect(aim.best / 500).toBeLessThan(0.3);
  });
});
