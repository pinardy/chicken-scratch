import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import type { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { alike, marksOf } from '../src/game/marks';
import { boardAt, copiesOf, cutOf, describePanels, framesOf } from '../src/game/panels';
import { Playback } from '../src/game/playback';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { LEVELS } from '../src/game/levels';
import { bare, board, run } from './board';
import { jumble, tumble } from './jumble';
import { replay } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const hen = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const fixed = { fixed: true };
const TWO = { panels: { n: 2 } } as const;
const THREE = { panels: { n: 3, stacked: true } } as const;
const two = (pieces: PieceDef[] = [], extra: Partial<LevelDef> = {}) => board(pieces, { ...TWO, ...extra });
const three = (pieces: PieceDef[] = [], extra: Partial<LevelDef> = {}) => board(pieces, { ...THREE, ...extra });
const at = (g: Game, i: number): Vec => {
  const p = g.drawn[i].body.getPosition();
  return [p.x, p.y];
};
const where = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

describe('how a board is cut up', () => {
  it('into equal parts with a frame between them, on numbers a level can be written in', () => {
    expect(cutOf(bare([], TWO))).toMatchObject({ n: 2, axis: 0, frame: 0.2, step: 5.1 });
    expect(cutOf(bare([], { panels: { n: 3 } }))).toMatchObject({ room: 3.2, step: 3.4 });
    expect(cutOf(bare([], { panels: { n: 2, stacked: true } }))).toMatchObject({ axis: 1, step: 7.1 });
    expect(cutOf(bare([], THREE))).toMatchObject({ n: 3, axis: 1, frame: 0.25, room: 4.5, step: 4.75 });
    expect(framesOf(cutOf(bare([], THREE))!)).toEqual([{ x: 0, y: 4.5, w: 10, h: 0.25 }, { x: 0, y: 9.25, w: 10, h: 0.25 }]);
    const cut = cutOf(bare([], THREE))!;
    expect([0.1, 4.4, 4.6, 4.7, 9.3, 13.9].map((y) => boardAt(cut, y))).toEqual([0, 0, 0, 1, 1, 2]);
  });

  it('stays whole with a mirror, ready-made shapes, a piece to put somewhere or a tall board', () => {
    const h = hen('hen', 2, 2);
    for (const extra of [{ mirror: true }, { stamps: ['stick' as const] }, { placing: { piece: 'hen', x: 0, y: 0, w: 4, h: 4 } }, { tall: 28 }]) {
      const g = board([h], { ...TWO, ...extra });
      expect(g.panels).toBeNull();
      expect(copiesOf(g.level, [[1, 1]])).toEqual([]);
    }
    expect(board([h]).panels).toBeNull();
  });
});

describe('a line on several boards', () => {
  it('lands on each of them in the same place, and is just as solid there', () => {
    const g = two();
    expect(g.drawShape([[1, 3], [2, 5], [3, 5]])).toBe(true);
    expect(g.drawn).toHaveLength(2);
    expect(g.drawn[1].twin).toBe(g.drawn[0]);
    expect(g.drawn[1].half).toBe(true);
    expect(g.drawn[1].body.getMass()).toBeCloseTo(g.drawn[0].body.getMass(), 6);
    expect(at(g, 1)[0] - at(g, 0)[0]).toBeCloseTo(5.1, 6);
    expect(at(g, 1)[1]).toBeCloseTo(at(g, 0)[1], 6);
    run(g, 3);
    // Two boards that are alike do the same with it.
    expect(at(g, 1)[0] - at(g, 0)[0]).toBeCloseTo(5.1, 3);
    expect(g.drawn[1].body.getAngle()).toBeCloseTo(g.drawn[0].body.getAngle(), 3);
    expect(g.isMoving()).toBe(false);
  });

  it('is on three boards one above the other, whichever is drawn on, and each has a floor', () => {
    for (const y of [1.5, 6.25, 11]) {
      const g = three();
      expect(g.drawShape([[2, y], [4, y + 0.5]])).toBe(true);
      expect(g.drawn).toHaveLength(3);
      expect(g.drawn.map((_, i) => +at(g, i)[1].toFixed(2)).sort((a, b) => a - b)).toEqual([1.75, 6.5, 11.25]);
      run(g, 3);
      expect(g.drawn.map((_, i) => +at(g, i)[1].toFixed(1)).sort((a, b) => a - b)).toEqual([0.1, 4.8, 9.6]);
    }
  });

  it('is there for dots too', () => {
    const g = two();
    g.drawShape([[8, 6]]);
    expect(at(g, 0)[0]).toBeCloseTo(8, 5);
    expect(at(g, 1)[0]).toBeCloseTo(2.9, 5);
  });

  it('is one shape: for the count, the ink and the extra challenge', () => {
    const g = three([], { inkLimit: 5, bonus: { type: 'shapes', max: 1 } });
    g.drawShape([[1, 3], [3, 3]]);
    expect(g.shapes).toHaveLength(1);
    expect(g.result().shapes).toBe(1);
    expect(g.inkLeft).toBeCloseTo(3, 1);
    expect(g.bonus!.shapes).toBe(1);
    expect(g.bonus!.met).toBe(true);
    g.drawShape([[1, 2], [3, 2]]);
    expect(g.shapes).toHaveLength(2);
    expect(g.drawn).toHaveLength(6);
    expect(g.shapes.every((s) => !s.twin)).toBe(true);
  });

  it('counts as something drawn for whoever asks, on any board', () => {
    const g = two([box('shelf', 8, 3, 2, 0.4, fixed)]);
    g.drawShape([[2.4, 4], [3.4, 4]]);
    run(g, 1);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'shelf' })).toBe(true);
  });

  it('can be heard', () => {
    const g = two();
    expect(g.panels!.count.copied).toBe(0);
    g.drawShape([[1, 3], [3, 3]]);
    expect(g.panels!.count.copied).toBe(1);
  });
});

