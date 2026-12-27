import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { KEYS_LEVELS } from '../src/game/chapters/keys';
import type { Game } from '../src/game/engine';
import { KEY_SIGNS, describeKeys, keyParts, keyPlan } from '../src/game/keys';
import { KEYS_SOLUTIONS } from '../src/game/solutions/keys';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const ball = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.4 }, x, y, ...more });
const fixed = { fixed: true };
const door = (x = 5, y = 1, sign = 1) => box('door', x, y, 0.6, 2, { fixed: true, locked: sign });
const cage = (x = 5, y = 6, sign = 1) => box('cage', x, y, 2, 2, { fixed: true, cage: sign });
const open = (g: Game, id: string) => g.check({ type: 'unlocked', a: id });
const at = (g: Game, id: string): Vec => [g.body(id)!.getPosition().x, g.body(id)!.getPosition().y];
/** Something far away to draw, which sets things going. */
const off: Vec[] = [[0.3, 13], [0.6, 13]];
const go = (g: Game, seconds: number, each?: () => void) => {
  g.drawShape(off);
  return run(g, seconds, each);
};

afterEach(() => vi.restoreAllMocks());

describe('a key', () => {
  it('opens the door with its sign on the lightest touch, and the door is gone', () => {
    const g = board([door(), ball('key', 4.2, 0.4, { key: 1 }), ball('hen', 9, 0.4)]);
    g.drawShape(off);
    run(g, 0.2);
    expect(open(g, 'door')).toBe(false);
    g.body('key')!.setLinearVelocity({ x: 0.15, y: 0 });
    run(g, 2);
    expect(open(g, 'door')).toBe(true);
    expect(g.body('door')!.isActive()).toBe(false);
  });

  it('is not even slowed down, and opens the next one as well', () => {
    const speed = (pieces: PieceDef[]) => {
      const g = board([ball('key', 1, 0.4, { key: 2 }), ...pieces]);
      g.drawShape(off);
      g.body('key')!.setLinearVelocity({ x: 5, y: 0 });
      return run(g, 1.2);
    };
    const free = speed([]);
    const g = speed([door(3, 1, 2), box('second', 5, 1, 0.6, 2, { fixed: true, locked: 2 })]);
    expect(open(g, 'door') && open(g, 'second')).toBe(true);
    expect(at(g, 'key')[0]).toBeCloseTo(at(free, 'key')[0], 3);
  });

  it('with another sign only rattles it, however hard it hits', () => {
    for (const sign of [2, 3, 4]) {
      const g = board([door(5, 1, 1), ball('key', 2, 0.4, { key: sign })]);
      g.drawShape(off);
      g.body('key')!.setLinearVelocity({ x: 12, y: 0 });
      run(g, 2);
      expect(open(g, 'door')).toBe(false);
      expect(g.keys!.count.rattled).toBeGreaterThan(0);
      expect(at(g, 'key')[0]).toBeLessThan(4.7);
    }
  });

  it('is the only thing that opens a lock', () => {
    const g = board([door(), cage(), ball('hen', 5, 9), ball('metal', 4, 0.4, { metal: true })]);
    g.drawShape([[4.4, 10], [5.6, 10]]);
    run(g, 3);
    expect([open(g, 'door'), open(g, 'cage')]).toEqual([false, false]);
  });

  it('is of metal: a magnet pulls it, and it sinks', () => {
    const g = go(board([box('magnet', 7, 1, 0.6, 2, { fixed: true, magnet: { reach: 5, pull: 14 } }), ball('key', 4, 0.4, { key: 1 }), ball('hen', 1, 0.4)]), 2);
    expect(at(g, 'key')[0]).toBeGreaterThan(5.5);
    expect(at(g, 'hen')[0]).toBeCloseTo(1, 1);
    const wet = go(board([box('key', 3, 4.5, 1.6, 0.8, { key: 1 }), box('wood', 7, 4.5, 1.6, 0.8)], { water: [{ x: 0, y: 0, w: 10, h: 4 }] }), 6);
    expect(at(wet, 'key')[1]).toBeLessThan(1);
    expect(at(wet, 'wood')[1]).toBeGreaterThan(3);
  });

  it('has a ring with a real hole, and a gap to get into it by', () => {
    for (const faces of [undefined, 'left'] as const) {
      const def = box('key', 5, 0.4, 1.6, 0.8, { key: 1, ...(faces && { faces }) });
      const { ring: [cx, cy], r, hole } = keyPlan(def);
      expect(Math.sign(cx)).toBe(faces ? 1 : -1);
      const g = board([def]);
      const p: Vec = [5 + cx, 0.4 + cy];
      // The pen can be put down in the middle of the ring, and led out through the gap.
      expect(g.drawShape([p, [p[0], p[1] + r + 0.4]])).toBe(true);
      expect(hole).toBeGreaterThan(0.2);
      for (const [x, y] of keyParts(def).flat()) expect(Math.abs(x) < 0.801 && Math.abs(y) < 0.401).toBe(true);
    }
  });

  it('hangs from a rope that is tied to its ring', () => {
    const g = board([box('beam', 5, 10, 3, 0.3, fixed), box('key', 5, 6, 1.6, 0.8, { key: 1 })], { inks: ['rope'] });
    expect(g.drawShape([[4.6, 9.8], [4.6, 6.45]])).toBe(true);
    run(g, 5);
    expect(at(g, 'key')[1]).toBeGreaterThan(4.5);
  });
});

