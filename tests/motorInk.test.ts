import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { DEG } from '../src/game/geometry';
import { describe as inWords, planOf, sayWhere, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { PACE, PUSH, describeMotors, middleOf, wayOf } from '../src/game/motorInk';
import { Playback } from '../src/game/playback';
import { MOTOR_SOLUTIONS } from '../src/game/solutions/motor';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble, tumble } from './jumble';
import { replay } from './replay';
import { loop } from './shapes';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const motor = { ink: 'motor' } as const;
const clockwise = (x: number, y: number, r: number): Vec[] => loop(x, y, r).reverse();

/** A board with these lines on it, which sets things going. */
const start = (pieces: PieceDef[], lines: Vec[][], more: Partial<LevelDef> = motor): Game => {
  const g = board(pieces, more);
  for (const l of lines) expect(g.drawShape(l)).toBe(true);
  return g;
};
/** One line on a pin through this spot. */
const pinned = (pieces: PieceDef[], line: Vec[], pin: Vec, more: Partial<LevelDef> = {}): Game => {
  const g = board(pieces, { ...motor, pins: 1, ...more });
  expect(g.drawShape(line)).toBe(true);
  expect(g.tapPin(pin)).toBe('pinned');
  g.start();
  return g;
};
const spin = (g: Game, i = 0): number => g.drawn[i].body.getAngularVelocity();
const at = (g: Game, i = 0): Vec => {
  const { x, y } = g.drawn[i].body.getWorldCenter();
  return [x, y];
};
const settle = (g: Game, most = 20): number => {
  for (let i = 0; i < most * 60; i++) {
    g.step();
    if (i > 5 && !g.isMoving()) return g.time;
  }
  return Infinity;
};

describe('which way it turns', () => {
  it('is the way a loop was drawn', () => {
    expect(wayOf(loop(0, 0, 1))).toBe(1);
    expect(wayOf(clockwise(0, 0, 1))).toBe(-1);
    // One that isn't quite closed, and one that overlaps itself.
    expect(wayOf(loop(0, 0, 1).slice(0, 13))).toBe(1);
    expect(wayOf([...clockwise(0, 0, 1), ...clockwise(0, 0, 1).slice(1, 4)])).toBe(-1);
  });

  it('is that of a wheel which rolls where the pen went, for anything else', () => {
    expect(wayOf([[0, 0], [2, 0.5]])).toBe(-1);
    expect(wayOf([[2, 0.5], [0, 0]])).toBe(1);
    // An arch goes some way round, and is no loop.
    expect(wayOf(loop(0, 0, 1).slice(0, 8))).toBe(1);
    expect(wayOf(loop(0, 0, 1).slice(0, 8).map(([x, y]): Vec => [x, -y]))).toBe(1);
    expect(wayOf([[1, 2], [1.02, 0]])).toBe(-1);
    expect(wayOf([[1, 0], [1.02, 2]])).toBe(1);
  });

  it('is none for a dot', () => {
    expect(wayOf([[1, 1]])).toBe(0);
    const g = start([], [[[5, 5]]]);
    run(g, 2);
    expect(Math.abs(spin(g))).toBeLessThan(0.5);
  });

  it('is the other way for a reflection', () => {
    const g = start([], [[[1, 8], [3, 8]]], { ...motor, mirror: true });
    run(g, 0.5);
    expect(spin(g, 0)).toBeCloseTo(-PACE, 1);
    expect(spin(g, 1)).toBeCloseTo(PACE, 1);
  });

  it('can be read off the hint, arrows and all', () => {
    const level = LEVELS.find((l) => l.id === 'motor-uphill')!;
    const plan = planOf(level, MOTOR_SOLUTIONS[level.id]);
    expect(inWords(plan, todo(plan, new Attempt(level)))).toMatch(/drawn clockwise/);
    expect(sayWhere(level, plan, todo(plan, new Attempt(level)))).toMatch(/the way the arrow goes/);
    const stairs = LEVELS.find((l) => l.id === 'motor-stairs')!;
    const line = planOf(stairs, MOTOR_SOLUTIONS[stairs.id]);
    expect(sayWhere(stairs, line, todo(line, new Attempt(stairs)))).toBe('Draw along the dashes, from left to right.');
    expect(describeMotors()).toMatch(/clockwise/);
  });
});

