import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { DROPS_LEVELS } from '../src/game/chapters/drops';
import { GULP_TIME, describeDrops, metresOf } from '../src/game/drops';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import { DROPS_SOLUTIONS } from '../src/game/solutions/drops';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble, tumble } from './jumble';
import { act, isDue, replay } from './replay';
import { expectSame, stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const drop = (x: number, y: number, ink = 3, id = 'drop'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.4 }, x, y, fixed: true, inkDrop: ink });
const ball = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.4 }, x, y, ...more });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 5, ...more }) as PieceDef;
const limited = (pieces: PieceDef[], inkLimit = 2, extra: Partial<LevelDef> = {}) => board(pieces, { inkLimit, ...extra });
/** Something small in a corner, which sets things going. It costs a dot. */
const off: Vec[] = [[0.3, 0.3]];
const go = (g: Game, seconds: number) => {
  expect(g.drawShape(off)).toBe(true);
  return run(g, seconds);
};
const taken = (g: Game) => g.drops!.count.dropsTaken;

afterEach(() => vi.restoreAllMocks());

describe('a drop of ink', () => {
  it('goes in the pot when something falls on it, once, and then it is gone', () => {
    const g = limited([drop(5, 3), ball('hen', 5, 6)]);
    g.drawShape(off);
    const before = g.inkLeft;
    run(g, 0.3);
    expect(g.inkLeft).toBe(before);
    run(g, 3);
    expect(g.inkLeft).toBeCloseTo(before + 3, 9);
    expect(g.body('drop')!.isActive()).toBe(false);
    // And whatever comes next finds nothing there.
    g.body('hen')!.setTransform({ x: 5, y: 6 }, 0);
    run(g, 3);
    expect(taken(g)).toBe(1);
    expect(g.inkLeft).toBeCloseTo(before + 3, 9);
  });

  it('fills the pot beyond where it began, and all of that can be drawn with', () => {
    const g = limited([drop(5, 3, 4)], 1, { bonus: { type: 'ink', max: 9 } });
    g.drawShape([[5, 6]]);
    run(g, 2);
    expect(g.inkLeft).toBeGreaterThan(4);
    expect(g.drawShape([[1, 9], [5.2, 9]])).toBe(true);
    expect(g.inkLeft).toBeLessThan(0.6);
    // What has been spent is told in full, however much was poured in.
    expect(g.inkSpent).toBeGreaterThan(4.2);
  });

  it('is taken by anything that moves: a hen, a chick, a crate, a cannonball and what is drawn', () => {
    for (const thing of [ball('hen', 5, 6), make('chick', { y: 6 }), make('crate', { y: 6 }), make('cannonball', { y: 6 }), make('egg', { y: 6 })]) {
      expect(taken(go(limited([drop(5, 3), thing]), 2)), thing.id).toBe(1);
    }
    for (const points of [[[5, 6]], [[4, 6], [6, 6]]] as Vec[][]) {
      const g = limited([drop(5, 3)], 3);
      g.drawShape(points);
      expect(taken(run(g, 2))).toBe(1);
    }
  });

  it('slows nothing down', () => {
    const fall = (pieces: PieceDef[]) => go(limited([...pieces, ball('hen', 5, 9)]), 1.2).body('hen')!.getPosition().y;
    expect(fall([drop(5, 7)])).toBe(fall([]));
  });

  it('is left alone by a gate and a fox, which only go to and fro', () => {
    const gate = limited([drop(5, 3), { id: 'gate', shape: { kind: 'box', w: 2, h: 0.4 }, x: 5, y: 1, fixed: true, gate: { to: [5, 6] } }, make('button', { x: 2, y: 0.2, button: { opens: 'gate' } }), ball('knock', 2, 2, { metal: true, density: 4 })]);
    go(gate, 5);
    expect(gate.body('gate')!.getPosition().y).toBeGreaterThan(4);
    expect(taken(gate)).toBe(0);
    const fox = limited([drop(5, 0.6), make('fox', { x: 3, y: 0.5, patrol: { to: 7, speed: 2 } })]);
    go(fox, 1.5);
    expect(fox.body('fox')!.getPosition().x).toBeGreaterThan(5);
    run(fox, 3);
    expect(taken(fox)).toBe(0);
  });

  it('stops the pen, and no longer when it is gone', () => {
    const g = limited([drop(5, 3), ball('hen', 5, 8)], 8);
    g.beginStroke([3, 3]);
    g.extendStroke([7, 3]);
    g.endStroke();
    expect(8 - g.inkLeft).toBeLessThan(2);
    run(g, 3);
    expect(taken(g)).toBe(1);
    const before = g.inkLeft;
    g.drawShape([[3, 3], [7, 3]]);
    expect(before - g.inkLeft).toBeGreaterThan(3.5);
  });

  it('comes in time for the line that is being drawn', () => {
    const g = limited([drop(8, 3), ball('hen', 8, 8)], 1.5);
    g.drawShape(off);
    g.beginStroke([1, 9]);
    g.extendStroke([5, 9]);
    expect(g.inkLeft).toBe(0);
    run(g, 2);
    expect(g.inkLeft).toBeCloseTo(3, 6);
    g.extendStroke([5, 9]);
    expect(g.inkLeft).toBeLessThan(0.5);
  });

  it('is of no use once the attempt is over', () => {
    const g = limited([drop(5, 3), ball('hen', 5, 9), ball('early', 2, 1)], 2, { lose: [{ type: 'touch', a: 'early', b: 'floor' }] });
    go(g, 3);
    expect(g.status).toBe('lost');
    expect(taken(g)).toBe(0);
  });
});