describe('a cage', () => {
  it('keeps whoever is in it, and lets them fall when it opens', () => {
    const pieces = [cage(), ball('hen', 5, 5.6), ball('key', 5, 9, { key: 1 })];
    const g = board(pieces);
    g.drawShape(off);
    let before = 0;
    run(g, 3, () => {
      if (!open(g, 'cage')) before = at(g, 'hen')[1];
    });
    expect(before).toBeCloseTo(5.53, 1);
    expect(open(g, 'cage')).toBe(true);
    expect(at(g, 'hen')[1]).toBeLessThan(1.5);
    // Without its key nothing of that happens.
    const shut = go(board([...pieces.slice(0, 2), ball('key', 5, 9, { key: 2 })]), 4);
    expect(at(shut, 'hen')[1]).toBeCloseTo(5.53, 1);
  });

  it('has bars on every side, from within as well', () => {
    const g = board([cage(), ball('hen', 5, 6), ball('egg', 8, 6)]);
    g.drawShape(off);
    for (const [x, y] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) {
      g.body('hen')!.setLinearVelocity({ x, y });
      run(g, 0.6);
      expect(Math.hypot(at(g, 'hen')[0] - 5, at(g, 'hen')[1] - 6)).toBeLessThan(0.8);
    }
  });

  it('keeps the pen out until it is open', () => {
    const g = board([cage(), ball('key', 5, 9, { key: 1 })], { stamps: undefined });
    expect(g.beginStroke([5, 6])).toBe(false);
    expect(g.drawShape([[4.6, 6], [5.4, 6]])).toBe(false);
    expect(g.beginStroke([3.5, 6])).toBe(true);
    g.extendStroke([6.5, 6]);
    expect(g.stroke!.at(-1)![0]).toBeLessThan(4);
    g.cancelStroke();
    go(g, 3);
    expect(open(g, 'cage')).toBe(true);
    expect(g.drawShape([[4.6, 6], [5.4, 6]])).toBe(true);
    // Nor can anything ready-made be put in there.
    const s = board([cage()], { stamps: ['dot'] });
    expect(s.stamps!.fits({ id: 'dot', at: [5, 6], turn: 0 })).toBe(false);
    expect(s.stamps!.fits({ id: 'dot', at: [8, 6], turn: 0 })).toBe(true);
  });

  it('is no shelter from a magnet, but it is from the wind', () => {
    const pull = go(board([cage(), ball('key', 5, 5.6, { key: 2 }), box('magnet', 8, 6, 0.6, 1.6, { fixed: true, magnet: { reach: 5, pull: 14 } })]), 2);
    expect(at(pull, 'key')[0]).toBeGreaterThan(5.3);
    const wind = go(board([cage(), ball('hen', 5, 5.6), box('fan', 0.5, 6, 0.6, 1.4, { fixed: true, wind: { reach: 9, push: 9 } })]), 2);
    expect(at(wind, 'hen')[0]).toBeCloseTo(5, 1);
  });

  it('can have the key to another one in it', () => {
    const g = board([cage(5, 8), ball('second', 5, 7.6, { key: 2 }), box('low', 5, 3, 2, 2, { fixed: true, cage: 2 }), ball('hen', 5, 2.6), ball('first', 5, 11, { key: 1 })]);
    const order: string[] = [];
    go(g, 4, () => ['cage', 'low'].forEach((id) => open(g, id) && !order.includes(id) && order.push(id)));
    expect(order).toEqual(['cage', 'low']);
    expect(at(g, 'hen')[1]).toBeLessThan(1);
  });
});

