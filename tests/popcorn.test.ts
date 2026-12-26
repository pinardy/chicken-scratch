import { describe, expect, it } from 'vitest';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { Game } from '../src/game/engine';
import { BURNS, PUFF, describePopcorn } from '../src/game/popcorn';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const corn = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.25 }, x, y, skin: 'kernel', density: 0.8, pops: 1, ...more });
const popped = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ ...corn(id, x, y, more), pops: undefined, shape: { kind: 'ball', r: 0.5 }, density: 0.2 });
const fire = (x: number, y = 0.2, w = 1): PieceDef => box('fire', x, y, w, 0.4, { fire: true });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const egg = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x, y, skin: 'egg', fragile: 5, ...more });
/** A pot over a fire, `w` wide inside, with this many kernels in it. */
const pot = (n: number, w: number, h: number, pops = 1): PieceDef[] => [
  fire(5, 0.8, w), box('bottom', 5, 1.5, w + 0.4, 0.2), box('left', 4.9 - w / 2, 1.5 + h / 2, 0.2, h), box('right', 5.1 + w / 2, 1.5 + h / 2, 0.2, h),
  ...Array.from({ length: n }, (_, i) => {
    const per = Math.floor(w / 0.52);
    return corn(`k${i}`, 5 - w / 2 + 0.26 + (i % per) * 0.52, 1.86 + Math.floor(i / per) * 0.51, { pops });
  }),
];
const go = (pieces: PieceDef[], extra?: Partial<LevelDef>): Game => {
  const g = board(pieces, extra);
  g.drawShape([[9.8, 13.6]]);
  return g;
};
const at = (g: Game, id: string) => g.pieces.find((p) => p.def.id === id)!;
const pos = (g: Game, id: string) => at(g, id).body.getPosition();
const size = (g: Game, id: string) => at(g, id).body.getFixtureList()!.getShape().getRadius();
const isPopped = (g: Game, id = 'k') => g.check({ type: 'popped', a: id });
/** The fastest that anything on the board is. */
const fastest = (g: Game) => Math.max(...g.pieces.map((p) => (p.body.isActive() && p.body.isDynamic() ? p.body.getLinearVelocity().length() : 0)));

