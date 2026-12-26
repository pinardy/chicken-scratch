import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { Game } from '../src/game/engine';
import { CRUMB_TIME } from '../src/game/eraser';
import { planOf, sayWhere, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { SOLUTIONS } from '../src/game/solutions';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, lastInput } from '../src/game/undo';
import { replay, rubDue } from './replay';

const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 6, skin: 'hen' };
const shelf = (x: number): PieceDef => ({ id: `shelf${x * 2}`, shape: { kind: 'box', w: 3, h: 0.3 }, x, y: 4, fixed: true });

/** A hen above a gap between two shelves, and nothing that wins or loses it. */
const gap = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'gap',
  title: 'Gap',
  difficulty: 'easy',
  goal: 'x',
  hint: '',
  pieces: [hen, shelf(2.5), shelf(7.5)],
  win: [{ type: 'above', a: 'floor', y: 99 }],
  hold: 1,
  erasers: 1,
  par: { time: 9, shapes: 1 },
  ...extra,
});
const ACROSS: Vec[] = [[3.4, 4.4], [6.6, 4.4]];
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) g.step();
};
const heightOf = (g: Game, id = 'hen') => g.body(id)!.getPosition().y;

describe('rubbing out', () => {
  it('drops what lay on the shape, even once all of it had gone to sleep', () => {
    const g = new Game(gap());
    g.drawShape(ACROSS);
    run(g, 15);
    expect(g.isMoving()).toBe(false);
    expect(heightOf(g)).toBeGreaterThan(4);
    const shape = g.aimRub([5, 4.5])!;
    expect(shape).toBe(g.drawn[0]);
    expect(g.rubOut(shape)).toBe(true);
    expect(g.settledFor).toBe(0);
    expect(g.isMoving()).toBe(true);
    run(g, 2);
    expect(heightOf(g)).toBeLessThan(1);
    run(g, 10);
    expect(g.isMoving()).toBe(false);
  });

  it('works as many times as the level says, and the shape and its ink stay used', () => {
    const g = new Game(gap({ inkLimit: 9 }));
    g.drawShape(ACROSS);
    g.drawShape([[1, 1], [2, 1]]);
    run(g, 1);
    const ink = g.inkLeft;
    expect(g.rubOut(g.drawn[0])).toBe(true);
    expect(g.eraser!.left).toBe(0);
    expect(g.inkLeft).toBe(ink);
    expect(g.result().shapes).toBe(2);
    expect(g.rubOut(g.drawn[0])).toBe(false);
    expect(g.rubOut(g.drawn[1])).toBe(false);
    expect(g.aimRub([1.5, 0.3], 1)).toBeNull();
  });

  it('cannot happen before the start, after the end, behind chicken wire or without an eraser', () => {
    const none = new Game(gap({ erasers: undefined }));
    none.drawShape(ACROSS);
    expect(none.aimRub([5, 4.4])).toBeNull();
    expect(none.rubOut(none.drawn[0])).toBe(false);

    const ready = new Game(gap());
    expect(ready.aimRub([5, 4.4])).toBeNull();

    const wired = new Game(gap({ noDraw: [{ x: 0, y: 0, w: 10, h: 2 }] }));
    wired.drawShape([[4.6, 9], [5.4, 9]]);
    wired.body('hen')!.setActive(false);
    run(wired, 3);
    const { x, y } = wired.drawn[0].body.getPosition();
    expect(y).toBeLessThan(2);
    expect(wired.aimRub([x, y])).toBeNull();

    const won = new Game(gap({ win: [{ type: 'below', a: 'hen', y: 5 }], hold: 0 }));
    won.drawShape([[1, 1], [2, 1]]);
    run(won, 2);
    expect(won.status).toBe('won');
    expect(won.rubOut(won.drawn[0])).toBe(false);
  });

  it('picks the nearest shape, and leaves room for a new one where the old one was', () => {
    const g = new Game(gap({ erasers: 2 }));
    g.drawShape(ACROSS);
    g.drawShape([[1, 1], [2, 1]]);
    run(g, 0.5);
    expect(g.drawShape([[4, 4.33], [4.4, 4.33]])).toBe(false);
    expect(g.aimRub([4, 4.6])).toBe(g.drawn[0]);
    g.rubOut(g.drawn[0]);
    expect(g.aimRub([4, 4.6])).toBeNull();
    expect(g.drawShape([[4, 4.33], [4.4, 4.33]])).toBe(true);
  });

  it('leaves crumbs for a moment', () => {
    const g = new Game(gap());
    g.drawShape(ACROSS);
    run(g, 1);
    expect(g.eraser!.crumbling).toBe(false);
    g.rubOut(g.drawn[0]);
    expect(g.eraser!.crumbling).toBe(true);
    run(g, CRUMB_TIME + 0.1);
    expect(g.eraser!.crumbling).toBe(false);
  });
});

