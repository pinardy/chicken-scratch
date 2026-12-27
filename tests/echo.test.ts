import { describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { LAG, RING_TIME, describeEcho } from '../src/game/echo';
import type { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { INK_CHOICES } from '../src/game/inks';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { ECHO_SOLUTIONS } from '../src/game/solutions/echo';
import { sfx } from '../src/game/sound';
import { bodiesOf } from '../src/game/stroke';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const echoing = { ink: 'echo' } as const;
/** High up, so that the first is long gone from there. */
const LINE: Vec[] = [[4, 9], [6, 9]];
/** When (s) it first came true, to the step. */
const when = (g: Game, seconds: number, what: () => boolean): number => {
  let at = NaN;
  run(g, seconds, () => {
    if (Number.isNaN(at) && what()) at = g.time;
  });
  return at;
};
const came = (g: Game) => g.echoes!.count;
/** A line on the board, from end to end. */
const ends = (g: Game, i: number) => {
  const { body, points } = g.drawn[i];
  return [points[0], points[points.length - 1]].map(([x, y]) => body.getWorldPoint({ x, y }));
};

describe('a line in echo ink', () => {
  it('comes a second time, where it was drawn, and falls just like the first', () => {
    const g = board([], echoing);
    g.drawShape(LINE);
    const y = [] as number[];
    run(g, 1, () => y.push(ends(g, 0)[0].y));
    expect(when(g, LAG, () => g.drawn.length > 1)).toBeCloseTo(LAG, 1);
    const h = board([], echoing);
    h.drawShape(LINE);
    run(h, LAG);
    expect(h.drawn).toHaveLength(1);
    const again: number[] = [];
    run(h, 1, () => again.push(ends(h, 1)[0].y));
    again.forEach((v, i) => expect(v).toBeCloseTo(y[i], 5));
    expect(h.drawn[1].body.getMass()).toBeCloseTo(h.drawn[0].body.getMass(), 6);
    expect(h.drawn[1].ink).toBe('echo');
  });

  it('comes once, and a dot does too', () => {
    const g = board([], echoing);
    g.drawShape([[5, 9]]);
    run(g, 5 * LAG);
    expect(g.drawn).toHaveLength(2);
    expect(came(g)).toBe(1);
  });

  it('is a present: no ink, and no shape', () => {
    const g = board([], { ...echoing, inkLimit: 3 });
    g.drawShape(LINE);
    const left = g.inkLeft;
    run(g, LAG + 1);
    expect(g.drawn).toHaveLength(2);
    expect(g.shapes).toHaveLength(1);
    expect(g.inkLeft).toBe(left);
  });

  it('is no echo in any other ink', () => {
    const g = board([], { inks: ['normal', 'echo'] });
    g.drawShape(LINE);
    run(g, LAG + 1);
    expect(g.drawn).toHaveLength(1);
  });

  it('has not settled while one is on its way, but has while one waits for room', () => {
    const g = board([], echoing);
    g.drawShape([[4, 0.2], [6, 0.2]]);
    run(g, LAG - 0.5);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBe(0);
    run(g, 2);
    // The first still lies there.
    expect(came(g)).toBe(0);
    expect(g.settledFor).toBeGreaterThan(1);
    // And nothing is painted over and over for it.
    expect(g.echoes!.showing).toBe(false);
  });

  it('shows for as long as it is coming, and a moment after', () => {
    const g = board([], echoing);
    expect(g.echoes!.showing).toBe(false);
    g.drawShape(LINE);
    const seen: number[] = [];
    run(g, 6, () => g.echoes!.showing && seen.push(g.time));
    expect(seen.at(-1)).toBeCloseTo(LAG + RING_TIME, 1);
  });

  it('makes one sound', () => {
    const heard = vi.spyOn(sfx, 'echo').mockImplementation(() => {});
    const g = board([], echoing);
    const play = gameSounds(g);
    g.drawShape(LINE);
    run(g, 6, play);
    expect(heard).toHaveBeenCalledTimes(1);
    heard.mockRestore();
  });
});

describe('room for an echo', () => {
  it('waits for a hen to leave, and says where she is', () => {
    const g = board([box('belt', 5, 1, 9, 0.4, { belt: 1 }), hen(1, 1.65)], echoing);
    // Over the belt, where she comes by after three seconds.
    g.drawShape([[4.2, 3], [4.2, 1.5]]);
    g.drawn[0].body.setLinearVelocity({ x: 6, y: 0 });
    let through = 0;
    const at = when(g, 14, () => {
      const [x, y] = [g.body('hen')!.getPosition().x, g.echoes!.coming[0]?.stuck];
      if (y && Math.abs(x - 4.2) < 0.4) through++;
      return came(g) > 0;
    });
    expect(at).toBeGreaterThan(LAG);
    expect(through).toBeGreaterThan(0);
    expect(Math.abs(g.body('hen')!.getPosition().x - 4.2)).toBeGreaterThan(0.45);
  });

  it('comes at last when the first is rubbed out, however late', () => {
    const g = board([], { ...echoing, erasers: 2 });
    g.drawShape([[4, 0.2], [6, 0.2]]);
    run(g, 10);
    expect(came(g)).toBe(0);
    expect(g.echoes!.coming[0].stuck).not.toBeNull();
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.5);
    expect(came(g)).toBe(1);
    // And the echo can be rubbed out as well, for good.
    expect(g.rubOut(g.drawn[1])).toBe(true);
    run(g, LAG + 2);
    expect(g.drawn).toHaveLength(2);
    expect(g.drawn.every((d) => d.gone)).toBe(true);
  });

  it('comes all the same when the first was rubbed out before', () => {
    const g = board([], { ...echoing, erasers: 1 });
    g.drawShape(LINE);
    run(g, 0.5);
    g.rubOut(g.drawn[0]);
    expect(when(g, 5, () => came(g) > 0)).toBeCloseTo(LAG, 1);
  });

  it('is not kept out by what it was drawn right up against', () => {
    const g = board([box('table', 5, 2, 6, 1), box('fire', 3, 2.7, 0.8, 0.4, { fire: true })], { ...echoing, erasers: 1 });
    g.drawShape([[5, 2.6], [7, 2.6]]);
    run(g, 1);
    g.rubOut(g.drawn[0]);
    expect(when(g, 5, () => came(g) > 0)).toBeCloseTo(LAG, 1);
    expect(ends(g, 1)[0].y).toBeGreaterThan(2.5);
  });

  it('waits for a gate that has closed on its place to open again', () => {
    const pieces = [box('gate', 5, 9, 2, 0.4, { gate: { to: [9, 9] } }), box('button', 1.5, 0.2, 1.6, 0.4, { button: { opens: 'gate', load: 0.5 } }), { ...CATALOG.cannonball.make(), id: 'weight', x: 1.5, y: 0.8 } as PieceDef];
    const g = board(pieces, { ...echoing, erasers: 1 });
    g.drawShape([[0.5, 12]]);
    run(g, 5);
    expect(g.drawShape([[4.5, 9], [5.5, 9]])).toBe(true);
    g.body('weight')!.setTransform({ x: 5, y: 0.5 }, 0);
    run(g, 5);
    expect(g.body('gate')!.getPosition().x).toBeCloseTo(5, 1);
    expect(came(g)).toBe(1);
    g.body('weight')!.setTransform({ x: 1.5, y: 0.8 }, 0);
    run(g, 4);
    expect(came(g)).toBe(2);
  });
});

describe('echo ink with other things', () => {
  it('counts from "Let go", and a pin holds only the first', () => {
    const g = board([box('post', 5, 6, 1, 1)], { ...echoing, pins: 1, erasers: 1 });
    g.drawShape([[4, 7], [5, 6.8], [6, 7]]);
    run(g, 10);
    expect(g.echoes!.progress(g.echoes!.coming[0])).toBe(0);
    expect(g.tapPin([5, 6.8])).toBe('pinned');
    g.start();
    run(g, LAG + 1);
    // The first is held in the very place.
    expect(came(g)).toBe(0);
    g.rubOut(g.drawn[0]);
    run(g, 3);
    expect(came(g)).toBe(1);
    expect(Math.abs(ends(g, 1)[0].y - 7)).toBeGreaterThan(0.15);
  });

  it('comes on both sides of the mirror', () => {
    const g = board([], { ...echoing, mirror: true });
    g.drawShape([[1, 9], [3, 9]]);
    expect(g.drawn).toHaveLength(2);
    run(g, LAG + 0.05);
    expect(g.drawn).toHaveLength(4);
    expect(g.shapes).toHaveLength(1);
    expect(ends(g, 2)[0].x + ends(g, 3)[0].x).toBeCloseTo(10, 4);
  });

  it('comes whole, whatever scissors have made of the first', () => {
    const g = board([box('snips', 5, 3, 1.8, 0.8, { angle: 90, snips: { every: 0.5 } })], echoing);
    g.drawShape([[3, 9], [7, 9]]);
    run(g, 1.5);
    const cut = g.drawn.length;
    expect(cut).toBeGreaterThan(1);
    run(g, 2.5);
    expect(came(g)).toBe(1);
    expect(g.shapes).toHaveLength(1);
  });

  it('keeps coming when the first has burnt', () => {
    const g = board([box('fire', 3, 0.2, 0.8, 0.4, { fire: true })], echoing);
    g.drawShape([[3, 0.6], [8, 0.6]]);
    const at = when(g, 20, () => came(g) > 0);
    expect(at).toBeGreaterThan(LAG);
    expect(g.drawn[0].gone).toBe(true);
  });

  it('starts nothing after the end', () => {
    const over = board([hen(5, 1)], { ...echoing, lose: [{ type: 'touch', a: 'hen', b: 'floor' }] });
    over.drawShape(LINE);
    run(over, 6);
    expect(over.status).toBe('lost');
    expect(over.drawn).toHaveLength(1);
  });
});

describe('undo and replay', () => {
  const level: LevelDef = { ...bare([hen(5, 5), box('belt', 5, 0.25, 10, 0.5, { belt: 1 })]), id: 'x', inks: ['echo', 'normal'] };
  const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.filter((d) => !d.gone).flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  const steps = (a: Attempt, seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) a.step();
  };

  it('takes back a line and its echo together', () => {
    const a = new Attempt(level);
    a.inkPick = 'normal';
    a.drawShape([[1, 9], [2, 9]]);
    steps(a, 0.5);
    a.inkPick = 'echo';
    a.drawShape(LINE);
    steps(a, LAG + 0.5);
    expect(a.drawn).toHaveLength(3);
    const back = new Rewinder().undo(a)!;
    expect(back.drawn).toHaveLength(1);
    expect(back.echoes!.coming).toHaveLength(0);
    back.waiting = false;
    steps(back, LAG + 1);
    expect(back.drawn).toHaveLength(1);
  });

  it.each([-0.1, -1 / 60, 0, 1 / 60, 0.3])('take back a shape that was drawn %d s from the moment an echo came', (by) => {
    const a = new Attempt(level);
    a.drawShape(LINE);
    steps(a, LAG + by);
    const [before, there] = [look(a), a.echoes!.count];
    a.inkPick = 'normal';
    a.drawShape([[1, 9], [2, 9]]);
    steps(a, 0.5);
    const back = new Rewinder().undo(a)!;
    expect(back.shapes).toHaveLength(1);
    expect(back.echoes!.count).toBe(there);
    expect(look(back)).toEqual(before);
    // It waits for the player, and the echo waits along.
    steps(back, 1);
    expect(back.echoes!.count).toBe(there);
    back.waiting = false;
    steps(back, 1);
    expect(back.echoes!.count).toBe(1);
  });

  it('a replay is the same, however the frames fall', () => {
    const a = new Attempt(level);
    a.drawShape(LINE);
    steps(a, 1.3);
    a.drawShape([[1, 9], [3, 9]]);
    steps(a, 6);
    const again = new Playback(a);
    for (let i = 0; i < 400 && again.steps < a.steps - 5; i++) again.advance(0.031);
    while (again.steps < a.steps) again.step();
    expect(look(again)).toEqual(look(a));
    expect(again.echoes!.count).toBe(2);
  });
});

