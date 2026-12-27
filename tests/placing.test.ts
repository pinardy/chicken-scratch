import { describe, expect, it } from 'vitest';
import { dragHandle, handlesFor } from '../src/editor/handles';
import { cleanLevel } from '../src/editor/validate';
import { addRegion, moveTo, remove, duplicate, starter } from '../src/editor/ops';
import { byHand } from '../src/editor/sketchLines';
import { Game } from '../src/game/engine';
import { PLACE_LEVELS } from '../src/game/chapters/place';
import { PLACE_SOLUTIONS } from '../src/game/solutions/place';
import { Playback } from '../src/game/playback';
import { canPlace, placedAs, STAR_R } from '../src/game/placing';
import { nailsOf } from '../src/game/sketch';
import { isSparing } from '../src/game/thirdStar';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, lastInput } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble } from './jumble';
import { stopwatch } from './stopwatch';

const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 2, y: 8, skin: 'hen' };
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const AREA = { piece: 'hen', x: 1, y: 5, w: 6, h: 6 };
const yard = (pieces: PieceDef[] = [], extra: Partial<LevelDef> = {}): LevelDef => bare([hen, ...pieces], { placing: AREA, ...extra });
const at = (g: Game, id = 'hen'): Vec => [g.body(id)!.getPosition().x, g.body(id)!.getPosition().y];
const near = (a: Vec, b: Vec, slack = 0.03) => {
  expect(Math.abs(a[0] - b[0]), `${a} and ${b}`).toBeLessThan(slack);
  expect(Math.abs(a[1] - b[1]), `${a} and ${b}`).toBeLessThan(slack);
};

describe('choosing where to start', () => {
  it('waits until the player lets go, for as long as it takes', () => {
    const g = new Game(yard());
    run(g, 2);
    expect([g.status, g.time]).toEqual(['ready', 0]);
    near(at(g), [2, 8], 1e-9);
    expect(g.place([4, 9])).toBe(true);
    run(g, 2);
    near(at(g), [4, 9], 1e-9);
    expect(g.start()).toBe(true);
    run(g, 0.5);
    expect(at(g)[1]).toBeLessThan(8);
    // And from then on she is on her own.
    expect(g.place([3, 9])).toBe(false);
    expect(g.start()).toBe(false);
  });

  it('keeps all of her in the area', () => {
    const g = new Game(yard());
    for (const [want, got] of [[[-5, 20], [1.45, 10.55]], [[9, 0], [6.55, 5.45]], [[4, 5], [4, 5.45]]] as Vec[][]) {
      expect(g.place(want)).toBe(true);
      near(at(g), got);
    }
  });

  it('never puts her into anything, but right beside it', () => {
    const g = new Game(yard([box('wall', 4, 8, 1, 3)], { sketch: [{ points: [[2, 6], [3, 6]], held: 'ends' }] }));
    for (const want of [[4, 8], [3.6, 8.4], [2.5, 6], [4.4, 9.2]] as Vec[]) {
      expect(g.place(want)).toBe(true);
      const [x, y] = at(g);
      const off = Math.hypot(Math.max(Math.abs(x - 4) - 0.5, 0), Math.max(Math.abs(y - 8) - 1.5, 0));
      expect(off, String(want)).toBeGreaterThan(0.44);
      const line = Math.hypot(x - Math.min(3, Math.max(2, x)), y - 6);
      expect(line, String(want)).toBeGreaterThan(0.5);
      // Not flung across the board either.
      expect(Math.hypot(x - want[0], y - want[1])).toBeLessThan(2.1);
    }
  });

  it('leaves her where she is if there is no room at all', () => {
    const g = new Game(yard([box('block', 4, 8, 6, 6)], { pieces: [{ ...hen, x: 9, y: 1 }, box('block', 4, 8, 6, 6)] }));
    expect(g.place([4, 8])).toBe(false);
    near(at(g), [9, 1], 1e-9);
  });

  it('goes by where she is wanted, and not by where she was before', () => {
    const [a, b] = [new Game(yard([box('wall', 4, 8, 1, 3)])), new Game(yard([box('wall', 4, 8, 1, 3)]))];
    for (const p of [[6, 6], [1, 10], [3, 7]] as Vec[]) a.place(p);
    a.place([4, 8]);
    b.place([4, 8]);
    expect(at(a)).toEqual(at(b));
  });

  it('is no place for drawing', () => {
    const g = new Game(yard([], { stamps: undefined }));
    expect(g.beginStroke([8, 12])).toBe(false);
    expect(g.drawShape([[8, 12], [9, 12]])).toBe(false);
    g.start();
    run(g, 0.2);
    expect(g.drawShape([[8, 12], [9, 12]])).toBe(false);
    expect(g.result().shapes).toBe(0);
  });

  it('puts other things as well, whatever their shape and angle', () => {
    const crate: PieceDef = { id: 'crate', shape: { kind: 'box', w: 2, h: 0.4 }, x: 3, y: 8, angle: 90 };
    const g = board([crate], { placing: { ...AREA, piece: 'crate' } });
    g.place([0, 0]);
    near(at(g, 'crate'), [1.2, 6]);
    expect(placedAs(g.level)).toBe('it');
    expect(placedAs(yard())).toBe('her');
    for (const no of [{ fixed: true }, { pivot: [1, 1] as Vec }]) expect(canPlace({ ...crate, ...no })).toBe(false);
  });
});