describe('kernels', () => {
  it('pop after their time near a fire, all told, and stay twice as wide', () => {
    const g = go([corn('k', 1.9, 0.25), fire(3.2)]);
    run(g, 0.95);
    expect(isPopped(g)).toBe(false);
    expect(g.isMoving()).toBe(true);
    run(g, 0.4);
    expect(isPopped(g)).toBe(true);
    expect(size(g, 'k')).toBeCloseTo(0.25 * PUFF, 5);
    expect(at(g, 'k').body.getMass()).toBeCloseTo(0.8 * Math.PI * 0.25 ** 2, 5);
    expect(g.popcorn!.bursting).toBe(true);
    run(g, 8);
    expect(isPopped(g)).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('wait for as long as it is cold, and keep the heat they have had', () => {
    const g = go([corn('k', 3, 0.25), fire(6)]);
    run(g, 4);
    expect(g.popcorn!.kernels[0].heated).toBe(0);
    const k = at(g, 'k').body;
    k.setPosition({ x: 4.9, y: 0.25 });
    run(g, 0.5);
    k.setPosition({ x: 2, y: 0.25 });
    run(g, 3);
    expect(isPopped(g)).toBe(false);
    k.setPosition({ x: 4.9, y: 0.25 });
    run(g, 0.7);
    expect(isPopped(g)).toBe(true);
  });

  it('jump away from the fire, whichever side it is on, and straight up over it', () => {
    const side = (x: number) => {
      const g = go([corn('k', x, 0.25), fire(5)]);
      run(g, 1.3);
      return pos(g, 'k').x - x;
    };
    expect(side(4)).toBeLessThan(-0.2);
    expect(side(6)).toBeCloseTo(-side(4), 2);
    const g = go([corn('k', 5, 1.25), box('shelf', 5, 0.9, 2, 0.2), fire(5)]);
    let top = 0;
    run(g, 3, () => (top = Math.max(top, pos(g, 'k').y)));
    expect(top).toBeGreaterThan(1.8);
    expect(top).toBeLessThan(2.4);
    expect(pos(g, 'k').x).toBeCloseTo(5, 1);
  });

  it('give a hen on top a hop, and no more than that', () => {
    const g = go([corn('k', 5, 1.25), box('shelf', 5, 0.9, 1.6, 0.2), box('l', 4.4, 2, 0.2, 2), box('r', 5.6, 2, 0.2, 2), fire(5), hen(5, 1.95)]);
    let top = 0;
    run(g, 5, () => (top = Math.max(top, pos(g, 'hen').y)));
    expect(top).toBeGreaterThan(2.4);
    expect(top).toBeLessThan(3.2);
    expect(pos(g, 'hen').y).toBeCloseTo(2.45, 1);
  });

  it('are held together by honey', () => {
    const g = board([corn('k', 5, 1.25), box('shelf', 5, 0.9, 1.6, 0.2), fire(5)], { ink: 'honey' });
    expect(g.drawShape([[4.4, 1.6], [5.6, 1.6]])).toBe(true);
    run(g, 2);
    expect(g.honey!.welds.length).toBeGreaterThan(0);
    expect(isPopped(g)).toBe(false);
    expect(g.popcorn!.isBound(g.popcorn!.kernels[0])).toBe(true);
  });

  it('stay raw under water, and float once they have popped', () => {
    const water = [{ x: 0, y: 0, w: 10, h: 2 }];
    const wet = go([corn('k', 5, 0.25), fire(5, 2.4)], { water });
    run(wet, 4);
    expect(isPopped(wet)).toBe(false);
    const g = go([popped('p', 4, 3)], { water });
    run(g, 8);
    expect(pos(g, 'p').y).toBeGreaterThan(2);
  });

  it('burn as popcorn, but not before', () => {
    const g = go([corn('k', 4.2, 0.25, { pops: 3 }), fire(5)]);
    run(g, 2.9);
    expect(g.check({ type: 'burning', a: 'k' })).toBe(false);
    const p = go([popped('p', 4, 0.5), fire(5)]);
    run(p, 1);
    expect(p.check({ type: 'burning', a: 'p' })).toBe(true);
    run(p, BURNS + 1);
    expect(p.check({ type: 'burnt', a: 'p' })).toBe(true);
  });

  it('catch an egg as popcorn, but not as kernels', () => {
    const drop = (k: PieceDef) => {
      const g = go([box('l', 4.3, 0.5, 0.2, 1), box('r', 5.7, 0.5, 0.2, 1), k, egg(5, 7)]);
      run(g, 4);
      return g.status;
    };
    expect(drop(corn('k', 5, 0.25))).toBe('lost');
    expect(drop(popped('k', 5, 0.5))).toBe('running');
  });

  it('are what the pig likes, once popped', () => {
    const pig: PieceDef = { id: 'pig', shape: { kind: 'pig', w: 1.6 }, x: 6.5, y: 0.7, density: 1, trots: 1.2, faces: 'left' };
    const g = go([popped('k', 4, 0.5), pig]);
    run(g, 12);
    expect(g.check({ type: 'eaten', a: 'k' })).toBe(true);
    const raw = go([corn('k', 4, 0.25), pig]);
    run(raw, 6);
    expect(raw.check({ type: 'eaten', a: 'k' })).toBe(false);
  });

  it('jump against their weight on the moon and upside down', () => {
    const g = go([corn('k', 5, 9.75), box('shelf', 5, 10.1, 3, 0.2), fire(6.3, 9.8)], { upside: [{ x: 0, y: 5, w: 10, h: 9 }] });
    run(g, 0.9);
    const was = pos(g, 'k').y;
    let low = was;
    run(g, 0.8, () => (low = Math.min(low, pos(g, 'k').y)));
    expect(isPopped(g)).toBe(true);
    expect(low).toBeLessThan(was - 0.3);
    const top = (moon?: boolean) => {
      const m = go([corn('k', 5, 1.25), box('shelf', 5, 0.9, 2, 0.2), fire(5)], { moon });
      let y = 0;
      run(m, 4, () => (y = Math.max(y, pos(m, 'k').y)));
      return y;
    };
    expect(top(true)).toBeGreaterThan(top() + 0.5);
  });

  it('pop at once when lightning strikes, and in the glow of a coal or a burning line', () => {
    const g = go([corn('k', 5, 0.25, { pops: 9 }), fire(8)]);
    run(g, 0.5);
    g.popcorn!.strike(at(g, 'k').body);
    run(g, 0.1);
    expect(isPopped(g)).toBe(true);
    const coal = go([corn('k', 5, 0.25), { id: 'coal', shape: { kind: 'ball', r: 0.3 }, x: 5.8, y: 0.3, fire: true }]);
    run(coal, 1.3);
    expect(isPopped(coal)).toBe(true);
    const fuse = board([corn('k', 5, 0.25, { pops: 0.5 }), fire(2)]);
    fuse.drawShape([[2, 0.9], [4.6, 0.4]]);
    run(fuse, 6);
    expect(isPopped(fuse)).toBe(true);
  });

  it('go down a burrow at any size', () => {
    const hole = (id: string, x: number, to: string): PieceDef => box(id, x, 0.2, 1.4, 0.4, { burrow: { to } });
    const g = board([popped('p', 3, 1.2), hole('in', 3, 'out'), hole('out', 7, 'in')]);
    g.drawShape([[9.8, 13.6]]);
    run(g, 6);
    expect(Number.isFinite(pos(g, 'p').x)).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('say what they are to a screen reader', () => {
    expect(describePopcorn(board([corn('a', 2, 1), corn('b', 3, 1, { pops: 2 }), popped('c', 5, 1), fire(8)]).popcorn!)).toMatch(/2 kernels.*1 to 2 seconds.*There is a piece of popcorn/);
  });

  it('are no different on a board with a rope', () => {
    const g = go([corn('k', 1.9, 0.25), fire(3.2)], { ink: 'rope' });
    run(g, 0.95);
    expect(isPopped(g)).toBe(false);
    run(g, 0.4);
    expect(isPopped(g)).toBe(true);
    expect(size(g, 'k')).toBeCloseTo(0.5, 3);
  });
});

describe('a crowd of them', () => {
  /** Nothing gets anywhere it can't have got to, nothing goes off like a shot, and in the end all is still. */
  const watch = (g: Game, seconds: number, ok: (p: { x: number; y: number }) => boolean = () => true) => {
    let top = 0;
    let slow = 0;
    const began = performance.now();
    run(g, seconds, () => {
      top = Math.max(top, fastest(g));
      for (const k of g.popcorn!.kernels) {
        const p = k.body.getPosition();
        const r = k.body.getFixtureList()!.getShape().getRadius();
        if (k.body.isActive() && !(p.x > r - 0.06 && p.x < 10.06 - r && p.y > r - 0.06 && ok(p))) slow++;
      }
    });
    expect(slow).toBe(0);
    expect(top).toBeLessThan(13);
    // On average, and with a lot of room for a busy computer.
    expect((performance.now() - began) / (seconds * 60)).toBeLessThan(3);
    expect(g.isMoving()).toBe(false);
  };

  it('spills over the rim of a narrow basket', () => {
    const g = go(pot(12, 1.7, 2.6));
    watch(g, 22);
    // Those on top may be thrown clear before they are hot enough.
    expect(g.popcorn!.count.corns).toBeGreaterThan(7);
    expect(g.pieces.filter((p) => p.def.skin === 'kernel' && p.body.getPosition().y < 1).length).toBeGreaterThan(0);
  });

  it('lifts a lid with a hen on it, and stays under a heavy one', () => {
    const lid = (h: number, density: number) => {
      const g = go([...pot(8, 2.2, 3), box('lid', 5, 2.75 + h / 2, 2.1, h, { fixed: false, density }), hen(5, 3.25 + h)]);
      const was = pos(g, 'lid').y;
      watch(g, 20);
      return pos(g, 'lid').y - was;
    };
    expect(lid(0.2, 0.5)).toBeGreaterThan(0.3);
    expect(lid(1.2, 4)).toBeLessThan(0.6);
  });

  it('stays in a closed pot, and doesn’t shake there', () => {
    for (const w of [1.1, 1.7, 2.6]) {
      const g = go([...pot(Math.min(12, Math.floor(w / 0.52) * 3), w, 2), box('top', 5, 3.6, w + 0.4, 0.2)]);
      watch(g, 20, ({ x, y }) => Math.abs(x - 5) < w / 2 && y > 1.6 && y < 3.5);
    }
  });

  it('bursts the weakest wall of a full room, but not of one with room to spare', () => {
    const room = (n: number) => {
      const g = go([
        fire(5, 0.8, 4), box('floor1', 5, 1.5, 5, 0.2), box('roof', 5, 2.85, 5, 0.2), box('left', 2.6, 2.17, 0.2, 1.15), box('pane', 7.4, 2.17, 0.15, 1.15, { skin: 'glass', breaks: 9 }),
        ...Array.from({ length: n }, (_, i) => corn(`k${i}`, 6.3 - i * 0.52, 1.86)),
      ]);
      watch(g, 24);
      return g.check({ type: 'broken', a: 'pane' });
    };
    expect(room(3)).toBe(false);
    expect(room(6)).toBe(true);
  });

  it('settles in a corner', () => {
    const g = go([...[0, 1, 2, 3, 4, 5].map((i) => corn(`k${i}`, 0.26 + (i % 3) * 0.52, 0.25 + Math.floor(i / 3) * 0.51)), fire(2.6)]);
    watch(g, 25);
  });

  it('breaks no egg right next to it', () => {
    const g = go([box('l', 3.6, 0.5, 0.2, 1), corn('k', 4, 0.25), egg(4.62, 0.35, { hatches: 6 }), box('r', 5.1, 0.5, 0.2, 1), fire(5.7)]);
    run(g, 5);
    expect(isPopped(g)).toBe(true);
    expect(g.status).toBe('running');
  });
});

describe('undo and replay', () => {
  const level = bare(pot(8, 2.2, 2.4, 1.5));
  const trace = (g: Game) => g.pieces.map((p) => [p.body.getPosition().x, p.body.getPosition().y, p.def.shape.kind === 'ball' && p.def.shape.r]);

  it('makes a kernel of it again', () => {
    let g = new Attempt(level);
    g.drawShape([[9.8, 13.6]]);
    run(g, 1.4);
    const before = trace(g);
    g.drawShape([[4, 8], [6, 8]]);
    run(g, 3);
    expect(isPopped(g, 'k0')).toBe(true);
    const after = trace(g);
    g = new Rewinder().undo(g)!;
    expect(trace(g)).toEqual(before);
    expect(isPopped(g, 'k0')).toBe(false);
    g.start();
    g.drawShape([[4, 8], [6, 8]]);
    run(g, 3);
    expect(trace(g)).toEqual(after);
  });

  it('goes the same way every time', () => {
    const once = () => trace(run(go(level.pieces), 6));
    expect(once()).toEqual(once());
  });
});

describe('elsewhere', () => {
  it('goes on in free play with what has popped, and keeps it that way', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [corn('k', 3, 0.25), corn('cold', 8.5, 0.25), fire(4.3)] }, lines: [] });
    g.go();
    run(g, 3);
    expect(isPopped(g)).toBe(true);
    const sizes = (f: Game) => f.pieces.filter((p) => p.def.skin === 'kernel').map((p) => p.body.getFixtureList()!.getShape().getRadius());
    const now = g.board();
    const next = g.changed({ now, next: { ...now, pieces: [...now.pieces, hen(7, 5)] } });
    expect(sizes(next)).toEqual([expect.closeTo(0.5, 5), 0.25]);
    expect(isPopped(next)).toBe(true);
    // And it is saved as what it is by now.
    const saved = cleanLevel(next.board(), { draft: true })!;
    expect(saved.pieces.map((p) => [p.skin, p.pops])).toContainEqual(['kernel', undefined]);
  });

  it('is kept by the editor, popped or not', () => {
    const level = { ...bare([corn('k', 3, 1), popped('p', 5, 1), fire(8)]), id: 'my-1', win: [{ type: 'popped', a: 'k' }] };
    const [k, p] = cleanLevel(level)!.pieces;
    expect(k).toMatchObject({ skin: 'kernel', pops: 1 });
    expect(p.skin).toBe('kernel');
    expect(p.pops).toBeUndefined();
  });
});
