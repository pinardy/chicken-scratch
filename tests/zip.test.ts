import { describe, expect, it } from 'vitest';
import { setPiece } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { ZIP_LEVELS } from '../src/game/chapters/zip';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import { ZIP_SOLUTIONS } from '../src/game/solutions/zip';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { HOOK_REACH, REACH, describeZip } from '../src/game/zip';
import { board, run } from './board';
import { replay } from './replay';
import { zigzag } from './shapes';
import { stopwatch } from './stopwatch';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 0.3]];

/** A post on the floor, and the wire from its top. */
const wire = (id: string, [x, top]: Vec, to: Vec): PieceDef => ({ id, shape: { kind: 'box', w: 0.3, h: top }, x, y: top / 2, fixed: true, cable: { to } });
/** A gondola with its wheel at this spot. */
const gondola = (id: string, [x, y]: Vec, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'cup', w: 1.6, h: 1, t: 0.12 }, x, y: y - 1.5, hangs: 1, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.4 }, x, y, skin: 'hen', ...more });
const slab = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });

const cart = (g: Game, i = 0) => g.zip!.gondolas[i];
const wheel = (g: Game, i = 0): Vec => g.zip!.wheelAt(cart(g, i));
const speed = (g: Game, i = 0) => g.zip!.gondolas[i].body.getLinearVelocity().length();
const started = (pieces: PieceDef[], extra: Partial<LevelDef> = {}) => {
  const g = board(pieces, extra);
  g.drawShape(DOT);
  return g;
};
const ink = (g: Game, pick: InkChoice, points: Vec[]) => {
  g.inkPick = pick;
  expect(g.drawShape(points)).toBe(true);
};
/** The height of a straight line at x. */
const on = ([a, b]: [Vec, Vec], x: number) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);

describe('a gondola on a wire', () => {
  const W: [Vec, Vec] = [[0.6, 10], [9.4, 8]];

  it('waits for the attempt to start, and then runs downhill to the end with its passenger, held on the wire', () => {
    const g = board([wire('a', ...W), gondola('t', [1.6, on(W, 1.6)]), hen(1.6, 8.35)]);
    run(g, 1);
    expect(wheel(g)[0]).toBeCloseTo(1.6, 1);
    g.drawShape(DOT);
    let off = 0;
    run(g, 3, () => (off = Math.max(off, Math.abs(wheel(g)[1] - on(W, wheel(g)[0])))));
    expect(off).toBeLessThan(0.03);
    expect(wheel(g)[0]).toBeGreaterThan(5);
    expect(Math.abs(g.body('hen')!.getPosition().x - cart(g).body.getPosition().x)).toBeLessThan(0.8);
  });

  it('goes the other way if the other end is lower, and nowhere if neither is', () => {
    const left = started([wire('a', [9.4, 10], [0.6, 8.5]), gondola('t', [6, 9.42])]);
    expect(run(left, 2) && wheel(left)[0]).toBeLessThan(4.5);
    const level = started([wire('a', [9.4, 9], [0.6, 9]), gondola('t', [5, 9])]);
    run(level, 3);
    expect(wheel(level)[0]).toBeCloseTo(5, 2);
    expect(level.isMoving()).toBe(false);
  });

  it('goes faster down a steeper wire, but not ever faster', () => {
    const top = (drop: number) => {
      const w: [Vec, Vec] = [[0.4, 13], [9.6, 13 - drop]];
      const g = started([wire('a', ...w), gondola('t', [0.9, on(w, 0.9)])]);
      let most = 0;
      run(g, 5, () => (most = Math.max(most, cart(g).ride?.speed ?? 0)));
      return most;
    };
    const [gentle, steep, steeper] = [top(0.8), top(3), top(6)];
    expect(steep).toBeGreaterThan(gentle + 0.7);
    expect(steeper).toBeGreaterThan(steep + 0.5);
    expect(steeper).toBeLessThan(5);
  });

  it('stops at a post, and all comes to rest', () => {
    const g = started([wire('a', [9.4, 8], [2, 9.5]), gondola('t', [3, 9.3]), hen(3, 7.82)]);
    run(g, 14);
    expect(wheel(g)[0]).toBeGreaterThan(9.1);
    expect(wheel(g)[0]).toBeLessThan(9.4);
    expect(g.isMoving()).toBe(false);
    expect(g.zip!.count.clunks).toBeGreaterThan(0);
  });

  it('comes off at a loose end, and falls', () => {
    const g = started([wire('a', [0.6, 10], [5, 9]), gondola('t', [2, 9.68])]);
    run(g, 6);
    expect(cart(g).ride).toBeNull();
    expect(cart(g).body.getPosition().y).toBeLessThan(1);
  });

  it('passes in front of posts and wires, but is stopped by a shelf', () => {
    const pieces = [wire('a', ...W), wire('b', [5, 9], [6, 6]), gondola('t', [1.6, on(W, 1.6)])];
    expect(wheel(run(started(pieces), 5))[0]).toBeGreaterThan(8);
    const stopped = started([...pieces, slab('shelf', 5, 7.5, 0.3, 2)]);
    expect(wheel(run(stopped, 6))[0]).toBeLessThan(4.6);
    expect(stopped.isMoving()).toBe(false);
  });

  it('is pushed along by what runs into it', () => {
    const pieces = [wire('a', [9.4, 9], [1, 9]), gondola('t', [5, 9])];
    const g = started([...pieces, slab('slope', 2, 6.9, 5, 0.2, { angle: -12 }), { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 0.6, y: 7.9, metal: true }]);
    expect(wheel(run(g, 4))[0]).toBeGreaterThan(5.5);
  });

  it('two on one wire run into each other and wait for each other', () => {
    const g = started([wire('a', [9.4, 8], [0.6, 10]), gondola('t', [2, 9.68]), gondola('u', [6, 8.77])]);
    run(g, 14);
    expect(wheel(g, 1)[0]).toBeGreaterThan(8.8);
    expect(wheel(g, 0)[0]).toBeGreaterThan(6.8);
    expect(wheel(g, 0)[0]).toBeLessThan(wheel(g, 1)[0] - 1.4);
    expect(g.isMoving()).toBe(false);
  });
});

