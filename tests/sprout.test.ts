import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { pathLength } from '../src/game/geometry';
import { planOf, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { SPROUT_SOLUTIONS } from '../src/game/solutions/sprout';
import { MOST, SPEED, TIMES, describeSprouts, mostOf, wayOf } from '../src/game/sprout';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble, tumble } from './jumble';
import { replay } from './replay';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const sprout = { ink: 'sprout' } as const;
const flat = (x: number, y: number, long = 1): Vec[] => [[x, y], [x + long, y]];

/** A board with these lines on it, which sets things going. */
const start = (pieces: PieceDef[], lines: Vec[][], more: Partial<LevelDef> = sprout): Game => {
  const g = board(pieces, more);
  for (const l of lines) expect(g.drawShape(l)).toBe(true);
  return g;
};
/** Where the two ends of a line are on the board by now. */
const ends = (g: Game, i = 0): [Vec, Vec] => {
  const { body, points } = g.drawn[i];
  const at = ([x, y]: Vec): Vec => {
    const w = body.getWorldPoint({ x, y });
    return [w.x, w.y];
  };
  return [at(points[0]), at(points[points.length - 1])];
};
const tip = (g: Game, i = 0): Vec => ends(g, i)[1];
const long = (g: Game, i = 0): number => pathLength(g.drawn[i].points);
const growing = (g: Game): number => g.sprouts!.growing.length;
/** Runs until no line grows any more, and says after how long (s) that was. */
const grow = (g: Game, most = 6): number => {
  const from = g.time;
  for (let i = 0; i < most * 60 && growing(g); i++) g.step();
  return g.time - from;
};
const settle = (g: Game, most = 25): number => {
  for (let i = 0; i < most * 60; i++) {
    g.step();
    if (i > 5 && !g.isMoving()) return g.time;
  }
  return Infinity;
};