describe('the pen and the frame', () => {
  it('stops at it, and the boards keep to themselves', () => {
    const g = two();
    g.beginStroke([3, 5]);
    for (let x = 3.1; x < 8; x += 0.1) g.extendStroke([x, 5]);
    expect(g.strokeBlocked).toBe(true);
    expect(Math.max(...g.stroke!.map((p) => p[0]))).toBeCloseTo(4.9 - 0.1, 3);
    expect(g.endStroke()).toBe(true);
    run(g, 2);
    // Neither has pushed the other, or got into the frame.
    expect(at(g, 1)[0] - at(g, 0)[0]).toBeCloseTo(5.1, 2);
    expect(at(g, 0)[0]).toBeCloseTo((3 + 4.8) / 2, 1);
  });

  it('goes along it when the pointer slips past a little', () => {
    const g = two();
    g.beginStroke([4.7, 3]);
    for (let y = 3.1; y < 6; y += 0.1) g.extendStroke([5.05, y]);
    expect(g.strokeBlocked).toBe(false);
    expect(g.stroke!.at(-1)![1]).toBeGreaterThan(5.8);
    expect(g.stroke!.every((p) => p[0] <= 4.8 + 1e-9)).toBe(true);
  });

  it('takes a press on the frame for the board next to it', () => {
    const g = three();
    expect(g.beginStroke([5, 4.7])).toBe(true);
    expect(g.stroke![0][1]).toBeCloseTo(4.75 + 0.1, 6);
    g.cancelStroke();
    expect(g.beginStroke([5, 4.55])).toBe(true);
    expect(g.stroke![0][1]).toBeCloseTo(4.5 - 0.1, 6);
  });

  it('is as solid as a wall, with a floor on top', () => {
    const g = three([hen('top', 3, 12), hen('mid', 3, 7), hen('low', 3, 2)]);
    g.drawShape([[8, 1]]);
    run(g, 3);
    expect(['low', 'mid', 'top'].map((id) => +g.body(id)!.getPosition().y.toFixed(1))).toEqual([0.5, 5.2, 10]);
    const sides = two([hen('a', 4.2, 0.45), hen('b', 5.9, 0.45)]);
    sides.drawShape([[2, 5]]);
    sides.body('a')!.setLinearVelocity({ x: 6, y: 0 });
    sides.body('b')!.setLinearVelocity({ x: -6, y: 0 });
    run(sides, 2);
    expect(sides.body('a')!.getPosition().x).toBeLessThan(4.9 - 0.44);
    expect(sides.body('b')!.getPosition().x).toBeGreaterThan(5.1 + 0.44);
  });
});