describe('a line in motor ink', () => {
  it('turns about its middle at its pace, and falls like any other', () => {
    const bent: Vec[] = [[3, 9], [5, 9], [5, 10]];
    const [g, plain] = [start([], [bent]), start([], [bent], {})];
    expect(at(g)[0]).toBeCloseTo(middleOf(bent)[0], 1);
    run(g, 0.8);
    run(plain, 0.8);
    expect(spin(g)).toBeCloseTo(-PACE, 2);
    expect(at(g)[0]).toBeCloseTo(at(plain)[0], 2);
    expect(at(g)[1]).toBeCloseTo(at(plain)[1], 2);
  });

  it('waits until things move', () => {
    const g = board([], { ...motor, pins: 1 });
    g.drawShape([[4, 8], [6, 8]]);
    run(g, 1);
    expect(g.drawn[0].body.getAngle()).toBe(0);
  });

  it('drives off as a loop, the way it turns, and not at all in plain ink', () => {
    const went = (line: Vec[], more: Partial<LevelDef> = motor) => at(run(start([], [line], more), 2))[0] - 5;
    expect(went(clockwise(5, 0.7, 0.6))).toBeGreaterThan(2);
    expect(went(loop(5, 0.7, 0.6))).toBeLessThan(-2);
    expect(Math.abs(went(clockwise(5, 0.7, 0.6), {}))).toBeLessThan(0.3);
  });

  it('gets up a slope of 30 degrees', () => {
    const hill: PieceDef = { id: 'hill', shape: { kind: 'poly', points: [[-3, -1.73], [3, -1.73], [3, 1.73]] }, x: 6, y: 1.73, fixed: true };
    const g = start([hill], [clockwise(2, 0.6, 0.5)]);
    run(g, 8);
    expect(at(g)[1]).toBeGreaterThan(3);
  });

  it('walks up steps as a stick, where a wheel gets stuck', () => {
    const steps = [box('a', 6.5, 0.4, 7, 0.8), box('b', 7.5, 1.2, 5, 0.8), box('c', 8.5, 2, 3, 0.8)];
    const high = (line: Vec[]) => {
      const g = start(steps, [line]);
      let top = 0;
      run(g, 8, () => (top = Math.max(top, at(g)[1])));
      return top;
    };
    expect(high([[0.5, 1], [2.9, 1]])).toBeGreaterThan(2.6);
    expect(high(clockwise(1.6, 0.6, 0.5))).toBeLessThan(0.8);
  });

  it('is only so strong: it lifts two hens at its tip, and is held up by more', () => {
    // A weight that lies on the end that wants to come up, on a pin with nothing else to push against.
    const lifts = (w: number, more: Partial<LevelDef> = {}) => {
      // Half a metre tall, at 0.5 density a square metre and so on: what it weighs is read off the body.
      const load: PieceDef = { id: 'load', shape: { kind: 'box', w, h: 0.5 }, x: 6.4, y: 6.4 };
      const g = pinned([load], [[6.6, 6], [3.4, 6]], [5, 6], more);
      const mass = g.body('load')!.getMass();
      run(g, 0.5);
      return { up: g.drawn[0].body.getAngle() > 20 * DEG, newtons: mass * 10 };
    };
    const [light, heavy] = [lifts(0.4), lifts(3.2)];
    expect(light.newtons).toBeLessThan(PUSH);
    expect(light.up).toBe(true);
    expect(heavy.newtons).toBeGreaterThan(PUSH);
    expect(heavy.up).toBe(false);
    expect(lifts(3.2, { moon: true }).up).toBe(true);
  });

  it('stalls against a wall without going through it, and goes on when that has gone', () => {
    const g = pinned([box('stop', 6.2, 5.2, 0.4, 0.4)], [[4, 6], [7, 6]], [5.5, 6]);
    run(g, 2);
    expect(Math.abs(spin(g))).toBeLessThan(0.05);
    expect(g.motors!.isStuck(g.motors!.motors()[0])).toBe(true);
    expect(g.motors!.count.motorStalls).toBe(1);
    expect(g.motors!.notch).toBe(1);
    expect(g.drawn[0].body.getAngle()).toBeGreaterThan(-60 * DEG);
    // A loose crate in the way is pushed off.
    const loose = pinned([{ ...box('crate', 6.9, 5.4, 0.5, 0.5), fixed: undefined }], [[4, 6], [7, 6]], [5.5, 6]);
    run(loose, 2);
    expect(loose.drawn[0].body.getAngle()).toBeLessThan(-PACE);
  });

  it('never turns faster than its pace, downhill either', () => {
    const hill: PieceDef = { id: 'hill', shape: { kind: 'poly', points: [[-4.5, -2.5], [4.5, -2.5], [-4.5, 2.5]] }, x: 4.6, y: 2.5, fixed: true };
    const speed = (more: Partial<LevelDef>) => {
      let most = 0;
      const g = start([hill], [clockwise(1, 5.8, 0.5)], more);
      run(g, 2, () => (most = Math.max(most, -spin(g))));
      return most;
    };
    expect(speed(motor)).toBeLessThan(PACE * 1.25);
    expect(speed({})).toBeGreaterThan(PACE * 1.6);
  });

  it('stops for good once the level is over', () => {
    const level = bare([hen(8, 1.5)], { ...motor, lose: [{ type: 'touch', a: 'hen', b: 'floor' }] });
    const { game: g } = replay(level, [{ at: 0, points: clockwise(3, 0.7, 0.6) }], 1);
    expect(g.status).toBe('lost');
    run(g, 6);
    expect(Math.abs(spin(g))).toBeLessThan(0.1);
  });
});

