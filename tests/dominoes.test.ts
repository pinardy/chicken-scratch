import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { defaultGoal, makeGoal, subjects } from '../src/editor/goals';
import { MOST } from '../src/editor/limits';
import { duplicate, rowFrom, tileStep } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { describeDominoes } from '../src/game/dominoes';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { pipsOf } from '../src/game/render/domino';
import { ROW, type LevelDef, type PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board as still, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const tile = (id: string, x: number, base = 0, h = 1.2, w = 0.25): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y: base + h / 2, skin: 'domino', density: 1 });
const row = (n: number, from: number, step: number, base = 0): PieceDef[] => Array.from({ length: n }, (_, i) => tile(`d${i}`, from + i * step, base));
/** A board that is running. */
const board = (...a: Parameters<typeof still>): Game => {
  const g = still(...a);
  g.status = 'running';
  return g;
};
/** A light push against the top, to the right: it turns about its lower corner. */
const push = (g: Game, id: string, spin = 1.6) => {
  const { body, def } = g.pieces.find((p) => p.def.id === id)!;
  body.setAwake(true);
  body.setAngularVelocity(-spin);
  body.setLinearVelocity({ x: (spin * (def.shape as { h: number }).h) / 2, y: 0 });
};
const ALL: Partial<LevelDef> = { win: [{ type: 'toppled', a: ROW }], hold: 0 };

describe('a row', () => {
  it('goes over from one light push, however far apart up to its own height', () => {
    for (const step of [0.55, 0.6, 0.8, 1, 1.15]) {
      const g = board(row(7, 1.2, step), ALL);
      run(g, 0.5);
      push(g, 'd0');
      run(g, 6);
      expect(g.status, `${step} m apart`).toBe('won');
      expect(g.dominoes!.tiles.map((t) => t.fell)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
  });

  it('stops at a gap that is wider than a tile is tall', () => {
    const g = board([...row(3, 1, 0.7), tile('far', 4.2)], ALL);
    push(g, 'd0');
    run(g, 8);
    expect(g.dominoes!.down).toBe(3);
    expect(g.status).toBe('running');
  });

  it('stands still for as long as nobody touches it, on the floor, on a shelf, with a rope about and on the moon', () => {
    const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 9, h: 0.3 }, x: 5, y: 4, fixed: true };
    for (const extra of [{}, { inks: ['normal', 'rope'] }, { moon: true }] as Array<Partial<LevelDef>>) {
      const g = board([shelf, ...row(12, 1, 0.55), ...row(12, 1.2, 0.6, 4.15).map((p) => ({ ...p, id: `up${p.id}` }))], extra);
      run(g, 1);
      const was = g.pieces.map((p) => ({ x: p.body.getPosition().x, a: p.body.getAngle() }));
      run(g, 120);
      g.pieces.forEach((p, i) => {
        expect(Math.abs(p.body.getPosition().x - was[i].x)).toBeLessThan(1e-3);
        expect(Math.abs(p.body.getAngle() - was[i].a)).toBeLessThan(1e-3);
      });
      expect(g.dominoes!.count).toBe(0);
    }
  });

  it('rides along on a slow belt without falling over', () => {
    const g = board([{ id: 'belt', shape: { kind: 'box', w: 9, h: 0.4 }, x: 5, y: 0.2, fixed: true, belt: 0.6 }, ...row(4, 1, 0.7, 0.4)]);
    run(g, 6);
    expect(g.pieces[1].body.getPosition().x).toBeGreaterThan(2);
    expect(g.dominoes!.count).toBe(0);
  });
});

describe('what has fallen', () => {
  it('counts those that are to fall, once each, and not those that lie down or must stay up', () => {
    const lying: PieceDef = { ...tile('plank', 8), angle: 90, y: 0.13 };
    const g = board([...row(3, 1, 0.7), tile('star', 6), lying], { ...ALL, lose: [{ type: 'toppled', a: 'star' }] });
    expect(g.dominoes!.wanted.map((t) => t.def.id)).toEqual(['d0', 'd1', 'd2']);
    expect(describeDominoes(g.dominoes!)).toContain('There are 4 dominoes');
    expect(describeDominoes(g.dominoes!)).toContain('must not fall');
    push(g, 'd0');
    run(g, 5);
    expect(g.status).toBe('won');
    expect(g.dominoes!.down).toBe(3);
  });

  it('is lost when the one with a star goes', () => {
    const g = board([...row(3, 1, 0.7), tile('star', 3.1)], { ...ALL, hold: 1, lose: [{ type: 'toppled', a: 'star' }] });
    push(g, 'd0');
    run(g, 6);
    expect(g.status).toBe('lost');
  });

  it('goes for one tile by name', () => {
    const g = board([tile('a', 2), tile('b', 7)], { win: [{ type: 'toppled', a: 'b' }], hold: 0 });
    push(g, 'a');
    run(g, 3);
    expect(g.status).toBe('running');
    push(g, 'b');
    run(g, 3);
    expect(g.status).toBe('won');
  });

  it('starts at the bottom of the scale again in free play, once they all stand', () => {
    const g = board([tile('a', 2)], { free: true, win: [] });
    push(g, 'a');
    run(g, 3);
    expect(g.dominoes!.count).toBe(1);
    const { body } = g.pieces[0];
    body.setTransform({ x: 2, y: 0.6 }, 0);
    body.setAwake(true);
    run(g, 1);
    expect(g.dominoes!.count).toBe(0);
  });

  it('is not there at all without dominoes', () => {
    expect(board([{ id: 'p', shape: { kind: 'box', w: 0.25, h: 1.2 }, x: 3, y: 0.6 }]).dominoes).toBeNull();
  });
});

