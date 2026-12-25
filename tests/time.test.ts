import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { Playback, penTime } from '../src/game/playback';
import { FAST, TAP, Throttle, canHurry, hurry } from '../src/game/speed';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, lastInput } from '../src/game/undo';
import { act } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

/** Where everything is and how it moves, with every number in full, and how the attempt stands. */
function stateOf(g: Game) {
  const bodies = [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => {
    const { x, y } = b.getPosition();
    const v = b.getLinearVelocity();
    return [x, y, b.getAngle(), v.x, v.y, b.getAngularVelocity(), b.isAwake()];
  });
  return { bodies, status: g.status, held: g.held, pins: g.pins.map((p) => p.at), inkLeft: g.inkLeft, result: g.result() };
}

/** `step` up to the point where the attempt is over. */
type Mover = (g: Attempt, upTo: number) => void;
const oneByOne: Mover = (g) => g.step();
/** At several times the speed and an uneven frame rate, but never past the next shape. */
const flying = (): Mover => {
  let n = 0;
  return (g, upTo) => {
    if (upTo - g.steps < FAST * 3 + 1) g.step();
    else hurry(g, [1 / 60, 1 / 90, 1 / 40, 1 / 144][n++ % 4], () => 0);
  };
};

/** Play a level's scripted solution to the win. `between` can put another attempt in its place, once, after 20 steps. */
function win(id: string, move: Mover, between?: (g: Attempt) => Attempt): Attempt {
  const level = LEVELS.find((l) => l.id === id)!;
  let g = new Attempt(level);
  const pending = [...SOLUTIONS[id]];
  // The step at which the clock reaches a time, by the same sums as the clock's own.
  const stepAt = ({ at }: ScriptedShape) => {
    let [time, n] = [0, 0];
    for (; time < at; n++) time += 1 / 60;
    return n;
  };
  for (let i = 0; i < 3000 && g.status !== 'won' && g.status !== 'lost'; i++) {
    if (between && g.steps >= 20) {
      g = between(g);
      between = undefined;
    }
    while (pending.length && g.steps >= stepAt(pending[0])) {
      const done = act(g, pending[0]);
      // A slingshot that is still empty. Until it isn't, `move` gets no further than the next step.
      if (done === 'wait') break;
      expect(done).toBe(true);
      const { pins = [] } = pending.shift()!;
      for (const p of pins) expect(g.tapPin(p)).toBe('pinned');
    }
    g.start();
    move(g, pending.length ? stepAt(pending[0]) : Infinity);
  }
  expect(g.status).toBe('won');
  return g;
}

function watch(then: Attempt, move: (g: Playback) => void = (g) => g.step()): Playback {
  const g = new Playback(then);
  for (let i = 0; i < 10_000 && g.status !== 'won'; i++) move(g);
  return g;
}

const has = (test: (l: LevelDef, s: ScriptedShape[]) => boolean) => LEVELS.filter((l) => test(l, SOLUTIONS[l.id])).map((l) => l.id).slice(0, 2);
/** Something of everything: a couple of levels per mechanic, with one shape and with several. */
const SAMPLE = [
  ...new Set([
    ...has((l) => l.pins !== undefined),
    ...has((_, s) => s.some((x) => Boolean(x.pins?.length)) && s.length > 1),
    ...has((_, s) => s.some((x) => x.ink === 'rope')),
    ...has((l) => l.pieces.some((p) => p.gate)),
    ...has((l) => l.pieces.some((p) => p.fragile)),
    ...has((l) => l.pieces.some((p) => p.breaks)),
    ...has((l) => l.pieces.some((p) => p.magnet)),
    ...has((l) => l.pieces.some((p) => p.fire)),
    ...has((l) => l.pieces.filter((p) => p.sling).length > 1),
    ...has((l) => l.pieces.some((p) => p.shape.kind === 'fox')),
    ...has((l) => Boolean(l.water)),
    ...has((_, s) => new Set(s.map((x) => x.ink)).size > 1),
    ...has((l) => l.inkLimit !== undefined),
    ...has((_, s) => s.length === 1),
    ...has((_, s) => s.some((x) => x.at > 0)),
  ]),
];

