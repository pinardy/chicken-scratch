import { describe, expect, it } from 'vitest';
import { goesBothWays, leadTo, setBothWays } from '../src/editor/burrowLinks';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { addPiece, duplicate, finish, moveTo, remove, starter } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank, canTurn, putIn, turned } from '../src/free/toys';
import { burrowSigns, describeBurrows } from '../src/game/burrows';
import { Game } from '../src/game/engine';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { loop, zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[9.8, 0.2]];

const hole = (id: string, to: string | undefined, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id, shape: { kind: 'box', w: 1.6, h: 0.7 }, x, y, fixed: true, burrow: to ? { to } : {}, ...more,
});
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more,
});
/** From the floor on the left to the right wall, facing left. */
const toWall = [hole('a', 'b', 3, 0.35), hole('b', undefined, 9.65, 6, { angle: 90 })];

const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity();
const start = (pieces: PieceDef[], extra?: Partial<LevelDef>) => {
  const g = board(pieces, extra);
  expect(g.drawShape(DOT)).toBe(true);
  return g;
};
/** Run until something has gone through this many times. */
const until = (g: Game, count: number, seconds = 10) => {
  for (let i = 0; i < seconds * 60 && g.burrows!.count < count; i++) g.step();
  expect(g.burrows!.count).toBe(count);
  return g;
};

describe('going through a burrow', () => {
  it('turns a fall into a flight just as fast, and keeps the spin', () => {
    const g = start([...toWall, hen(3, 7)]);
    g.body('hen')!.setAngularVelocity(3);
    let [before, spin] = [0, 0];
    for (let i = 0; i < 300 && !g.burrows!.count; i++) {
      [before, spin] = [speed(g).length(), g.body('hen')!.getAngularVelocity()];
      g.step();
    }
    expect(speed(g).x).toBeLessThan(-10);
    // Gravity has had one step to work on it.
    expect(speed(g).x).toBeCloseTo(-before, 1);
    expect(Math.abs(speed(g).y)).toBeLessThan(0.2);
    expect(g.body('hen')!.getAngularVelocity()).toBeCloseTo(spin, 1);
    expect(at(g).x).toBeGreaterThan(8);
  });

  it('jumps without a streak across the board: the frame before is at the far end as well', () => {
    const g = start([...toWall, hen(3, 7)]);
    until(g, 1);
    const { prev } = g.pieces.find((p) => p.def.id === 'hen')!;
    expect(Math.hypot(prev.x - at(g).x, prev.y - at(g).y)).toBeLessThan(0.3);
    const line = board(toWall);
    line.drawShape([[2.7, 6], [3.3, 6]]);
    until(line, 1);
    const { prev: was, body } = line.drawn[0];
    expect(Math.hypot(was.x - body.getPosition().x, was.y - body.getPosition().y)).toBeLessThan(0.3);
  });

  it('lets a drift drift on, between two holes in the ground', () => {
    const g = start([hole('a', 'b', 3, 0.35), hole('b', undefined, 7, 0.35), hen(2.7, 5)]);
    g.body('hen')!.setLinearVelocity({ x: 0.6, y: 0 });
    until(g, 1);
    expect(speed(g).x).toBeCloseTo(0.6, 1);
    expect(speed(g).y).toBeGreaterThan(7);
  });

  it('takes what fits, and stops what is wider than the hole', () => {
    // The hole is 1.3 m wide.
    for (const [points, goes] of [
      [[[2.5, 5], [3.5, 5]], true],
      [[[2.2, 5], [3.8, 5]], false],
      [[[3, 4], [3, 6.5]], false],
      [[[3, 5]], true],
      [loop(3, 5, 0.4), true],
      [loop(3, 5, 0.9), false],
    ] as Array<[Vec[], boolean]>) {
      const g = board(toWall);
      expect(g.drawShape(points)).toBe(true);
      run(g, 3);
      expect(g.burrows!.count > 0, JSON.stringify(points)).toBe(goes);
      if (!goes) expect(g.drawn[0].body.getPosition().y).toBeGreaterThan(0.7);
    }
    const small = start([hole('a', 'b', 3, 0.35), hole('b', undefined, 7, 3, { shape: { kind: 'box', w: 0.8, h: 0.7 } }), hen(3, 4)]);
    run(small, 3);
    // It has to fit the way out as well.
    expect(small.burrows!.count).toBe(0);
    expect(at(small).y).toBeCloseTo(1.15, 1);
  });

  it('sends chicks, eggs and small crates through as well', () => {
    for (const p of [hen(3, 5, { shape: { kind: 'ball', r: 0.28 } }), hen(3, 5, { shape: { kind: 'box', w: 0.8, h: 0.8 }, skin: 'hay' })]) {
      expect(run(start([...toWall, p]), 2).burrows!.count).toBe(1);
    }
  });

  it('never takes anything pinned, pivoted or tied', () => {
    const post: PieceDef = { id: 'post', shape: { kind: 'box', w: 0.3, h: 0.3 }, x: 3, y: 4, fixed: true };
    const g = board([...toWall, post], { inks: ['rope'] });
    expect(g.drawShape([[3, 4], [3, 3], [3.4, 1.2]])).toBe(true);
    run(g, 3);
    expect(g.burrows!.count).toBe(0);
    const hung = board([...toWall, hen(3, 1.3, { pivot: [3, 1.6] })]);
    hung.drawShape(DOT);
    run(hung, 2);
    expect(hung.burrows!.count).toBe(0);
  });

  it('works on boards with rope, where a step comes in three parts', () => {
    const [plain, roped] = [start([...toWall, hen(3, 7)]), start([...toWall, hen(3, 7)], { inks: ['normal', 'rope'] })];
    for (const g of [plain, roped]) until(g, 1);
    expect(speed(roped).x).toBeCloseTo(speed(plain).x, 0);
  });

  it('is no knock for an egg', () => {
    const egg = hen(3, 9, { id: 'egg', skin: 'egg', shape: { kind: 'ball', r: 0.35 }, fragile: 3 });
    const g = start([hole('a', 'b', 3, 0.35), hole('b', undefined, 6, 0.35), egg]);
    until(g, 1);
    run(g, 0.5);
    expect(g.eggs!.eggs[0].worst).toBeLessThan(0.2);
    expect(g.status).toBe('running');
  });
});

