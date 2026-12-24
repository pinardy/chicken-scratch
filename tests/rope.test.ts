import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { Game } from '../src/game/engine';
import { STROKE_W, bodiesOf } from '../src/game/stroke';
import { ROPE_LEVELS } from '../src/game/chapters/rope';
import { dist } from '../src/game/geometry';
import { MAX_ROPE, TIE_REACH, evenly, worldOf, type Rope } from '../src/game/rope';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { board, run } from './board';
import { replay } from './replay';
import { zigzag, type ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

/** An open yard that never wins, to watch rope at work. */
const yard = (pieces: PieceDef[] = [], more: Partial<LevelDef> = {}): Game => board(pieces, { ink: 'rope', ...more });

const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });
const block = (id: string, x: number, y: number, w: number, h: number): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const beam = block('beam', 5, 12, 3, 0.3);
const bale = (x: number, y: number, density = 1): PieceDef => ({ id: 'bale', shape: { kind: 'box', w: 1.2, h: 1.2 }, x, y, density });
const at = (g: Game, id: string): Vec => {
  const p = g.body(id)!.getPosition();
  return [p.x, p.y];
};
const tiedTo = (g: Game, i = 0) => g.drawn[i].rope!.ties.map((t) => t?.body ?? null);

/** The widest any joint of a rope has been pulled open. */
function gap({ links, ties }: Rope): number {
  const ends = links.map(({ body, a, b }) => [worldOf({ body, local: a }), worldOf({ body, local: b })]);
  const gaps = ends.slice(1).map(([a], i) => dist(ends[i][1], a));
  if (ties[0]) gaps.push(dist(worldOf(ties[0]), ends[0][0]));
  if (ties[1]) gaps.push(dist(worldOf(ties[1]), ends[ends.length - 1][1]));
  return Math.max(...gaps);
}