describe('a line in growing ink', () => {
  it('grows from the end where the pen came up, straight on and at its speed', () => {
    const g = start([], [flat(2, 8)]);
    run(g, 1);
    // Its outline comes in pieces of 0.2 m.
    expect(tip(g)[0]).toBeGreaterThan(3 + SPEED - 0.25);
    expect(tip(g)[0]).toBeLessThanOrEqual(3 + SPEED + 1e-6);
    expect(tip(g)[1]).toBeCloseTo(8, 9);
    expect(ends(g)[0]).toEqual([2, 8]);
    const other = start([], [[[7, 8], [6, 8]]]);
    run(other, 1);
    expect(tip(other)[0]).toBeLessThan(6 - SPEED + 0.25);
    expect(ends(other)[0]).toEqual([7, 8]);
  });

  it('grows by three times what was drawn, and by six metres at the most', () => {
    expect([TIMES, MOST, SPEED]).toEqual([3, 6, 2]);
    const short = start([], [flat(2, 8, 0.5)]);
    expect(grow(short)).toBeCloseTo((0.5 * TIMES) / SPEED, 1);
    expect(long(short)).toBeCloseTo(0.5 * (1 + TIMES), 6);
    const longer = start([], [flat(0.5, 8, 2.5)]);
    expect(grow(longer)).toBeCloseTo(MOST / SPEED, 1);
    expect(long(longer)).toBeCloseTo(2.5 + MOST, 6);
    expect(mostOf(flat(0, 0, 2.5))).toBe(MOST);
  });

  it('goes the way of its last metre, and exactly level or upright when it all but is', () => {
    expect(wayOf([[1, 1], [2, 1.07]])).toEqual([1, 0]);
    expect(wayOf([[1, 1], [0.95, 0]])).toEqual([0, -1]);
    const [x, y] = wayOf([[1, 1], [2, 1.2]])!;
    expect(Math.atan2(y, x)).toBeCloseTo(Math.atan2(0.2, 1), 9);
    // A hook at the start says nothing, and neither does a twitch at the very end.
    expect(wayOf([[1, 3], [1, 1], [2, 1], [3, 1]])).toEqual([1, 0]);
    const bent = wayOf([[0, 0], [2, 0], [2.03, 0.04]])!;
    expect(Math.atan2(bent[1], bent[0])).toBeLessThan(0.1);
    const g = start([], [[[1, 6], [2, 6.05]]]);
    grow(g);
    expect(tip(g)[0]).toBeCloseTo(2 + 3 * pathLength([[1, 6], [2, 6.05]]), 6);
    expect(tip(g)[1]).toBeCloseTo(6.05, 2);
    const up = start([], [[[5, 2], [5.3, 3]]]);
    grow(up);
    expect(tip(up)[0]).toBeCloseTo(5.3 + 3 * 0.3, 1);
  });

  it('hangs where it was drawn while it grows, firm as a shelf, and then falls from rest with all its weight', () => {
    const g = start([hen(2.5, 9)], [flat(2, 8)]);
    const plain = start([], [flat(2, 8, 4)], {});
    const at = { ...g.drawn[0].body.getPosition() };
    run(g, 1.3);
    expect(growing(g)).toBe(1);
    expect(g.drawn[0].body.isKinematic()).toBe(true);
    expect(g.drawn[0].body.getPosition()).toEqual(at);
    // The hen came down on what had grown by then, and is still up there.
    expect(g.body('hen')!.getPosition().y).toBeCloseTo(8 + 0.08 + 0.45, 1);
    grow(g);
    expect(g.drawn[0].body.isDynamic()).toBe(true);
    expect(g.drawn[0].body.getLinearVelocity().length()).toBeLessThan(0.5);
    expect(g.drawn[0].body.getMass() / plain.drawn[0].body.getMass()).toBeCloseTo(1, 1);
    run(g, 1);
    expect(tip(g)[1]).toBeLessThan(7);
  });

  it('stops short of the first fixed thing in its way, and of the edge of the board', () => {
    const g = start([box('post', 5, 8, 0.4, 2)], [flat(2, 8)]);
    expect(grow(g)).toBeCloseTo(1.7 / SPEED, 1);
    expect(tip(g)[0]).toBeCloseTo(4.8 - 0.08 - 0.02, 3);
    const edge = start([], [flat(6, 8, 2)]);
    grow(edge);
    expect(tip(edge)[0]).toBeCloseTo(10 - 0.08 - 0.02, 3);
    const top = start([], [[[5, 11], [5, 12]]]);
    grow(top);
    expect(tip(top)[1]).toBeCloseTo(top.height - 0.08, 1);
    // Past the corner of something it goes, if there is room for its width.
    const past = start([box('post', 5, 7.4, 0.4, 1)], [flat(2, 8)]);
    grow(past);
    expect(tip(past)[0]).toBeCloseTo(6, 6);
  });

  it('stops at chicken wire, which it can fall across all the same', () => {
    const g = start([box('floor2', 5, 0.25, 10, 0.5)], [flat(2, 2)], { ...sprout, noDraw: [{ x: 4, y: 0, w: 3, h: 14 }] });
    grow(g);
    expect(tip(g)[0]).toBeCloseTo(4 - 0.02, 3);
    const up = start([box('floor2', 5, 0.25, 10, 0.5)], [[[3.6, 0.7], [3.72, 1.7]]], { ...sprout, noDraw: [{ x: 4, y: 0, w: 3, h: 2 }] });
    grow(up);
    expect(long(up)).toBeCloseTo(4 * pathLength([[3.6, 0.7], [3.72, 1.7]]), 6);
    settle(up);
    expect(tip(up)[0]).toBeGreaterThan(6);
  });

  it('never pushes: a loose thing in its way stops it, and stays where it is', () => {
    const crate: PieceDef = { id: 'crate', shape: { kind: 'box', w: 0.6, h: 0.6 }, x: 5, y: 7.8 };
    const g = start([box('shelf', 5, 7.25, 2, 0.5), crate], [flat(2, 8)]);
    grow(g);
    expect(tip(g)[0]).toBeCloseTo(4.7 - 0.08 - 0.02, 2);
    expect(g.body('crate')!.getPosition().x).toBeCloseTo(5, 3);
  });

  it('has stopped for good once a hen has crossed its way', () => {
    // She drops through the line's way a moment before it gets there, and is gone again at once.
    const g = start([hen(4.6, 12.6)], [flat(1, 8, 1.2)]);
    grow(g);
    const got = long(g);
    expect(got).toBeLessThan(4);
    expect(got).toBeGreaterThan(2);
    run(g, 2);
    expect(long(g)).toBe(got);
    expect(growing(g)).toBe(0);
  });

  it('stays a dot or a loop, and is a line like any other then', () => {
    const ring = Array.from({ length: 13 }, (_, i): Vec => [5 + Math.cos(i * 0.5236), 8 + Math.sin(i * 0.5236)]);
    expect(wayOf(ring)).toBeNull();
    expect(wayOf([[1, 1]])).toBeNull();
    const g = start([], [[[2, 8]], ring]);
    expect(growing(g)).toBe(0);
    run(g, 0.5);
    expect(g.drawn.every((d) => d.body.isDynamic() && d.body.getPosition().y < 8)).toBe(true);
  });

  it('costs no ink for what grows', () => {
    const g = start([], [flat(2, 8)], { ...sprout, inkLimit: 2 });
    grow(g);
    expect(long(g)).toBeCloseTo(4, 6);
    expect(g.inkLeft).toBeCloseTo(1, 6);
  });

  it('is not drawn in any other ink, and leaves the other inks alone', () => {
    const g = board([], { inks: ['sprout', 'echo', 'normal'] });
    g.inkPick = 'echo';
    g.drawShape(flat(1, 8));
    g.inkPick = 'normal';
    g.drawShape(flat(1, 10));
    expect(growing(g)).toBe(0);
    g.inkPick = 'sprout';
    g.drawShape(flat(1, 12));
    expect(growing(g)).toBe(1);
    run(g, 4);
    // The echo of the echo line, and no echo of the one that grew.
    expect(g.drawn.map((d) => d.ink)).toEqual(['echo', 'normal', 'sprout', 'echo']);
    expect(board([], {}).sprouts).toBeNull();
  });

  it('goes on growing after the level is lost, so that nothing is left hanging', () => {
    const level = bare([hen(8, 1.5)], { ...sprout, lose: [{ type: 'touch', a: 'hen', b: 'floor' }] });
    const { game: g } = replay(level, [{ at: 0, points: flat(1, 8) }], 1);
    expect(g.status).toBe('lost');
    expect(growing(g)).toBe(1);
    run(g, 3);
    expect(growing(g)).toBe(0);
    expect(long(g)).toBeCloseTo(4, 6);
  });
});

