import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import type { Game } from '../src/game/engine';
import { planOf } from '../src/game/hints';
import { alike, marksOf } from '../src/game/marks';
import { LINE_EDGE, across, describeMirror, reflect } from '../src/game/mirror';
import { Playback } from '../src/game/playback';
import { DOT_R, bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const fixed = { fixed: true };
const mirror = (pieces: PieceDef[] = [], extra: Partial<LevelDef> = {}) => board(pieces, { mirror: true, ...extra });
const at = (g: Game, i: number): Vec => {
  const p = g.drawn[i].body.getPosition();
  return [p.x, p.y];
};
/** How far the two are from being each other's mirror image, in place and angle. */
const askew = (g: Game, a = 0, b = 1) => {
  const [p, q] = [across(at(g, a)), at(g, b)];
  return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(g.drawn[a].body.getAngle() + g.drawn[b].body.getAngle()));
};
const where = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

describe('the reflection', () => {
  it('lands together with the line, the other way round and just as solid', () => {
    const g = mirror();
    expect(g.drawShape([[1, 3], [2, 5], [3, 5]])).toBe(true);
    expect(g.drawn).toHaveLength(2);
    expect(g.drawn[1].twin).toBe(g.drawn[0]);
    expect(g.drawn[1].body.getMass()).toBeCloseTo(g.drawn[0].body.getMass(), 5);
    expect(askew(g)).toBeLessThan(1e-6);
    run(g, 3);
    expect(at(g, 1)[1]).toBeLessThan(2);
    expect(g.isMoving()).toBe(false);
  });

  it('is there whichever side is drawn on, for dots too', () => {
    const g = mirror();
    g.drawShape([[8, 6]]);
    expect(at(g, 0)[0]).toBeCloseTo(8, 5);
    expect(at(g, 1)[0]).toBeCloseTo(2, 5);
  });

  it('is no shape of its own: not for the count, the ink or the extra challenge', () => {
    const g = mirror([], { inkLimit: 5, bonus: { type: 'shapes', max: 1 } });
    g.drawShape([[1, 3], [3, 3]]);
    expect(g.shapes).toHaveLength(1);
    expect(g.result().shapes).toBe(1);
    expect(g.inkLeft).toBeCloseTo(3, 1);
    expect(g.bonus!.shapes).toBe(1);
    expect(g.bonus!.met).toBe(true);
    g.drawShape([[1, 6], [3, 6]]);
    expect(g.shapes).toHaveLength(2);
    expect(g.shapes.every((s) => !s.twin)).toBe(true);
    expect(g.bonus!.met).toBe(false);
  });

  it('counts as something drawn for whoever asks', () => {
    const g = mirror([box('shelf', 8, 3, 2, 0.4, fixed)]);
    g.drawShape([[1.5, 4], [2.5, 4]]);
    run(g, 1);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'shelf' })).toBe(true);
  });

  it('is not there without a mirror', () => {
    const g = board();
    g.drawShape([[1, 3], [9, 3]]);
    expect(g.drawn).toHaveLength(1);
    expect(g.mirror).toBeNull();
    expect(g.reflection).toBeNull();
  });

  it('can be seen while the line is being drawn', () => {
    const g = mirror();
    expect(g.reflection).toBeNull();
    g.beginStroke([2, 5]);
    g.extendStroke([3, 6]);
    expect(g.reflection!.line).toEqual(reflect(g.stroke!));
    g.cancelStroke();
    expect(g.reflection).toBeNull();
    expect(g.drawn).toHaveLength(0);
  });
});

describe('the pen at the mirror', () => {
  it('stops there, and what it drew does not overlap its reflection', () => {
    const g = mirror();
    g.beginStroke([3, 5]);
    for (let x = 3.1; x < 7; x += 0.1) g.extendStroke([x, 5]);
    expect(g.strokeBlocked).toBe(true);
    expect(Math.max(...g.stroke!.map((p) => p[0]))).toBeCloseTo(5 - LINE_EDGE, 3);
    expect(g.endStroke()).toBe(true);
    expect(askew(g)).toBeLessThan(1e-6);
    // Falling side by side they don't push each other away.
    run(g, 0.4);
    expect(askew(g)).toBeLessThan(0.01);
    expect(at(g, 0)[0]).toBeCloseTo((3 + 5 - LINE_EDGE) / 2, 1);
  });

  it('goes along it when the pointer slips past a little', () => {
    const g = mirror();
    g.beginStroke([4.9, 3]);
    for (let y = 3.1; y < 6; y += 0.1) g.extendStroke([5.2, y]);
    expect(g.strokeBlocked).toBe(false);
    expect(g.stroke!.at(-1)![1]).toBeGreaterThan(5.8);
    expect(g.stroke!.every((p) => p[0] <= 5 - LINE_EDGE + 1e-9)).toBe(true);
  });

  it('leaves room between a dot and its reflection', () => {
    const g = mirror();
    g.drawShape([[5, 5]]);
    expect(at(g, 1)[0] - at(g, 0)[0]).toBeGreaterThan(2 * DOT_R);
  });
});