describe('when it does not go in', () => {
  it('is solid ground if it leads nowhere, or to something that is gone', () => {
    for (const to of [undefined, 'nobody', 'a']) {
      const g = run(start([hole('a', to, 3, 0.35), hen(3, 5)]), 4);
      expect(g.burrows!.count).toBe(0);
      expect(at(g).y).toBeCloseTo(1.15, 1);
    }
  });

  it('waits until there is room at the other end', () => {
    const lid: PieceDef = { id: 'lid', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 7, y: 1.1 };
    const g = start([hole('a', 'b', 3, 0.35), hole('b', undefined, 7, 0.35), lid, hen(3, 3)]);
    run(g, 4);
    expect(g.burrows!.count).toBe(0);
    expect(at(g).y).toBeCloseTo(1.15, 1);
    // Asleep or not.
    g.body('lid')!.setPosition({ x: 9, y: 5 });
    run(g, 0.5);
    expect(g.burrows!.count).toBe(1);
    expect(at(g).x).toBeGreaterThan(6);
  });

  it('can be drawn over, but not through', () => {
    expect(board(toWall).drawShape([[2, 1], [4, 1]])).toBe(true);
    expect(board(toWall).drawShape([[3, 0.5]])).toBe(false);
  });
});

describe('coming to an end', () => {
  it('goes back and forth ever lower, and comes to rest', () => {
    const g = start([hole('a', 'b', 3, 0.35), hole('b', 'a', 7, 0.35), hen(3, 6)]);
    run(g, 12);
    expect(g.burrows!.count).toBeGreaterThan(1);
    expect(g.burrows!.count).toBeLessThan(6);
    expect(g.isMoving()).toBe(false);
    expect(at(g).y).toBeCloseTo(1.15, 1);
  });

  it('does not fall for ever between the ceiling and the floor', () => {
    const g = start([hole('a', 'b', 5, 0.35), hole('b', 'a', 5, 13.65, { angle: 180 }), hen(5, 6)]);
    run(g, 20);
    expect(g.burrows!.count).toBe(10);
    expect(g.isMoving()).toBe(false);
  });
});