describe('what a player can do to it', () => {
  it('bats on a pin, and throws a hen over to the side its far end comes from', () => {
    const line: Vec[] = [[7, 6], [3, 6]];
    const g = pinned([hen(6.2, 6.7)], line, [5, 6]);
    let [top, x] = [0, 0];
    run(g, 1.5, () => {
      const p = g.body('hen')!.getPosition();
      if (p.y > top) [top, x] = [p.y, p.x];
    });
    expect(top).toBeGreaterThan(7.5);
    expect(x).toBeLessThan(6);
    const other = pinned([hen(6.2, 6.7)], [...line].reverse(), [5, 6]);
    run(other, 1);
    expect(other.body('hen')!.getPosition().y).toBeLessThan(6);
  });

  it('turns on as two when it is cut, both the same way', () => {
    const g = pinned([], [[6.5, 8], [3.5, 8]], [5.5, 8], { knives: 1 });
    run(g, 0.05);
    expect(g.cut([5, 5], [5, 11])).toBe(true);
    run(g, 0.6);
    expect(g.motors!.motors()).toHaveLength(2);
    for (const { body, way, reach } of g.motors!.motors()) {
      expect(way).toBe(1);
      expect(body.getAngularVelocity()).toBeCloseTo(PACE, 0);
      expect(reach).toBeLessThan(1.2);
    }
    // A loop that has been cut open is a line then, and still goes the way it went.
    const o = start([], [clockwise(5, 9, 0.8)], { ...motor, knives: 1 });
    run(o, 0.1);
    expect(o.cut([5, 7], [5, 11])).toBe(true);
    run(o, 0.4);
    expect(o.motors!.motors().map((m) => m.way)).toEqual(o.motors!.motors().map(() => -1));
    expect(o.motors!.motors().length).toBeGreaterThan(1);
  });

  it('is gone when it is rubbed out', () => {
    const g = start([], [[[4, 8], [6, 8]]], { ...motor, erasers: 1 });
    run(g, 0.3);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.1);
    expect(g.motors!.motors()).toHaveLength(0);
    expect(g.motors!.turning).toBe(false);
  });

  it('stands still for the whistle, and goes on after', () => {
    const g = pinned([], [[4, 8], [6, 8]], [5, 8], { whistles: 1 });
    run(g, 0.3);
    expect(g.whistle([4.6, 8]) || g.whistle([5, 8])).toBeTruthy();
    const a = g.drawn[0].body.getAngle();
    run(g, 0.5);
    expect(g.drawn[0].body.getAngle()).toBeCloseTo(a, 6);
    run(g, 6);
    expect(spin(g)).toBeCloseTo(-PACE, 1);
  });
});

