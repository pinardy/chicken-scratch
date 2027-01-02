import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { DRY, DUST_TIME, describeClay, spine } from '../src/game/clay';
import type { DrawnShape, Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { CLAY_SOLUTIONS } from '../src/game/solutions/clay';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { replay } from './replay';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const clay = { ink: 'clay' } as const;
const posts = [box('l', 3, 2, 0.6, 4), box('r', 7, 2, 0.6, 4)];
/** A post to hang things over, and a line that is laid across it. */
const post = box('post', 5, 2, 0.6, 4);
const ACROSS: Vec[] = [[3, 4.2], [7, 4.2]];
const loop = (x: number, y: number, r: number): Vec[] => Array.from({ length: 25 }, (_, i) => [x + r * Math.sin((i * Math.PI) / 12), y + r * Math.cos((i * Math.PI) / 12)]);

const start = (pieces: PieceDef[], lines: Vec[][], more: Partial<LevelDef> = clay): Game => {
  const g = board(pieces, more);
  for (const l of lines) expect(g.drawShape(l)).toBe(true);
  return g;
};
/** The line as it lies on the board by now, soft or hard. */
const lineOf = (d: DrawnShape): Vec[] =>
  d.rope
    ? spine(d.rope)
    : d.points.map(([x, y]): Vec => {
        const w = d.body.getWorldPoint({ x, y });
        return [w.x, w.y];
      });
const lowest = (d: DrawnShape): number => Math.min(...lineOf(d).map((p) => p[1]));
const highest = (d: DrawnShape): number => Math.max(...lineOf(d).map((p) => p[1]));
const isSoft = (d: DrawnShape): boolean => Boolean(d.rope?.clay);
const massOf = (d: DrawnShape): number => bodiesOf(d).reduce((m, b) => m + b.getMass(), 0);
const momentum = (d: DrawnShape): Vec => {
  const all = bodiesOf(d).map((b) => [b.getMass() * b.getLinearVelocity().x, b.getMass() * b.getLinearVelocity().y]);
  return [all.reduce((s, v) => s + v[0], 0), all.reduce((s, v) => s + v[1], 0)];
};
const until = (g: Game, done: () => boolean, most = 10): number => {
  for (let i = 0; i < most * 60 && !done(); i++) g.step();
  return g.time;
};

describe('soft clay', () => {
  it('hangs down on both sides of a post, where plain ink stays flat', () => {
    const g = start([post], [ACROSS]);
    run(g, 2.5);
    expect(isSoft(g.drawn[0])).toBe(true);
    expect(highest(g.drawn[0]) - lowest(g.drawn[0])).toBeGreaterThan(0.8);
    expect(highest(g.drawn[0])).toBeGreaterThan(3.9);
    const plain = start([post], [ACROSS], {});
    run(plain, 2.5);
    expect(highest(plain.drawn[0]) - lowest(plain.drawn[0])).toBeLessThan(0.1);
  });

  it('hardly bends where it is short, and takes its time over it', () => {
    const g = start([post], [[[4.4, 4.2], [5.6, 4.2]]]);
    run(g, 2.5);
    expect(highest(g.drawn[0]) - lowest(g.drawn[0])).toBeLessThan(0.12);
    const long = start([post], [ACROSS]);
    run(long, 0.4);
    expect(highest(long.drawn[0]) - lowest(long.drawn[0])).toBeLessThan(0.8);
  });

  it('gives way under a hen, who goes through what would bear her hard', () => {
    const falls = (from: number): number => {
      const g = start([...posts, hen(5, 30)], [[[1.5, 4.2], [8.5, 4.2]]]);
      // Held up by nothing but hope until it is time.
      run(g, from, () => g.body('hen')!.setTransform({ x: 5, y: 6 }, 0));
      g.body('hen')!.setLinearVelocity({ x: 0, y: 0 });
      run(g, 1.5);
      return g.body('hen')!.getPosition().y;
    };
    expect(falls(0.1)).toBeLessThan(2.5);
    expect(falls(DRY + 0.1)).toBeGreaterThan(3);
  });

  it('is soft enough for an egg that breaks on plain ink', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 7.5, skin: 'egg', fragile: 5 };
    const near = [box('l', 3.6, 2, 0.6, 4), box('r', 6.4, 2, 0.6, 4)];
    const line: Vec[] = [[1.8, 4.2], [8.2, 4.2]];
    expect(run(start([...near, egg], [line]), 2).status).toBe('running');
    expect(run(start([...near, egg], [line], {}), 2).status).toBe('lost');
  });

  it('can be 12 m long, and pinches two ends that meet into a ring', () => {
    const g = start([], [[[0.5, 1], [9.5, 1], [9.5, 3.8]]]);
    const all = lineOf(g.drawn[0]);
    expect(all.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - all[i][0], p[1] - all[i][1]), 0)).toBeGreaterThan(11);
    const ring = start([], [loop(5, 3, 1)]);
    expect(ring.drawn[0].rope!.clay!.ring).toBe(true);
    run(ring, DRY + 1);
    const points = lineOf(ring.drawn[0]);
    expect(Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1])).toBeLessThan(0.05);
    // It has gone flatter than it was drawn, and not all the way.
    expect(highest(ring.drawn[0]) - lowest(ring.drawn[0])).toBeLessThan(1.9);
    expect(highest(ring.drawn[0]) - lowest(ring.drawn[0])).toBeGreaterThan(0.6);
  });

  it('a dot never was soft', () => {
    const g = start([], [[[5, 3]]]);
    expect(isSoft(g.drawn[0])).toBe(false);
    run(g, 4);
    expect(g.clay!.count.clayDries).toBe(0);
  });
});