describe.each(SAMPLE)('%s', (id) => {
  it('turns out the same at any speed', () => {
    const fast = win(id, flying());
    const slow = win(id, oneByOne);
    // A frame can take a step or two past the win, at normal speed as well. By then the result is settled.
    expect(fast.result()).toEqual(slow.result());
    while (slow.steps < fast.steps) slow.step();
    expect(stateOf(fast)).toEqual(stateOf(slow));
  });

  it('is replayed to the same end, also at speed, and leaves the attempt alone', () => {
    const then = win(id, oneByOne);
    const end = stateOf(then);
    const inputs = [...then.inputs];
    const again = watch(then);
    expect(stateOf(again)).toEqual(end);
    expect(again.steps).toBe(then.steps);
    const fast = watch(then, (g) => hurry(g, 1 / 60, () => 0));
    expect(fast.steps).toBe(then.steps);
    expect(stateOf(fast)).toEqual(end);
    expect(then.inputs).toEqual(inputs);
    expect(stateOf(then)).toEqual(end);
  });

  it('is replayed as it was won, without what was undone', () => {
    const then = win(id, oneByOne, (g) => {
      for (let y = 13; y > 0; y -= 1.7) {
        if (!g.drawShape([[0.4, y]])) continue;
        for (let i = 0; i < 15; i++) g.step();
        const back = new Rewinder().undo(g)!;
        back.start();
        return back;
      }
      return g;
    });
    expect(stateOf(watch(then))).toEqual(stateOf(then));
  });
});

const LINE: Vec[] = [[1, 3], [3, 3]];
/** A hen that has won once she is below the line, seconds after the first shape. */
const yard = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard',
  title: 'Yard',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces: [{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 12, skin: 'hen' }],
  win: [{ type: 'below', a: 'hen', y: 1 }],
  hold: 0,
  par: { time: 9, shapes: 1 },
  ...extra,
});
const finish = (g: Attempt) => {
  for (let i = 0; i < 9000 && g.status !== 'won'; i++) g.step();
  return g;
};

describe('a replay', () => {
  it('draws each line bit by bit before it lands, while the board holds still if it must', () => {
    const then = new Attempt(yard());
    then.drawShape(LINE);
    finish(then);
    const told: string[] = [];
    const g = new Playback(then, (what) => told.push(what));
    const lengths: number[] = [];
    let line: Vec[] | null = null;
    while (g.status === 'ready') {
      g.advance(1 / 60);
      if (!g.stroke) continue;
      // The painter only looks at what is new, so it has to be the same line all along.
      line ??= g.stroke;
      expect(g.stroke).toBe(line);
      lengths.push(line[line.length - 1][0]);
      expect(told).toEqual([]);
    }
    expect(lengths.length).toBeGreaterThanOrEqual(penTime(LINE) - 1);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(lengths[0]).toBeLessThan(1.3);
    expect(lengths.at(-1)).toBeGreaterThan(2.8);
    expect(told).toEqual(['shape']);
    expect(g.drawn).toHaveLength(1);
  });

  it('starts on the next line while things are still moving, so that they need not wait for it', () => {
    const then = new Attempt(yard());
    then.drawShape(LINE);
    for (let i = 0; i < 60; i++) then.step();
    then.drawShape([[7, 3], [9, 3]]);
    finish(then);
    const g = new Playback(then);
    while (g.drawn.length < 1) g.step();
    let paused = 0;
    let drawing = 0;
    while (g.drawn.length < 2) {
      const { steps } = g;
      g.step();
      if (g.steps === steps) paused++;
      else if (g.stroke) drawing++;
    }
    // The step in which it lands isn't one of waiting.
    expect(paused).toBe(0);
    expect(drawing).toBeGreaterThan(20);
  });

  it('skims over the time in which nothing moved', () => {
    const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 2, h: 0.3 }, x: 5, y: 6, fixed: true };
    const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 6.7 };
    const then = new Attempt(yard({ pieces: [shelf, hen], win: [{ type: 'touch', a: 'hen', b: 'drawn' }] }));
    then.drawShape([[1, 3]]);
    for (let i = 0; i < 60 * 30; i++) then.step();
    then.drawShape([[4.5, 9], [5.5, 9]]);
    finish(then);
    let ticks = 0;
    const g = watch(then, (p) => (ticks++, p.step()));
    expect(stateOf(g)).toEqual(stateOf(then));
    expect(ticks).toBeLessThan(60 * 12);
    expect(g.time).toBeGreaterThan(29);
  });

  it('cannot be played on or undone', () => {
    const then = new Attempt(yard({ pins: 1 }));
    then.drawShape(LINE);
    then.tapPin([2, 3]);
    then.start();
    finish(then);
    const g = new Playback(then);
    for (let i = 0; i < 40; i++) g.step();
    const line = g.stroke!.length;
    expect(g.beginStroke()).toBe(false);
    g.cancelStroke();
    expect(g.stroke).toHaveLength(line);
    expect(g.endStroke()).toBe(false);
    while (!g.drawn.length) g.step();
    expect(g.start()).toBe(false);
    expect(g.tapPin([2, 3])).toBe('missed');
    expect(lastInput(g)).toBeNull();
    finish(g);
    expect(stateOf(g)).toEqual(stateOf(then));
    expect(new Rewinder().undo(g)).toBeNull();
  });
});