describe('what is in the way on one board', () => {
  const wall = [box('wall', 7.6, 5, 0.4, 3, fixed)];

  it('stops the line on all of them, whichever is drawn on', () => {
    for (const from of [1, 6.1]) {
      const g = two(wall);
      g.beginStroke([from, 5]);
      for (let x = 0.1; x < 3; x += 0.1) g.extendStroke([from + x, 5]);
      expect(g.strokeBlocked).toBe(true);
      expect(g.stroke!.at(-1)![0] - from).toBeGreaterThan(1.1);
      expect(g.stroke!.at(-1)![0] - from).toBeLessThan(1.3);
      // The painter is told where to look: on the other board, unless the wall is on this one.
      const stops = g.panels!.stops(g.stroke!.at(-1)!, g.blockedAt!);
      expect(stops).toHaveLength(from === 1 ? 1 : 0);
      if (from === 1) expect(stops[0][0]).toBeCloseTo(g.stroke!.at(-1)![0] + 5.1, 6);
      g.endStroke();
      expect(at(g, 0)[0] - at(g, 1)[0]).toBeCloseTo(from === 1 ? -5.1 : 5.1, 6);
    }
  });

  it('keeps a line from being started, and says where', () => {
    const g = two(wall);
    expect(g.beginStroke([2.5, 5])).toBe(false);
    expect(g.panels!.taken([2.5, 5]).map(([x, y]) => [+x.toFixed(6), y])).toEqual([[7.6, 5]]);
    expect(g.beginStroke([7.6, 5])).toBe(false);
    expect(g.panels!.taken([7.6, 5])).toEqual([]);
    expect(g.panels!.taken([2.5, 9])).toEqual([]);
  });

  it('includes chicken wire: the line has to fit on every board', () => {
    const g = two([], { noDraw: [{ x: 5.5, y: 0, w: 4.5, h: 14 }] });
    expect(g.beginStroke([7, 5])).toBe(false);
    expect(g.beginStroke([1.9, 5])).toBe(false);
    expect(g.drawShape([[0.1, 5], [0.3, 6]])).toBe(true);
    expect(g.drawn).toHaveLength(2);
  });

  it('cuts all of them alike when a gate has slid across one', () => {
    const gate = box('gate', 7.6, 4, 0.4, 2, { fixed: true, gate: { to: [7.6, 8] } });
    const g = two([gate, box('button', 9, 0.15, 1, 0.3, { fixed: true, button: { opens: 'gate', load: 0.2 } })]);
    g.drawShape([[9, 1.2]]);
    g.beginStroke([1, 7]);
    for (let x = 1.1; x < 4.5; x += 0.1) g.extendStroke([x, 7]);
    const long = g.stroke!.at(-1)![0];
    run(g, 6);
    expect(g.body('gate')!.getPosition().y).toBeGreaterThan(6);
    expect(g.endStroke()).toBe(true);
    const [a, b] = g.drawn.slice(-2);
    expect(b.twin).toBe(a);
    expect(Math.max(...a.points.map((p) => p[0] + a.body.getPosition().x))).toBeLessThan(2.4);
    expect(long).toBeGreaterThan(4);
    expect(b.body.getPosition().x - a.body.getPosition().x).toBeCloseTo(5.1, 6);
  });
});