it('hints give up when the second line of a round is too late', () => {
  const level = LEVELS.find((l) => l.id === 'echo-round')!;
  const plan = planOf(level, ECHO_SOLUTIONS[level.id]);
  const a = new Attempt(level);
  a.drawShape(plan[0].points);
  expect(todo(plan, a)).toMatchObject({ type: 'draw', at: 1, due: 78 });
  for (let i = 0; i < 600 && a.status === 'running'; i++) a.step();
  expect(todo(plan, a)).toEqual({ type: 'restart' });
});

describe('free play', () => {
  const play = () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [hen(1, 1)] }, lines: [] });
    g.go();
    g.inkPick = 'echo';
    return g;
  };

  it('keeps an echo on its way when the board is changed, but not that of a line that was taken off', () => {
    const g = play();
    g.drawShape(LINE);
    run(g, 2);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(when(next, 3, () => came(next) > 0)).not.toBeNaN();
    expect(next.drawn).toHaveLength(2);
    const none = g.changed({ now, next: now, without: [g.drawn[0]] });
    run(none, 3);
    expect(none.drawn).toHaveLength(0);
  });

  it('"Again" gives them their echoes again', () => {
    const g = play();
    g.drawShape(LINE);
    run(g, LAG + 1);
    expect(g.setup.lines).toHaveLength(1);
    const again = FreeGame.from(g.setup);
    again.go();
    run(again, LAG + 1);
    expect(again.drawn).toHaveLength(2);
  });
});