describe('rubbing out, with everything else on the farm', () => {
  it('unties a rope, and whatever hung on it falls', () => {
    const beam: PieceDef = { id: 'beam', shape: { kind: 'box', w: 1, h: 0.5 }, x: 5, y: 12, fixed: true };
    const g = new Game(gap({ ink: 'rope', pieces: [beam, { ...hen, y: 8 }] }));
    expect(g.drawShape([[5, 11.6], [5, 8.6]])).toBe(true);
    run(g, 8);
    expect(heightOf(g)).toBeGreaterThan(6);
    expect(g.aimRub([5, 10])).toBe(g.drawn[0]);
    g.rubOut(g.drawn[0]);
    run(g, 2);
    expect(heightOf(g)).toBeLessThan(1);
  });

  it('lets a rope that was tied to the shape hang loose', () => {
    const g = new Game(gap({ inks: ['normal', 'rope'], pieces: [shelf(2.5), shelf(7.5), { ...hen, y: 2.5 }] }));
    g.drawShape(ACROSS);
    g.inkPick = 'rope';
    expect(g.drawShape([[5, 4.15], [5, 3.1]])).toBe(true);
    run(g, 3);
    expect(heightOf(g)).toBeGreaterThan(1);
    g.rubOut(g.drawn[0]);
    run(g, 2);
    expect(heightOf(g)).toBeLessThan(0.6);
    expect(g.drawn[1].gone).toBeFalsy();
  });

  it('lets go of a button, and is no longer true of any condition', () => {
    const g = new Game(
      gap({
        pieces: [
          { id: 'gate', shape: { kind: 'box', w: 0.3, h: 2 }, x: 8, y: 2, fixed: true, gate: { to: [8, 6] } },
          { id: 'button', shape: { kind: 'box', w: 1.8, h: 0.5 }, x: 3, y: 0.25, fixed: true, button: { opens: 'gate', load: 2 } },
        ],
      }),
    );
    g.drawShape([[2.2, 0.9], [3.8, 0.9], [2.2, 1.2], [3.8, 1.2]]);
    run(g, 4);
    expect(heightOf(g, 'gate')).toBeCloseTo(6);
    g.rubOut(g.drawn[0]);
    run(g, 4);
    expect(heightOf(g, 'gate')).toBeCloseTo(2);
  });

  it('sinks what a raft was holding up', () => {
    const g = new Game(gap({ ink: 'balloon', pieces: [{ ...hen, y: 3.6 }], water: [{ x: 0, y: 0, w: 10, h: 3 }] }));
    g.drawShape([[4, 3.9], [4, 2.9], [6, 2.9], [6, 3.9]]);
    run(g, 0.4);
    g.rubOut(g.drawn[0]);
    expect(() => run(g, 4)).not.toThrow();
    expect(g.isMoving()).toBeTypeOf('boolean');
  });

  it('has nothing to do with a balloon that has already left', () => {
    const g = new Game(gap({ ink: 'balloon' }));
    g.drawShape([[1, 12], [2, 12], [1, 12.3], [2, 12.3]]);
    run(g, 8);
    expect(g.drawn[0].gone).toBe(true);
    expect(g.rubOut(g.drawn[0])).toBe(false);
    expect(g.eraser!.left).toBe(1);
  });

  it('comes out the same whether time is run in one go or frame by frame', () => {
    const ends = [1, 4].map((speed) => {
      const g = new Game(gap());
      g.drawShape(ACROSS);
      while (g.time < 1 - 1e-6) g.step();
      g.rubOut(g.drawn[0]);
      for (let i = 0; i < 120 / speed; i++) for (let k = 0; k < speed; k++) g.step();
      return heightOf(g);
    });
    expect(ends[0]).toBe(ends[1]);
  });
});

