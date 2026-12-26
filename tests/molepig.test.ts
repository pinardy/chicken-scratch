import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { GOALS, LOSES, defaultGoal, defaultLost, makeGoal, subjects } from '../src/editor/goals';
import { addPiece, finish, remove, setPiece } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn, turned } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { describeMoles } from '../src/game/mole';
import { BITE, describePigs } from '../src/game/pig';
import type { Cond, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const mole = (more: Partial<NonNullable<PieceDef['mole']>> = {}, piece: Partial<PieceDef> = {}): PieceDef => ({ id: 'mole', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 5, y: 0.25, fixed: true, mole: { every: 3, first: 1, kick: 8, ...more }, ...piece });
const hen = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const pig = (x = 2, more: Partial<PieceDef> = {}, w = 1.6): PieceDef => ({ id: 'pig', shape: { kind: 'pig', w }, x, y: 0.3 * w, density: 1, trots: 1.2, faces: 'right', ...more });
const corn = (x: number, y = 0.5, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'corn', shape: { kind: 'star', r: 0.4 }, x, y, ...more });
const block = (x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: `block${x}`, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
/** Out of everyone's way, only to set the clock going. */
const go = (g: Game) => (g.drawShape([[0.2, 13], [0.2, 12.5]]), g);
const at = (g: Game, id: string) => g.body(id)!.getPosition();
const snout = (g: Game) => at(g, 'pig').x + g.pigs!.pigs[0].dir * 0.8;
/** As high as it gets in this time. */
const top = (g: Game, id: string, seconds: number) => {
  let y = 0;
  run(g, seconds, () => (y = Math.max(y, at(g, id).y)));
  return y;
};

describe('mole', () => {
  it('keeps time from the first shape, and gives a sign before he comes', () => {
    const g = go(board([mole()]));
    let signs = 0;
    run(g, 0.95, () => (signs += g.moles!.pose(g.moles!.moles[0]).signs > 0 ? 1 : 0));
    expect(signs).toBeGreaterThan(15);
    expect(g.moles!.count).toEqual({ trembles: 1, peeks: 0, heaves: 0, bonks: 0 });
    run(g, 0.1);
    expect(g.moles!.count.peeks).toBe(1);
    expect(g.moles!.pose(g.moles!.moles[0]).out).toBeGreaterThan(0);
    run(g, 2.8);
    expect(g.moles!.count.peeks).toBe(1);
    run(g, 0.2);
    expect(g.moles!.count.peeks).toBe(2);
    // With nothing on his hill there is nothing to wait for.
    expect(g.isMoving()).toBe(false);
  });

  it('throws everything as fast, whatever it weighs, and what is on top of it as well', () => {
    // v²/2g above where it was.
    for (const p of [hen(5, 0.9), hen(5, 0.8, { shape: { kind: 'ball', r: 0.3 } }), hen(5, 0.9, { density: 2.2 })]) {
      expect(top(go(board([mole(), p])), 'hen', 2.5) - 0.87, `${p.density}`).toBeCloseTo(3.2, 0);
    }
    const g = go(board([mole(), hen(5, 0.9), hen(5, 1.8, { id: 'rider' })]));
    expect(top(g, 'rider', 2.2)).toBeGreaterThan(4.5);
    expect(g.moles!.count.heaves).toBe(1);
  });

  it('throws the way the mound points, and four times as far on the moon', () => {
    const g = go(board([mole({}, { angle: -15, y: 0.5 }), hen(5.05, 1.15)]));
    run(g, 1.9);
    expect(at(g, 'hen').x).toBeGreaterThan(6.2);
    const up = (moon: boolean) => top(go(board([mole({ kick: 4 }), hen(5, 0.9)], { moon })), 'hen', 6) - 0.87;
    expect(up(true) / up(false)).toBeGreaterThan(3);
  });

  it('is kept in by a heavy lid, or one that is held, and the board settles', () => {
    const lid = (rows: number) => {
      const g = board([mole()]);
      const pts: Vec[] = Array.from({ length: rows }, (_, i) => [4 + (i % 2) * 2, 0.7 + i * 0.03]);
      expect(g.drawShape(pts)).toBe(true);
      run(g, 4.5);
      return g;
    };
    expect(lid(8).moles!.count.bonks).toBe(2);
    expect(lid(8).moles!.count.heaves).toBe(0);
    expect(lid(3).moles!.count.heaves).toBeGreaterThan(0);
    const calm = run(lid(8), 6);
    expect(calm.isMoving()).toBe(false);

    const pinned = board([mole()], { pins: 2 });
    pinned.drawShape([[4, 0.6], [6, 0.6]]);
    expect([pinned.tapPin([4.2, 0.6]), pinned.tapPin([5.8, 0.6])]).toEqual(['pinned', 'pinned']);
    pinned.start();
    run(pinned, 1.5);
    expect(pinned.moles!.count).toMatchObject({ heaves: 0, bonks: 1 });
  });

  it('pushes up his end of a seesaw', () => {
    const saw: PieceDef = { id: 'saw', shape: { kind: 'box', w: 4, h: 0.2 }, x: 6.6, y: 0.64, pivot: [6.6, 0.64] };
    const g = go(board([mole(), saw, hen(5.2, 1.3)]));
    let turn = 0;
    run(g, 1.6, () => (turn = Math.min(turn, g.body('saw')!.getAngle())));
    expect(g.moles!.count.heaves).toBe(1);
    expect(turn).toBeLessThan(-0.2);
    expect(top(g, 'hen', 1)).toBeGreaterThan(1.8);
  });

  it('is gentle with an egg until it lands', () => {
    const g = go(board([mole(), hen(5, 0.8, { id: 'egg', skin: 'egg', fragile: 5, shape: { kind: 'ball', r: 0.35 } })]));
    run(g, 1.5);
    expect(at(g, 'egg').y).toBeGreaterThan(3);
    expect(g.status).toBe('running');
    expect(g.eggs!.eggs[0].worst).toBeLessThan(1);
  });

  it('stays in under water, and once he has had enough', () => {
    const wet = go(board([mole(), hen(5, 0.9, { density: 3 })], { water: [{ x: 0, y: 0, w: 10, h: 2 }] }));
    run(wet, 2);
    expect(wet.moles!.count.peeks).toBe(0);
    const g = go(board([mole({ every: 2, kick: 5 }), hen(5, 0.9)]));
    run(g, 50);
    expect(g.moles!.count.heaves).toBe(12);
    expect(g.isMoving()).toBe(false);
  });
});

describe('pig', () => {
  it('trots to the corn and eats it', () => {
    const g = go(board([pig(), corn(6)]));
    run(g, 2);
    expect(at(g, 'pig').x).toBeGreaterThan(3);
    expect(g.pigs!.count.oinks).toBe(1);
    while (!g.pigs!.pigs[0].biting) g.step();
    expect(g.check({ type: 'eaten', a: 'corn' })).toBe(false);
    run(g, BITE + 0.05);
    expect(g.check({ type: 'eaten', a: 'corn' })).toBe(true);
    expect(g.pigs!.leftOf(g.body('corn')!)).toBe(0);
    run(g, 2);
    expect(g.isMoving()).toBe(false);
    expect(g.pigs!.pigs[0].corn).toBe(null);
  });

  it('eats the nearest first, on whichever side, and stands still without any', () => {
    const g = go(board([pig(5), corn(1), corn(7, 0.5, { id: 'near' })]));
    run(g, 2);
    expect([g.check({ type: 'eaten', a: 'near' }), g.check({ type: 'eaten', a: 'corn' })]).toEqual([true, false]);
    run(g, 10);
    expect(g.check({ type: 'eaten', a: 'corn' })).toBe(true);
    const idle = run(go(board([pig()])), 3);
    expect(at(idle, 'pig').x).toBeCloseTo(2, 2);
    expect(idle.isMoving()).toBe(false);
  });

  it('costs the attempt if a goal needs that corn', () => {
    const win: Cond[] = [{ type: 'touch', a: 'hen', b: 'corn' }];
    const g = go(board([pig(), corn(4), hen(9)], { win }));
    run(g, 4);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The pig ate the corn.');
    const fed = go(board([pig(), corn(4)], { win: [{ type: 'eaten', a: 'corn' }], hold: 0.1 }));
    run(fed, 4);
    expect(fed.status).toBe('won');
  });

  it('steps over what is low, and stops short of what is not', () => {
    const past = (...more: PieceDef[]) => run(go(board([pig(), corn(8), ...more])), 9);
    expect(past(block(5, 0.1, 1, 0.2)).check({ type: 'eaten', a: 'corn' })).toBe(true);
    for (const p of [block(5, 0.2, 1, 0.4), block(5, 0.6, 0.2, 1.2), hen(5)]) {
      const g = past(p);
      expect(g.check({ type: 'eaten', a: 'corn' }), JSON.stringify(p.shape)).toBe(false);
      expect(snout(g)).toBeGreaterThan(4);
      expect(g.isMoving()).toBe(false);
    }
    expect(at(past(hen(5)), 'hen').x).toBeCloseTo(5, 1);
  });

  it('respects any fence that is heavier than a twig, wherever it stands', () => {
    const after = (tall: number, x: number) => {
      const g = board([pig(), corn(8)]);
      expect(g.drawShape([[x, 0.12], [x + 0.35, tall], [x + 0.7, 0.12]])).toBe(true);
      const from = g.drawn[0].body.getWorldCenter().x;
      run(g, 10);
      return { eaten: g.check({ type: 'eaten', a: 'corn' }), moved: Math.abs(g.drawn[0].body.getWorldCenter().x - from) };
    };
    for (let x = 3.5; x < 6; x += 0.27) {
      const fence = after(1.1, x);
      expect(fence.eaten, `fence at ${x}`).toBe(false);
      expect(fence.moved).toBeLessThan(0.05);
      expect(after(0.55, x).eaten, `twig at ${x}`).toBe(true);
    }
  });

  it('crosses a narrow gap, and a wide one over a bridge', () => {
    const banks = (l: number, r: number) => [block(l / 2, 1, l, 2), block((r + 10) / 2, 1, 10 - r, 2)];
    const over = (l: number, r: number, bridge?: Vec[]) => {
      const g = board([pig(2, { y: 2.48 }), corn(8, 2.5), ...banks(l, r)]);
      if (bridge) g.drawShape(bridge);
      else go(g);
      run(g, 12);
      expect(at(g, 'pig').y).toBeGreaterThan(2.3);
      return g.check({ type: 'eaten', a: 'corn' });
    };
    expect(over(4.8, 5.15)).toBe(true);
    expect(over(4.5, 6)).toBe(false);
    expect(over(4.5, 6, [[3.9, 2.12], [6.7, 2.12]])).toBe(true);
  });

  it('waits under corn that hangs too high, with a hen on his back, also when he has to turn', () => {
    for (const faces of ['left', 'right'] as const) {
      const g = go(board([pig(3, { faces }), corn(7, 3.5), hen(3, 1.15)]));
      run(g, 9);
      expect(at(g, 'pig').x).toBeCloseTo(7, 0);
      expect(Math.abs(at(g, 'hen').x - at(g, 'pig').x), faces).toBeLessThan(0.3);
      expect(at(g, 'hen').y).toBeGreaterThan(1);
      expect(g.check({ type: 'eaten', a: 'corn' })).toBe(false);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('goes on when what was in his way has gone', () => {
    const g = board([pig(), corn(8)], { erasers: 1 });
    g.drawShape([[4.5, 0.12], [5, 1.4], [5.5, 0.12]]);
    run(g, 6);
    expect(g.isMoving()).toBe(false);
    expect(snout(g)).toBeLessThan(4.6);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 5);
    expect(g.check({ type: 'eaten', a: 'corn' })).toBe(true);
  });

  it('never falls over, gets nowhere on ice, and can weigh down a button', () => {
    const icy = go(board([pig(2, { y: 0.88 }), corn(8, 0.9), block(5, 0.2, 10, 0.4, { coat: 'ice' })]));
    run(icy, 1);
    expect(at(icy, 'pig').x).toBeLessThan(2.4);
    const g = go(board([block(5, 0.25, 1.2, 0.5, { id: 'button', button: { opens: 'gate', load: 5 } }), block(9, 3, 0.3, 1, { id: 'gate', gate: { to: [9, 5] } }), pig(5, { y: 3 })]));
    run(g, 3);
    expect(g.gates!.buttons[0].down).toBe(true);
    expect(Math.abs(g.body('pig')!.getAngle())).toBeLessThan(0.6);
  });

  it('has an end, also between two that keep getting out of his reach', () => {
    const g = go(board([pig(5), corn(1, 3), corn(9, 3, { id: 'other' })]));
    run(g, 40);
    expect(g.isMoving()).toBe(false);
  });
});

describe('both', () => {
  const pieces = [mole({ first: 1.2 }, { x: 4 }), hen(4, 0.9), pig(1), corn(8)];
  const level: LevelDef = { ...bare(pieces), inks: ['normal', 'rope'] };
  const where = (g: Game) => [...g.pieces, ...g.drawn].flatMap((p) => [p.body.getPosition().x, p.body.getPosition().y, p.body.getAngle()]);

  it('do the same again after an undo', () => {
    const play = (g: Attempt) => {
      g.drawShape([[6, 4], [7, 4]]);
      run(g, 3);
      return g;
    };
    const g = play(new Attempt(level));
    g.drawShape([[2, 9], [3, 9.4]]);
    run(g, 2);
    const back = new Rewinder().undo(g)!;
    const once = play(new Attempt(level));
    expect(where(back)).toEqual(where(once));
    expect(back.moles!.moles[0].age).toBe(once.moles!.moles[0].age);
    expect(back.pigs!.pigs[0]).toMatchObject({ walked: once.pigs!.pigs[0].walked, dir: once.pigs!.pigs[0].dir });
    for (const g of [back, once]) {
      g.drawShape([[1, 11], [2, 11]]);
      run(g, 4);
    }
    expect(where(back)).toEqual(where(once));
  });

  it('work in the three rounds a step of a board with rope', () => {
    const g = board(pieces.filter((p) => p.id !== 'corn').concat(corn(3)), { inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    g.drawShape([[8, 9], [9, 9]]);
    let high = 0;
    run(g, 4, () => (high = Math.max(high, at(g, 'hen').y)));
    expect(high - 0.87).toBeCloseTo(3.2, 0);
    expect(g.check({ type: 'eaten', a: 'corn' })).toBe(true);
  });

  it('looking at his plan changes nothing', () => {
    const g = board([pig(), corn(8)]);
    const p = g.pigs!.pigs[0];
    const was = JSON.stringify({ ...p, def: 0, body: 0 });
    expect(g.pigs!.plan(p)).toMatchObject({ able: true });
    expect(JSON.stringify({ ...p, def: 0, body: 0 })).toBe(was);
    expect(board([pig(), corn(8, 4)]).pigs!.plan(board([pig()]).pigs!.pigs[0])).toBeDefined();
  });

  it('pig plays no part in the time a step takes, even when wedged in', () => {
    const things = [pig(3), pig(6, { id: 'pig2', faces: 'left' }), corn(0.4), corn(9.6, 0.5, { id: 'c2' }), block(0.9, 0.8, 0.2, 1.6), block(9.1, 0.8, 0.2, 1.6), hen(4.5), hen(4.5, 1.4, { id: 'h2' }), mole({ every: 1 }, { x: 8 })];
    const time = (ps: PieceDef[]) => {
      let best = Infinity;
      for (let k = 0; k < 5; k++) {
        const g = go(board(ps));
        for (let i = 0; i < 12; i++) g.drawShape([[1 + 0.6 * i, 3], [1.4 + 0.6 * i, 3.6]]);
        const t = performance.now();
        run(g, 4);
        best = Math.min(best, (performance.now() - t) / 240);
      }
      return best;
    };
    expect(time(things)).toBeLessThan(1);
  });

  it('are told to screen readers', () => {
    const g = board([mole(), pig(), corn(8)]);
    expect(describeMoles(g.moles!, g.world.getGravity().y)).toBe('Every 3 seconds a mole pops out of the molehill and throws what lies on it about 3.2 metres up. More than 10 metres of line keep him in.');
    expect(describePigs(g.pigs!)).toContain('trots to the nearest corn');
  });
});

describe('in the workshop', () => {
  const start = (): LevelDef => {
    let level = bare([]);
    for (const kind of ['hen', 'mole', 'pig', 'corn'] as const) level = addPiece(level, kind)!.level;
    return level;
  };

  it('has goals about corn for the pig, and drops them with the last one', () => {
    const level = start();
    expect(GOALS.some((g) => g.kind === 'eat') && LOSES.some((g) => g.kind === 'eat')).toBe(true);
    const [first] = subjects(level, 'eat');
    const goal = makeGoal(level, 'eat')!;
    expect(goal).toEqual({ type: 'eaten', a: first.id });
    expect(defaultGoal({ ...level, win: [goal] })).toMatch(/^Let a pig eat the corn/);
    expect(defaultLost({ ...level, lose: [goal] })).toBe('The pig ate the corn.');
    const id = level.pieces.find((p) => p.shape.kind === 'pig')!.id;
    const without = remove({ ...level, win: [goal], lose: [goal] }, id);
    expect([without.level.win.length, without.level.lose, without.goals]).toEqual([0, undefined, 2]);
  });

  it('keeps what a pig is set to', () => {
    const level = start();
    const next = finish(level, setPiece(level, level.pieces.find((p) => p.shape.kind === 'pig')!.id, (p) => ({ ...p, trots: 2, faces: 'left' })));
    expect(next.pieces.find((p) => p.shape.kind === 'pig')).toMatchObject({ trots: 2, faces: 'left' });
    expect(CATALOG.mole.make().mole).toEqual({ every: 3, kick: 8 });
  });
});

describe('in free play', () => {
  it('a pig eats and turns when told to, the corn is back after "Again", and he goes on when the board changes', () => {
    let level = blank(1);
    const add = (kind: 'pig' | 'corn', x: number, y: number) => {
      const made = putIn(level, kind, [x, y])!;
      level = made.level;
      return made.id;
    };
    const id = add('pig', 5, 0.48);
    add('corn', 1.5, 0.5);
    const p = level.pieces.find((q) => q.id === id)!;
    expect(turned(p, 1).faces).not.toBe(p.faces);
    const g = FreeGame.from({ level, lines: [] });
    g.go();
    run(g, 1);
    // Something is added while he is on his way: he keeps going as he was.
    const now = g.board();
    const next = g.changed({ now, next: putIn(now, 'mole', [8, 0.25])!.level });
    expect(next.pigs!.pigs[0]).toMatchObject({ dir: g.pigs!.pigs[0].dir, pace: g.pigs!.pigs[0].pace, walked: g.pigs!.pigs[0].walked });
    run(next, 4);
    expect(next.pigs!.count.meals).toBe(1);
    expect(next.board().pieces.some((q) => q.shape.kind === 'star')).toBe(false);
    expect(FreeGame.from(next.setup).pieces.some((q) => q.def.shape.kind === 'star')).toBe(true);
  });
});
