import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { describeMushrooms } from '../src/game/mushrooms';
import { DOT_R, bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[9.8, 0.2]];

const patch = (mushroom: 'shrink' | 'grow', x: number, y: number, w = 2, h = 1, id = `${mushroom}${x}`): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, mushroom });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const wall = (id: string, x: number, y: number, w: number, h: number, angle = 0): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, angle, fixed: true });
const hay = (x: number, y: number, w = 1, h = 1): PieceDef => ({ id: 'hay', shape: { kind: 'box', w, h }, x, y, skin: 'hay' });

const start = (pieces: PieceDef[], extra?: Partial<LevelDef>) => {
  const g = board(pieces, extra);
  expect(g.drawShape(DOT)).toBe(true);
  return g;
};
const shape = (g: Game, id = 'hen') => g.pieces.find((p) => p.def.id === id)!.def.shape;
const radius = (g: Game, id = 'hen') => {
  const s = shape(g, id);
  const f = g.body(id)!.getFixtureList()!.getShape().getRadius();
  // What the painters go by and what the engine goes by are the same.
  expect(s.kind === 'ball' && s.r).toBeCloseTo(f, 9);
  return f;
};
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();

describe('one size up or down', () => {
  it('halves or doubles a hen, and her weight goes with her area', () => {
    for (const [kind, k] of [['shrink', 0.5], ['grow', 2]] as const) {
      const g = start([patch(kind, 3, 0.5), hen(3, 5)]);
      const mass = g.body('hen')!.getMass();
      run(g, 3);
      expect(radius(g)).toBeCloseTo(0.45 * k, 6);
      expect(g.body('hen')!.getMass()).toBeCloseTo(mass * k * k, 6);
      expect(at(g).y).toBeCloseTo(0.45 * k, 1);
      expect(g.mushrooms!.count).toEqual({ shrunk: k < 1 ? 1 : 0, swelled: k > 1 ? 1 : 0 });
      expect(g.isMoving()).toBe(false);
    }
  });

  it('makes a line twice as long, but no thicker', () => {
    const g = board([patch('grow', 3, 0.5)]);
    g.drawShape([[2, 3], [4, 3]]);
    const mass = g.drawn[0].body.getMass();
    run(g, 3);
    const [a, b] = g.drawn[0].points;
    expect(b[0] - a[0]).toBeCloseTo(4, 6);
    expect(g.drawn[0].body.getMass()).toBeCloseTo(2 * mass, 6);
    expect(g.drawn[0].body.getPosition().y).toBeCloseTo(0.08, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('makes a dot smaller and bigger all round', () => {
    for (const [kind, k] of [['shrink', 0.5], ['grow', 2]] as const) {
      const g = board([patch(kind, 3, 0.5)]);
      g.drawShape([[3, 3]]);
      run(g, 3);
      expect(g.drawn[0].body.getFixtureList()!.getShape().getRadius()).toBeCloseTo(DOT_R * k, 6);
    }
  });

  it('keeps the speed and the place of what flies through', () => {
    const [g, plain] = [start([patch('grow', 5, 8), hen(3, 8)]), start([hen(3, 8)])];
    for (const x of [g, plain]) {
      x.body('hen')!.setLinearVelocity({ x: 6, y: 2 });
      x.body('hen')!.setAngularVelocity(1);
      run(x, 0.6);
    }
    expect(radius(g)).toBeCloseTo(0.9, 6);
    expect(at(g).x).toBeCloseTo(at(plain).x, 2);
    expect(at(g).y).toBeCloseTo(at(plain).y, 2);
    expect(g.body('hen')!.getLinearVelocity().y).toBeCloseTo(plain.body('hen')!.getLinearVelocity().y, 6);
  });

  it('works once, and again only after it has been away', () => {
    const g = start([patch('grow', 3, 0.5), hen(3, 3, { shape: { kind: 'ball', r: 0.3 } })]);
    run(g, 5);
    expect(radius(g)).toBeCloseTo(0.6, 6);
    g.body('hen')!.setPosition({ x: 7, y: 4 });
    run(g, 0.2);
    g.body('hen')!.setPosition({ x: 3, y: 2 });
    run(g, 2);
    // Double is as big as it gets.
    expect(radius(g)).toBeCloseTo(0.6, 6);
    expect(g.mushrooms!.count.swelled).toBe(1);
  });

  it('goes from half to normal to double, a patch at a time', () => {
    const g = start([patch('shrink', 3, 10, 2, 0.6, 'a'), patch('grow', 3, 6, 2, 0.6, 'b'), patch('grow', 3, 1, 2, 0.6, 'c'), hen(3, 12)]);
    const sizes: number[] = [];
    run(g, 4, () => {
      if (!g.mushrooms!.busy) sizes.push(Math.round(radius(g) * 1000) / 1000);
    });
    expect([...new Set(sizes)]).toEqual([0.45, 0.225, 0.9]);
  });
});

describe('what it does to the rest of a piece', () => {
  it('takes a basket with its inside', () => {
    const cup: PieceDef = { id: 'cup', shape: { kind: 'cup', w: 2.4, h: 1.6, t: 0.2 }, x: 3, y: 2, skin: 'basket' };
    const g = start([patch('shrink', 3, 0.5, 3), cup, hen(3, 2)]);
    const { w } = g.zones.get('cup.inside')!;
    run(g, 3);
    expect(shape(g, 'cup')).toMatchObject({ w: expect.closeTo(1.2, 6), t: expect.closeTo(0.1, 6) });
    expect(g.zones.get('cup.inside')!.w).toBeCloseTo(w / 2, 6);
    expect(g.check({ type: 'inZone', a: 'hen', zone: 'cup.inside' })).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('goes by what a piece is at the time, whatever it was before', () => {
    // As when an egg hatches: another definition for the same piece, and another radius for the same shape.
    const g = start([patch('shrink', 3, 1.2, 2, 0.6), hen(3, 5)]);
    let swapped = false;
    run(g, 4, () => {
      if (swapped || at(g).y > 3) return;
      swapped = true;
      const p = g.pieces.find((x) => x.def.id === 'hen')!;
      p.def = { ...p.def, shape: { kind: 'ball', r: 0.36 }, skin: 'chick' };
      g.body('hen')!.getFixtureList()!.getShape().m_radius = 0.36;
      g.body('hen')!.resetMassData();
    });
    expect(swapped).toBe(true);
    expect(radius(g)).toBeCloseTo(0.18, 6);
    expect(g.pieces.find((x) => x.def.id === 'hen')!.def.skin).toBe('chick');
    expect(at(g).y).toBeCloseTo(0.18, 1);
  });

  it('presses a button that she was too light for', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 3, y: 0.25, fixed: true, button: { opens: 'gate', load: 8 } };
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 0.4, h: 2 }, x: 8, y: 1, fixed: true, gate: { to: [8, 4] } };
    const pressed = (more: PieceDef[]) => run(start([button, gate, hen(3, 5), wall('l', 1.8, 1, 0.2, 2), wall('r', 4.2, 1, 0.2, 2), ...more]), 3).gates!.buttons[0].down;
    expect(pressed([])).toBe(false);
    expect(pressed([patch('grow', 3, 3, 2, 0.4)])).toBe(true);
  });

  it('lets a small one down a hole that was too narrow for her', () => {
    const hole = (id: string, x: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w: 0.9, h: 0.7 }, x, y: 0.35, fixed: true, burrow: {}, ...more });
    const holes = [hole('in', 3, { burrow: { to: 'out' } }), hole('out', 7)];
    expect(run(start([...holes, hen(3, 6)]), 3).burrows!.count).toBe(0);
    expect(run(start([...holes, hen(3, 6), patch('shrink', 3, 4, 2, 0.4)]), 3).burrows!.count).toBe(1);
  });

  it('changes how much water something pushes aside', () => {
    const water = [{ x: 0, y: 0, w: 10, h: 4 }];
    const g = start([patch('grow', 3, 7, 2, 0.4), hen(3, 9)], { water });
    run(g, 8);
    const plain = run(start([hen(3, 9, { shape: { kind: 'ball', r: 0.9 } })], { water }), 8);
    expect(at(g).y).toBeCloseTo(at(plain).y, 1);
  });

  it('is no knock for an egg, not even one that something grows against', () => {
    const egg = hen(4.05, 0.35, { id: 'egg', skin: 'egg', fragile: 2, shape: { kind: 'ball', r: 0.35 } });
    const g = start([patch('grow', 3, 0.5, 1.2), hay(3, 0.5), egg, wall('stop', 4.6, 0.5, 0.3, 1)]);
    run(g, 4);
    expect(shape(g, 'hay')).toMatchObject({ w: expect.closeTo(2, 1) });
    expect(g.eggs!.eggs[0].worst).toBeLessThan(1);
    // The fall itself is 1.4 metres.
    const fell = (more: PieceDef[]) => run(start([{ ...egg, x: 3, y: 1.6, fragile: 8 }, ...more]), 3).eggs!.eggs[0].worst;
    expect(fell([patch('shrink', 3, 1, 2, 0.4)])).toBeLessThan(fell([]) + 0.1);
  });
});