describe('the star on the way', () => {
  const starry = (star: Vec) => yard([], { placing: { ...AREA, star }, win: [{ type: 'touch', a: 'hen', b: 'floor' }], hold: 0, par: { time: 9, shapes: 1 } });
  const fall = (star: Vec, from: Vec) => {
    const g = new Game(starry(star));
    g.place(from);
    g.start();
    run(g, 4);
    expect(g.status).toBe('won');
    return g;
  };

  it('has to be touched for the third star', () => {
    const [through, past] = [fall([4, 3], [4, 9]), fall([4, 3], [6, 9])];
    expect(through.result()).toMatchObject({ stars: 3, shapes: 0, star: true });
    expect(past.result()).toMatchObject({ stars: 2, shapes: 1, star: false });
    expect(through.placing!.caughtAt).toBeGreaterThan(0.5);
    // By any part of her.
    expect(fall([4, 3], [4 + 0.45 + STAR_R - 0.03, 9]).result().star).toBe(true);
    expect(fall([4, 3], [4 + 0.45 + STAR_R + 0.03, 9]).result().star).toBe(false);
  });

  it('is not touched by being put there', () => {
    const g = new Game(starry([4, 8]));
    g.place([4, 8]);
    g.place([6, 9]);
    g.start();
    run(g, 4);
    expect(g.result().star).toBe(false);
  });

  it('comes with the win if there is none', () => {
    const { placing: _, ...level } = starry([4, 3]);
    const g = new Game({ ...level, placing: AREA });
    g.start();
    run(g, 4);
    expect(g.result()).toMatchObject({ stars: 3, shapes: 0 });
    expect(g.result()).not.toHaveProperty('star');
    // In a saved run as well, and elsewhere it still goes by the shapes.
    expect([isSparing(level, 1), isSparing(starry([1, 1]), 1), isSparing(starry([1, 1]), 0)]).toEqual([true, false, true]);
  });
});

