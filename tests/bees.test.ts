import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { addPiece, resize, starter } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { SHOVE, STIR, describeBees } from '../src/game/bees';
import type { Game } from '../src/game/engine';
import { FLIGHT } from '../src/game/foxes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const hive = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hive', shape: { kind: 'box', w: 1, h: 1.2 }, x: 1, y: 6, fixed: true, bees: 4, ...more });
const hen = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', skin: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const chick = (x: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'chick', skin: 'chick', shape: { kind: 'ball', r: 0.3 }, x, y: 0.3, ...more });
const fox = (x: number, w = 1.2): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w }, x, y: 0.33 * w, fixed: true });
const KNOCK: Vec[] = [[1, 8]];
const knock = (g: Game, at: Vec[] = KNOCK) => (g.drawShape(at), g);
const at = (g: Game, id: string) => g.pieces.find((p) => p.def.id === id)!.body.getPosition();
const swarm = (g: Game) => g.bees!.hives[0];
const honey = (g: Game, points: Vec[]) => {
  g.inkPick = 'honey';
  expect(g.drawShape(points)).toBe(true);
  g.inkPick = 'normal';
  return g.drawn[g.drawn.length - 1];
};
const INKS: Partial<LevelDef> = { inks: ['normal', 'honey'] };

describe('the hive', () => {
  it('stays shut at a gentle touch, and at whatever happens elsewhere', () => {
    // 3 cm above its top, and far away from it.
    const g = board([hive(), hen(5)]);
    g.drawShape([[1, 6.72]]);
    g.drawShape([[8, 9]]);
    run(g, 4);
    expect(g.bees!.count.swarms).toBe(0);
    expect(swarm(g).mood).toBe('home');
    expect(g.isMoving()).toBe(false);
  });

  it('lets them out a moment after a knock, for as long as it says, and everything settles', () => {
    const g = knock(board([hive({ bees: 2 }), hen(5)]));
    const moods: string[] = [];
    let out = 0;
    run(g, 20, () => {
      const { mood } = swarm(g);
      if (moods.at(-1) !== mood) moods.push(mood);
      if (mood === 'out') out++;
      if (mood !== 'home') expect(g.isMoving()).toBe(true);
    });
    expect(moods).toEqual(['home', 'stirred', 'out', 'back', 'home']);
    expect(out / 60).toBeCloseTo(2, 1);
    expect(STIR).toBeLessThan(0.5);
    run(g, 60);
    expect(g.isMoving()).toBe(false);
  });

  it('minds a knock on what already lies against it, and can be woken again', () => {
    const g = knock(board([hive({ bees: 1 }), hen(5)]));
    run(g, 6);
    expect(g.bees!.count.swarms).toBe(1);
    expect(swarm(g).mood).toBe('home');
    knock(g);
    run(g, 6);
    expect(g.bees!.count.swarms).toBe(2);
  });

  it('has enough of it after six times, but not in free play', () => {
    const often = (free: boolean) => {
      const g = board([hive({ bees: 1 }), hen(2.6)], { free });
      for (let i = 0; i < 9; i++) run(knock(g, [[0.8 + (i % 3) * 0.2, 9.5]]), 6);
      return g.bees!.count.swarms;
    };
    expect(often(false)).toBe(6);
    expect(often(true)).toBeGreaterThan(6);
  });

  it('is kept shut by smoke and by water', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.7, h: 0.3 }, x: 2, y: 5.55, fixed: true, fire: true };
    expect(run(knock(board([hive(), hen(5), fire])), 3).bees!.count.swarms).toBe(0);
    expect(run(knock(board([hive(), hen(5), { ...fire, x: 4 }])), 3).bees!.count.swarms).toBe(1);
    expect(run(knock(board([hive({ y: 1 }), hen(5)], { water: [{ x: 0, y: 0, w: 3, h: 2 }] }), [[1, 3]]), 3).bees!.count.swarms).toBe(0);
  });

  it('goes home when there is nobody to chase', () => {
    const g = run(knock(board([hive({ bees: 10 })])), 2);
    expect(g.bees!.count.swarms).toBe(1);
    expect(swarm(g).mood).toBe('home');
  });
});