describe('what it leaves alone', () => {
  it('is whatever is nailed down, on a pivot, pinned or tied', () => {
    const seesaw: PieceDef = { id: 'seesaw', shape: { kind: 'plank', w: 3, h: 0.2 }, x: 3, y: 0.8, pivot: [3, 0.8] };
    const g = start([patch('grow', 3, 0.6, 3), seesaw, wall('post', 4, 0.4, 0.3, 0.8), { ...hen(3, 0.6), fixed: true }]);
    run(g, 2);
    expect(g.mushrooms!.count).toEqual({ shrunk: 0, swelled: 0 });
    const roped = board([patch('grow', 3, 0.5, 3), wall('beam', 3, 4, 2, 0.3)], { inks: ['rope'] });
    expect(roped.drawShape([[3, 4], [3, 0.6]])).toBe(true);
    run(roped, 2);
    expect(roped.mushrooms!.count.swelled).toBe(0);
  });

  it('changes when it comes loose in the middle of the mushrooms', () => {
    const g = board([patch('shrink', 3, 5, 4, 2)], { pins: 1 });
    g.drawShape([[2, 5], [4, 5]]);
    expect(g.tapPin([3, 5])).toBe('pinned');
    g.start();
    run(g, 1);
    expect(g.mushrooms!.count.shrunk).toBe(0);
    g.world.destroyJoint(g.drawn[0].body.getJointList()!.joint!);
    run(g, 1);
    expect(g.mushrooms!.count.shrunk).toBe(1);
  });
});

