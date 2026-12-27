import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import type { LevelDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, lastInput } from '../src/game/undo';
import { expectSame, stateOf } from './stateOf';

/** A hen high above an empty yard. The attempt is lost when she reaches the floor. */
const yard = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard',
  title: 'Yard',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces: [{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 12, skin: 'hen' }],
  win: [{ type: 'above', a: 'floor', y: 99 }],
  hold: 1,
  lose: [{ type: 'touch', a: 'hen', b: 'floor' }],
  par: { time: 9, shapes: 1 },
  ...extra,
});
const LINE: Vec[] = [[1, 3], [3, 3]];
const run = (g: Game, steps: number) => {
  for (let i = 0; i < steps; i++) g.step();
};
const heightOf = (g: Game) => g.body('hen')!.getPosition().y;
const undo = (g: Attempt) => new Rewinder().undo(g)!;

describe('undo', () => {
  it('works after a loss, and the undone shape is not counted', () => {
    let g = new Attempt(yard());
    g.drawShape([[1, 1]]);
    run(g, 40);
    const at = heightOf(g);
    g.drawShape(LINE);
    run(g, 200);
    expect(g.status).toBe('lost');
    g = undo(g);
    expect(g.status).toBe('running');
    expect(g.time).toBeCloseTo(40 / 60);
    expect(heightOf(g)).toBe(at);
    expect(g.result()).toMatchObject({ shapes: 1, stars: 3 });
  });

  it('holds a board in motion still until the next shape has landed', () => {
    let g = new Attempt(yard());
    g.drawShape([[1, 1]]);
    run(g, 40);
    g.drawShape(LINE);
    run(g, 10);
    g = undo(g);
    const at = heightOf(g);
    expect(g.waiting).toBe(true);
    expect(g.isMoving()).toBe(false);
    run(g, 60);
    g.beginStroke([8, 3]);
    g.extendStroke([9, 3]);
    for (let i = 0; i < 10; i++) g.advance(1 / 60);
    expect(g.alpha).toBe(1);
    expect(heightOf(g)).toBe(at);
    expect(g.endStroke()).toBe(true);
    expect(g.waiting).toBe(false);
    run(g, 1);
    expect(heightOf(g)).toBeLessThan(at);
  });

  it('can also be told to carry on without a new shape, which is not a thing to undo', () => {
    let g = new Attempt(yard());
    g.drawShape([[1, 1]]);
    run(g, 20);
    g.drawShape(LINE);
    g = undo(g);
    expect(g.start()).toBe(true);
    expect(g.start()).toBe(false);
    run(g, 5);
    expect(g.time).toBeCloseTo(25 / 60);
    expect(undo(g).status).toBe('ready');
  });

  it('does not hold a board that had come to rest', () => {
    let g = new Attempt(yard({ lose: [] }));
    g.drawShape([[1, 1]]);
    run(g, 60 * 20);
    expect(g.settledFor).toBeGreaterThan(1);
    const { time, settledFor } = g;
    g.drawShape(LINE);
    run(g, 10);
    g = undo(g);
    expect(g).toMatchObject({ waiting: false, time, settledFor });
  });

  it('is over once the level is won', () => {
    const g = new Attempt(yard({ win: [{ type: 'below', a: 'hen', y: 11 }], hold: 0 }));
    g.drawShape(LINE);
    expect(lastInput(g)).toBe('shape');
    run(g, 60);
    expect(g.status).toBe('won');
    expect(lastInput(g)).toBeNull();
    expect(new Rewinder().undo(g)).toBeNull();
  });

  it('gives back the ink, and the pick as it was', () => {
    let g = new Attempt(yard({ inks: ['normal', 'ice'], inkLimit: 5 }));
    g.drawShape(LINE);
    const left = g.inkLeft;
    g.inkPick = 'ice';
    // Picking another ink halfway through a line is for the line after it.
    g.beginStroke([7, 3]);
    g.inkPick = 'normal';
    g.extendStroke([8.7, 3.4]);
    g.endStroke();
    expect(g.drawn[1].ink).toBe('ice');
    expect(g.inkLeft).toBeLessThan(left - 1);
    g.inkPick = 'ice';
    g = undo(g);
    expect(g.inkLeft).toBe(left);
    expect(g.inkPick).toBe('normal');
    g = undo(g);
    expect(g.inkLeft).toBe(5);
    expect(g.inkPick).toBe('normal');
  });

  it('takes back pins, taking them out, and letting go', () => {
    let g = new Attempt(yard({ pins: 2 }));
    g.drawShape(LINE);
    expect(lastInput(g)).toBe('shape');
    g.tapPin([1.5, 3]);
    g.tapPin([2.5, 3]);
    g.tapPin([1.5, 3]);
    expect(g.pins.map((p) => p.at[0])).toEqual([2.5]);
    expect(lastInput(g)).toBe('pin');
    g = undo(g);
    expect(g.pins.map((p) => p.at[0])).toEqual([1.5, 2.5]);
    expect(g.pins.every((p) => p.shape === g.drawn[0])).toBe(true);
    g.start();
    run(g, 30);
    expect(lastInput(g)).toBe('start');
    g = undo(g);
    expect(g).toMatchObject({ status: 'ready', time: 0, waiting: false });
    g = undo(g);
    expect(g.pins.map((p) => p.at[0])).toEqual([1.5]);
    g = undo(undo(g));
    expect(g.drawn).toEqual([]);
    expect(lastInput(g)).toBeNull();
  });

  it('keeps holding on pin levels until the player lets go, so that a new shape can be pinned', () => {
    let g = new Attempt(yard({ pins: 1 }));
    g.drawShape(LINE);
    g.start();
    run(g, 20);
    g.drawShape([[7, 5], [9, 5]]);
    run(g, 5);
    g = undo(g);
    const at = heightOf(g);
    g.drawShape([[7, 6], [9, 6]]);
    expect(g.tapPin([8, 6])).toBe('pinned');
    run(g, 20);
    expect(heightOf(g)).toBe(at);
    expect(g.start()).toBe(true);
    run(g, 20);
    expect(heightOf(g)).toBeLessThan(at);
    expect(g.pins[0].at).toEqual([8, 6]);
  });

  it('repeats a pin whose shape moved between press and release', () => {
    let g = new Attempt(yard({ pins: 1 }));
    g.drawShape([[2, 9], [6, 10]]);
    g.start();
    run(g, 5);
    const aim = g.aimPin([3, 9.2])!;
    run(g, 15);
    expect(g.togglePin(aim)).toBe('pinned');
    const [at] = g.pins;
    run(g, 30);
    const state = stateOf(g);
    g.drawShape([[1, 1]]);
    run(g, 5);
    g = undo(g);
    expect(g.pins[0].at).toEqual(at.at);
    expectSame(stateOf(g), state, 'after the swing');
  });

  it('is worked out ahead of time, a little at a time, for several undos in a row', () => {
    let g = new Attempt(yard({ lose: [] }));
    const rewinder = new Rewinder();
    for (let n = 0; n < 5; n++) {
      g.drawShape([[1 + n, 1]]);
      run(g, 50);
    }
    let slices = 0;
    // With no time at all, each call still gets one step further.
    while (!rewinder.prepare(g, 0)) slices++;
    expect(slices).toBeGreaterThan(200);
    for (let n = 4; n > 1; n--) {
      const { step } = Attempt.prototype;
      try {
        Attempt.prototype.step = () => expect.unreachable('nothing should be left to play');
        g = rewinder.undo(g)!;
      } finally {
        Attempt.prototype.step = step;
      }
      expect(g).toMatchObject({ steps: 50 * n });
    }
    // An undo that isn't ready can be asked for again and again, too.
    let asked = 0;
    let next: Attempt | null = null;
    for (const fresh = new Rewinder(); !next; asked++) next = fresh.undo(g, 0);
    expect(next).toMatchObject({ steps: 50 });
    expect(asked).toBeGreaterThan(40);
    // What was worked out for the old line of play is no use for the new one.
    g.drawShape([[8, 8]]);
    rewinder.prepare(g);
    run(g, 10);
    g.drawShape([[8, 2]]);
    g = rewinder.undo(rewinder.undo(g)!)!;
    expect(g.drawn).toHaveLength(2);
    expect(g.steps).toBe(100);
  });
});