describe('the swarm', () => {
  it('pushes the nearest bird away from where it came from, no faster than it says', () => {
    const g = knock(board([hive({ bees: 3 }), hen(4), hen(8, 0.45, { id: 'far' })]));
    let top = 0;
    run(g, 3, () => (top = Math.max(top, g.pieces[1].body.getLinearVelocity().x)));
    expect(top).toBeGreaterThan(1.5);
    expect(top).toBeLessThan(SHOVE + 0.1);
    expect(g.bees!.count.swarmed).toBe(1);
    expect(at(g, 'far').x).toBeCloseTo(8);
    expect(at(g, 'hen').x).toBeGreaterThan(4.8);

    const other = run(knock(board([hive({ x: 9 }), hen(6)]), [[9, 8]]), 4);
    expect(at(other, 'hen').x).toBeLessThan(4);
  });

  it('gets her up a gentle slope, but not over a step', () => {
    const slope: PieceDef = { id: 'slope', shape: { kind: 'poly', points: [[0, 0], [5, 0], [5, 1.35]] }, x: 4.5, y: 0, fixed: true };
    let top = 0;
    const up = knock(board([hive({ bees: 6 }), hen(3.5), slope]));
    run(up, 6, () => (top = Math.max(top, at(up, 'hen').y)));
    expect(top).toBeGreaterThan(1.5);
    const step: PieceDef = { id: 'step', shape: { kind: 'box', w: 2, h: 0.5 }, x: 6, y: 0.25, fixed: true };
    expect(at(run(knock(board([hive({ bees: 6 }), hen(3.5), step])), 7), 'hen').x).toBeLessThan(4.7);
  });

  it('pushes just as hard on the moon and in the three rounds of a rope level', () => {
    const x = (extra: Partial<LevelDef>) => at(run(knock(board([hive({ x: 1, y: 2.5 }), hen(4)], extra), [[1, 6]]), 4), 'hen').x;
    const usual = x({});
    expect(usual).toBeGreaterThan(5.5);
    expect(Math.abs(x({ inks: ['normal', 'rope'] }) - usual)).toBeLessThan(0.25);
    expect(x({ moon: true })).toBeGreaterThan(4.8);
  });

  it('leaves her to another one that gets to her later', () => {
    const g = knock(board([hive({ bees: 12 }), hen(4.5), hive({ id: 'two', x: 8.4, y: 0.6, bees: 3 })]));
    run(g, 7);
    // She rolled into the second hive, and those bees see her off to the left.
    expect(g.bees!.count.swarms).toBe(2);
    expect(swarm(g).mood).toBe('home');
    expect(at(g, 'hen').x).toBeLessThan(6.5);
  });

  it('would rather have honey, wherever it is, until it is gone', () => {
    const g = board([hive({ bees: 12 }), hen(4.5)], { ...INKS, erasers: 1 });
    const line = honey(g, [[8, 0.3], [9, 0.3]]);
    run(knock(g), 4);
    expect(swarm(g).lure).not.toBeNull();
    expect(swarm(g).at[0]).toBeGreaterThan(7);
    expect(at(g, 'hen').x).toBeCloseTo(4.5, 1);
    // From over there they push her the other way.
    g.rubOut(line);
    run(g, 2.5);
    expect(swarm(g).way).toBe(-1);
    expect(at(g, 'hen').x).toBeLessThan(4);
  });

  it('is taken off her by honey in the middle of a chase, but not by honey under water', () => {
    const later = (extra: Partial<LevelDef>) => {
      const g = run(knock(board([hive({ bees: 9 }), hen(4)], { ...INKS, ...extra })), 2.2);
      expect(swarm(g).there).toBe(true);
      honey(g, [[9, 0.3], [9.6, 0.3]]);
      run(g, 0.3);
      return swarm(g);
    };
    expect(later({})).toMatchObject({ there: false, prey: null });
    expect(later({ water: [{ x: 8.5, y: 0, w: 1.5, h: 1 }] }).there).toBe(true);
  });

  it('chases a fox off for good, and then looks for somebody else', () => {
    const g = knock(board([hive({ bees: 8 }), fox(3, 2.4), hen(6)]));
    run(g, 3);
    expect(g.bees!.count.foxStung).toBe(1);
    expect(g.bees!.runaways).toHaveLength(1);
    expect(g.pieces[1].body.isActive()).toBe(false);
    expect(swarm(g).prey?.body).toBe(g.pieces[2].body);
    expect(FLIGHT).toBeLessThan(5);
    run(g, 60);
    expect(g.isMoving()).toBe(false);
    // Woken once more they don't go for the one who has left.
    knock(g);
    run(g, 1);
    expect(g.bees!.count.foxStung).toBe(1);
  });

  it('makes a chick on its own feet run, faster than it walks and away from its hen', () => {
    const g = knock(board([hive({ bees: 5 }), chick(4, { follows: 1.2 }), hen(1.5, 0.45, { fixed: true, metal: true })]));
    run(g, 3);
    expect(at(g, 'chick').x).toBeGreaterThan(5);
    expect(g.pieces[1].body.getLinearVelocity().x).toBeGreaterThan(1.4);
  });

  it('knows a chick that has only just hatched', () => {
    const egg: PieceDef = { id: 'egg', skin: 'egg', shape: { kind: 'ball', r: 0.3 }, x: 4, y: 0.3 };
    const g = board([hive({ bees: 5 }), egg]);
    g.drawShape([[8, 1]]);
    run(g, 1);
    g.pieces[1].def = { ...egg, skin: 'chick' };
    knock(g);
    run(g, 3);
    expect(g.bees!.count.swarmed).toBe(1);
    expect(at(g, 'egg').x).toBeGreaterThan(4.5);
  });

  it('cannot get at a bird in the water', () => {
    const g = run(knock(board([hive(), hen(6, 2.5, { density: 3 })], { water: [{ x: 3, y: 0, w: 7, h: 3 }] })), 3);
    expect(g.bees!.count.swarmed).toBe(0);
    expect(swarm(g).mood).toBe('home');
  });

  it('leaves eggs, bales, the goat and the crow alone', () => {
    const others: PieceDef[] = [
      { id: 'egg', skin: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 3, y: 0.35 },
      { id: 'hay', skin: 'hay', shape: { kind: 'box', w: 1, h: 1 }, x: 5, y: 0.5 },
      { id: 'goat', shape: { kind: 'goat', w: 1.6 }, x: 7.5, y: 0.68, fixed: true, butts: 8 },
      { id: 'crow', shape: { kind: 'crow', w: 1 }, x: 5, y: 9, fixed: true, drops: [8, 4] },
    ];
    const g = run(knock(board([hive(), ...others])), 5);
    expect(g.bees!.count).toMatchObject({ swarms: 1, swarmed: 0, foxStung: 0 });
  });

  it('goes home once the attempt is over', () => {
    const g = knock(board([hive({ bees: 20 }), hen(4), { id: 'hole', shape: { kind: 'box', w: 1, h: 0.2 }, x: 9, y: 0.1, fixed: true }], { lose: [{ type: 'touch', a: 'hen', b: 'hole' }] }));
    run(g, 8);
    expect(g.status).toBe('lost');
    run(g, 5);
    expect(swarm(g).mood).toBe('home');
  });
});