describe('lines that are there from the start', () => {
  const lines = (sketch: LevelDef['sketch'], pieces: PieceDef[] = []) => new Game(yard(pieces, { sketch }));

  it('hang there until it begins, and then do as they are held', () => {
    const g = lines([{ points: [[1, 3], [3, 3]] }, { points: [[4, 3], [6, 3]], held: 'ends' }, { points: [[7, 3], [9, 3]], held: 'middle' }]);
    const y = () => g.drawn.map((d) => d.body.getPosition().y);
    const before = y();
    run(g, 1);
    expect(y()).toEqual(before);
    g.start();
    run(g, 2);
    const after = y();
    expect(before[0] - after[0]).toBeGreaterThan(2);
    expect(Math.abs(before[1] - after[1])).toBeLessThan(0.02);
    expect(Math.abs(before[2] - after[2])).toBeLessThan(0.3);
  });

  it('count as no shapes and no pins', () => {
    const g = new Game(bare([hen], { pins: 1, sketch: [{ points: [[4, 3], [6, 3]], held: 'ends' }] }));
    expect([g.shapes.length, g.pinsLeft]).toEqual([0, 1]);
    expect(g.start()).toBe(false);
    expect(g.tapPin([4, 3])).toBe('denied');
    expect(g.pins).toHaveLength(2);
    expect(g.drawShape([[1, 1], [3, 1]])).toBe(true);
    expect(g.tapPin([2, 1])).toBe('pinned');
    expect([g.shapes.length, g.pinsLeft, g.result().shapes]).toEqual([1, 0, 1]);
    expect(g.start()).toBe(true);
  });

  it('have the ways of their ink', () => {
    const top = (ink: 'normal' | 'bouncy') => {
      const g = lines([{ points: [[1, 2], [4, 2]], ink, held: 'ends' }], [box('rest', 2.5, 1.46, 3, 0.9)]);
      g.place([2.5, 8]);
      g.start();
      run(g, 1.2);
      let high = 0;
      run(g, 1.5, () => (high = Math.max(high, at(g)[1])));
      return high;
    };
    expect(top('bouncy')).toBeGreaterThan(top('normal') + 1.5);
  });

  it('have their nails at sensible spots', () => {
    expect(nailsOf({ points: [[1, 1], [2, 1], [5, 1]], held: 'middle' })).toEqual([[3, 1]]);
    expect(nailsOf({ points: [[1, 1], [2, 1], [5, 1]], held: 'ends' })).toEqual([[1, 1], [5, 1]]);
    expect(nailsOf({ points: [[1, 1]], held: 'ends' })).toEqual([[1, 1]]);
    expect(nailsOf({ points: [[1, 1], [3, 1], [3, 3], [1, 3], [1, 1]], held: 'ends' })).toEqual([[1, 1], [3, 3]]);
    expect(nailsOf({ points: [[1, 1], [2, 1]] })).toEqual([]);
  });

  it('come in every ink, and all of it stays in one piece', () => {
    for (const ink of ['normal', 'bouncy', 'ice', 'balloon', 'rope', 'honey', 'vanish', 'copper', 'elastic', 'glider'] as const) {
      const g = lines([{ points: [[4, 6], [6, 6.5]], ink, held: 'middle' }, { points: [[7, 5], [8, 5]], ink }, { points: [[9, 9]], ink }]);
      g.start();
      run(g, 3);
      for (const { body } of g.drawn) expect(Number.isFinite(body.getPosition().x + body.getAngle()), ink).toBe(true);
    }
  });
});

describe('undo and replay', () => {
  const level = PLACE_LEVELS[0];

  it('take back the letting go first, and then the place', () => {
    let g = new Attempt(level);
    const home = at(g);
    g.place([5, 7]);
    g.place([4.8, 7.6]);
    const put = at(g);
    g.start();
    run(g, 0.5);
    expect(lastInput(g)).toBe('start');
    g = new Rewinder().undo(g)!;
    expect(g.status).toBe('ready');
    expect(at(g)).toEqual(put);
    expect(g.place([5, 7])).toBe(true);
    g = new Rewinder().undo(g)!;
    expect(at(g)).toEqual(home);
    expect(g.inputs).toEqual([]);
  });

  it('come to the same end, and nobody can meddle', () => {
    for (const l of PLACE_LEVELS) {
      const g = new Attempt(l);
      g.place(PLACE_SOLUTIONS[l.id][0].place!);
      g.start();
      for (let i = 0; i < 1200 && g.status === 'running'; i++) g.step();
      expect(g.status, l.id).toBe('won');
      const again = new Playback(g);
      for (let i = 0; i < 1500 && again.status !== 'won'; i++) {
        again.place();
        again.step();
      }
      expect([again.steps, again.placing!.caughtAt], l.id).toEqual([g.steps, g.placing!.caughtAt]);
      expect(at(again)).toEqual(at(g));
    }
  });
});