describe('what a player can do to it', () => {
  it('takes a pin before it sets out and while it grows, and hangs from that when it has done', () => {
    for (const late of [false, true]) {
      const g = board([], { ...sprout, pins: 1 });
      g.drawShape(flat(2, 8));
      if (!late) expect(g.tapPin([2.05, 8])).toBe('pinned');
      g.start();
      run(g, 0.5);
      if (late) expect(g.tapPin([2.05, 8])).toBe('pinned');
      expect(growing(g)).toBe(1);
      grow(g);
      expect(long(g)).toBeCloseTo(4, 6);
      run(g, 3);
      // It has swung down about the pin, and the pin holds it as it would a plain line of that weight.
      expect(ends(g)[0][0]).toBeCloseTo(2, 1);
      expect(ends(g)[0][1]).toBeCloseTo(8, 1);
      expect(tip(g)[1]).toBeLessThan(6);
      const plain = board([], { pins: 1 });
      plain.drawShape(flat(2, 8, 4));
      plain.tapPin([2.05, 8]);
      const [a, b] = [g, plain].map((x) => (x.pins[0].joint as unknown as { getMaxMotorTorque(): number }).getMaxMotorTorque());
      expect(a / b).toBeCloseTo(1, 1);
    }
  });

  it('is rubbed out like any line, growing or not', () => {
    const g = start([], [flat(2, 8)], { ...sprout, erasers: 2 });
    run(g, 0.5);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.1);
    expect(growing(g)).toBe(0);
    expect(g.drawn[0].gone).toBe(true);
    expect(g.drawn[0].body.isActive()).toBe(false);
  });

  it('goes on growing with the half that has the bud when it is cut, and the other half drops', () => {
    const whole = start([], [flat(1, 8, 1.5)]);
    grow(whole);
    const g = start([], [flat(1, 8, 1.5)], { ...sprout, knives: 1 });
    run(g, 0.5);
    expect(g.cut([1.8, 7], [1.8, 9])).toBe(true);
    run(g, 0.5);
    expect(g.drawn).toHaveLength(2);
    const [bud, rest] = [g.drawn.find((d) => g.sprouts!.of(d))!, g.drawn.find((d) => !g.sprouts!.of(d))!];
    expect(bud.body.isKinematic()).toBe(true);
    expect(rest.body.isDynamic()).toBe(true);
    expect(rest.body.getWorldCenter().y).toBeLessThan(7.5);
    grow(g);
    // No further than it would have got.
    const i = g.drawn.indexOf(bud);
    expect(tip(g, i)[0]).toBeCloseTo(tip(whole)[0], 6);
    expect(ends(g, i)[0][0]).toBeGreaterThan(1.75);
    expect(ends(g, i)[0][0]).toBeLessThan(1.95);
    // Cut through what has grown, it is the same.
    const late = start([], [flat(1, 8, 1.5)], { ...sprout, knives: 1 });
    run(late, 1);
    expect(late.cut([4, 7], [4, 9])).toBe(true);
    grow(late);
    expect(Math.max(...late.drawn.map((_, k) => tip(late, k)[0]))).toBeCloseTo(tip(whole)[0], 6);
  });

  it('grows the other way round in the mirror', () => {
    const g = start([], [flat(1, 8, 0.8)], { ...sprout, mirror: true, inkLimit: 3 });
    expect(g.drawn).toHaveLength(2);
    expect(growing(g)).toBe(2);
    grow(g);
    expect(tip(g, 0)[0]).toBeCloseTo(1 + 0.8 * 4, 6);
    expect(tip(g, 1)[0]).toBeCloseTo(10 - tip(g, 0)[0], 6);
    expect(g.inkLeft).toBeCloseTo(2.2, 6);
  });
});