describe('how it hardens', () => {
  it('after three seconds, all at once, in the shape it has by then', () => {
    const g = start([post], [ACROSS]);
    let before: Vec[] = [];
    const t = until(g, () => {
      if (isSoft(g.drawn[0])) before = lineOf(g.drawn[0]);
      return !isSoft(g.drawn[0]);
    });
    expect(t).toBeCloseTo(DRY, 1);
    expect(bodiesOf(g.drawn[0])).toHaveLength(1);
    expect(g.clay!.count).toEqual({ clayDries: 1, clayBakes: 0 });
    const after = lineOf(g.drawn[0]);
    expect(lowest(g.drawn[0])).toBeCloseTo(Math.min(...before.map((p) => p[1])), 1);
    expect(highest(g.drawn[0])).toBeCloseTo(Math.max(...before.map((p) => p[1])), 1);
    expect(after[0][0]).toBeCloseTo(before[0][0], 1);
    // And never bends again, whatever comes down on it.
    const local = JSON.stringify(g.drawn[0].points);
    run(g, 3);
    expect(JSON.stringify(g.drawn[0].points)).toBe(local);
    expect(g.ropes!.ropes).toHaveLength(0);
  });

  it('weighs the same as plain ink before and after, and keeps its speed', () => {
    const g = start([], [[[2, 13], [5, 13.5], [8, 13]]], { ...clay, moon: true });
    const plain = start([], [[[2, 13], [5, 13.5], [8, 13]]], { moon: true });
    const mass = massOf(g.drawn[0]);
    expect(mass / massOf(plain.drawn[0])).toBeCloseTo(1, 1);
    for (const b of bodiesOf(g.drawn[0])) b.setLinearVelocity({ x: 0.4, y: 2.2 });
    let was: Vec = [0, 0];
    until(g, () => {
      if (isSoft(g.drawn[0])) was = momentum(g.drawn[0]);
      return !isSoft(g.drawn[0]);
    });
    expect(massOf(g.drawn[0])).toBeCloseTo(mass, 6);
    const now = momentum(g.drawn[0]);
    expect(now[0] / mass).toBeCloseTo(was[0] / mass, 2);
    // No more than what a step of falling takes.
    expect(Math.abs(now[1] - was[1]) / mass).toBeLessThan(0.05);
  });

  it('what lies in it feels no jolt', () => {
    const g = start([...posts, hen(5, 4.75)], [[[1, 4.2], [9, 4.2]]]);
    let worst = 0;
    let v = { x: 0, y: 0 };
    run(g, DRY + 0.5, () => {
      const now = g.body('hen')!.getLinearVelocity();
      if (g.time > DRY - 0.1) worst = Math.max(worst, Math.hypot(now.x - v.x, now.y - v.y));
      v = { x: now.x, y: now.y };
    });
    expect(isSoft(g.drawn[0])).toBe(false);
    expect(worst).toBeLessThan(0.15);
  });

  it('only from when the board moves', () => {
    const g = board([post], { ...clay, pins: 2 });
    g.drawShape(ACROSS);
    run(g, 5);
    expect(isSoft(g.drawn[0])).toBe(true);
    g.start();
    run(g, DRY + 0.1);
    expect(isSoft(g.drawn[0])).toBe(false);
  });

  it('a board with soft clay is not at rest, and one with hard clay comes to it', () => {
    const g = start([post], [ACROSS]);
    let asleep = Infinity;
    run(g, DRY - 0.1, () => void (g.isMoving() || (asleep = Math.min(asleep, g.time))));
    expect(asleep).toBe(Infinity);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
    expect(g.clay!.stirring).toBe(false);
    expect(board([post], clay).clay!.stirring).toBe(false);
    expect(DUST_TIME).toBeLessThan(1);
  });
});