describe('what is in the way', () => {
  const wall = [box('wall', 7, 5, 0.4, 3, fixed)];

  it('stops both, whichever side it is on', () => {
    const g = mirror(wall);
    g.beginStroke([1, 5]);
    for (let x = 1.1; x < 4; x += 0.1) g.extendStroke([x, 5]);
    expect(g.strokeBlocked).toBe(true);
    expect(g.twinBlocked).toBe(true);
    expect(g.stroke!.at(-1)![0]).toBeLessThan(2.8);
    expect(g.stroke!.at(-1)![0]).toBeGreaterThan(2.6);
    g.endStroke();
    expect(askew(g)).toBeLessThan(1e-6);
  });

  it('is said to be over there only if it is', () => {
    const g = mirror(wall);
    g.beginStroke([9, 5]);
    for (let x = 8.9; x > 6; x -= 0.1) g.extendStroke([x, 5]);
    expect(g.strokeBlocked).toBe(true);
    expect(g.twinBlocked).toBe(false);
  });

  it('keeps a line from being started, and tells which side is to blame', () => {
    const g = mirror(wall);
    expect(g.beginStroke([3, 5])).toBe(false);
    expect(g.isBlockedAcross([3, 5])).toBe(true);
    expect(g.beginStroke([7, 5])).toBe(false);
    expect(g.isBlockedAcross([7, 5])).toBe(false);
  });

  it('does not include chicken wire, which only keeps out the pen', () => {
    const g = mirror([], { noDraw: [{ x: 5.5, y: 0, w: 4.5, h: 14 }] });
    expect(g.beginStroke([7, 5])).toBe(false);
    expect(g.isBlockedAcross([7, 5])).toBe(false);
    expect(g.drawShape([[1, 5], [3, 5]])).toBe(true);
    expect(at(g, 1)[0]).toBeCloseTo(8, 5);
  });

  it('cuts both alike when a gate has slid across one of them', () => {
    const gate = box('gate', 7, 4, 0.4, 2, { fixed: true, gate: { to: [7, 8] } });
    const g = mirror([gate, box('button', 9, 0.15, 1, 0.3, { fixed: true, button: { opens: 'gate', load: 0.2 } })]);
    g.drawShape([[9, 1.2]]);
    g.beginStroke([1, 7]);
    for (let x = 1.1; x < 4.5; x += 0.1) g.extendStroke([x, 7]);
    const long = g.stroke!.at(-1)![0];
    run(g, 6);
    expect(g.body('gate')!.getPosition().y).toBeGreaterThan(6);
    expect(g.endStroke()).toBe(true);
    const [a, b] = g.drawn.slice(-2);
    expect(b.twin).toBe(a);
    expect(Math.max(...a.points.map((p) => p[0] + a.body.getPosition().x))).toBeLessThan(2.9);
    expect(long).toBeGreaterThan(4);
    expect(askew(g, g.drawn.length - 2, g.drawn.length - 1)).toBeLessThan(1e-6);
  });
});

describe('each for itself', () => {
  const y = (g: Game, i: number) => at(g, i)[1];

  it('holds only the one that a pin goes through, on either side', () => {
    for (const pin of [[2, 5], [8, 5]] as Vec[]) {
      const g = mirror([], { pins: 1 });
      g.drawShape([[1, 5], [3, 5]]);
      expect(g.tapPin(pin)).toBe('pinned');
      g.start();
      run(g, 2);
      const held = pin[0] < 5 ? 0 : 1;
      expect(y(g, held)).toBeCloseTo(5, 1);
      expect(y(g, 1 - held)).toBeLessThan(0.3);
    }
  });

  it('rubs out only the one that is tapped, and the shape still counts', () => {
    const g = mirror([], { erasers: 2 });
    g.drawShape([[1, 0.2], [3, 0.2]]);
    run(g, 0.5);
    const twin = g.drawn[1];
    expect(g.aimRub([8, 0.1], 0.1)).toBe(twin);
    expect(g.rubOut(twin)).toBe(true);
    run(g, 1);
    expect(g.drawn[0].rubbed).toBeFalsy();
    expect(g.shapes).toHaveLength(1);
    expect(g.eraser!.left).toBe(1);
  });

  it('burns only the one that catches fire', () => {
    const g = mirror([box('fire', 8, 0.2, 0.6, 0.4, { fixed: true, fire: true })]);
    g.drawShape([[1, 1], [3, 1]]);
    run(g, 12);
    expect(g.drawn.some((d) => d.twin && !d.gone)).toBe(false);
    expect(g.drawn[0].gone).toBeFalsy();
  });

  it('cuts only the one that lies in the scissors, and it is all still one shape', () => {
    const snips = box('snips', 8, 4, 1.8, 0.8, { fixed: true, angle: 90, snips: { every: 1 } });
    const g = mirror([box('a', 6.2, 2, 1, 4, fixed), box('b', 9.6, 2, 0.8, 4, fixed), snips]);
    g.drawShape(reflect([[6, 4.1], [9.6, 4.1]]));
    run(g, 1.1);
    expect(g.snips!.count.snipped).toBe(1);
    expect(g.drawn).toHaveLength(3);
    expect(g.shapes).toHaveLength(1);
  });

  it('ties a rope on both sides, and in the middle to its reflection', () => {
    const posts = [box('a', 1, 6, 0.6, 0.6, fixed), box('b', 9, 6, 0.6, 0.6, fixed)];
    const g = mirror(posts, { ink: 'rope' });
    expect(g.drawShape([[1.3, 6], [4.9, 6]])).toBe(true);
    run(g, 4);
    expect(g.shapes).toHaveLength(1);
    // One rope from post to post, so neither end has come down to the floor.
    for (const d of g.drawn) for (const body of bodiesOf(d)) expect(body.getPosition().y).toBeGreaterThan(1);
  });

  it('sticks with honey to its reflection', () => {
    const posts = [box('a', 1.5, 2, 1, 4, fixed), box('b', 8.5, 2, 1, 4, fixed)];
    const span = (ink?: 'honey') => {
      const g = mirror(posts, { ink });
      g.drawShape([[1.8, 4.12], [4.9, 4.12]]);
      return y(run(g, 3), 0);
    };
    expect(span('honey')).toBeGreaterThan(3.9);
    expect(span()).toBeLessThan(3);
  });
});

