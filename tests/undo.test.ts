import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { stampLine } from '../src/game/stamps';
import type { LevelDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, lastInput } from '../src/game/undo';
import { act as follow, isDue, replay, rubDue } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

/** What an Attempt has over a Game, and how far the current frame is between two steps. Neither is state of the board. */
const NOT_STATE = new Set(['inputs', 'steps', 'waiting', 'holdAt', 'aims', 'acc', 'alpha', 'stops', 'askedTip', 'tippedAt']);

/**
 * Everything there is to know about a game, physics engine and all: every object reachable from it, with every
 * number in full. Whatever a mechanic keeps in its Game is compared without this test knowing about it.
 */
function stateOf(game: Game): string {
  const seen = new Map<object, number>();
  const out: string[] = [];
  const todo: object[] = [];
  const show = (v: unknown): string => {
    if (typeof v === 'function') return 'fn';
    if (typeof v !== 'object' || v === null) return Object.is(v, -0) ? '-0' : String(v);
    // Planck's stock of blank objects to reuse, which asking "can I draw here?" adds to. Nothing in it is read.
    if ('_allocateCount' in v) return 'pool';
    // Contacts come out of such a stock too, with old numbers in whatever they aren't using.
    if ('pointCount' in v && 'points' in v) {
      const { pointCount, points, ...rest } = v as { pointCount: number; points: object[] };
      return pointCount ? `${show(rest)}${points.slice(0, pointCount).map(show)}` : 'apart';
    }
    let id = seen.get(v);
    if (id === undefined) {
      seen.set(v, (id = seen.size));
      todo.push(v);
    }
    return `#${id}`;
  };
  show(game);
  for (let i = 0; i < todo.length; i++) {
    const o = todo[i];
    const parts =
      o instanceof Map
        ? [...o].map(([k, v]) => `${show(k)}=>${show(v)}`)
        : o instanceof Set
          ? [...o].map(show)
          : Object.entries(o).flatMap(([k, v]) => (o === game && NOT_STATE.has(k) ? [] : `${k}:${show(v)}`));
    out.push(`#${i} ${parts.join(' ')}`);
  }
  return out.join('\n');
}

/** Where they part, instead of two walls of text. */
function expectSame(a: string, b: string, what: string): void {
  if (a === b) return;
  const [x, y] = [a.split('\n'), b.split('\n')];
  const i = x.findIndex((line, n) => line !== y[n]);
  expect(x[i], `${what}, object ${i}`).toBe(y[i]);
  expect(x.length, what).toBe(y.length);
}

const seconds = (level: LevelDef) => (level.tall ? 90 : 20);
const over = (g: Game) => g.status === 'won' || g.status === 'lost';

/** Play a script the way replay() does, with something else done at chosen steps, before that step's shapes. */
function play(first: Attempt, script: ScriptedShape[], meddle: (g: Attempt, step: number) => Attempt = (g) => g): Attempt {
  let g = first;
  const pending = [...script];
  for (let i = 0; i < seconds(g.level) * 60 && !over(g); i++) {
    g = meddle(g, i);
    while (pending.length && isDue(g, pending[0])) {
      const done = follow(g, pending[0]);
      if (done === 'wait') break;
      expect(done).toBe(true);
      const { pins = [] } = pending.shift()!;
      for (const p of pins) expect(g.tapPin(p)).toBe('pinned');
    }
    expect(rubDue(g, script)).toBe(true);
    g.start();
    g.step();
  }
  return g;
}

/** Drop a dot wherever there is room for one, or one of the ready-made shapes that are left. */
function strayDot(g: Attempt): boolean {
  const [id] = g.stamps?.left ?? [];
  if (g.stamps && !id) return false;
  for (let y = 13; y > 0; y -= 1.7) for (let x = 0.4; x < 10; x += 0.7) if (g.drawShape(id ? stampLine({ id, at: [x, y], turn: 0 }) : [[x, y]])) return true;
  return false;
}

describe.each(LEVELS.map((l) => [l.id, l] as const))('undo on %s', (id, level) => {
  const script = SOLUTIONS[id];

  it('leaves no trace of what was undone', () => {
    const steps = Math.round(replay(level, script).game.time * 60);
    const moments = [0, 1, Math.round(steps * 0.4), Math.round(steps * 0.8), steps - 1];
    const clean = new Map<number, string>();
    const reference = play(new Attempt(level), script, (g, i) => {
      if (moments.includes(i)) clean.set(i, stateOf(g));
      return g;
    });
    const rewinder = new Rewinder();
    let undone = 0;
    const game = play(new Attempt(level), script, (g, i) => {
      const past = g.inputs.length;
      if (!moments.includes(i) || !strayDot(g)) return g;
      g.start();
      // Not for so long that the level is won, as there is no undoing that.
      const ran = Math.min(i * 7, 90, steps - i - 1);
      for (let k = 0; k < ran && !over(g); k++) {
        g.step();
        // Sometimes the way back is worked out ahead of time, and sometimes it is not.
        if (i % 2) rewinder.prepare(g, 0);
      }
      // On pin levels that was two things: the dot, and letting go.
      let back = g;
      while (back.inputs.length > past) back = rewinder.undo(back)!;
      undone++;
      expectSame(stateOf(back), clean.get(i)!, `step ${i}`);
      back.waiting = false;
      return back;
    });
    if (level.stamps) expect(undone).toBeGreaterThan(0);
    else if (level.inkLimit === undefined) expect(undone).toBe(moments.length);
    expectSame(stateOf(game), stateOf(reference), 'the end');
    expect(game.status).toBe('won');
    expect(game.result().stars).toBe(3);
  });

  it('takes everything back one by one, to an untouched board', () => {
    // It can't be won, because there is no undoing a win.
    const endless: LevelDef = { ...level, win: [{ type: 'above', a: 'floor', y: 99 }] };
    let g = new Attempt(endless);
    const before: string[] = [];
    const act = (fn: () => boolean) => {
      const state = stateOf(g);
      if (fn()) before.push(state);
    };
    const pending = [...script];
    for (let i = 0; i < seconds(level) * 60 && g.status !== 'lost' && (pending.length || i < 300); i++) {
      while (pending.length && isDue(g, pending[0])) {
        const { pull, ink = g.inkPick, pins = [] } = pending[0];
        if (!pull) g.inkPick = ink;
        else if (!g.slings!.isCalm(pull.sling ?? 0)) break;
        // Tipping the board is not undone by itself, but along with the shape before it.
        if (pending[0].tip !== undefined) expect(follow(g, pending[0])).toBe(true);
        else act(() => follow(g, pending[0]) === true);
        pending.shift();
        for (const p of pins) act(() => g.tapPin(p) === 'pinned');
      }
      const rubs = g.eraser?.left;
      act(() => rubDue(g, script) && g.eraser?.left !== rubs);
      if (level.pins && g.status === 'ready') act(() => g.start());
      g.step();
    }
    const rewinder = new Rewinder();
    while (before.length) {
      g = rewinder.undo(g)!;
      expectSame(stateOf(g), before.pop()!, `with ${before.length} things left`);
    }
    expect(rewinder.undo(g)).toBeNull();
    expect(g.status).toBe('ready');
    const untouched = new Game(endless);
    untouched.inkPick = g.inkPick;
    expectSame(stateOf(g), stateOf(untouched), 'untouched');
  });
});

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
