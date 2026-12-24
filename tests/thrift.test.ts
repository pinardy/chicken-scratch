import { describe, expect, it } from 'vitest';
import { THRIFT_LEVELS } from '../src/game/chapters/thrift';
import { DOT_INK, Game, STROKE_W } from '../src/game/engine';
import { dist, pathLength } from '../src/game/geometry';
import type { LevelDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

/** An open yard that never wins, with this much ink. */
function yard(inkLimit: number | undefined, extra: Partial<LevelDef> = {}): Game {
  return new Game({
    id: 'thrift-test',
    title: '',
    difficulty: 'easy',
    inkLimit,
    goal: '',
    hint: '',
    pieces: [],
    win: [{ type: 'above', a: 'drawn', y: 1000 }],
    hold: 0,
    par: { time: 1, shapes: 1 },
    ...extra,
  });
}

/** Metres of line a finished shape amounts to, going by its weight. */
const weighed = (g: Game, i = 0) => g.drawn[i].body.getMass() / STROKE_W;

describe('ink limit', () => {
  it('leaves other levels without a limit', () => {
    const g = yard(undefined);
    g.drawShape([[1, 9], [9, 9]]);
    expect(g.inkLeft).toBe(Infinity);
    expect(g.inkOut).toBe(false);
  });

  it('drains while a line is drawn and shares one pot between shapes', () => {
    const g = yard(5);
    g.beginStroke([1, 9]);
    g.extendStroke([2, 9]);
    expect(g.inkLeft).toBeCloseTo(4);
    g.extendStroke([3, 9]);
    expect(g.inkLeft).toBeCloseTo(3);
    g.endStroke();
    expect(g.inkLeft).toBeCloseTo(3);
    g.drawShape([[1, 11], [2, 11]]);
    expect(g.inkLeft).toBeCloseTo(2);
  });

  it('stops the line at exactly the limit, and keeps what was drawn', () => {
    const g = yard(2.5);
    expect(g.drawShape([[1, 9], [9, 9]])).toBe(false);
    expect(g.drawn).toHaveLength(1);
    expect(pathLength(g.drawn[0].points)).toBeCloseTo(2.5, 4);
    expect(g.inkLeft).toBe(0);
    expect(g.inkOut).toBe(true);
    // The same when the pointer gets there in one leap.
    const leap = yard(2.5);
    leap.beginStroke([1, 9]);
    leap.extendStroke([9, 9]);
    expect(leap.strokeBlocked).toBe(true);
    leap.extendStroke([9, 3]);
    leap.endStroke();
    expect(pathLength(leap.drawn[0].points)).toBeCloseTo(2.5, 4);
  });

  it('refuses to start another line once the pot is dry', () => {
    const g = yard(2);
    g.drawShape([[1, 9], [2.9, 9]]);
    expect(g.inkLeft).toBeCloseTo(0.1);
    expect(g.inkOut).toBe(true);
    expect(g.beginStroke([5, 5])).toBe(false);
    expect(g.stroke).toBeNull();
    expect(g.inkLeft).toBeCloseTo(0.1);
  });

  it('gives the ink back when a line is cancelled', () => {
    const g = yard(3);
    g.beginStroke([1, 9]);
    g.extendStroke([3, 9]);
    expect(g.inkLeft).toBeCloseTo(1);
    g.cancelStroke();
    expect(g.inkLeft).toBe(3);
  });

  it('charges a dot what it weighs, and never less for a very short line', () => {
    const g = yard(1);
    g.drawShape([[2, 9]]);
    expect(1 - g.inkLeft).toBeCloseTo(DOT_INK);
    expect(weighed(g)).toBeCloseTo(DOT_INK);
    g.drawShape([[4, 9], [4.15, 9]]);
    expect(1 - g.inkLeft).toBeCloseTo(2 * DOT_INK);
    g.drawShape([[6, 9]]);
    expect(g.inkOut).toBe(true);
    expect(g.beginStroke([8, 9])).toBe(false);
  });

  it('charges for the line that is made, not for the shake of the hand', () => {
    const g = yard(10);
    g.beginStroke([1, 9]);
    let raw = 0;
    let last: Vec = [1, 9];
    for (let i = 1; i <= 60; i++) {
      const p: Vec = [1 + i * 0.101, 9 + (i % 2 ? 0.03 : 0)];
      raw += dist(last, p);
      last = p;
      g.extendStroke(p);
    }
    const seen = g.inkLeft;
    g.endStroke();
    expect(raw).toBeGreaterThan(6.2);
    expect(10 - seen).toBeCloseTo(6.06, 1);
    expect(g.inkLeft).toBe(seen);
    expect(weighed(g)).toBeCloseTo(10 - seen, 3);
  });

  it('only ever drains during a line, and ends at the price of the shape', () => {
    const shapes: Vec[][] = [
      zigzag(3, 4.3, 4, 7, 9),
      Array.from({ length: 60 }, (_, i): Vec => [5 + i * 0.03 * Math.cos(i / 4), 7 + i * 0.03 * Math.sin(i / 4)]),
      [[2, 4], [8, 9], [3, 8], [7, 3]],
    ];
    for (const points of shapes) {
      const g = yard(40);
      g.beginStroke(points[0]);
      let before = g.inkLeft;
      for (let i = 1; i < points.length; i++) {
        for (let k = 1; k <= 20; k++) {
          const [a, b] = [points[i - 1], points[i]];
          g.extendStroke([a[0] + ((b[0] - a[0]) * k) / 20, a[1] + ((b[1] - a[1]) * k) / 20]);
          expect(g.inkLeft).toBeLessThanOrEqual(before);
          before = g.inkLeft;
        }
      }
      g.endStroke();
      expect(g.inkLeft).toBe(before);
      expect(Math.abs(40 - g.inkLeft - weighed(g))).toBeLessThan(0.05);
    }
  });

  it('charges only for the part of a line that an obstacle lets through', () => {
    const g = yard(6, { pieces: [{ id: 'wall', shape: { kind: 'box', w: 0.4, h: 6 }, x: 5, y: 7, fixed: true }] });
    g.beginStroke([3, 7]);
    g.extendStroke([7, 7]);
    g.endStroke();
    expect(6 - g.inkLeft).toBeCloseTo(weighed(g), 3);
    expect(6 - g.inkLeft).toBeLessThan(1.8);
  });

  it('does not refund a balloon that floats off the board', () => {
    const g = yard(3, { ink: 'balloon' });
    g.drawShape([[4, 12], [6, 12]]);
    for (let i = 0; i < 600; i++) g.step();
    expect(g.drawn[0].gone).toBe(true);
    expect(g.inkLeft).toBeCloseTo(1);
  });

  it('takes nothing for a tap that pins a shape', () => {
    const g = yard(2, { pins: 1 });
    g.drawShape([[4, 8], [6, 8]]);
    expect(g.inkOut).toBe(true);
    expect(g.tapPin([5, 8])).toBe('pinned');
    expect(g.start()).toBe(true);
  });
});

describe('ink limit levels', () => {
  it('has six levels, each with a limit', () => {
    expect(THRIFT_LEVELS).toHaveLength(6);
    for (const l of THRIFT_LEVELS) expect(l.inkLimit, l.id).toBeGreaterThan(DOT_INK);
  });

  it('leaves every solution a little ink to spare', () => {
    for (const l of THRIFT_LEVELS) expect(replay(l, SOLUTIONS[l.id]).game.inkLeft, l.id).toBeGreaterThan(0.08);
  });

  it('featherweight: the same ink does nothing close to the pivot', () => {
    const level = THRIFT_LEVELS.find((l) => l.id === 'thrift-featherweight')!;
    expect(replay(level, [{ at: 0, points: [[3.6, 4.2], [4.7, 4.3]] }], 10).game.status).toBe('running');
  });

  it('half a bridge: the solution needs its pin', () => {
    const level = THRIFT_LEVELS.find((l) => l.id === 'thrift-half-bridge')!;
    const loose = SOLUTIONS[level.id].map(({ at, points }) => ({ at, points }));
    expect(replay(level, loose, 10).game.status).toBe('lost');
  });
});