describe('levels without drops, or without a limit', () => {
  it('have none of it', () => {
    expect(board([ball('hen', 5, 3)], { inkLimit: 3 }).drops).toBeNull();
    expect(board([ball('hen', 5, 3)]).drops).toBeNull();
    expect(board([drop(5, 3)]).drops).toBeNull();
  });

  it('come to rest on a board with drops, too', () => {
    const g = limited([drop(5, 6)]);
    expect(g.drops!.stirring).toBe(false);
    g.drawShape([[5, 9]]);
    while (!taken(g)) g.step();
    expect(g.drops!.stirring).toBe(true);
    run(g, GULP_TIME + 0.1);
    expect(g.drops!.stirring).toBe(false);
  });
});

describe('drops of ink and the rest of the game', () => {
  const level = bare([drop(5, 3, 3), drop(7, 1, 2, 'second'), ball('hen', 5, 6), ball('late', 7, 12)], { inkLimit: 1.5 });
  const steps = (a: Attempt, s: number) => {
    for (let i = 0; i < s * 60; i++) a.step();
  };
  const play = () => {
    const a = new Attempt(level);
    a.drawShape(off);
    steps(a, 1.2);
    a.drawShape([[1, 8], [4.2, 8]]);
    steps(a, 0.5);
    return a;
  };

  it('are undone and played again to the last digit', () => {
    const a = play();
    expect(taken(a)).toBe(2);
    const { inkLeft } = a;
    const back = new Rewinder().undo(a)!;
    // The first was taken before the line and stays so, the second is there again.
    expect(taken(back)).toBe(1);
    expect(back.body('second')!.isActive()).toBe(true);
    expect(back.inkLeft).toBeCloseTo(inkLeft + 3.2 - 2, 1);
    back.drawShape([[1, 8], [4.2, 8]]);
    steps(back, 0.5);
    expectSame(stateOf(back), stateOf(a), 'after an undo');
    const start = new Rewinder().undo(new Rewinder().undo(back)!)!;
    expect(taken(start)).toBe(0);
    expect(start.inkLeft).toBe(1.5);
    expect(start.body('drop')!.isActive()).toBe(true);
    expect(taken(new Attempt(level))).toBe(0);
  });

  it('are the same in a replay', () => {
    const { game } = replay(DROPS_LEVELS[0], DROPS_SOLUTIONS['drops-top-up']);
    expect(game.status).toBe('won');
    const a = new Attempt(DROPS_LEVELS[0]);
    const pending = [...DROPS_SOLUTIONS['drops-top-up']];
    while (a.status !== 'won') {
      while (pending.length && isDue(a, pending[0])) act(a, pending.shift()!);
      a.step();
    }
    const again = new Playback(a);
    for (let i = 0; i < 4000 && again.steps < a.steps; i++) again.step();
    expect(again.status).toBe('won');
    expect(again.inkLeft).toBe(a.inkLeft);
  });

  it('are the same twice among everything else', () => {
    for (const seed of [1, 6, 11, 16]) {
      expect(jumble(seed).level.inkLimit).toBe(4);
      expect(tumble(seed, 8), `seed ${seed}`).toBe(tumble(seed, 8));
    }
  });

  it('are taken by what a fan blows, a bubble carries and a balloon line lifts', () => {
    const fan = limited([drop(7, 0.6), make('fan', { x: 1, y: 0.6 }), ball('hen', 3, 0.4, { density: 0.2 })]);
    expect(taken(go(fan, 6))).toBe(1);
    const bubble = limited([drop(5, 5), make('wand', { x: 5, y: 0.4, wand: { every: 20, first: 1, size: 0.6 } }), ball('hen', 5, 1.3)]);
    expect(taken(go(bubble, 12))).toBe(1);
    const up = limited([drop(5, 5)], 3, { inks: ['balloon'] });
    up.inkPick = 'balloon';
    up.drawShape([[4.5, 2], [5.5, 2]]);
    expect(taken(run(up, 6))).toBe(1);
  });

  it('stay for a rope of ink, a mirrored board and a dark one', () => {
    const rope = limited([drop(5, 3)], 4, { inks: ['rope'] });
    rope.drawShape([[4, 5], [6, 5]]);
    expect(taken(run(rope, 3))).toBe(1);
    const mirror = limited([drop(8, 3)], 4, { mirror: true });
    // Drawn on the left. Only the reflection falls on the drop.
    mirror.drawShape([[2, 6]]);
    expect(taken(run(mirror, 3))).toBe(1);
    expect(taken(go(limited([drop(5, 3), ball('hen', 5, 6)], 2, { dark: true }), 2))).toBe(1);
  });

  it('are heard', () => {
    const topUp = vi.spyOn(sfx, 'topUp').mockImplementation(() => {});
    const g = limited([drop(5, 3), ball('hen', 5, 6)]);
    const tell = gameSounds(g);
    g.drawShape(off);
    for (let i = 0; i < 180; i++) {
      g.step();
      tell();
    }
    expect(topUp).toHaveBeenCalledTimes(1);
  });

  it('are told in words', () => {
    const g = limited([drop(5, 3, 1.5), drop(8, 9, 2, 'other')]);
    expect(describeDrops(g.drops!)).toContain('are 2 drops of ink on the board: 1.5 metres 5 metres across and 3 up and 2 metres 8 metres across and 9 up');
    expect(metresOf(2)).toBe('2');
    expect(metresOf(1.25)).toBe('1.3');
  });

  it('go through a link', () => {
    const boss = DROPS_LEVELS.at(-1)!;
    const back = decodeLevel(encodeLevel(boss));
    if (!back.ok) throw new Error('no level in that link');
    expect(back.level.pieces.filter((p) => p.inkDrop).map((p) => p.inkDrop)).toEqual(boss.pieces.filter((p) => p.inkDrop).map((p) => p.inkDrop));
    expect(back.level.inkLimit).toBe(boss.inkLimit);
  });

  it('cost next to nothing', () => {
    const watch = stopwatch();
    for (let i = 0; i < 5; i++) {
      const g = limited([...Array.from({ length: 8 }, (_, k) => drop(1 + k, 2 + (k % 3) * 2, 2, `d${k}`)), ...Array.from({ length: 8 }, (_, k) => ball(`b${k}`, 1 + k, 9))]);
      g.drawShape(off);
      watch.time(() => run(g, 5));
    }
    expect(watch.best / 300).toBeLessThan(0.3);
  });
});

describe('the levels of the chapter', () => {
  it.each(DROPS_LEVELS.map((l) => [l.id, l] as const))('%s can only be won with its drops', (id, level) => {
    const script = DROPS_SOLUTIONS[id];
    const full = replay(level, script, 25);
    expect(full.drawable).toBe(true);
    expect(full.game.status).toBe('won');
    // It takes all of them, and more ink than there is to begin with.
    expect(full.game.drops!.left).toBe(0);
    expect(level.inkLimit! + full.game.drops!.taken - full.game.inkLeft).toBeGreaterThan(level.inkLimit!);
    const dry = replay({ ...level, pieces: level.pieces.filter((p) => !p.inkDrop) }, script, 25);
    expect(dry.game.status).not.toBe('won');
  });
});