describe('undo, replay and what is shown of a try', () => {
  const pieces = [box('shelf', 7.5, 3, 2, 0.4, fixed), { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 7.4, y: 6 } as PieceDef];
  const played = () => {
    const a = new Attempt(bare(pieces, { mirror: true }));
    a.drawShape([[1, 8], [3, 8.5]]);
    run(a, 1);
    a.drawShape([[8.5, 10]]);
    run(a, 2);
    return a;
  };

  it('takes back a shape together with its reflection', () => {
    const back = new Rewinder().undo(played())!;
    expect(back.drawn).toHaveLength(2);
    expect(back.shapes).toHaveLength(1);
    const first = new Rewinder().undo(back)!;
    expect(first.drawn).toHaveLength(0);
  });

  it('ends the same way in a replay', () => {
    const a = played();
    const again = new Playback(a);
    for (let i = 0; i < 6000 && again.steps < a.steps; i++) again.step();
    expect(again.steps).toBe(a.steps);
    expect(where(again)).toEqual(where(a));
    expect(again.drawn.map((d) => Boolean(d.twin))).toEqual([false, true, false, true]);
  });

  it('is one mark, with the reflection and any pins on it', () => {
    const a = new Attempt(bare([], { mirror: true, pins: 1 }));
    a.drawShape([[1, 5], [3, 5]]);
    a.tapPin([8, 5]);
    const marks = marksOf(a);
    expect(marks).toHaveLength(1);
    expect(marks[0].twin![0][0]).toBeCloseTo(9, 5);
    expect(marks[0].pins).toHaveLength(1);
  });

  it('takes a hint as followed on either side', () => {
    const level = bare([], { mirror: true });
    const [plan] = planOf(level, [{ at: 0, points: [[1, 5], [3, 6]] }]);
    const mark = (l: LevelDef, points: Vec[]) => {
      const a = new Attempt(l);
      a.drawShape(points);
      return marksOf(a)[0];
    };
    expect(plan.twin).toEqual([[9, 5], [7, 6]]);
    expect(alike(mark(level, [[1, 5], [3, 6]]), plan)).toBe(true);
    expect(alike(mark(level, [[9, 5], [7, 6]]), plan)).toBe(true);
    expect(alike(mark(level, [[1, 9], [3, 9]]), plan)).toBe(false);
    const plain = bare();
    expect(alike(mark(plain, [[9, 5], [7, 6]]), planOf(plain, [{ at: 0, points: [[1, 5], [3, 6]] }])[0])).toBe(false);
  });
});

it('gets through the editor and a link', () => {
  const level = bare([box('shelf', 3, 3, 2, 0.4, fixed)], { title: 'Two of everything', goal: 'Do it.', win: [{ type: 'touch', a: 'drawn', b: 'floor' }], mirror: true });
  const clean = cleanLevel(level)!;
  const back = (l: LevelDef) => {
    const got = decodeLevel(encodeLevel(l));
    if (!got.ok) throw new Error('did not get through');
    return got.level;
  };
  expect(clean.mirror).toBe(true);
  expect(back(clean).mirror).toBe(true);
  const plain = cleanLevel({ ...level, mirror: undefined })!;
  expect(plain.mirror).toBeUndefined();
  expect(back(plain).mirror).toBeUndefined();
});

it('is described in words', () => {
  expect(describeMirror()).toMatch(/mirror/);
});