describe('tying on', () => {
  it('ties each end to what it is drawn up against, and leaves an end in the open loose', () => {
    const g = yard([beam, hen(5, 8)]);
    g.drawShape([[5, 11.7], [5, 8.6]]);
    g.drawShape([[4, 11.7], [3, 9]]);
    expect(tiedTo(g, 0)).toEqual([g.body('beam'), g.body('hen')]);
    expect(tiedTo(g, 1)).toEqual([g.body('beam'), null]);
  });

  it('can be started on top of a piece, and run into another', () => {
    const g = yard([beam, hen(5, 8)]);
    expect(g.beginStroke([5, 8.1])).toBe(true);
    for (let y = 8.2; y < 12; y += 0.1) g.extendStroke([5, y]);
    expect(g.knots.every(Boolean), 'both knots show before the finger lifts').toBe(true);
    expect(g.endStroke()).toBe(true);
    expect(tiedTo(g)).toEqual([g.body('hen'), g.body('beam')]);
  });

  it('makes nothing of a press that never leaves the piece', () => {
    const g = yard([hen(5, 8)], { inkLimit: 5 });
    expect(g.beginStroke([5, 8])).toBe(true);
    g.extendStroke([5.2, 8]);
    expect(g.endStroke()).toBe(false);
    expect(g.drawn).toHaveLength(0);
    expect(g.inkLeft).toBe(5);
    expect(g.status).toBe('ready');
  });

  it('ties on to the floor, the walls and other drawn shapes', () => {
    const g = yard([], { ink: undefined, inks: ['normal', 'rope'], pins: 1 });
    g.drawShape([[4, 6], [6, 6]]);
    g.inkPick = 'rope';
    g.drawShape([[5, 5.7], [5, 0.2]]);
    g.drawShape([[0.2, 6], [3.8, 6]]);
    expect(tiedTo(g, 1)).toEqual([g.drawn[0].body, g.body('floor')]);
    expect(tiedTo(g, 2)).toEqual([g.body('leftWall'), g.drawn[0].body]);
  });

  it('can be tied neither to the fox nor behind chicken wire', () => {
    const g = yard([hen(5, 8), { id: 'fox', shape: { kind: 'fox', w: 2 }, x: 2, y: 0.66 }], { noDraw: [{ x: 4, y: 7, w: 2, h: 2 }] });
    expect(g.beginStroke([5, 8])).toBe(false);
    expect(g.beginStroke([2, 0.7])).toBe(false);
  });

  it('follows a piece that moved while the line was drawn', () => {
    const g = yard([beam, hen(5, 8)]);
    g.drawShape([[1, 13], [2, 13]]);
    g.beginStroke([5, 8.6]);
    run(g, 0.3);
    expect(at(g, 'hen')[1]).toBeLessThan(7.6);
    g.extendStroke([5, 11.7]);
    const line = g.stroke!.map((p): Vec => [...p]);
    g.endStroke();
    expect(tiedTo(g, 1)).toEqual([g.body('hen'), g.body('beam')]);
    // The line itself was brought along, so nothing else has to remember what it started from.
    expect(dist(line[0], at(g, 'hen'))).toBeLessThan(0.45 + TIE_REACH);
  });

  it('goes by the finished line alone, so that an undo can play it back', () => {
    const twin = (level: LevelDef, script: ScriptedShape[]) => {
      const [a, b] = [new Game(level), new Game(level)];
      const state = (g: Game) =>
        [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((x) => [x.getPosition().x, x.getPosition().y, x.getAngle()].join()).join(' ');
      const pending = [...script];
      for (let i = 0; i < 180; i++) {
        while (pending.length && a.time >= pending[0].at) {
          const { points, ink } = pending.shift()!;
          if (ink) a.inkPick = ink;
          a.beginStroke(points[0]);
          for (const p of points.slice(1)) {
            const from = a.stroke![a.stroke!.length - 1];
            for (let k = 1; k <= 30; k++) a.extendStroke([from[0] + ((p[0] - from[0]) * k) / 30, from[1] + ((p[1] - from[1]) * k) / 30]);
          }
          b.stroke = a.stroke!.map((p): Vec => [...p]);
          b.strokeInk = a.strokeInk;
          expect(a.endStroke()).toBe(true);
          expect(b.endStroke()).toBe(true);
          const names = (g: Game) => g.drawn.map((d) => d.rope?.ties.map((t) => t && [g.pieces.findIndex((p) => p.body === t.body), ...t.local]));
          expect(names(b)).toEqual(names(a));
        }
        a.start();
        b.start();
        a.step();
        b.step();
        if (i % 20 === 0) expect(state(b)).toBe(state(a));
      }
    };
    for (const level of ROPE_LEVELS) twin(level, SOLUTIONS[level.id]);
    // Begun on top of the hen, and run right into the beam.
    twin(ROPE_LEVELS[0], [{ at: 0, points: [[5, 7.2], [5, 11.6]] }]);
  }, 30000);

  it('leaves every other ink as it was: no line can start on a piece', () => {
    const g = yard([hen(5, 8)], { ink: undefined, inks: ['normal', 'rope'] });
    expect(g.beginStroke([5, 8])).toBe(false);
    g.inkPick = 'rope';
    expect(g.beginStroke([5, 8])).toBe(true);
  });
});

describe('the rope itself', () => {
  it('can be the smallest curl, ending right where it began', () => {
    for (const r of [0.06, 0.1, 0.14, 0.16]) {
      const g = yard([hen(5, 1)]);
      const curl = Array.from({ length: 15 }, (_, i): Vec => [5 + Math.cos((i / 7) * Math.PI) * r, 9 + Math.sin((i / 7) * Math.PI) * r]);
      expect(g.drawShape(curl)).toBe(true);
      run(g, 3);
      expect(bodiesOf(g.drawn[0]).every((b) => Number.isFinite(b.getPosition().x))).toBe(true);
    }
  });

  it('weighs what any line of its length does', () => {
    const g = yard();
    g.drawShape([[2, 5], [5, 5]]);
    g.drawShape(zigzag(2, 6, 6, 7, 2));
    const mass = (i: number) => bodiesOf(g.drawn[i]).reduce((m, b) => m + b.getMass(), 0);
    expect(mass(0)).toBeCloseTo(3 * STROKE_W, 5);
    expect(mass(1)).toBeCloseTo(2 * Math.hypot(4, 0.5) * STROKE_W, 2);
  });

  it('is never longer, or made of more parts, than the limit', () => {
    const g = yard();
    g.drawShape(zigzag(1, 9, 1, 12, 30));
    expect(bodiesOf(g.drawn[0]).length).toBeLessThanOrEqual(40);
    const mass = bodiesOf(g.drawn[0]).reduce((m, b) => m + b.getMass(), 0);
    expect(mass / STROKE_W).toBeLessThanOrEqual(MAX_ROPE + 0.01);
  });

  it('is cut into even lengths', () => {
    const nodes = evenly([[0, 0], [1, 0], [1, 0.1], [0, 0.1], [0, 3]], 0.3);
    const gaps = nodes.slice(1).map((p, i) => dist(p, nodes[i]));
    for (const d of gaps.slice(0, -1)) expect(d).toBeCloseTo(0.3, 5);
    expect(gaps[gaps.length - 1]).toBeGreaterThan(0.14);
    expect(gaps[gaps.length - 1]).toBeLessThan(0.46);
    expect(nodes[nodes.length - 1]).toEqual([0, 3]);
  });

  it('holds a heavy bale without stretching, and comes to rest', () => {
    const g = yard([beam, bale(7.5, 11, 3)]);
    g.drawShape([[5, 11.7], [6.8, 11]]);
    let worst = 0;
    run(g, 14, () => (worst = Math.max(worst, gap(g.drawn[0].rope!))));
    expect(worst).toBeLessThan(0.05);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(0);
  });

  it.each([2.5, 4, 5, 7])('carries a hen dropped at x = %s, and settles', (x) => {
    const g = yard([block('l', 1, 6, 1, 0.3), block('r', 9, 6, 1, 0.3), hen(x, 9)]);
    g.drawShape([[1.6, 6], [8.4, 6]]);
    run(g, 14);
    expect(at(g, 'hen')[1]).toBeGreaterThan(5);
    expect(g.isMoving()).toBe(false);
  });

  it('drapes over a post and stays there', () => {
    const g = yard([block('post', 5, 5, 0.4, 0.4)]);
    g.drawShape([[3, 7], [7, 7]]);
    run(g, 14);
    const ys = bodiesOf(g.drawn[0]).map((b) => b.getPosition().y);
    expect(Math.max(...ys)).toBeGreaterThan(5.1);
    expect(ys[0]).toBeLessThan(4.5);
    expect(ys[ys.length - 1]).toBeLessThan(4.5);
    expect(g.isMoving()).toBe(false);
  });

  it('settles in a heap on the floor', () => {
    const g = yard();
    g.drawShape(zigzag(3, 6, 2, 5, 5));
    run(g, 8);
    expect(g.isMoving()).toBe(false);
  });

  it('plays the same way every time', () => {
    const play = () => {
      const g = yard([beam, bale(7.5, 11), hen(3, 5)]);
      g.drawShape([[5, 11.7], [6.8, 11]]);
      run(g, 4);
      return [...at(g, 'bale'), ...at(g, 'hen')];
    };
    expect(play()).toEqual(play());
  });

  it('is an ordinary dot if it is only tapped', () => {
    const g = yard();
    expect(g.drawShape([[5, 5]])).toBe(true);
    expect(g.drawn[0].rope).toBeUndefined();
    expect(bodiesOf(g.drawn[0])).toHaveLength(1);
  });
});

describe('rope and the rest of the farm', () => {
  it('meets a goal with any part of it, knots included', () => {
    const g = yard([beam, hen(5, 8)], { zones: [{ id: 'low', x: 2, y: 9.2, w: 1, h: 1 }] });
    g.drawShape([[5, 11.7], [5, 8.6]]);
    g.drawShape([[4, 11.7], [2, 9]]);
    g.step();
    expect(g.check({ type: 'touch', a: 'drawn', b: 'hen' })).toBe(true);
    expect(g.check({ type: 'touch', a: 'hen', b: 'drawn' })).toBe(true);
    expect(g.check({ type: 'inZone', a: 'drawn', zone: 'low' })).toBe(true);
    expect(g.check({ type: 'above', a: 'drawn', y: 11 })).toBe(true);
    expect(g.check({ type: 'above', a: 'drawn', y: 12 })).toBe(false);
  });

  it('can be pinned at any point, and unpinned', () => {
    const g = yard([], { pins: 2 });
    g.drawShape([[3, 8], [7, 8]]);
    expect(g.tapPin([3.1, 8.1])).toBe('pinned');
    expect(g.tapPin([6.9, 8])).toBe('pinned');
    g.start();
    run(g, 8);
    const ys = () => bodiesOf(g.drawn[0]).map((b) => b.getPosition().y);
    expect(ys()[0]).toBeGreaterThan(7.5);
    expect(ys()[ys().length >> 1]).toBeLessThan(7.8);
    expect(g.tapPin([6.9, 8])).toBe('unpinned');
    run(g, 3);
    expect(Math.min(...ys())).toBeLessThan(5);
  });

  it('sinks in the pond', () => {
    const g = yard([], { water: [{ x: 0, y: 0, w: 10, h: 5 }] });
    g.drawShape([[3, 4], [7, 4]]);
    run(g, 14);
    for (const b of bodiesOf(g.drawn[0])) expect(b.getPosition().y).toBeLessThan(0.6);
    expect(g.isMoving()).toBe(false);
  });

  it('is blown by a fan', () => {
    const fan: PieceDef = { ...block('fan', 0.5, 8, 0.7, 5), wind: { reach: 9, push: 14 } };
    const g = yard([beam, fan]);
    g.drawShape([[5, 11.7], [5, 6]]);
    run(g, 5);
    const links = bodiesOf(g.drawn[0]);
    expect(links[links.length - 1].getPosition().x).toBeGreaterThan(6);
  });

  it('lets a balloon carry a hen off, and lets go of it once it has left the board', () => {
    const g = yard([hen(5, 0.45)], { ink: undefined, inks: ['balloon', 'rope'], pins: 1 });
    g.drawShape(zigzag(4, 6, 3, 4, 5));
    g.inkPick = 'rope';
    g.drawShape([[5, 1], [5, 2.85]]);
    expect(tiedTo(g, 1)).toEqual([g.body('hen'), g.drawn[0].body]);
    g.start();
    run(g, 2);
    expect(at(g, 'hen')[1]).toBeGreaterThan(2);
    run(g, 20);
    expect(g.drawn[0].gone).toBe(true);
    expect(at(g, 'hen')[1]).toBeLessThan(1);
    expect(g.isMoving()).toBe(false);
  });
});

describe.each(ROPE_LEVELS.map((l) => [l.id, l] as const))('%s', (_id, level) => {
  it('can be rebuilt in the editor and sent as a link', () => {
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok && [back.level.ink, back.level.inks, back.level.pieces.length]).toEqual([level.ink, level.inks, level.pieces.length]);
  });

  it('needs the rope: the same solution fails with the normal kind', () => {
    const plain = { ...level, ink: undefined, inks: level.inks?.map((i) => (i === 'rope' ? 'normal' : i)) };
    const script = SOLUTIONS[level.id].map((s) => (s.ink === 'rope' ? { ...s, ink: 'normal' as const } : s));
    expect(replay(plain, script).game.status).not.toBe('won');
  });
});