describe('with everything else', () => {
  it('falls the other way on an upside-down patch, and slowly on the moon', () => {
    const fallen = (extra: Partial<LevelDef>) => {
      const g = new Game(yard([], extra));
      g.place([4, 8]);
      g.start();
      run(g, 0.6);
      return at(g)[1] - 8;
    };
    expect(fallen({ upside: [{ x: 0, y: 4, w: 10, h: 8 }] })).toBeGreaterThan(0.5);
    expect(fallen({ moon: true })).toBeGreaterThan(fallen({}) + 0.8);
  });

  it('is drawn to a planet from wherever she starts', () => {
    const world: PieceDef = { id: 'world', shape: { kind: 'ball', r: 1.2 }, x: 5, y: 7, fixed: true, planet: { reach: 4, pull: 20 } };
    for (const from of [[2.5, 7], [5, 10]] as Vec[]) {
      const g = new Game(yard([world], { placing: { ...AREA, x: 0.5, w: 9 }, moon: true }));
      g.place(from);
      const before = Math.hypot(at(g)[0] - 5, at(g)[1] - 7);
      g.start();
      run(g, 0.5);
      expect(Math.hypot(at(g)[0] - 5, at(g)[1] - 7)).toBeLessThan(before);
    }
  });

  it('holds up and stays cheap in any jumble', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const { level, pieces } = jumble(seed);
      const play = () => {
        const g = new Game(bare([{ ...hen, id: 'me' }, ...pieces], { ...level, placing: { ...AREA, piece: 'me', star: [5, 3] }, sketch: [{ points: [[1, 11], [4, 11.5]] }, { points: [[4, 7], [8, 7.4]], held: 'middle', ink: 'bouncy' }] }));
        g.place([(seed * 3) % 10, 4 + (seed % 8)]);
        g.start();
        run(g, 4);
        return at(g, 'me').join(' ');
      };
      const once = play();
      expect(once, String(seed)).not.toContain('NaN');
      expect(play(), String(seed)).toBe(once);
    }
  }, 60_000);

  it('costs next to nothing, even while she is dragged through a crowd', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => box(`b${i}`, 1.2 + (i % 6) * 1.1, 5.5 + Math.floor(i / 6) * 1.1, 0.9, 0.9));
    const g = new Game(yard(crowd));
    // A finger tells of a move about once a frame: a hundred of them, each into the thick of it.
    const watch = stopwatch();
    for (let n = 0; n < 4; n++) {
      watch.time(() => {
        for (let i = 0; i < 100; i++) g.place([3 + (i % 7) * 0.3, 7 + (i % 5) * 0.3]);
      });
    }
    expect(watch.best / 100).toBeLessThan(4);
  });
});

describe('building it', () => {
  it('adds, moves, bends, copies and removes a line', () => {
    const made = addRegion(starter(4), 'sketch')!;
    expect(made.sel).toBe('sketch:0');
    let l = moveTo(made.level, made.sel, 1, 9);
    expect(l.sketch).toEqual([{ points: [[1, 9], [4, 9]] }]);
    // Never off the board.
    expect(moveTo(l, made.sel, 99, 99).sketch).toEqual([{ points: [[7, 14], [10, 14]] }]);
    const knobs = handlesFor(l, made.sel, 40);
    expect(knobs.map((k) => k.knob)).toEqual(['dot0', 'dot1']);
    l = dragHandle(l, made.sel, knobs[1], [5, 7]);
    expect(l.sketch![0].points).toEqual([[1, 9], [5, 7]]);
    const two = duplicate(l, made.sel)!;
    expect(two.level.sketch).toHaveLength(2);
    expect(cleanLevel(two.level)!.sketch).toEqual(two.level.sketch);
    expect(remove(remove(two.level, 'sketch:0').level, 'sketch:0').level).not.toHaveProperty('sketch');
  });

  it('makes a line that was drawn by hand short enough to keep', () => {
    const scrawl = Array.from({ length: 400 }, (_, i): Vec => [1 + i * 0.02, 7 + Math.sin(i / 9) * 2]);
    const points = byHand(scrawl);
    expect(points.length).toBeLessThanOrEqual(24);
    expect(points.length).toBeGreaterThan(8);
    expect(byHand([[2, 2], [2.05, 2]])).toEqual([[2, 2]]);
  });

  it('keeps the star, and how a line is held', () => {
    const level = { ...yard([box('b', 5, 1, 1, 1)], { win: [{ type: 'above', a: 'hen', y: 9 }] }), sketch: [{ points: [[1, 2], [3, 2]] as Vec[], held: 'middle' as const }], placing: { ...AREA, star: [2, 3] as Vec } };
    const clean = cleanLevel(level)!;
    expect(clean.placing!.star).toEqual([2, 3]);
    expect(clean.sketch).toEqual(level.sketch);
    expect(cleanLevel({ ...level, placing: { ...level.placing, star: 'x' } })?.placing?.star).toBeUndefined();
    expect(cleanLevel({ ...level, sketch: [{ ...level.sketch[0], held: 'glue' }] })?.sketch?.[0].held).toBeUndefined();
  });
});