describe('a drawn line', () => {
  const GAP = [wire('a', [0.6, 10], [3.6, 9.2]), wire('b', [9.4, 7.2], [6.4, 8.2]), gondola('t', [1.7, 9.7]), hen(1.7, 8.22)];

  it('stays on the hooks that it passes, and is as good as the wire', () => {
    const g = board(GAP);
    ink(g, 'normal', [[3.7, 9.1], [6.3, 8.3]]);
    expect(g.zip!.hung).toHaveLength(2);
    run(g, 5);
    expect(wheel(g)[0]).toBeGreaterThan(9);
    expect(g.body('hen')!.getPosition().y).toBeGreaterThan(5);
    expect(g.drawn[0].body.getAngle()).toBeCloseTo(0, 2);
  });

  it('that passes too far from them just falls', () => {
    const g = board(GAP);
    ink(g, 'normal', [[3.6 + HOOK_REACH + 0.1, 9.1], [6.4 - HOOK_REACH - 0.1, 8.3]]);
    expect(g.zip!.hung).toHaveLength(0);
    run(g, 4);
    expect(g.drawn[0].body.getPosition().y).toBeLessThan(1);
    expect(cart(g).ride).toBeNull();
  });

  it('on one hook turns round it', () => {
    const g = board([wire('a', [0.6, 10], [3.6, 9.2])]);
    ink(g, 'normal', [[3.6, 9.2], [6, 9.2]]);
    run(g, 12);
    expect(g.drawn[0].body.getPosition().x).toBeCloseTo(3.64, 1);
    expect(g.drawn[0].body.getPosition().y).toBeCloseTo(8, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('of rope sags between them, and carries the gondola just the same', () => {
    const g = board(GAP, { ink: 'rope' });
    ink(g, 'rope', [[3.6, 9.2], [6.4, 8.2]]);
    run(g, 6);
    expect(g.body('hen')!.getPosition().x).toBeGreaterThan(8);
  });

  it('is a wire by itself on two shelves, and tips like a seesaw on one', () => {
    const lying = started([slab('l', 1, 8, 1, 0.3), slab('r', 9, 7, 1, 0.3), gondola('t', [2.5, 8.1])]);
    ink(lying, 'normal', [[0.8, 8.35], [9.2, 7.35]]);
    expect(cart(lying).ride).not.toBeNull();
    run(lying, 2.5);
    expect(wheel(lying)[0]).toBeGreaterThan(4.5);

    const post = [slab('peg', 5, 6, 0.3, 0.3)];
    const tips = (at: number) => {
      const g = board([...post, gondola('t', [at, 6.45])]);
      ink(g, 'normal', [[2, 6.3], [8, 6.3]]);
      run(g, 0.8);
      return g.drawn[0].body.getAngle();
    };
    expect(tips(3.2)).toBeGreaterThan(0.1);
    expect(tips(6.8)).toBeLessThan(-0.1);
  });

  it('is taken hold of from as far as the ring shows, and no further', () => {
    const reached = (gap: number) => {
      const g = board([slab('l', 1, 8, 1.6, 0.3), slab('r', 9, 8, 1.6, 0.3), gondola('t', [5, 8.25 + gap])]);
      ink(g, 'normal', [[0.5, 8.25], [9.5, 8.25]]);
      return cart(g).ride !== null;
    };
    expect(reached(REACH - 0.05)).toBe(true);
    expect(reached(REACH + 0.05)).toBe(false);
  });

  it('that starts steeply where the wire ends is not in the way of the gondola', () => {
    const g = board([wire('a', [0.6, 12], [3, 11.4]), gondola('t', [1.7, 11.72]), slab('l', 3.6, 6, 1, 0.3)]);
    ink(g, 'normal', [[3, 11.4], [3.5, 6.3]]);
    run(g, 2.5);
    expect(wheel(g)[1]).toBeLessThan(10);
  });

  it('is not in the way of who rides in it either, and they don\u2019t touch it', () => {
    const g = board([wire('a', [0.6, 12], [3, 11.4]), gondola('t', [1.7, 11.72], { shape: { kind: 'cup', w: 1.4, h: 0.9, t: 0.12 } }), hen(1.7, 10.3, { shape: { kind: 'ball', r: 0.35 } }), slab('l', 3.6, 6, 1, 0.3)]);
    ink(g, 'normal', [[2.92, 11.45], [3.5, 6.3]]);
    run(g, 2.5, () => expect(g.check({ type: 'touch', a: 'hen', b: 'drawn' })).toBe(false));
    expect(wheel(g)[1]).toBeLessThan(10);
  });

  it('that leads back takes it back', () => {
    const g = started([wire('a', [0.6, 10], [6, 9]), wire('b', [0.6, 7], [6, 8.8]), gondola('t', [3, 9.55])]);
    let far = 0;
    run(g, 7, () => (far = Math.max(far, wheel(g)[0])));
    expect(far).toBeGreaterThan(5.8);
    expect(wheel(g)[0]).toBeLessThan(1.2);
  });

  it('of ice makes it faster, and of honey holds it fast', () => {
    const ride = (pick: InkChoice) => {
      const g = board([wire('a', [0.6, 10], [1.2, 9.9]), wire('b', [9.4, 8], [8.8, 8.1]), gondola('t', [3, 9.4])], { inks: ['normal', 'ice', 'honey'] });
      ink(g, pick, [[1.2, 9.9], [8.8, 8.1]]);
      run(g, 1.6);
      return wheel(g)[0] - 3;
    };
    const plain = ride('normal');
    expect(plain).toBeGreaterThan(1);
    expect(ride('ice')).toBeGreaterThan(plain * 1.15);
    expect(ride('honey')).toBeLessThan(0.1);
  });

  it('that is rubbed out lets it fall', () => {
    const g = board([wire('a', [0.6, 9], [1.2, 9]), wire('b', [9.4, 9], [8.8, 9]), gondola('t', [5, 9])], { erasers: 1 });
    ink(g, 'normal', [[1.2, 9], [8.8, 9]]);
    run(g, 1);
    expect(wheel(g)[1]).toBeGreaterThan(8.8);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 3);
    expect(cart(g).ride).toBeNull();
    expect(g.zip!.hung).toHaveLength(0);
    expect(wheel(g)[1]).toBeLessThan(3);
  });
});

describe('with other things', () => {
  const W: [Vec, Vec] = [[0.6, 10], [9.4, 8]];

  it('hangs under the other side of the wire where everything falls up', () => {
    const g = started([wire('a', [9.4, 4], [0.6, 5]), gondola('t', [5, 4.5], { y: 6, angle: 180 })], { upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    run(g, 3);
    expect(cart(g).body.getPosition().y).toBeGreaterThan(5);
    expect(wheel(g)[0]).toBeLessThan(4);
  });

  it('takes its time on the moon, and gets there', () => {
    const at = (moon: boolean) => wheel(run(started([wire('a', ...W), gondola('t', [1.6, on(W, 1.6)])], { moon }), 2))[0];
    expect(at(true)).toBeGreaterThan(1.8);
    expect(at(true)).toBeLessThan(at(false) - 0.5);
  });

  it('runs along the reflection of a line', () => {
    const g = board([wire('a', [0.6, 10], [1.4, 9.8]), wire('b', [9.4, 10], [8.6, 9.8]), gondola('t', [7.6, 9.6])], { mirror: true });
    g.drawShape([[1.4, 9.8], [4, 9]]);
    expect(g.zip!.hung).toHaveLength(2);
    expect(cart(g).ride).not.toBeNull();
  });

  it('falls when its line burns or vanishes', () => {
    const pieces = [wire('a', [0.6, 9], [1.2, 9]), wire('b', [9.4, 9], [8.8, 9]), gondola('t', [5, 9])];
    const gone = board(pieces, { ink: 'vanish' });
    ink(gone, 'vanish', [[1.2, 9], [8.8, 9]]);
    run(gone, 12);
    expect(wheel(gone)[1]).toBeLessThan(3);
    const burnt = board([...pieces, { id: 'fire', shape: { kind: 'box', w: 0.8, h: 0.4 }, x: 7.4, y: 8.6, fixed: true, fire: true }]);
    burnt.drawShape([[1.2, 9], [8.8, 9]]);
    run(burnt, 25);
    expect(wheel(burnt)[1]).toBeLessThan(3);
  });

  it('makes a gate wait, as it can\u2019t be lifted off its wire', () => {
    const g = started([
      wire('a', [9.4, 6], [0.6, 6]), gondola('t', [4, 6]), slab('gate', 4, 2.6, 2, 0.3, { gate: { to: [4, 6] } }),
      slab('button', 8, 0.2, 1.4, 0.4, { button: { opens: 'gate' } }), { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 8, y: 1, metal: true },
    ]);
    run(g, 6);
    expect(g.body('gate')!.getPosition().y).toBeGreaterThan(2.9);
    expect(g.body('gate')!.getPosition().y).toBeLessThan(4);
    expect(wheel(g)[1]).toBeCloseTo(6, 1);
  });

  it('is butted along by a goat', () => {
    const goat: PieceDef = { id: 'goat', shape: { kind: 'goat', w: 1.6 }, x: 3.4, y: 0.68, fixed: true, butts: 10 };
    const g = started([wire('a', [9.4, 2.4], [0.6, 2.4]), gondola('t', [5.15, 2.4]), goat]);
    run(g, 5);
    expect(wheel(g)[0]).toBeGreaterThan(6.4);
  });

  it('is pulled along by a rope tied to it, with a weight on its other end', () => {
    const g = board([wire('a', [9.4, 9], [0.6, 9]), gondola('t', [3, 9]), slab('peg', 6, 7.6, 0.4, 0.4), { id: 'ball', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 7.4, y: 6, metal: true }], { ink: 'rope' });
    g.inkPick = 'rope';
    g.drawShape([[7.4, 6.45], [7.2, 8], [6, 8.2], [3.86, 7.6]]);
    run(g, 3);
    expect(wheel(g)[0]).toBeGreaterThan(3.8);
  });
});

describe('the attempt', () => {
  it('comes out the same every time, after an undo and in a replay', () => {
    const level = ZIP_LEVELS.find((l) => l.id === 'zip-boss')!;
    const play = () => {
      const g = new Attempt(level);
      for (const { points } of ZIP_SOLUTIONS['zip-boss']) {
        g.drawShape(points);
        for (let i = 0; i < 40; i++) g.step();
      }
      return g;
    };
    const end = (g: Game) => {
      for (let i = 0; i < 1200 && g.status === 'running'; i++) g.step();
      return `${g.status} ${g.time} ${JSON.stringify(g.pieces.map((p) => [p.body.getPosition(), p.body.getAngle()]))}`;
    };
    const first = play();
    const said = end(first);
    expect(said).toMatch(/^won/);
    expect(end(play())).toBe(said);
    // Take the second line back a second later, and draw it again.
    const later = play();
    run(later, 1);
    const undone = new Rewinder().undo(later)!;
    expect(undone.zip!.gondolas.every((q) => q.ride)).toBe(true);
    undone.waiting = false;
    undone.drawShape(ZIP_SOLUTIONS['zip-boss'][1].points);
    expect(end(undone)).toBe(said);
    const again = new Playback(first);
    for (let i = 0; i < 4000 && again.status !== 'won'; i++) again.advance(1 / 60);
    expect(again.time).toBe(first.time);
  });

  it('goes on in free play when the board changes under it', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [wire('a', [0.6, 10], [3.6, 9.2]), wire('b', [9.4, 9], [6.4, 9.1]), gondola('t', [1.7, 9.7]), hen(8, 1)] }, lines: [] });
    g.go();
    g.drawShape([[3.6, 9.2], [6.4, 9.1]]);
    run(g, 1.8);
    expect(g.zip!.hung).toHaveLength(2);
    expect(cart(g).run).toBeGreaterThan(1);
    const now = g.board();
    const next = g.changed({ now, next: setPiece(now, 'hen', (p) => ({ ...p, x: p.x + 0.1 })) });
    expect(next.zip!.hung).toHaveLength(2);
    expect(wheel(next)[0]).toBeCloseTo(wheel(g)[0], 2);
    expect(cart(next).ride).not.toBeNull();
    expect(cart(next).run).toBe(cart(g).run);
    run(next, 3);
    expect(wheel(next)[0]).toBeGreaterThan(wheel(g)[0] + 1);
    expect(wheel(next)[1]).toBeGreaterThan(8.8);
  });
});