describe('fast-forward', () => {
  it('takes several times the steps in a frame, and fewer where they take too long', () => {
    const g = new Attempt(yard({ win: [{ type: 'above', a: 'floor', y: 99 }] }));
    g.drawShape(LINE);
    hurry(g, 0.0168, () => 0);
    expect(g.steps).toBe(FAST);
    let ms = 0;
    hurry(g, 0.0168, () => (ms += 30));
    expect(g.steps).toBe(FAST + 1);
    // Even after a long hiccup it doesn't try to catch up.
    hurry(g, 5, () => 0);
    expect(g.steps).toBeLessThanOrEqual(FAST + 1 + 4 * FAST);
  });

  it('has nothing to do before the start, under a line being drawn, on a held board or after the end', () => {
    let g = new Attempt(yard());
    expect(canHurry(g)).toBe(false);
    g.drawShape(LINE);
    expect(canHurry(g)).toBe(true);
    g.step();
    g.beginStroke([8, 3]);
    expect(canHurry(g)).toBe(false);
    g.endStroke();
    g = new Rewinder().undo(g)!;
    expect(g.waiting).toBe(true);
    expect(canHurry(g)).toBe(false);
    g.start();
    finish(g);
    expect(canHurry(g)).toBe(false);
    const again = new Playback(g);
    expect(canHurry(again)).toBe(true);
    expect(canHurry(finish(again) as Playback)).toBe(false);
  });
});

describe('the fast-forward button', () => {
  afterEach(() => vi.restoreAllMocks());
  const make = () => {
    const heard: boolean[] = [];
    return { heard, t: new Throttle((on) => heard.push(on)) };
  };

  it('is on for as long as it is held', () => {
    const { t, heard } = make();
    t.press(0);
    expect(t.on).toBe(true);
    // Both the key and the button, by some acrobatics.
    t.press(100);
    t.release(TAP + 1);
    t.release(TAP + 2);
    expect(heard).toEqual([true, false]);
  });

  it('stays on after a tap, until the next', () => {
    const { t, heard } = make();
    t.press(0);
    t.release(100);
    expect(t.on).toBe(true);
    t.press(1000);
    expect(t.on).toBe(false);
    t.release(1100);
    expect(heard).toEqual([true, false]);
  });

  it('forgets about a press that was cut short', () => {
    const { t } = make();
    t.press(0);
    t.off();
    t.release(50);
    expect(t.on).toBe(false);
    t.toggle();
    t.off();
    expect(t.on).toBe(false);
    t.toggle();
    t.toggle();
    expect(t.on).toBe(false);
  });
});