describe('with the rest of the game', () => {
  it('drives a toothed wheel, and winds up a gate with it', () => {
    const hub = (id: string, x: number, more: Partial<PieceDef['hub']> = {}): PieceDef => box(id, x, 6, 0.7, 0.7, { hub: { turn: 0, ...more } as PieceDef['hub'] });
    const gate = box('gate', 9, 5, 0.3, 1.4, { gate: { to: [9, 7] } });
    const wound = (more: Partial<LevelDef>, pick?: 'motor' | 'normal') => {
      const g = board([hub('one', 3), hub('two', 5.2, { opens: 'gate' } as Partial<PieceDef['hub']>), gate], more);
      if (pick) g.inkPick = pick;
      expect(g.drawShape(clockwise(3, 6, 1))).toBe(true);
      if (pick) g.inkPick = 'normal';
      expect(g.drawShape(loop(5.2, 6, 0.95))).toBe(true);
      run(g, 6);
      return g;
    };
    const g = wound({ inks: ['normal', 'motor'] }, 'motor');
    expect(g.gates!.gates[0].out).toBeGreaterThan(1.5);
    expect(spin(g, 0) * spin(g, 1)).toBeLessThan(0);
    expect(wound({}).gates!.gates[0].out).toBe(0);
    // It can go round for ever, and the board is settled all the same.
    expect(settle(g)).toBeLessThan(20);
  });

  it('paddles a loop across a pond the way it turns', () => {
    const water = [{ x: 0, y: 0, w: 10, h: 3 }];
    const went = (line: Vec[]) => at(run(start([], [line], { ...motor, water }), 4))[0] - 5;
    expect(went(clockwise(5, 3.4, 0.8))).toBeGreaterThan(1);
    expect(went(loop(5, 3.4, 0.8))).toBeLessThan(-1);
  });

  it('burns like any line, and what is left of it goes on turning', () => {
    const g = start([{ ...CATALOG.fire.make(), id: 'fire', x: 4.2, y: 3.4 }, box('shelf', 6.5, 3.1, 3, 0.4)], [[[3.9, 4.1], [7.9, 4.1]]]);
    let bits = 0;
    run(g, 12, () => (bits = Math.max(bits, g.motors!.motors().length)));
    const left = g.motors!.motors().reduce((n, m) => n + m.mass, 0);
    expect(left).toBeLessThan(0.6);
    expect(bits).toBeGreaterThan(0);
    for (const m of g.motors!.motors()) expect(m.way).toBe(-1);
  });

  it('comes through a jumble, the same every time', () => {
    const seeds = Array.from({ length: 60 }, (_, i) => i).filter((s) => jumble(s).shapes.some((x) => x.ink === 'motor'));
    expect(seeds.length).toBeGreaterThan(5);
    for (const seed of seeds.slice(0, 3)) expect(tumble(seed, 4)).toBe(tumble(seed, 4));
  });
});

describe('a board with it', () => {
  it('is settled once nothing but motors still turns', () => {
    // On a pin, and against a wall it can't get up.
    expect(settle(pinned([], [[4, 8], [6, 8]], [5, 8]))).toBeLessThan(3);
    const g = start([], [clockwise(7, 0.7, 0.6)]);
    expect(settle(g)).toBeLessThan(8);
    expect(at(g)[0]).toBeGreaterThan(9);
    // Not while one drives about, and not while a bat still has a hen to throw.
    const off = start([], [clockwise(1, 0.7, 0.6)]);
    run(off, 2);
    expect(off.isMoving()).toBe(true);
  });

  it('asks for no frames before anything is drawn', () => {
    const g = board([box('a', 5, 2, 2, 0.4)], motor);
    expect(g.motors!.stirring).toBe(false);
    expect(g.motors!.turning).toBe(false);
    expect(g.isMoving()).toBe(false);
  });

  it('stays cheap with a dozen of them at once, and wedged', () => {
    const watch = stopwatch();
    for (let n = 0; n < 3; n++) {
      const g = board([hen(3, 13), box('a', 9, 1, 0.4, 2), box('b', 1, 1, 0.4, 2)], motor);
      for (let i = 0; i < 12; i++) g.drawShape(i % 2 ? clockwise(2 + (i % 3) * 2, 1 + i, 0.6) : [[6 - (i % 4), 1 + i], [8 - (i % 4), 1 + i]]);
      watch.time(() => run(g, 3));
    }
    // 180 steps.
    expect(watch.best).toBeLessThan(120);
  });
});