describe('undo, replay and free play', () => {
  const level: LevelDef = { ...bare([hen(2.5, 10), box('post', 8, 6, 0.4, 2)]), id: 'x', ...sprout };
  const steps = (a: Attempt, n: number) => {
    for (let i = 0; i < n; i++) a.step();
  };
  const look = (g: Game) => [...g.pieces, ...g.drawn].map(({ body: b }) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);

  it.each([20, 61, 130])('take back a line drawn %d steps into the growing of another', (n) => {
    const a = new Attempt(level);
    a.drawShape(flat(1, 6, 1.2));
    steps(a, n);
    const before = stateOf(a);
    a.drawShape(flat(1, 12));
    steps(a, 45);
    const back = new Rewinder().undo(a)!;
    expect(stateOf(back)).toBe(before);
    back.waiting = false;
    steps(back, 200);
    const straight = new Attempt(level);
    straight.drawShape(flat(1, 6, 1.2));
    steps(straight, n + 200);
    expect(stateOf(back)).toBe(stateOf(straight));
    expect(back.sprouts!.count).toEqual(straight.sprouts!.count);
  });

  it('a replay is the same, however the frames fall and however fast it is wound on', () => {
    const a = new Attempt({ ...level, knives: 1 });
    a.drawShape(flat(1, 6, 1.2));
    steps(a, 50);
    a.drawShape([[4, 12], [4.5, 11]]);
    steps(a, 20);
    a.cut([2, 5], [2, 7]);
    steps(a, 300);
    const again = new Playback(a);
    for (let i = 0; i < 400 && again.steps < a.steps - 5; i++) again.advance(i % 7 === 0 ? 0.25 : 0.031);
    while (again.steps < a.steps) again.step();
    expect(look(again)).toEqual(look(a));
    expect(again.drawn.map((d) => d.points)).toEqual(a.drawn.map((d) => d.points));
    expect(again.sprouts!.count).toEqual(a.sprouts!.count);
  });

  it('grows as fast where ropes make the steps smaller', () => {
    const g = board([box('beam', 5, 12, 6, 0.3)], { inks: ['rope', 'sprout'] });
    g.drawShape([[3, 11.8], [3, 9]]);
    g.inkPick = 'sprout';
    g.drawShape(flat(1, 6));
    run(g, 1);
    expect(tip(g, g.drawn.findIndex((d) => d.ink === 'sprout'))[0]).toBeCloseTo(2 + SPEED, 0);
    expect(grow(g)).toBeCloseTo(0.5, 1);
  });

  it('free play lets it grow on when the board is changed under it', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [] }, lines: [] });
    g.go();
    g.inkPick = 'sprout';
    g.drawShape(flat(1, 8));
    run(g, 0.7);
    const so = long(g);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(growing(next)).toBe(1);
    expect(long(next)).toBeCloseTo(so, 6);
    grow(next);
    expect(long(next)).toBeCloseTo(4, 6);
    expect(tip(next)[1]).toBeCloseTo(tip(g)[1], 1);
    expect(next.sprouts!.count.fullGrown).toBe(1);
  });
});