/** The furthest that anything is inside something that is nailed down. */
function deepest(g: Game): number {
  let deep = 0;
  for (let c = g.world.getContactList(); c; c = c.getNext()) {
    const [a, b] = [c.getFixtureA(), c.getFixtureB()];
    if (!c.isTouching() || a.isSensor() || b.isSensor() || (a.getBody().isDynamic() && b.getBody().isDynamic())) continue;
    const m = c.getWorldManifold(null);
    for (let i = 0; m && i < c.getManifold().pointCount; i++) deep = Math.max(deep, -m.separations[i]);
  }
  return deep;
}
const fastest = (g: Game) => Math.max(...[...g.pieces, ...g.drawn].map(({ body }) => body.getLinearVelocity().length()));

describe('no room to grow', () => {
  /** Comes to rest where it is, in nothing, without having shot off anywhere. */
  const calm = (pieces: PieceDef[], line?: Vec[]) => {
    const g = start(pieces);
    if (line) expect(g.drawShape(line)).toBe(true);
    let [deep, fast] = [0, 0];
    run(g, 8, () => {
      deep = Math.max(deep, deepest(g));
      fast = Math.max(fast, fastest(g));
    });
    expect(deep).toBeLessThan(0.03);
    expect(fast).toBeLessThan(9.5);
    expect(g.isMoving()).toBe(false);
    return g;
  };
  const slot = (gap: number) => [wall('a', 3 - gap / 2 - 0.15, 1.5, 0.3, 3), wall('b', 3 + gap / 2 + 0.15, 1.5, 0.3, 3)];

  it('fills a gap that is too narrow, and gets out of the ground and the corners', () => {
    expect(radius(calm([patch('grow', 3, 0.5), hen(3, 2), ...slot(1.2)]))).toBeCloseTo(0.6, 1);
    const box = calm([patch('grow', 3, 0.5), hay(3, 0.5), ...slot(1.3), wall('lid', 3, 1.6, 3, 0.3)]);
    expect(shape(box, 'hay')).toMatchObject({ w: expect.closeTo(1.28, 1) });
    expect(shape(calm([patch('grow', 3, 0.5), hay(3, 0.5, 1.2), wall('lid', 3, 1.6, 3, 0.3)]), 'hay')).toMatchObject({ h: expect.closeTo(1.43, 1) });
    // From a corner there is only one way to go.
    const corner = calm([patch('grow', 1, 0.5), hen(0.46, 0.46)]);
    expect(radius(corner)).toBeCloseTo(0.9, 6);
    expect(at(corner).x).toBeGreaterThan(0.88);
  });

  it('gets bigger the moment there is room', () => {
    const lid: PieceDef = { id: 'lid', shape: { kind: 'box', w: 0.4, h: 3.4 }, x: 3.8, y: 1.75, fixed: true, gate: { to: [3.8, 6] } };
    const g = start([patch('grow', 3, 0.5, 1.4), hen(3, 0.6), wall('a', 2.2, 1.5, 0.3, 3), lid, { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 8, y: 0.25, fixed: true, button: { opens: 'lid', load: 1, stays: true } }]);
    run(g, 2);
    expect(radius(g)).toBeLessThan(0.7);
    g.drawShape(zigzag(7.6, 8.4, 2, 3, 6));
    run(g, 6);
    expect(radius(g)).toBeCloseTo(0.9, 6);
  });

  it('piles up in a basket, or falls out of it', () => {
    const cup: PieceDef = { id: 'cup', shape: { kind: 'cup', w: 3.4, h: 2.6, t: 0.2 }, x: 5, y: 1.3, skin: 'basket', fixed: true };
    const birds = [0, 1, 2, 3, 4, 5].map((i) => hen(4.2 + 0.95 * (i % 2), 3 + 1.1 * (i >> 1), { id: `h${i}` }));
    const g = start([patch('grow', 5, 1, 3, 1.6), cup, ...birds]);
    let deep = 0;
    run(g, 10, () => (deep = Math.max(deep, deepest(g))));
    expect(deep).toBeLessThan(0.08);
    expect(g.mushrooms!.count.swelled).toBeGreaterThan(2);
    for (const { body } of g.pieces) expect(body.getWorldCenter().y).toBeGreaterThan(0.4);
  });

  it('closes a basket around what is in it, and no further', () => {
    const cup: PieceDef = { id: 'cup', shape: { kind: 'cup', w: 2, h: 1.4, t: 0.15 }, x: 3, y: 0.75, skin: 'basket' };
    const iron: PieceDef = { id: 'iron', shape: { kind: 'box', w: 1.4, h: 1.1 }, x: 3, y: 0.75, density: 3 };
    // It is out of reach of the mushrooms.
    const g = calm([patch('shrink', 1.95, 0.4, 0.2, 0.8), cup, iron]);
    const s = shape(g, 'cup');
    expect(s.kind === 'cup' && s.w - 2 * s.t).toBeGreaterThan(1.38);
    expect(shape(g, 'iron')).toMatchObject({ w: 1.4 });
  });

  it('has room for long lines and tangles', () => {
    calm([patch('grow', 5, 0.5), ...slot(9)], [[3, 3], [7, 3.4]]);
    const g = calm([patch('grow', 3, 0.5, 3), ...slot(3)], zigzag(2, 4, 2, 4, 14));
    expect(g.mushrooms!.count.swelled).toBe(1);
  });
});