describe('a pin', () => {
  it('goes through every copy in the same spot, and is one pin', () => {
    for (const tap of [[2, 5], [7.1, 5]] as Vec[]) {
      const g = two([], { pins: 1 });
      g.drawShape([[1, 5], [3, 5]]);
      expect(g.tapPin(tap)).toBe('pinned');
      expect(g.pins).toHaveLength(2);
      expect(g.pinsLeft).toBe(0);
      expect(g.pins.map((p) => +p.at[0].toFixed(3)).sort()).toEqual([2, 7.1]);
      g.start();
      run(g, 2);
      // Both hang from it, and neither has come down.
      expect(at(g, 0)[1]).toBeGreaterThan(3.9);
      expect(at(g, 1)[1]).toBeGreaterThan(3.9);
    }
  });

  it('comes out of all of them, whichever is tapped', () => {
    for (const tap of [[2, 5], [7.1, 5]] as Vec[]) {
      const g = two([], { pins: 1 });
      g.drawShape([[1, 5], [3, 5]]);
      g.tapPin([2, 5]);
      expect(g.tapPin(tap)).toBe('unpinned');
      expect(g.pins).toHaveLength(0);
      expect(g.pinsLeft).toBe(1);
      expect(g.drawn.map((d) => d.body.getAngularDamping())).toEqual([0.05, 0.05]);
      g.start();
      run(g, 2);
      expect(at(g, 0)[1]).toBeLessThan(0.3);
      expect(at(g, 1)[1]).toBeLessThan(0.3);
    }
  });

  it('holds a rope on every board by the same link', () => {
    const g = three([], { pins: 1, ink: 'rope' });
    g.drawShape([[2, 2], [5, 2]]);
    expect(g.tapPin([3.5, 6.75])).toBe('pinned');
    expect(g.pins).toHaveLength(3);
    g.start();
    run(g, 3);
    for (const d of g.drawn) expect(Math.max(...bodiesOf(d).map((b) => b.getPosition().y)) % 4.75).toBeGreaterThan(1.8);
  });

  it('leaves out a copy that is no longer there', () => {
    const g = two([box('fire', 7.1, 0.2, 0.6, 0.4, { fixed: true, fire: true })], { pins: 2 });
    g.drawShape([[1.5, 0.9], [2.5, 0.9]]);
    g.start();
    run(g, 8);
    expect(g.drawn[1].gone).toBe(true);
    const spot = g.drawn[0].body.getPosition();
    expect(g.tapPin([spot.x, spot.y])).toBe('pinned');
    expect(g.pins).toHaveLength(1);
  });
});

describe('each for itself, once it is on the board', () => {
  it('rubs out only the one that is tapped, and the shape still counts', () => {
    const g = two([], { erasers: 2 });
    g.drawShape([[1, 0.2], [3, 0.2]]);
    run(g, 0.5);
    const copy = g.drawn[1];
    expect(g.aimRub([7.1, 0.1], 0.1)).toBe(copy);
    expect(g.rubOut(copy)).toBe(true);
    run(g, 1);
    expect(g.drawn[0].rubbed).toBeFalsy();
    expect(g.shapes).toHaveLength(1);
    expect(g.eraser!.left).toBe(1);
  });

  it('cuts only the one under the knife', () => {
    const g = two([], { knives: 1 });
    g.drawShape([[1, 0.2], [3, 0.2]]);
    run(g, 0.5);
    expect(g.cut([2, 1], [2, 0])).toBe(true);
    expect(g.drawn).toHaveLength(3);
    expect(g.shapes).toHaveLength(1);
  });

  it('burns only the one that catches fire', () => {
    const g = two([box('fire', 7.1, 0.2, 0.6, 0.4, { fixed: true, fire: true })]);
    g.drawShape([[1, 1], [3, 1]]);
    run(g, 12);
    expect(g.drawn[1].gone).toBe(true);
    expect(g.drawn[0].gone).toBeFalsy();
  });

  it('falls up where one of the boards is upside down', () => {
    const g = board([], { panels: { n: 2, stacked: true }, upside: [{ x: 0, y: 0, w: 10, h: 6.9 }] });
    g.drawShape([[2, 10], [4, 10]]);
    run(g, 4);
    expect(at(g, 0)[1]).toBeCloseTo(7.18, 1);
    expect(at(g, 1)[1]).toBeCloseTo(6.82, 1);
  });

  it('ties a rope on every board to what is there', () => {
    const g = two([box('a', 1, 6, 0.6, 0.6, fixed), box('b', 4, 6, 0.6, 0.6, fixed), box('c', 6.1, 6, 0.6, 0.6, fixed)], { ink: 'rope' });
    g.drawShape([[1.3, 6], [3.7, 6]]);
    run(g, 4);
    expect(g.shapes).toHaveLength(1);
    const low = (i: number) => Math.min(...bodiesOf(g.drawn[i]).map((b) => b.getPosition().y));
    // Two knots on the left and one on the right, where the other end hangs down.
    expect(low(0)).toBeGreaterThan(4.5);
    expect(low(1)).toBeLessThan(4.2);
    expect(low(1)).toBeGreaterThan(3);
  });

  it('comes a second time on every board in echo ink', () => {
    const g = two([], { ink: 'echo' });
    g.drawShape([[1, 2], [3, 2]]);
    run(g, 5);
    expect(g.drawn.filter((d) => !d.gone)).toHaveLength(4);
    expect(g.shapes).toHaveLength(1);
  });
});