describe('with the rest of the game', () => {
  it('sinks through a pond as a line of all its length does', () => {
    const water = { water: [{ x: 0, y: 0, w: 10, h: 4 }] };
    const g = start([], [flat(2, 5)], { ...sprout, ...water });
    const plain = start([], [flat(2, 5, 4)], water);
    grow(g);
    // Ink sinks, and as slowly as a plain line of its length.
    for (let i = 0; i < 3; i++) {
      run(g, 0.7);
      run(plain, 0.7);
      expect(g.drawn[0].body.getWorldCenter().y).toBeCloseTo(plain.drawn[0].body.getWorldCenter().y, 1);
    }
    expect(g.drawn[0].body.getWorldCenter().y).toBeLessThan(3.5);
  });

  it('hangs over a belt that runs, and is carried off once it has grown', () => {
    const g = start([box('belt', 5, 2.25, 9, 0.5, { belt: 1 })], [flat(1, 2.7, 0.6)]);
    run(g, 1);
    expect(ends(g)[0][0]).toBe(1);
    grow(g);
    const x = tip(g)[0];
    run(g, 2);
    expect(tip(g)[0]).toBeGreaterThan(x + 1);
  });

  it('presses a button with the weight of all it has grown to', () => {
    const button = box('button', 5, 0.2, 1.5, 0.4, { button: { opens: 'gate', load: 4, stays: true } });
    const gate = box('gate', 8, 5, 0.3, 1.4, { gate: { to: [8, 7] } });
    const g = start([button, gate], [[[5, 0.6], [5, 1.5]]]);
    run(g, 0.5);
    expect(g.gates!.buttons[0].down).toBe(false);
    settle(g);
    expect(g.gates!.buttons[0].down).toBe(true);
    const plain = start([button, gate], [[[5, 0.6], [5, 1.5]]], {});
    settle(plain);
    expect(plain.gates!.buttons[0].down).toBe(false);
  });

  it('comes through a jumble, the same every time', () => {
    const seeds = Array.from({ length: 60 }, (_, i) => i).filter((s) => jumble(s).shapes.some((x) => x.ink === 'sprout'));
    expect(seeds.length).toBeGreaterThan(5);
    for (const seed of seeds.slice(0, 3)) expect(tumble(seed, 4)).toBe(tumble(seed, 4));
  });
});

