import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import type { Game } from '../src/game/engine';
import { pathLength } from '../src/game/geometry';
import { afterInput, planOf, sayWhere, todo } from '../src/game/hints';
import { SWIPE_LEAST, describeKnife } from '../src/game/knife';
import { alike } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { STROKE_W, bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { loop, stamp } from './shapes';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const fixed = { fixed: true };
/** Two posts, and what is drawn lies across them. */
const POSTS = [box('a', 1.5, 2, 2, 4, fixed), box('b', 8.5, 2, 2, 4, fixed)];
const PLANK: Vec[] = [[1, 4.1], [9, 4.1]];
const weight = (g: Game) => g.drawn.filter((d) => !d.gone).reduce((sum, d) => sum + bodiesOf(d).reduce((n, b) => n + b.getMass(), 0), 0) / STROKE_W;
const down = (x: number, y = 4, far = 1): [Vec, Vec] => [[x, y - far], [x, y + far]];

describe('the knife', () => {
  it('cuts a line in two that go their own ways, and are one shape together', () => {
    const g = board(POSTS, { knives: 1 });
    g.drawShape(PLANK);
    run(g, 1);
    expect(g.isMoving()).toBe(false);
    const { settledFor } = g;
    expect(settledFor).toBeGreaterThan(0);
    expect(g.cut(...down(5))).toBe(true);
    expect(g.settledFor).toBe(0);
    expect(g.drawn).toHaveLength(2);
    expect(g.shapes).toHaveLength(1);
    expect(g.knife!.left).toBe(0);
    run(g, 2);
    for (const d of g.drawn) expect(d.body.getWorldCenter().y).toBeLessThan(3.6);
    // No knife is left for the rest.
    expect(g.cut(...down(3, 2, 3))).toBe(false);
    run(g, 6);
    expect(g.isMoving()).toBe(false);
    expect(g.restless).toBe(false);
  });

  it('does nothing on a level without one, before there is anything to cut, or once it is all over', () => {
    const g = board(POSTS);
    g.drawShape(PLANK);
    expect(g.cut(...down(5))).toBe(false);
    const h = board(POSTS, { knives: 1 });
    expect(h.cut(...down(5))).toBe(false);
    h.drawShape(PLANK);
    h.status = 'lost';
    expect(h.cut(...down(5))).toBe(false);
  });

  it('goes through everything on its way for one cut, and for none if there is nothing', () => {
    const g = board([box('a', 5, 2, 9, 0.4, fixed)], { knives: 2 });
    for (const y of [2.4, 2.7, 3]) g.drawShape([[2, y], [8, y]]);
    run(g, 0.5);
    expect(g.cut([5, 8], [5, 9])).toBe(false);
    expect(g.cut([4, 2.5], [4, 2.5 + SWIPE_LEAST / 2])).toBe(false);
    expect(g.knife!.left).toBe(2);
    expect(g.knife!.spots(...down(5, 3, 2))).toHaveLength(3);
    expect(g.cut(...down(5, 3, 2))).toBe(true);
    expect(g.knife!.left).toBe(1);
    expect(g.drawn).toHaveLength(6);
    expect(g.shapes).toHaveLength(3);
  });

  it('cuts one line wherever it crosses it', () => {
    const g = board([], { knives: 1 });
    const comb: Vec[] = [[2, 8], [3, 6], [4, 8], [5, 6], [6, 8]];
    g.drawShape(comb);
    const before = weight(g);
    expect(g.knife!.spots([1, 7], [7, 7])).toHaveLength(4);
    g.cut([1, 7], [7, 7]);
    expect(g.drawn).toHaveLength(5);
    expect(weight(g)).toBeGreaterThan(before - 1.2);
    expect(weight(g)).toBeLessThan(before);
  });

  it('leaves pieces, birds, dots and crumbs alone', () => {
    const g = board([{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 0.45, skin: 'hen' }, box('bale', 7, 0.5, 1, 1)], { knives: 1 });
    g.drawShape([[3, 1]]);
    g.drawShape([[1, 1], [1.4, 1]]);
    run(g, 1);
    expect(g.cut([0, 0.2], [10, 0.2])).toBe(false);
    expect(g.pieces).toHaveLength(2);
    expect(g.knife!.left).toBe(1);
  });

  it('can\u2019t get at what is behind chicken wire, but goes on beyond it', () => {
    const wired = { knives: 1, noDraw: [{ x: 4, y: 0, w: 2, h: 10 }] };
    const slab = [box('a', 5, 2, 9.6, 0.4, fixed)];
    const fall = (g: Game) => {
      // Drawn above it, and come down into it.
      g.drawShape([[1, 11], [9, 11]]);
      run(g, 3);
      return g;
    };
    const g = fall(board(slab, wired));
    expect(g.drawn[0].body.getWorldCenter().y).toBeLessThan(3);
    expect(g.cut(...down(5, 2.3))).toBe(false);
    expect(g.knife!.spots(...down(5, 2.3))).toEqual([]);
    expect(g.knife!.left).toBe(1);
    // Without the wire it would have been.
    expect(fall(board(slab, { knives: 1 })).cut(...down(5, 2.3))).toBe(true);
    expect(g.cut([3, 1.8], [9, 2.8])).toBe(false);
    expect(g.cut([5.5, 1.5], [7.5, 3.5])).toBe(true);
  });

  it('cuts just as scissors do', () => {
    const blades = box('snips', 5, 4, 1.8, 0.8, { ...fixed, angle: 90, snips: { every: 1 } });
    const g = board([...POSTS, blades]);
    const h = board([...POSTS, { ...blades, snips: { every: 10 } }], { knives: 1 });
    for (const x of [g, h]) x.drawShape(PLANK);
    run(g, 1);
    run(h, 1);
    const { rivet, tip } = h.snips!.blades[0];
    h.cut([5, 4 + rivet], [5, 4 + tip]);
    const at = (x: Game) => x.drawn.map((d) => [d.points.map((p) => p.map((v) => Number(v.toFixed(6)))), Number(d.body.getMass().toFixed(6))]);
    expect(at(h)).toEqual(at(g));
  });
});

describe('the knife and the rest', () => {
  it('rope lets go of what hung on it', () => {
    const g = board([box('beam', 5, 10, 4, 0.4, fixed), box('bale', 5, 6, 1, 1)], { ink: 'rope', knives: 1 });
    g.drawShape([[5, 9.75], [5, 6.4]]);
    run(g, 1);
    expect(g.body('bale')!.getPosition().y).toBeGreaterThan(5.5);
    expect(g.cut([4, 8], [6, 8])).toBe(true);
    run(g, 2);
    expect(g.body('bale')!.getPosition().y).toBeLessThan(1);
    expect(g.shapes).toHaveLength(1);
  });

  it('pins stay where they are, and it can be used while the board is held', () => {
    const g = board([], { pins: 1, knives: 1 });
    g.drawShape([[3, 6], [7, 6]]);
    g.tapPin([3.5, 6]);
    expect(g.status).toBe('ready');
    expect(g.cut(...down(5, 6))).toBe(true);
    expect(g.status).toBe('ready');
    g.start();
    run(g, 2);
    const low = g.drawn.map((d) => d.body.getWorldCenter().y).sort((a, b) => a - b);
    expect(low[0]).toBeLessThan(1);
    expect(low[1]).toBeGreaterThan(4);
    expect(g.pins[0].shape.body.getWorldCenter().y).toBeCloseTo(low[1], 5);
  });

  it('honey keeps each half on what it was stuck to', () => {
    const g = board([box('a', 1.5, 3, 0.6, 6, fixed), box('b', 8.5, 3, 0.6, 6, fixed)], { ink: 'honey', knives: 1 });
    g.drawShape([[1.9, 4], [8.1, 4]]);
    run(g, 1);
    g.cut(...down(5));
    run(g, 2);
    for (const d of g.drawn) expect(d.body.getWorldCenter().y).toBeCloseTo(4, 0);
    expect(g.honey!.welds.map((w) => w.honey)).toEqual(expect.arrayContaining(g.drawn.map((d) => d.body)));
  });

  it('a cut wire is dead', () => {
    const g = board([box('battery', 1.5, 0.35, 1.2, 0.7, { fixed: true, battery: true }), box('bulb', 8.5, 0.4, 0.6, 0.8, { fixed: true, bulb: 3 })], { ink: 'copper', knives: 1 });
    g.drawShape([[1.5, 1], [8.5, 1]]);
    run(g, 1);
    const live = () => g.check({ type: 'powered', a: 'bulb' });
    expect(live()).toBe(true);
    expect(g.cut(...down(5, 1))).toBe(true);
    run(g, 1);
    expect(live()).toBe(false);
  });

  it('a wheel cut open is no wheel any more', () => {
    const g = board([box('hub', 5, 6, 0.4, 0.4, { fixed: true, hub: { turn: 90 } })], { knives: 1 });
    g.drawShape(loop(5, 6, 1));
    run(g, 1);
    expect(g.gears!.isKeptGoing(g.drawn[0].body)).toBe(true);
    g.cut([5, 6.5], [5, 7.5]);
    expect(g.shapes).toHaveLength(1);
    run(g, 3);
    expect(g.gears!.isKeptGoing(g.drawn[0].body)).toBe(false);
    expect(g.drawn[0].body.getWorldCenter().y).toBeLessThan(4);
  });

  it('a balloon loses what is cut off, and a glider is still one', () => {
    const g = board([], { inks: ['balloon', 'glider'], knives: 2 });
    g.drawShape([[2, 2], [6, 2]]);
    const lift = weight(g);
    g.cut(...down(3, 2));
    expect(weight(g)).toBeLessThan(lift);
    run(g, 2);
    for (const d of g.drawn) expect(d.gone || d.body.getWorldCenter().y > 3).toBe(true);
    g.inkPick = 'glider';
    g.drawShape([[2, 9], [5, 9]]);
    expect(g.cut(...down(3.5, 9))).toBe(true);
    run(g, 1);
    expect(g.shapes).toHaveLength(2);
  });

  it('elastic comes apart, and a stamp can be cut like any line', () => {
    const g = board(POSTS, { ink: 'elastic', knives: 1 });
    g.drawShape([[2.6, 3.8], [7.4, 3.8]]);
    run(g, 1);
    expect(g.cut(...down(5, 3.5, 2))).toBe(true);
    expect(g.drawn).toHaveLength(2);
    run(g, 3);
    const h = board(POSTS, { stamps: ['pole'], knives: 1 });
    expect(h.drawShape(stamp('pole', 5, 6).points)).toBe(true);
    expect(h.cut(...down(5, 6))).toBe(true);
    expect(h.drawn.map((d) => pathLength(d.points)).every((l) => l > 2 && l < 2.2)).toBe(true);
  });

  it('a burning fuse goes on with what is left of it', () => {
    const g = board([...POSTS, box('fire', 1.2, 4.2, 0.5, 0.4, { fixed: true, fire: true })], { knives: 1 });
    g.drawShape([[1.6, 4.15], [9, 4.15]]);
    run(g, 1.5);
    expect(g.cut(...down(6))).toBe(true);
    run(g, 10);
    expect(g.shapes).toHaveLength(1);
    expect(g.isMoving()).toBe(false);
  });

  it('only one of a pair of reflections is cut', () => {
    const g = board([], { mirror: true, knives: 1 });
    g.drawShape([[1, 6], [4, 6]]);
    g.cut(...down(2.5, 6));
    expect(g.drawn).toHaveLength(3);
    expect(g.shapes).toHaveLength(1);
  });

  it('costs next to nothing to aim, however much is on the board', () => {
    const g = board([box('a', 5, 1, 9.6, 0.4, fixed)], { knives: 9, inks: ['normal', 'rope'], noDraw: [{ x: 4, y: 0, w: 1, h: 14 }] });
    for (let i = 0; i < 12; i++) {
      g.inkPick = i % 2 ? 'rope' : 'normal';
      g.drawShape([[5.2, 2 + i * 0.6], [9.5, 2 + i * 0.6]]);
    }
    run(g, 1);
    const watch = stopwatch();
    for (let k = 0; k < 3; k++) watch.time(() => {
      for (let i = 0; i < 60; i++) g.knife!.spots([0, 1], [10, 12]);
    });
    expect(watch.best / 60).toBeLessThan(1);
  });
});

describe('undo, replays, hints and links', () => {
  const level: LevelDef = bare([box('beam', 5, 12, 6, 0.3, fixed), { id: 'hen', shape: { kind: 'ball', r: 0.4 }, x: 6, y: 6 }], { inks: ['rope', 'normal'], knives: 2 });
  const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  function play(): Attempt {
    const a = new Attempt(level);
    a.drawShape([[4, 11.85], [6, 6.4]]);
    run(a, 0.7);
    a.inkPick = 'normal';
    a.drawShape([[1, 4], [4, 4]]);
    run(a, 0.2);
    return a;
  }

  it('goes back to before a cut, exactly, and gives the knife back', () => {
    const a = play();
    const then = look(a);
    expect(a.cut([2, 9], [8, 9])).toBe(true);
    expect(a.inputs.at(-1)).toMatchObject({ type: 'cut', from: [2, 9], to: [8, 9] });
    run(a, 1);
    const back = new Rewinder().undo(a)!;
    expect(look(back)).toEqual(then);
    expect(back.knife!.left).toBe(2);
    expect(back.waiting).toBe(true);
    // The next cut sets it going again.
    back.cut([2, 9], [8, 9]);
    expect(back.waiting).toBe(false);
    run(back, 1);
    expect(look(back)).toEqual(look(a));
  });

  it('plays again just as it was, with the knife on show', () => {
    const a = play();
    a.cut([2, 9], [8, 9]);
    run(a, 1);
    const again = new Playback(a);
    let shown = 0;
    for (let i = 0; i < 4000 && again.steps < a.steps; i++) {
      again.step();
      if (again.cutting) shown++;
    }
    expect(look(again)).toEqual(look(a));
    expect(shown).toBeGreaterThan(5);
  });

  it('hints say to take the knife, at its moment, and any swipe through the same place will do', () => {
    const plan = planOf(level, [{ at: 0, points: [[4, 11.85], [6, 6.4]] }, { at: 1, points: [], cut: { from: [4, 9], to: [6, 9] } }]);
    const a = new Attempt(level);
    a.drawShape([[4, 11.85], [6, 6.4]]);
    const next = todo(plan, a);
    expect(next).toEqual({ type: 'cut', at: 1, due: 60 });
    expect(sayWhere(level, plan, next)).toMatch(/^Take the knife/);
    expect(afterInput(next)).toBe('where');
    const mark = (from: Vec, to: Vec) => ({ ...plan[1], cut: { from, to } });
    expect(alike(plan[1], mark([1, 9.2], [9, 9]))).toBe(true);
    expect(alike(plan[1], mark([5.4, 9], [4.6, 9.1]))).toBe(true);
    expect(alike(plan[1], mark([4, 7], [6, 7]))).toBe(false);
    expect(alike(plan[1], mark([5, 5], [5, 13]))).toBe(false);
  });

  it('fits in a link and is put into words', () => {
    const clean = cleanLevel({ ...level, title: 'Knives', goal: 'x', knives: 3 })!;
    const back = decodeLevel(encodeLevel(clean));
    if (!back.ok) throw new Error(back.why);
    expect(back.level.knives).toBe(3);
    expect(describeKnife(1)).toContain('one cut');
    expect(describeKnife(3)).toContain('3 cuts');
  });
});