describe('with the other parts', () => {
  it('lets the wind through once the door is open', () => {
    const pieces = (sign: number) => [box('fan', 0.5, 0.7, 0.6, 1.4, { fixed: true, wind: { reach: 9, push: 12 } }), door(4), ball('hen', 5.2, 0.45), ball('key', 4, 5, { key: sign })];
    const shut = go(board(pieces(2)), 3);
    const wide = go(board(pieces(1)), 3);
    expect(at(shut, 'hen')[0]).toBeLessThan(5.6);
    expect(at(wide, 'hen')[0]).toBeGreaterThan(6.5);
  });

  it('lets a rope go that was tied to the door', () => {
    const g = board([box('door', 5, 9, 2, 0.6, { fixed: true, locked: 1 }), ball('hen', 5, 5), ball('key', 8, 9.7, { key: 1 }), box('shelf', 8, 9.1, 2, 0.3, fixed)], { inks: ['rope'] });
    expect(g.drawShape([[5, 8.6], [5, 5.5]])).toBe(true);
    run(g, 2);
    expect(at(g, 'hen')[1]).toBeGreaterThan(4);
    g.body('key')!.setLinearVelocity({ x: -4, y: 0 });
    run(g, 3);
    expect(open(g, 'door')).toBe(true);
    expect(at(g, 'hen')[1]).toBeLessThan(1);
  });

  it('closes a circuit, being of metal', () => {
    const lit = (more: Partial<PieceDef>) => {
      const pieces = [box('battery', 3.4, 0.35, 1.2, 0.7, { fixed: true, battery: true }), box('between', 4.8, 0.4, 1.6, 0.8, more), box('bulb', 5.9, 0.4, 0.6, 0.8, { fixed: true, bulb: 3 })];
      return go(board(pieces, { ink: 'copper' }), 1).check({ type: 'powered', a: 'bulb' });
    };
    expect(lit({ key: 1 })).toBe(true);
    expect(lit({})).toBe(false);
  });
});