describe('floors and walls in a condition', () => {
  it('mean those of any small board, and not a ceiling', () => {
    const g = three([hen('mid', 3, 6), hen('low', 3, 2)]);
    const on = (a: string) => g.check({ type: 'touch', a, b: 'floor' });
    g.drawShape([[8, 1]]);
    run(g, 2);
    expect(on('mid')).toBe(true);
    expect(on('low')).toBe(true);
    // Thrown up against the underside of the frame, she is off the floor.
    g.body('low')!.setLinearVelocity({ x: 0, y: 12 });
    let bumped = false;
    run(g, 0.6, () => {
      if (g.body('low')!.getPosition().y > 3.9) bumped ||= !on('low');
    });
    expect(bumped).toBe(true);
  });

  it('tell the left wall of a board from the right one', () => {
    const g = two([hen('a', 4.2, 0.45), hen('b', 5.9, 0.45)]);
    g.drawShape([[2, 5]]);
    g.body('a')!.setLinearVelocity({ x: 6, y: 0 });
    g.body('b')!.setLinearVelocity({ x: -6, y: 0 });
    const seen = new Set<string>();
    run(g, 1, () => {
      for (const a of ['a', 'b']) for (const b of ['leftWall', 'rightWall']) if (g.check({ type: 'touch', a, b })) seen.add(`${a} ${b}`);
    });
    expect([...seen].sort()).toEqual(['a rightWall', 'b leftWall']);
  });
});

describe('undo, replay and hints', () => {
  const pieces = [box('shelf', 7.5, 3, 2, 0.4, fixed), hen('hen', 7.4, 6)];
  const played = () => {
    const a = new Attempt(bare(pieces, TWO));
    a.drawShape([[1, 8], [3, 8.5]]);
    run(a, 1);
    a.drawShape([[8.5, 10]]);
    run(a, 2);
    return a;
  };

  it('takes back a shape together with its copies', () => {
    const back = new Rewinder().undo(played())!;
    expect(back.drawn).toHaveLength(2);
    expect(back.shapes).toHaveLength(1);
    expect(new Rewinder().undo(back)!.drawn).toHaveLength(0);
  });

  it('takes back a pin from every copy, and puts it back in a replay', () => {
    const a = new Attempt(bare([], { ...THREE, pins: 2 }));
    a.drawShape([[1, 2], [3, 2]]);
    a.togglePin(a.aimPin([2, 6.75])!);
    a.drawShape([[6, 3], [8, 3]]);
    a.togglePin(a.aimPin([7, 3])!);
    expect(a.pins).toHaveLength(6);
    const back = new Rewinder().undo(a)!;
    expect(back.pins).toHaveLength(3);
    expect(back.pinsLeft).toBe(1);
    a.start();
    run(a, 2);
    const again = new Playback(a);
    for (let i = 0; i < 6000 && again.steps < a.steps; i++) again.step();
    expect(again.pins).toHaveLength(6);
    expect(where(again)).toEqual(where(a));
  });

  it('ends the same way in a replay', () => {
    const a = played();
    const again = new Playback(a);
    for (let i = 0; i < 6000 && again.steps < a.steps; i++) again.step();
    expect(again.steps).toBe(a.steps);
    expect(where(again)).toEqual(where(a));
    expect(again.drawn.map((d) => Boolean(d.twin))).toEqual([false, true, false, true]);
  });

  it('is one mark, with the copies and its own pin on it', () => {
    const a = new Attempt(bare([], { ...THREE, pins: 1 }));
    a.drawShape([[1, 2], [3, 2]]);
    a.tapPin([2, 6.75]);
    const marks = marksOf(a);
    expect(marks).toHaveLength(1);
    expect(marks[0].copies!.map((c) => c[0][1])).toEqual([6.75, 11.5]);
    expect(marks[0].pins).toEqual([[2, 2]]);
  });

  it('takes a hint as followed on any of the boards, pins and all', () => {
    const level = bare([], { ...THREE, pins: 2 });
    const plan = planOf(level, [{ at: 0, points: [[1, 2], [3, 3]], pins: [[1.2, 2.1], [2.8, 2.9]] }]);
    const mark = (l: LevelDef, points: Vec[]) => {
      const a = new Attempt(l);
      a.drawShape(points);
      return marksOf(a)[0];
    };
    expect(plan[0].copies).toEqual([[[1, 6.75], [3, 7.75]], [[1, 11.5], [3, 12.5]]]);
    expect(alike(mark(level, [[1, 2], [3, 3]]), plan[0])).toBe(true);
    expect(alike(mark(level, [[1, 11.5], [3, 12.5]]), plan[0])).toBe(true);
    expect(alike(mark(level, [[1, 9], [3, 9]]), plan[0])).toBe(false);
    const plain = bare();
    expect(alike(mark(plain, [[1, 6.75], [3, 7.75]]), planOf(plain, [{ at: 0, points: [[1, 2], [3, 3]] }])[0])).toBe(false);
    // Drawn and pinned on the top board, for a plan that was written on the bottom one.
    const a = new Attempt(level);
    a.drawShape([[1, 11.5], [3, 12.5]]);
    expect(todo(plan, a)).toEqual({ type: 'pin', pins: [[1.2, 2.1], [2.8, 2.9]] });
    a.tapPin([1.2, 11.6]);
    expect(todo(plan, a)).toEqual({ type: 'pin', pins: [[2.8, 2.9]] });
    a.tapPin([2.8, 7.65]);
    expect(todo(plan, a)).toEqual({ type: 'letGo' });
  });
});