describe('fire, water and a whistle', () => {
  it('fire bakes it at once, and does not burn it', () => {
    const g = start([post, box('fire', 3.4, 3.9, 0.5, 0.3, { fire: true })], [ACROSS]);
    run(g, 0.5);
    expect(isSoft(g.drawn[0])).toBe(false);
    expect(g.clay!.count).toEqual({ clayDries: 0, clayBakes: 1 });
    run(g, 6);
    expect(g.drawn[0].gone).toBeFalsy();
    expect(massOf(g.drawn[0])).toBeGreaterThan(0);
  });

  it('water keeps it soft for as long as it lies in it, and the board is at rest all the same', () => {
    const pool = { water: [{ x: 0, y: 0, w: 10, h: 3 }] };
    const g = start([], [[[3, 2.5], [6, 2.5]]], { ...clay, ...pool });
    run(g, DRY * 4);
    expect(isSoft(g.drawn[0])).toBe(true);
    expect(g.clay!.busy).toBe(false);
    const dry = start([], [[[3, 4.5], [6, 4.5]]], clay);
    run(dry, DRY + 0.1);
    expect(isSoft(dry.drawn[0])).toBe(false);
  });

  it('a whistle stops its clock', () => {
    const g = start([post], [ACROSS], { ...clay, whistles: 1 });
    run(g, 1);
    const [x, y] = lineOf(g.drawn[0])[3];
    expect(g.whistle([x, y])).toBe(true);
    run(g, DRY - 0.5);
    expect(isSoft(g.drawn[0])).toBe(true);
    run(g, 3);
    expect(isSoft(g.drawn[0])).toBe(false);
  });
});

describe('what a player can do to it', () => {
  it('a garland between two pins becomes an arch that stays up', () => {
    const arch: Vec[] = Array.from({ length: 11 }, (_, i) => [3 + i * 0.4, 6 + 1.2 * Math.sin((i * Math.PI) / 10)]);
    const g = board([], { ...clay, pins: 2 });
    g.drawShape(arch);
    expect(g.tapPin([3, 6])).toBe('pinned');
    expect(g.tapPin([7, 6])).toBe('pinned');
    g.start();
    run(g, DRY + 2);
    const d = g.drawn[0];
    expect(isSoft(d)).toBe(false);
    for (const p of g.pins) expect(p.joint.getBodyB()).toBe(d.body);
    const line = lineOf(d);
    expect(line[0][0]).toBeCloseTo(3, 1);
    expect(line.at(-1)![0]).toBeCloseTo(7, 1);
    expect(line[0][1]).toBeCloseTo(6, 1);
  });

  it('a pin that is aimed at a link just before it hardens misses', () => {
    const g = board([post], { ...clay, pins: 1 });
    g.drawShape(ACROSS);
    g.start();
    run(g, DRY - 0.1);
    const [x, y] = lineOf(g.drawn[0])[1];
    const aim = g.aimPin([x, y])!;
    expect(aim.link).toBeDefined();
    run(g, 0.3);
    expect(isSoft(g.drawn[0])).toBe(false);
    expect(g.togglePin(aim)).toBe('missed');
    expect(g.pins).toHaveLength(0);
  });

  it.each([1, DRY + 0.5])('is cut in two %d seconds on, and both halves end up hard', (at) => {
    const g = start([], [[[3, 0.6], [7, 0.6]]], { ...clay, knives: 1 });
    run(g, at);
    expect(g.cut([5, -0.5], [5, 2])).toBe(true);
    const halves = g.drawn.filter((d) => !d.gone);
    expect(halves).toHaveLength(2);
    expect(halves.every((d) => isSoft(d) === at < DRY)).toBe(true);
    run(g, DRY - at + 0.1);
    expect(halves.some(isSoft)).toBe(false);
    expect(halves.every((d) => bodiesOf(d).length === 1)).toBe(true);
  });

  it.each([1, DRY + 0.5])('is rubbed out %d seconds on like anything else', (at) => {
    const g = start([post], [ACROSS], { ...clay, erasers: 1 });
    run(g, at);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, DRY);
    expect(bodiesOf(g.drawn[0]).some((b) => b.isActive())).toBe(false);
    expect(g.clay!.count.clayDries).toBe(at > DRY ? 1 : 0);
  });
});