describe('an attempt', () => {
  it('is undone and played again the same', () => {
    const level = KEYS_LEVELS.find((l) => l.id === 'keys-nest')!;
    const [first, second] = KEYS_SOLUTIONS[level.id];
    const a = new Attempt(level);
    a.drawShape(second.points);
    a.drawShape(first.points);
    run(a, 4.5);
    expect(open(a, 'cage1')).toBe(true);
    a.drawShape([[1, 13], [2, 13]]);
    const was = [at(a, 'key1'), at(a, 'key2')];
    run(a, 1.5);
    const back = new Rewinder().undo(a)!;
    expect(open(back, 'cage1')).toBe(true);
    expect(open(back, 'cage2')).toBe(false);
    expect([at(back, 'key1'), at(back, 'key2')]).toEqual(was);
    const before = new Rewinder().undo(back)!;
    expect(open(before, 'cage1')).toBe(false);
  });

  it('comes to rest, and costs next to nothing', () => {
    const pieces = [door(5, 1), cage(2, 6, 2), cage(8, 6, 3), box('key', 2, 5.5, 1.2, 0.6, { key: 1 }), ball('b', 8, 5.6, { key: 4 }), ball('hen', 3, 0.4)];
    const g = go(board(pieces), 6);
    expect(g.isMoving()).toBe(false);
    expect(g.keys!.stirring).toBe(false);
    const watch = stopwatch();
    for (let i = 0; i < 6; i++) {
      const busy = board(pieces);
      busy.drawShape(off);
      watch.time(() => run(busy, 5));
    }
    expect(watch.best / 300).toBeLessThan(0.3);
  });

  it('is told in sounds', () => {
    const heard: string[] = [];
    for (const name of ['unlock', 'springCage', 'rattle'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([door(5, 1), ball('key', 4, 0.4, { key: 1 }), cage(8, 6, 2), ball('k2', 8, 9, { key: 2 }), box('d2', 2, 1, 0.6, 2, { fixed: true, locked: 3 })]);
    const tell = gameSounds(g);
    g.drawShape(off);
    g.body('key')!.setLinearVelocity({ x: 3, y: 0 });
    run(g, 0.5, tell);
    g.body('key')!.setTransform({ x: 3, y: 0.4 }, 0);
    g.body('key')!.setLinearVelocity({ x: -5, y: 0 });
    run(g, 3, tell);
    expect(new Set(heard)).toEqual(new Set(['unlock', 'springCage', 'rattle']));
    expect(heard.filter((n) => n === 'unlock')).toHaveLength(1);
  });

  it('is told to those who can’t see it', () => {
    expect(describeKeys([door(), ball('key', 1, 1, { key: 1 }), cage(5, 6, 2)])).toBe('There is a key with a crown on it, a locked door with a crown on it and a cage with a drop on it. A key opens whatever has its sign as soon as it touches that, and can be used again.');
  });
});

describe('building with them', () => {
  it('survives a link, ring side and all', () => {
    const level: LevelDef = { ...bare([{ ...CATALOG.key.make(), id: 'k', x: 2, y: 1, key: 3, faces: 'left' }, { ...CATALOG.door.make(), id: 'd', x: 5, y: 1, locked: 3 }, { ...CATALOG.cage.make(), id: 'c', x: 7, y: 5, cage: 4 }, ball('b', 1, 5, { key: 2 })]), id: 'my:1', win: [{ type: 'unlocked', a: 'd' }] };
    const link = decodeLevel(encodeLevel(level));
    if (!link.ok) throw new Error('no link');
    const back = link.level;
    expect(back.pieces.map((p) => [p.key, p.locked, p.cage, p.faces])).toEqual([[3, undefined, undefined, 'left'], [undefined, 3, undefined, undefined], [undefined, undefined, 4, undefined], [2, undefined, undefined, undefined]]);
    expect(back.win).toEqual([{ type: 'unlocked', a: back.pieces[1].id }]);
  });

  it('works on the free board, where an open door stays open', () => {
    const at0 = { ...CATALOG.door.make(), id: 'd', x: 5, y: 1 };
    const g = FreeGame.from({ level: { ...blank(1), pieces: [at0, ball('k', 5, 5, { key: 1 })] }, lines: [] });
    g.go();
    run(g, 3);
    expect(open(g, 'd')).toBe(true);
    const now = g.board();
    const next = g.changed({ now, next: { ...now, pieces: [...now.pieces, ball('hen', 1, 5)] } });
    expect(next.pieces.some((p) => p.def.id === 'd')).toBe(false);
  });

  it('has a name for every sign', () => {
    expect(new Set(KEY_SIGNS).size).toBe(4);
  });
});

describe('the levels', () => {
  it('can’t be won by their own solution once the keys open nothing', () => {
    for (const level of KEYS_LEVELS) {
      const dead = { ...level, pieces: level.pieces.map((p) => (p.key ? { ...p, key: undefined } : p)) };
      expect(replay(level, KEYS_SOLUTIONS[level.id], level.par.time).game.status, level.id).toBe('won');
      expect(replay(dead, KEYS_SOLUTIONS[level.id], 14).game.status, level.id).not.toBe('won');
    }
  });

  it('gets the wrong key stuck in Wait your turn when nobody holds it up', () => {
    const level = KEYS_LEVELS.find((l) => l.id === 'keys-order')!;
    const { game } = replay(level, [{ at: 0, points: [[0.3, 13], [0.6, 13]] }], 12);
    expect(open(game, 'door')).toBe(false);
  });
});