it('gets through the editor and a link, and gives way to a mirror', () => {
  const level = bare([box('shelf', 3, 3, 2, 0.4, fixed)], { title: 'Three of everything', goal: 'Do it.', win: [{ type: 'touch', a: 'drawn', b: 'floor' }], ...THREE });
  const clean = cleanLevel(level)!;
  const back = (l: LevelDef) => {
    const got = decodeLevel(encodeLevel(l));
    if (!got.ok) throw new Error('did not get through');
    return got.level;
  };
  expect(clean.panels).toEqual({ n: 3, stacked: true });
  expect(back(clean).panels).toEqual({ n: 3, stacked: true });
  expect(cleanLevel({ ...level, mirror: true })!.panels).toBeUndefined();
  expect(cleanLevel({ ...level, stamps: ['stick'] })!.panels).toBeUndefined();
  expect(cleanLevel({ ...level, panels: undefined })!.panels).toBeUndefined();
});

it('is described in words', () => {
  expect(describePanels(cutOf(bare([], THREE))!)).toMatch(/three small ones, one above the other/);
  expect(describePanels(cutOf(bare([], TWO))!)).toMatch(/two small ones, side by side.*on the other as well/);
});

it('costs next to nothing: a step, and a line drawn across a full board', () => {
  const pieces = Array.from({ length: 24 }, (_, i) => hen(`h${i}`, 0.6 + (i % 8) * 1.2, 1 + Math.floor(i / 8) * 4.75));
  const g = three(pieces);
  for (let i = 0; i < 6; i++) g.drawShape([[0.5 + i * 1.5, 2.5], [1.5 + i * 1.5, 3]]);
  const watch = stopwatch();
  for (let k = 0; k < 5; k++) watch.time(() => run(g, 1));
  expect(watch.best / 60).toBeLessThan(0.6);
  const draw = stopwatch();
  for (let k = 0; k < 5; k++) {
    draw.time(() => {
      const fresh = three(pieces);
      fresh.beginStroke([0.3, 4]);
      for (let x = 0.3; x < 9.7; x += 0.05) fresh.extendStroke([x, 4 + 0.2 * Math.sin(x * 3)]);
      fresh.endStroke();
    });
  }
  expect(draw.best).toBeLessThan(40);
});