describe('with other things', () => {
  it('presses a button with all its weight, soft and hard', () => {
    const plate = box('button', 5, 0.2, 2, 0.4, { button: { load: 1.5, stays: false } });
    const g = start([plate], [[[4.1, 0.6], [5.9, 0.6]]]);
    const [button] = g.gates!.buttons;
    run(g, 2.5);
    expect(isSoft(g.drawn[0])).toBe(true);
    expect(button.weight).toBeCloseTo(1.9, 0);
    expect(button.down).toBe(true);
    run(g, 2);
    expect(isSoft(g.drawn[0])).toBe(false);
    expect(button.weight).toBeCloseTo(1.9, 0);
    expect(button.down).toBe(true);
  });

  it('lands without a sound while it is soft, and wakes the dog when it is hard', () => {
    const dog: PieceDef = { id: 'dog', shape: { kind: 'dog', w: 1.4 }, x: 9, y: 0.49, density: 1, naps: 4 };
    const loudest = (pieces: PieceDef[], lines: Vec[][]): number => {
      const g = start([dog, ...pieces], lines);
      let most = 0;
      run(g, 3, () => void (most = Math.max(most, ...g.hush!.rings.map((r) => r.loud))));
      return most;
    };
    expect(loudest([], [[[2, 4], [6, 4]]])).toBe(0);
    // The same line, baked by a fire that it then tips off.
    expect(loudest([box('fire', 2, 6, 0.4, 0.3, { fire: true })], [[[2, 6.3], [6, 6.3]]])).toBeGreaterThan(1);
  });

  it('is carried off by a belt, soft and hard', () => {
    const g = start([box('belt', 5, 0.3, 10, 0.4, { belt: 0.5 })], [[[1.5, 0.7], [3.5, 0.7]]]);
    const x = () => lineOf(g.drawn[0]).reduce((s, p) => s + p[0], 0) / lineOf(g.drawn[0]).length;
    run(g, 2);
    const a = x();
    expect(a).toBeGreaterThan(2.9);
    run(g, 2);
    expect(isSoft(g.drawn[0])).toBe(false);
    run(g, 2);
    expect(x()).toBeGreaterThan(a + 1);
  });

  it.each([2, 9, 16, 23])('comes through a jumble, the same every time (%d)', (seed) => {
    expect(tumble(seed, 5)).toBe(tumble(seed, 5));
  });
});