describe('a board with it', () => {
  it('comes to rest, and asks for no frames before anything is drawn', () => {
    const g = board([box('floor2', 5, 0.25, 10, 0.5)], sprout);
    expect(g.sprouts!.stirring).toBe(false);
    g.drawShape(flat(2, 3));
    expect(g.sprouts!.stirring).toBe(true);
    expect(settle(g)).toBeLessThan(6);
    expect(g.sprouts!.stirring).toBe(false);
    expect(g.sprouts!.count).toEqual({ shoots: 1, stretches: 7, fullGrown: 1 });
  });

  it('stays cheap with a dozen of them growing at once', () => {
    const watch = stopwatch();
    const looks = stopwatch();
    for (let n = 0; n < 3; n++) {
      const g = board([hen(3, 13), box('a', 9, 4, 0.4, 8)], sprout);
      for (let i = 0; i < 12; i++) g.drawShape(flat(0.5 + (i % 3) * 0.4, 1 + i, 1.5));
      watch.time(() => run(g, 3));
      const h = board([box('a', 9, 4, 0.4, 8)], sprout);
      looks.time(() => {
        for (let i = 0; i < 200; i++) h.sprouts!.reachOf(flat(1, 5, 1.5));
      });
    }
    // Milliseconds a step, all the physics included, and for one look ahead with the stroke in hand.
    expect(watch.best / 180).toBeLessThan(0.5);
    expect(looks.best / 200).toBeLessThan(0.2);
  });
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'sprout');

  it('are six, the first says what the ink does and the last is the boss', () => {
    expect(levels).toHaveLength(6);
    expect(levels[0].intro).toContain('keeps growing');
    expect(levels[5].boss).toBe(true);
    expect(describeSprouts()).toContain(`${TIMES} times`);
    expect(describeSprouts()).toContain(`${MOST} metres`);
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s needs the ink', (id, l) => {
    const script = SPROUT_SOLUTIONS[id].map((s) => ({ ...s, ink: 'normal' as const }));
    expect(replay({ ...l, ink: undefined, inks: undefined }, script, 25).game.status).not.toBe('won');
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s does not solve itself, and can be sent as a link', (_, l) => {
    const g = new Attempt(l);
    g.start();
    run(g, 20);
    expect(g.status).not.toBe('won');
    const back = decodeLevel(encodeLevel(l));
    expect(back.ok && [back.level.ink, back.level.inks]).toEqual([l.ink, l.inks]);
    expect(cleanLevel(l)).not.toBeNull();
  });

  it('hints show which end grows, a line drawn from the other end is another line, and the next has its moment', () => {
    for (const l of levels) expect(planOf(l, SPROUT_SOLUTIONS[l.id]).some((p) => p.ends), l.id).toBe(true);
    const l: LevelDef = { ...bare([hen(8, 12)]), id: 'x', ...sprout };
    const plan = planOf(l, [{ at: 0, points: flat(1, 8, 1.5) }, { at: 1, points: flat(1, 3) }]);
    const after = (points: Vec[]) => {
      const a = new Attempt(l);
      expect(a.drawShape(points)).toBe(true);
      return todo(plan, a);
    };
    expect(after([...plan[0].points].reverse())).toEqual({ type: 'restart' });
    // The first hangs for a while, and then it lies on the ground.
    expect(after(plan[0].points)).toMatchObject({ type: 'draw', at: 1, due: 60 });
  });

  it('the editor can build one', () => {
    expect(CATALOG).toBeDefined();
    const l = cleanLevel({ ...bare([hen(2, 2)]), inks: ['normal', 'sprout'] });
    expect(l?.inks).toEqual(['normal', 'sprout']);
  });
});