describe('hives and the rest of the game', () => {
  it('come back from an undo exactly as they were', () => {
    const level = bare([hive({ bees: 8 }), hen(4)], INKS);
    const play = (attempt: Attempt) => {
      attempt.drawShape(KNOCK);
      run(attempt, 2.5);
    };
    const once = new Attempt(level);
    play(once);
    const [h] = once.bees!.hives;
    const before = JSON.stringify([h.at, h.v, h.mood, h.since, at(once, 'hen'), once.bees!.count]);
    once.inkPick = 'honey';
    once.drawShape([[9, 0.3], [9.6, 0.3]]);
    run(once, 1);
    expect(once.bees!.hives[0].lure).not.toBeNull();
    // It is as it was the moment before the honey, and goes on from there.
    const back = new Rewinder().undo(once)!;
    const twin = back.bees!.hives[0];
    expect(JSON.stringify([twin.at, twin.v, twin.mood, twin.since, at(back, 'hen'), back.bees!.count])).toBe(before);
  });

  it('carry on on a new board in free play', () => {
    const game = FreeGame.from({ level: { ...blank(1), pieces: [hive({ bees: 8 }), hen(4), fox(8.5)] }, lines: [] });
    game.go();
    game.drawShape(KNOCK);
    run(game, 2.4);
    const was = swarm(game);
    expect(was.there).toBe(true);
    const now = game.board();
    const next = game.changed({ now, next: now });
    expect(swarm(next)).toMatchObject({ mood: 'out', at: was.at, v: was.v, since: was.since, way: was.way, there: true, times: 1 });
    expect(swarm(next).prey!.body).toBe(next.piece('hen')!.body);
    run(game, 2);
    run(next, 2);
    expect(at(next, 'hen').x).toBeCloseTo(at(game, 'hen').x, 6);
    // Take away the one they are after.
    const alone = game.changed({ now: game.board(), next: { ...game.board(), pieces: game.board().pieces.filter((p) => p.id === 'hive') } });
    expect(() => run(alone, 12)).not.toThrow();
    expect(swarm(alone).mood).toBe('home');
  });

  it('can be built in the editor and passed on, and keep their looks at any size', () => {
    const { level, sel } = addPiece(starter(1), 'hive')!;
    const p = level.pieces.find((q) => q.id === sel)!;
    const big = resize({ ...p, bees: 7.5 }, { w: 1.5 });
    expect(big.shape).toMatchObject({ kind: 'box', w: 1.5 });
    if (big.shape.kind !== 'box' || p.shape.kind !== 'box') throw new Error('a hive is a box');
    expect(big.shape.h / big.shape.w).toBeCloseTo(p.shape.h / p.shape.w);
    expect(big.y - big.shape.h / 2).toBeCloseTo(p.y - p.shape.h / 2);
    const sent = { ...level, pieces: level.pieces.map((q) => (q.id === sel ? big : q)) };
    const got = decodeLevel(encodeLevel(sent));
    if (!got.ok) throw new Error('unreadable');
    expect(got.level.pieces.find((q) => q.bees)).toMatchObject({ bees: 7.5, fixed: true });
  });

  it('are described in words', () => {
    expect(describeBees(board([hive()]).bees!)).toMatch(/^Bump into the bee hive, and for 4 seconds the bees push/);
  });

  it('cost next to nothing', () => {
    const crowd = Array.from({ length: 14 }, (_, i) => hen(0.7 + (i % 7) * 1.3, 0.5 + Math.floor(i / 7), { id: `hen${i}` }));
    let best = Infinity;
    for (let n = 0; n < 4; n++) {
      const g = board([hive({ bees: 20 }), hive({ id: 'other', x: 9, bees: 20 }), ...crowd], INKS);
      honey(g, Array.from({ length: 40 }, (_, i): Vec => [3 + (i % 2) * 0.3 + i * 0.05, 9 + (i % 3) * 0.2]));
      knock(knock(g), [[9, 8]]);
      run(g, 1);
      const from = performance.now();
      run(g, 5);
      best = Math.min(best, (performance.now() - from) / 300);
    }
    expect(best).toBeLessThan(1);
  });
});