describe('halves', () => {
  it('of a line that was cut are as big as it was, and stay that way', () => {
    const snips: PieceDef = { id: 'snips', shape: { kind: 'box', w: 2.4, h: 0.8 }, x: 3, y: 3, angle: 90, fixed: true, snips: { every: 1 } };
    const g = start([patch('grow', 3, 3.2, 4, 2), snips, wall('shelf', 3, 2.9, 5, 0.1)]);
    g.drawShape([[2, 3.4], [4, 3.4]]);
    run(g, 6);
    const long = g.drawn.slice(1).flatMap((d) => bodiesOf(d).map((b) => b.getMass() / 0.16));
    expect(long.length).toBeGreaterThan(1);
    expect(long.reduce((a, b) => a + b)).toBeLessThan(4.3);
  });
});

describe('undo and replay', () => {
  const level = bare([patch('grow', 3, 0.5), patch('shrink', 7, 0.5), hen(3, 6), wall('slope', 5, 1.2, 4, 0.2, -10)]);
  const where = (g: Game) => [...g.pieces, ...g.drawn].map(({ body, prev }) => [body.getPosition().x, body.getPosition().y, body.getLinearVelocity().y, body.getMass(), prev.y]);

  it('brings back a moment in the middle of a change exactly', () => {
    const play = () => {
      const g = new Attempt(level);
      g.drawShape([[2.5, 4], [3.6, 4.4]]);
      for (let i = 0; i < 600 && !g.mushrooms!.busy; i++) g.step();
      run(g, 0.1);
      return g;
    };
    const [g, twin] = [play(), play()];
    expect(g.mushrooms!.busy).toBe(true);
    const then = where(g);
    expect(where(twin)).toEqual(then);
    g.drawShape([[1, 12], [1.4, 12]]);
    run(g, 3);
    const back = new Rewinder().undo(g)!;
    expect(where(back)).toEqual(then);
    back.waiting = false;
    expect(where(run(back, 4))).toEqual(where(run(twin, 4)));
  });
});