it('stays cheap, with a crowd in the way of every one of them', () => {
  const watch = stopwatch();
  for (let n = 0; n < 3; n++) {
    const g = board([box('table', 5, 0.5, 9, 1), hen(2, 3), hen(8, 3)], echoing);
    // A long scribble each, that comes to rest in its own place.
    for (let i = 0; i < 6; i++) g.drawShape(Array.from({ length: 24 }, (_, k): Vec => [0.8 + 0.36 * k, 1.2 + i * 0.6 + (k % 2) * 0.35]));
    run(g, LAG);
    watch.time(() => run(g, 5));
    expect(g.echoes!.coming.length).toBeGreaterThan(0);
  }
  expect(watch.best / 300).toBeLessThan(1.5);
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'echo');

  it('say in words when it comes, as it is', () => {
    expect(levels).toHaveLength(6);
    expect(INK_CHOICES.echo.blurb).toContain(`${LAG} seconds`);
    expect(levels[0].intro).toContain(`${LAG} seconds`);
    expect(describeEcho()).toContain(`${LAG} seconds`);
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s needs the echo, and can be sent as a link', (id, l) => {
    const script = ECHO_SOLUTIONS[id].map((s) => ({ ...s, ink: 'normal' as InkChoice }));
    expect(replay({ ...l, ink: undefined }, script, 25).game.status).not.toBe('won');
    const back = decodeLevel(encodeLevel(l));
    expect(back.ok && back.level.ink).toBe('echo');
    expect(cleanLevel(l)).not.toBeNull();
  });
});