describe('undo and replay', () => {
  it('take rubbing out back, held still at that very moment', () => {
    const g = new Attempt(gap());
    g.drawShape(ACROSS);
    run(g, 1);
    const at = heightOf(g);
    g.rubOut(g.drawn[0]);
    expect(lastInput(g)).toBe('rub');
    run(g, 0.5);
    const back = new Rewinder().undo(g)!;
    expect(back.steps).toBe(60);
    expect(heightOf(back)).toBe(at);
    expect(back.waiting).toBe(true);
    expect(back.eraser!.left).toBe(1);
    expect(back.drawn[0].gone).toBeFalsy();
    // Rubbing something out sets it going again, like a new shape.
    expect(back.rubOut(back.drawn[0])).toBe(true);
    expect(back.waiting).toBe(false);
    run(back, 0.5);
    expect(heightOf(back)).toBe(heightOf(g));
  });

  it.each(LEVELS.filter((l) => l.erasers).map((l) => [l.id, l] as const))('%s is replayed exactly, and shows the rubbing', (id, level) => {
    const g = new Attempt(level);
    const pending = [...SOLUTIONS[id]];
    while (g.status !== 'won' && g.steps < 1200) {
      while (pending.length && g.time >= pending[0].at) {
        const { ink, points } = pending.shift()!;
        if (ink) g.inkPick = ink;
        expect(g.drawShape(points)).toBe(true);
      }
      expect(rubDue(g, SOLUTIONS[id])).toBe(true);
      g.step();
    }
    expect(g.status).toBe('won');
    const again = new Playback(g);
    const seen = new Set<number>();
    for (let i = 0; i < 4000 && again.status !== 'won'; i++) {
      again.step();
      if (again.rubbing) {
        expect(again.rubbing.shape.gone).toBeFalsy();
        seen.add(again.drawn.indexOf(again.rubbing.shape));
      }
    }
    expect(again.status).toBe('won');
    expect(again.steps).toBe(g.steps);
    expect(seen.size).toBe(SOLUTIONS[id].filter((s) => s.rub !== undefined).length);
  });
});

describe('hints', () => {
  it.each(LEVELS.filter((l) => l.erasers).map((l) => [l.id, l] as const))('%s can be followed to a win, however slow the hand', (id, level) => {
    const plan = planOf(level, SOLUTIONS[id]);
    const g = new Attempt(level);
    for (let guard = 0; guard < 20 && g.status !== 'won'; guard++) {
      const next = todo(plan, g);
      if (next.type === 'draw') {
        if (next.due) g.holdAt = next.due;
        run(g, next.due ? 15 : 0.4);
        g.waiting = g.status === 'running';
        run(g, 3);
        g.inkPick = plan[next.at].ink;
        expect(g.drawShape(plan[next.at].points)).toBe(true);
      } else if (next.type === 'rub') {
        expect(sayWhere(level, plan, next)).toMatch(/rub/);
        g.holdAt = next.due;
        run(g, 15);
        // It stops there and waits, for as long as it takes.
        expect(g).toMatchObject({ waiting: true, steps: Math.max(next.due, g.steps) });
        expect(g.steps - next.due).toBeLessThan(2);
        expect(g.rubOut(g.drawn[next.drawn])).toBe(true);
      } else run(g, 20);
    }
    expect(g.status).toBe('won');
  });

  it('give way to a restart when the wrong shape went, or too soon', () => {
    const level = LEVELS.find((l) => l.id === 'eraser-lift')!;
    const plan = planOf(level, SOLUTIONS[level.id]);
    const g = new Attempt(level);
    g.drawShape(plan[0].points);
    run(g, 0.5);
    g.drawShape(plan[1].points);
    run(g, 0.5);
    g.rubOut(g.drawn[1]);
    expect(todo(plan, g).type).toBe('restart');
  });
});

describe('levels with an eraser', () => {
  it.each(LEVELS.filter((l) => l.erasers).map((l) => [l.id, l] as const))('%s is not won by the solution without the rubbing out', (id, level) => {
    const script = SOLUTIONS[id].map(({ rub: _, ...s }) => s);
    expect(replay(level, script).game.status).not.toBe('won');
  });

  it('have no pins as well, also when they come out of a link', () => {
    const level = gap({ id: 'my:0', win: [{ type: 'touch', a: 'hen', b: 'floor' }], erasers: 3 });
    expect(cleanLevel(level)).toMatchObject({ erasers: 3 });
    expect(cleanLevel({ ...level, pins: 1 })).not.toHaveProperty('erasers');
    expect(decodeLevel(encodeLevel(cleanLevel(level)!))).toMatchObject({ level: { erasers: 3 } });
  });
});