describe('mushrooms in free play', () => {
  const yard = (pieces: PieceDef[]) => {
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    return g;
  };

  it('go on just the same on a changed board', () => {
    const pieces = [patch('grow', 3, 0.5, 2.4), hen(3, 5), hay(3.4, 7), { ...hay(2.6, 8, 0.8, 0.6), id: 'more' }];
    const [g, other] = [yard(pieces), yard(pieces)];
    for (const x of [g, other]) x.drawShape([[2, 3], [4, 3]]);
    let next = g;
    for (let i = 0; i < 60; i++) {
      run(next, 0.05);
      run(other, 0.05);
      next = next.copy();
    }
    expect(next.mushrooms!.count).toEqual(other.mushrooms!.count);
    expect(radius(next)).toBeCloseTo(radius(other), 3);
    expect(next.drawn[0].points).toHaveLength(2);
    // And the board before the change is still what it was.
    const was = next.copy();
    const mass = was.drawn[0].body.getMass();
    run(next, 1);
    expect(was.drawn[0].body.getMass()).toBe(mass);
  });

  it('come in both kinds, by turns', () => {
    const one = putIn(blank(1), 'mushroom', [3, 0.5])!;
    const two = putIn(one.level, 'mushroom', [7, 0.5])!;
    expect(two.level.pieces.map((p) => p.mushroom)).toEqual(['shrink', 'grow']);
  });

  it('leave a board that can still be saved and shared', () => {
    const g = yard([patch('grow', 3, 0.5), hen(3, 5), { id: 'cup', shape: { kind: 'cup', w: 4, h: 3, t: 0.3 }, x: 3, y: 9, skin: 'basket' }]);
    run(g, 5);
    expect(cleanLevel(g.board(), { draft: true })).not.toBeNull();
    const there = decodeLevel(encodeLevel(g.board()), { draft: true });
    expect(there.ok && there.level.pieces).toHaveLength(3);
  });
});

it('are told about in words', () => {
  expect(describeMushrooms(board([patch('grow', 3, 1)]).mushrooms!)).toContain('twice as big');
  expect(describeMushrooms(board([patch('shrink', 3, 1)]).mushrooms!)).toContain('half as big');
  expect(describeMushrooms(board([patch('shrink', 3, 1), patch('grow', 7, 1)]).mushrooms!)).toContain('arrow down');
});

it('is quick, even with a big tangle wedged between walls', () => {
  // The quickest of several, as others may want the machine as well.
  const best = Array<number>(240).fill(Infinity);
  for (let k = 0; k < 6; k++) {
    const g = board([patch('grow', 3, 0.5, 3), wall('a', 1.3, 1.5, 0.3, 3), wall('b', 4.7, 1.5, 0.3, 3)]);
    g.drawShape(zigzag(1.8, 4.2, 2, 5, 30));
    for (let i = 0; i < best.length; i++) {
      const from = performance.now();
      g.step();
      best[i] = Math.min(best[i], performance.now() - from);
    }
  }
  expect(best.reduce((a, b) => a + b) / best.length).toBeLessThan(0.5);
});