describe('undo and replay', () => {
  const level = bare([hole('a', 'b', 3, 0.35), hole('b', 'a', 7, 0.35), hen(3, 9)]);
  const where = (g: Game) => [...g.pieces, ...g.drawn].map(({ body, prev }) => [body.getPosition().x, body.getPosition().y, body.getLinearVelocity().y, prev.y]);

  it('brings back a moment between two passages exactly', () => {
    const play = () => {
      const g = new Attempt(level);
      g.drawShape(DOT);
      run(g, 2.6);
      return g;
    };
    const [g, twin] = [play(), play()];
    expect(g.burrows!.count).toBeGreaterThan(0);
    expect(where(g)).toEqual(where(twin));
    const then = [where(g), g.burrows!.count];
    g.drawShape([[1, 12], [1.4, 12]]);
    run(g, 3);
    const back = new Rewinder().undo(g)!;
    expect([where(back), back.burrows!.count]).toEqual(then);
    back.waiting = false;
    expect(where(run(back, 4))).toEqual(where(run(twin, 4)));
  });
});

describe('signs', () => {
  const signs = (...pieces: PieceDef[]) => Object.fromEntries([...burrowSigns(pieces)].map(([id, { into, outOf }]) => [id, [into, outOf]]));

  it('gives a pair one sign, and every way out its own', () => {
    expect(signs(hole('a', 'b', 1, 1), hole('b', 'a', 2, 1), hole('c', 'd', 3, 1), hole('d', undefined, 4, 1))).toEqual({
      a: [0, 0], b: [0, 0], c: [1, null], d: [null, 1],
    });
    // Two holes to the same place carry the same sign, and joining a pair from outside changes nothing about it.
    expect(signs(hole('a', 'c', 1, 1), hole('b', 'c', 2, 1), hole('c', 'd', 3, 1), hole('d', 'c', 4, 1))).toEqual({
      a: [0, null], b: [0, null], c: [0, 0], d: [0, 0],
    });
  });

  it('does not change when the pieces are in another order', () => {
    const all = [hole('p1', 'p2', 1, 1), hole('p2', 'p1', 2, 1), hole('p3', 'p10', 3, 1), hole('p10', 'p3', 4, 1)];
    expect(signs(...all)).toEqual(signs(...[...all].reverse()));
  });

  it('are told about in words', () => {
    expect(describeBurrows(board([hole('a', 'b', 1, 1), hole('b', 'a', 4, 1)]).burrows!)).toContain('both ways');
    expect(describeBurrows(board(toWall).burrows!)).not.toContain('both ways');
    expect(describeBurrows(board([hole('a', undefined, 1, 1)]).burrows!)).toBe('');
  });
});

describe('building with burrows', () => {
  const add = (level: LevelDef) => {
    const made = addPiece(level, 'burrow')!;
    return { level: finish(level, made.level), sel: made.sel };
  };
  const toOf = (level: LevelDef, id: string) => level.pieces.find((p) => p.id === id)!.burrow!.to;

  it('joins them up two by two, and lets go of what is taken away', () => {
    const one = add(starter(1));
    expect(toOf(one.level, one.sel)).toBeUndefined();
    const two = add(one.level);
    expect(goesBothWays(two.level, one.sel)).toBe(true);
    const three = add(two.level);
    expect(toOf(three.level, three.sel)).toBeUndefined();
    const four = duplicate(three.level, three.sel)!;
    expect(goesBothWays(four.level, four.sel)).toBe(true);
    const gone = remove(four.level, one.sel).level;
    expect(toOf(gone, two.sel)).toBeUndefined();
    expect(cleanLevel(gone, { draft: true })).not.toBeNull();
    // And the next one finds it.
    const five = add(gone);
    expect(toOf(five.level, five.sel)).toBe(two.sel);
  });

  it('can be sent elsewhere, one way or both ways', () => {
    let { level } = add(add(add(starter(1)).level).level);
    const [a, b, c] = level.pieces.filter((p) => p.burrow).map((p) => p.id);
    level = leadTo(level, a, c);
    expect([a, b, c].map((id) => toOf(level, id))).toEqual([c, undefined, a]);
    level = setBothWays(level, a, false);
    expect([a, b, c].map((id) => toOf(level, id))).toEqual([c, undefined, undefined]);
    level = leadTo(setBothWays(level, a, true), b, c);
    // The one that is joined already stays as it was.
    expect([a, b, c].map((id) => toOf(level, id))).toEqual([c, c, a]);
    expect(toOf(leadTo(level, a), c)).toBeUndefined();
    const back = decodeLevel(encodeLevel(level), { draft: true });
    expect(back.ok && back.level.pieces.filter((p) => p.burrow).map((p) => p.burrow!.to !== undefined)).toEqual([true, true, true]);
  });
});