describe('undo, replay and free play', () => {
  const level: LevelDef = { ...bare([hen(2.5, 10), box('post', 8, 1, 0.4, 2)]), id: 'x', ...motor, knives: 1 };
  const steps = (a: Attempt, n: number) => {
    for (let i = 0; i < n; i++) a.step();
  };
  const look = (g: Game) => [...g.pieces, ...g.drawn].map(({ body: b }) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);

  it.each([20, 61, 130])('take back a line drawn %d steps later', (n) => {
    const a = new Attempt(level);
    a.drawShape(clockwise(3, 1, 0.7));
    steps(a, n);
    const before = stateOf(a);
    a.drawShape([[4, 8], [6, 8]]);
    steps(a, 45);
    const back = new Rewinder().undo(a)!;
    expect(stateOf(back)).toBe(before);
    back.waiting = false;
    steps(back, 200);
    const straight = new Attempt(level);
    straight.drawShape(clockwise(3, 1, 0.7));
    steps(straight, n + 200);
    expect(stateOf(back)).toBe(stateOf(straight));
    expect(back.motors!.count).toEqual(straight.motors!.count);
  });

  it('a replay is the same, however the frames fall', () => {
    const a = new Attempt(level);
    a.drawShape([[1, 6], [3.2, 6]]);
    steps(a, 20);
    a.drawShape(clockwise(5, 9, 0.7));
    steps(a, 10);
    a.cut([5, 5], [5, 12]);
    steps(a, 300);
    const again = new Playback(a);
    for (let i = 0; i < 400 && again.steps < a.steps - 5; i++) again.advance(i % 7 === 0 ? 0.25 : 0.031);
    while (again.steps < a.steps) again.step();
    expect(look(again)).toEqual(look(a));
    expect(again.motors!.count).toEqual(a.motors!.count);
  });

  it('turns as fast where ropes make the steps smaller', () => {
    const g = board([box('beam', 5, 12, 6, 0.3)], { inks: ['rope', 'motor'] });
    g.drawShape([[3, 11.8], [3, 9]]);
    g.inkPick = 'motor';
    g.drawShape([[6, 9], [8, 9]]);
    run(g, 0.7);
    expect(spin(g, g.drawn.findIndex((d) => d.ink === 'motor'))).toBeCloseTo(-PACE, 1);
  });

  it('free play lets it turn on when the board is changed under it, cut in two or not', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [] }, lines: [] });
    g.go();
    g.inkPick = 'motor';
    g.drawShape(clockwise(3, 0.8, 0.6));
    run(g, 0.7);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(next.motors!.count).toEqual(g.motors!.count);
    const x = at(next)[0];
    run(next, 1);
    expect(next.motors!.motors()[0].way).toBe(-1);
    expect(at(next)[0]).toBeGreaterThan(x + 1);
  });
});

describe('the chapter', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'motor');

  it.each(levels.map((l) => [l.id, l] as const))('%s needs the motor, and the way it turns', (_, l) => {
    const script = MOTOR_SOLUTIONS[l.id];
    expect(replay({ ...l, ink: undefined }, script, 25).game.status).not.toBe('won');
    expect(replay(l, script.map((s) => ({ ...s, points: [...s.points].reverse() })), 25).game.status).not.toBe('won');
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s can be sent as a link', (_, l) => {
    const back = decodeLevel(encodeLevel(l));
    expect(back.ok && back.level.ink).toBe('motor');
    expect(cleanLevel(l)?.ink).toBe('motor');
  });
});