describe('undo, replay and free play', () => {
  const level: LevelDef = { ...bare([hen(5, 9), ...posts]), id: 'x', ...clay };
  const line: Vec[] = [[1.5, 4.2], [8.5, 4.2]];
  const steps = (a: Attempt, n: number) => {
    for (let i = 0; i < n; i++) a.step();
  };

  it.each([40, 175, 200])('take back a line drawn %d steps after another', (n) => {
    const a = new Attempt(level);
    a.drawShape(line);
    steps(a, n);
    const before = stateOf(a);
    a.drawShape([[1, 12], [3, 12]]);
    steps(a, 45);
    const back = new Rewinder().undo(a)!;
    expect(stateOf(back)).toBe(before);
    back.waiting = false;
    steps(back, 200);
    const straight = new Attempt(level);
    straight.drawShape(line);
    steps(straight, n + 200);
    expect(stateOf(back)).toBe(stateOf(straight));
  });

  it('a replay is the same, however the frames fall', () => {
    const a = new Attempt({ ...level, knives: 1 });
    a.drawShape(line);
    steps(a, 50);
    a.drawShape(loop(2, 10, 0.8));
    steps(a, 60);
    a.cut([2, 3], [2, 6]);
    steps(a, 250);
    const again = new Playback(a);
    for (let i = 0; i < 400 && again.steps < a.steps - 5; i++) again.advance(i % 7 === 0 ? 0.25 : 0.031);
    while (again.steps < a.steps) again.step();
    expect(again.drawn.map(lineOf)).toEqual(a.drawn.map(lineOf));
    expect(again.clay!.count).toEqual(a.clay!.count);
  });

  it('free play lets it dry on when the board is changed, and leaves what is hard as it is', () => {
    const g = FreeGame.from({ level: { ...level, pieces: [post] }, lines: [{ id: 'line:1', ink: 'clay', points: ACROSS }] });
    g.go();
    run(g, 2);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(next.drawn[0].rope!.clay!.dry).toBeCloseTo(g.drawn[0].rope!.clay!.dry, 6);
    run(next, 1.2);
    expect(isSoft(next.drawn[0])).toBe(false);
    run(next, 0.5);
    const later = next.board();
    const last = next.changed({ now: later, next: later });
    expect(isSoft(last.drawn[0])).toBe(false);
    expect(highest(last.drawn[0]) - lowest(last.drawn[0])).toBeCloseTo(highest(next.drawn[0]) - lowest(next.drawn[0]), 2);
  });
});

it('two soft lines on a heap are cheap', () => {
  const watch = stopwatch();
  const heap = Array.from({ length: 12 }, (_, i): PieceDef => box(`b${i}`, 2 + (i % 4) * 1.9, 0.5 + Math.floor(i / 4) * 0.9, 0.8, 0.8, { fixed: false }));
  for (let n = 0; n < 4; n++) {
    const g = start(heap, [[[1, 4], [9, 4]], [[1.5, 4.6], [8, 4.8]]]);
    run(g, 0.5);
    watch.time(() => run(g, 2));
    expect(g.clay!.soft).toHaveLength(2);
  }
  // Milliseconds a step, all the physics included.
  expect(watch.best / 120).toBeLessThan(1.6);
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'clay');

  it('are six, the first says what the ink does and the last is the boss', () => {
    expect(levels).toHaveLength(6);
    expect(levels[0].intro).toContain(`After ${DRY} seconds`);
    expect(levels[5].boss).toBe(true);
    expect(describeClay(board([], clay).clay!)).toContain(`${DRY} seconds`);
  });

  const won = (l: LevelDef, script = CLAY_SOLUTIONS[l.id]): boolean => replay(l, script, 25).game.status === 'won';
  const level = (id: string): LevelDef => levels.find((l) => l.id === `clay-${id}`)!;

  it('four of them need it to be soft: the same lines in plain ink fail', () => {
    for (const id of ['catch', 'cosy', 'lower', 'feats']) expect(won({ ...level(id), ink: undefined }), id).toBe(false);
  });

  it('three of them need it to be hard in time', () => {
    const [bridge, press] = CLAY_SOLUTIONS['clay-wait'];
    expect(won(level('wait'), [bridge, { ...press, at: 0 }])).toBe(false);
    // The same bridges, kept away from the fire.
    expect(won(level('kiln'), [{ at: 0, points: [[1.7, 5.25], [2.6, 5.2], [7, 4.4]] }])).toBe(false);
    expect(won(level('feats'), [{ at: 0, points: [[1.25, 9.2], [2.6, 9], [6.5, 8.45]] }, CLAY_SOLUTIONS['clay-feats'][1]])).toBe(false);
  });

  it('the boss wants the one line early and the other late', () => {
    const [bridge, net] = CLAY_SOLUTIONS['clay-feats'];
    expect(won(level('feats'), [bridge, { ...net, at: 1.5 }])).toBe(false);
  });

  it('none solves itself, and all can be sent as a link', () => {
    for (const l of levels) {
      const g = new Attempt(l);
      g.start();
      run(g, 20);
      expect(g.status, l.id).not.toBe('won');
      const back = decodeLevel(encodeLevel(l));
      expect(back.ok && back.level.ink).toBe('clay');
      expect(cleanLevel(l)).not.toBeNull();
    }
  });
});