describe('burrows in free play', () => {
  const yard = (pieces: PieceDef[]) => {
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    return g;
  };

  it('work as soon as there are two, and after they have been moved and turned', () => {
    const one = putIn(blank(1), 'burrow', [3, 0.35])!;
    const two = putIn(one.level, 'burrow', [7, 0.35])!;
    let g = yard([...two.level.pieces, hen(3, 6)]);
    until(g, 1);
    expect(at(g).x).toBeGreaterThan(6);
    run(g, 0.3);
    // Pick up the one it came from, and put it under the hen as she comes down.
    const now = g.board();
    const next = moveTo(now, one.id, 8.5, 0.35);
    g = g.changed({ now, next });
    expect(g.burrows!.burrows.every((b) => b.to)).toBe(true);
    g = yard([...turnedTo(next, two.id), hen(8.5, 6, { id: 'other' })]);
    until(g, 1);
    expect(at(g, 'other').x).toBeLessThan(9);
    expect(canTurn(two.level.pieces[0])).toBe(true);
  });
  const turnedTo = (level: LevelDef, id: string) => level.pieces.filter((p) => p.burrow).map((p) => (p.id === id ? turned(turned(p, 1), 1) : p));

  it('go on just the same on a changed board', () => {
    const pieces = [hole('a', 'b', 3, 0.35), hole('b', 'a', 7, 0.35), hen(3, 9)];
    const [g, other] = [yard(pieces), yard(pieces)];
    for (const x of [g, other]) until(x, 1);
    let next = g;
    for (let i = 0; i < 40; i++) {
      run(next, 0.1);
      run(other, 0.1);
      next = next.copy();
    }
    expect(next.burrows!.count).toBe(other.burrows!.count);
    expect(at(next).y).toBeCloseTo(at(other).y, 6);
  });

  it('let a fall go on for ever, but not faster for ever', () => {
    const g = yard([hole('a', 'b', 5, 0.35), hole('b', 'a', 5, 13.65, { angle: 180 }), hen(5, 6)]);
    let top = 0;
    run(g, 20, () => (top = Math.max(top, speed(g).length())));
    expect(g.burrows!.count).toBeGreaterThan(12);
    expect(top).toBeLessThan(26);
  });

  it('leave alone what is held in the hand', () => {
    const g = yard([hole('a', 'b', 3, 0.35), hole('b', 'a', 7, 0.35), hen(3, 3)]);
    expect(g.grab(g.body('hen')!, [3, 3])).toBe(true);
    g.drag([3, 0.9]);
    run(g, 1);
    expect(g.burrows!.count).toBe(0);
    g.letGo();
    run(g, 1);
    expect(g.burrows!.count).toBe(1);
  });
});

it('carries a heavy scribble as well as a light one', () => {
  const g = board(toWall);
  expect(g.drawShape(zigzag(2.6, 3.4, 6, 6.8, 8))).toBe(true);
  until(g, 1);
  expect(g.drawn[0].body.getLinearVelocity().x).toBeLessThan(-8);
});