describe('undo and replay', () => {
  const level = LEVELS.find((l) => l.id === 'tiles-star')!;
  const fell = (g: Game) => g.dominoes!.tiles.map((t) => t.fell);

  it('plays the same way twice', () => {
    const [a, b] = [0, 1].map(() => replay(level, SOLUTIONS[level.id], 8).game);
    expect(a.status).toBe('won');
    expect(fell(a)).toEqual(fell(b));
    expect(a.time).toBe(b.time);
  });

  it('stands the row up again', () => {
    const a = new Attempt(level);
    a.drawShape(SOLUTIONS[level.id][0].points);
    run(a, 2.4);
    const before = [fell(a), a.dominoes!.count, a.steps];
    expect(a.dominoes!.count).toBeGreaterThan(0);
    expect(a.drawShape([[9, 10], [9.02, 10]])).toBeTruthy();
    run(a, 2);
    expect(a.dominoes!.count).toBe(6);
    const back = new Rewinder().undo(a)!;
    expect([fell(back), back.dominoes!.count, back.steps]).toEqual(before);
  });
});

describe('in the editor', () => {
  const level = (pieces: PieceDef[], extra: Partial<LevelDef> = {}) => cleanLevel({ ...bare(pieces), title: 'A row', win: [{ type: 'toppled', a: ROW }], ...extra })!;

  it('carries the goal for all of them and for one of them in a link', () => {
    const l = level([...row(3, 1, 0.7), tile('star', 6)], { lose: [{ type: 'toppled', a: 'star' }] });
    expect(l.win).toEqual([{ type: 'toppled', a: ROW }]);
    const read = decodeLevel(encodeLevel(l));
    const back = (read as { level: LevelDef }).level;
    expect(back.win).toEqual([{ type: 'toppled', a: ROW }]);
    expect(back.lose).toEqual([{ type: 'toppled', a: back.pieces[3].id }]);
    expect(encodeLevel(back)).toBe(encodeLevel(l));
  });

  it('refuses it without a domino, and for something else', () => {
    const crate: PieceDef = { id: 'crate', shape: { kind: 'box', w: 1, h: 1 }, x: 3, y: 0.5 };
    for (const a of [ROW, 'crate']) expect(cleanLevel({ ...bare([crate]), title: 'x', win: [{ type: 'toppled', a }] })).toBeNull();
    expect(cleanLevel({ ...bare([crate, tile('d', 6)]), title: 'x', win: [{ type: 'toppled', a: 'crate' }] })).toBeNull();
  });

  it('puts it into words', () => {
    const l = level(row(3, 1, 0.7));
    expect(subjects(l, 'topple').map((s) => s.label)[0]).toBe('every domino');
    expect(makeGoal(l, 'topple')).toEqual({ type: 'toppled', a: ROW });
    expect(defaultGoal({ ...l, win: [makeGoal(l, 'topple')!] })).toContain('Topple all the dominoes');
  });

  it('makes a row that topples, as far as there is room', () => {
    const l = level([tile('p1', 1)]);
    const { level: five, added } = rowFrom(l, 'p1', 1, 5);
    expect(added).toBe(5);
    expect(rowFrom(five, 'p1', 1, 5).level.pieces.at(-1)!.x).toBeCloseTo(1 + 10 * tileStep(l.pieces[0]), 1);
    expect(rowFrom(l, 'p1', -1, 5).added).toBe(1);
    let full = l;
    for (let i = 0; i < 9; i++) full = rowFrom(full, 'p1', 1, 5).level;
    expect(full.pieces.length).toBeLessThanOrEqual(MOST.dominoes);
    expect(full.pieces.every((p) => p.x < 10)).toBe(true);
    const g = new Game({ ...five, win: [{ type: 'toppled', a: ROW }], hold: 0 });
    g.status = 'running';
    push(g, 'p1');
    run(g, 5);
    expect(g.status).toBe('won');
    expect(duplicate(l, 'p1')!.level.pieces[1].x).toBeCloseTo(1 + tileStep(l.pieces[0]), 1);
  });
});

it('gives every tile a face of its own, and always the same one', () => {
  const faces = row(12, 0, 1).map(pipsOf);
  expect(faces).toEqual(row(12, 5, 1).map(pipsOf));
  expect(new Set(faces.map(String)).size).toBeGreaterThan(4);
  expect(faces.flat().every((n) => n >= 1 && n <= 3)).toBe(true);
});

it('is cheap: a full row on the go is a small part of a millisecond per step', () => {
  const watch = stopwatch();
  for (let n = 0; n < 3; n++) {
    const g = board(row(MOST.dominoes, 0.8, 0.37));
    push(g, 'd0');
    watch.time(() => {
      for (let i = 0; i < 400; i++) g.step();
    });
  }
  expect(watch.best / 400).toBeLessThan(1);
});