describe('the six levels', () => {
  const level = (id: string) => LEVELS.find((l) => l.id === id)!;
  const ends = (id: string, script: ScriptedShape[], more: Partial<LevelDef> = {}) => replay({ ...level(id), ...more }, script, 14).game.status;

  it('need every board to get the line: on a board that is whole, no solution wins', () => {
    for (const l of LEVELS.filter((l) => l.chapter === 'triplets')) {
      expect(cutOf(l), l.id).not.toBeNull();
      expect(ends(l.id, SOLUTIONS[l.id]), l.id).toBe('won');
      expect(ends(l.id, SOLUTIONS[l.id], { panels: undefined }), l.id).not.toBe('won');
    }
  });

  // What would do for one of the boards by itself, and what it leaves undone on another.
  const LONE: Record<string, ScriptedShape[]> = {
    // The bridge for the gap on the upper board: the lower gap is twice as wide.
    'triplets-first': [{ at: 0, points: [[3.3, 4.3], [5.1, 3.9]] }],
    // The same, and it ends before the post on the lower one.
    'triplets-hill': [{ at: 0, points: [[3.1, 4.2], [4.9, 3.8]] }],
    // The bridge for the top board, which is too short for the middle one.
    'triplets-crowd': [{ at: 0, points: [[3.6, 3.2], [5.4, 2.8]] }],
    // A slide for Topsy that ends before it is over Turvy.
    'triplets-turvy': [{ at: 0, points: [[1.3, 9.3], [2.4, 8.7]], pins: [[1.5, 9.19], [2.2, 8.81]] }],
    // Both bridges for the upper hen at once: the second would lie across the hole the lower one needs (and she is in its way).
    'triplets-turns': [{ at: 0, points: [[3, 4.65], [4.8, 4.25]] }, { at: 0.2, points: [[6.4, 3.9], [8.3, 3.5]] }],
    // The two bridges for the top board, in good time: the first is too short for the gap in the middle one.
    'triplets-circus': [{ at: 0, points: [[2.9, 3.3], [4.4, 3]] }, { at: 2.4, points: [[6.2, 2.65], [8.2, 2.25]] }],
  };
  it.each(Object.keys(LONE))('%s: the line that does for one board alone leaves another undone', (id) => {
    expect(ends(id, LONE[id])).not.toBe('won');
  });

  it('Ladies first and the boss are a matter of when: the second bridge too early or too late loses', () => {
    const turns = (at: number) => ends('triplets-turns', [SOLUTIONS['triplets-turns'][0], { ...SOLUTIONS['triplets-turns'][1], at }]);
    expect([0.5, 2.3, 4.4].map(turns)).toEqual(['lost', 'won', 'lost']);
    const circus = (at: number) => ends('triplets-circus', [SOLUTIONS['triplets-circus'][0], { ...SOLUTIONS['triplets-circus'][1], at }]);
    expect([0.5, 2.4, 4].map(circus)).toEqual(['lost', 'won', 'lost']);
  });

  it('on the boss no line gets past the bottom hen while she sits under her roof', () => {
    const g = new Attempt(level('triplets-circus'));
    expect(g.drawShape([[2.8, 3.35], [5.8, 2.75]])).toBe(true);
    // Once the first has come to rest the second is still stopped short, and that on the top board, where nothing is in its way.
    run(g, 0.3);
    g.beginStroke([5.3, 12.4]);
    g.extendStroke([8.2, 11.75]);
    expect(g.stroke![g.stroke!.length - 1][0]).toBeLessThan(6);
    g.cancelStroke();
    // Once she has dropped through her hole it goes all the way.
    run(g, 1.2);
    g.beginStroke([5.3, 12.4]);
    g.extendStroke([8.2, 11.75]);
    expect(g.stroke![g.stroke!.length - 1][0]).toBeCloseTo(8.2);
  });

  it('hints say how long to wait for the second bridge', () => {
    const plan = planOf(level('triplets-turns'), SOLUTIONS['triplets-turns']);
    expect(plan[1].wait).toBeCloseTo(SOLUTIONS['triplets-turns'][1].at);
    expect(planOf(level('triplets-first'), SOLUTIONS['triplets-first'])[0].wait).toBeUndefined();
  });
});

describe('in a jumble', () => {
  it.each([5, 29, 37, 61])('seed %i has its boards, and plays the same twice', (seed) => {
    const { level } = jumble(seed);
    expect(cutOf(level as LevelDef)).not.toBeNull();
    expect(tumble(seed, 5)).toBe(tumble(seed, 5));
  });
});