it('a screen reader is told what runs where', () => {
  expect(describeZip(board([wire('a', [1, 9], [5, 8]), gondola('t', [2, 8.8])]).zip!)).toMatch(/A wire runs.*hook.*A gondola.*downhill/);
});

it('boards without either have none of it', () => {
  expect(board([hen(1, 1)]).zip).toBeNull();
});

describe('the levels', () => {
  it.each(ZIP_LEVELS.map((l) => [l.id, l] as const))('%s needs the line to be on its hooks, or something else than a dot', (id, level) => {
    const script = ZIP_SOLUTIONS[id];
    expect(replay(level, script).game.status).toBe('won');
    expect(replay(level, [{ at: 0, points: DOT }], 12).game.status).not.toBe('won');
    // The same line a little lower down, out of reach.
    if (id !== 'zip-push') expect(replay(level, script.map((s) => ({ ...s, points: s.points.map(([x, y]): Vec => [x + 0.3, y - 0.4]) })), 12).game.status).not.toBe('won');
  });
});

describe('the cost', () => {
  const cost = (g: Game) => {
    const watch = stopwatch();
    for (let i = 0; i < 4; i++) watch.time(() => run(g, 1.5));
    return watch.best / 90;
  };

  it('is small on a scribble with many corners, wedged, and with three on one rope', () => {
    const hooks = [wire('a', [0.6, 10], [1.2, 10]), wire('b', [9.4, 10], [8.8, 10])];
    const scribble = board([...hooks, gondola('t', [5, 9.8])]);
    scribble.drawShape([[1.2, 10], ...zigzag(1.4, 8.6, 9.4, 10, 60), [8.8, 10]]);
    expect(cost(scribble)).toBeLessThan(1);

    const wedged = started([wire('a', [0.6, 10], [9, 6]), gondola('t', [2, 9.33]), slab('s', 5, 6, 0.4, 3), { id: 'ball', shape: { kind: 'ball', r: 0.7 }, x: 2, y: 10.6, metal: true }]);
    expect(cost(wedged)).toBeLessThan(1);

    const roped = board([...hooks, ...[3, 5, 7].map((x) => gondola(`t${x}`, [x, 9.8]))], { ink: 'rope' });
    ink(roped, 'rope', [[1.2, 10], [5, 9.6], [8.8, 10]]);
    expect(roped.zip!.gondolas.every((g) => g.ride)).toBe(true);
    expect(cost(roped)).toBeLessThan(2);
  });
});

it('speeds stay sane in the thick of it', () => {
  const g = started([wire('a', [0.6, 10], [9, 6]), gondola('t', [2, 9.33]), gondola('u', [4, 8.4]), slab('s', 7, 6, 0.4, 3), hen(2, 7.9), { id: 'ball', shape: { kind: 'ball', r: 0.8 }, x: 3, y: 11, metal: true, density: 8 }]);
  let most = 0;
  run(g, 6, () => (most = Math.max(most, speed(g), speed(g, 1))));
  expect(most).toBeLessThan(12);
});
