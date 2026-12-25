import { describe, expect, it } from 'vitest';
import type { Game } from '../src/game/engine';
import type { LevelDef, PieceDef } from '../src/game/types';
import { board } from './board';

/** Where parts that were made apart from each other meet on one board. */

const hen = (x: number, y = 0.45): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
/** A board under way for so many seconds, or until it is over, since something was drawn in the corner. */
function play(pieces: PieceDef[], level: Partial<LevelDef>, seconds: number): Game {
  const game = board(pieces, level);
  game.drawShape([[9.5, 0.1], [9.7, 0.1]]);
  for (let i = 0; i < seconds * 60 && game.status === 'running'; i++) game.step();
  return game;
}

describe('a thunderstorm', () => {
  it('wakes the bees when it strikes their hive', () => {
    const hive: PieceDef = { id: 'hive', shape: { kind: 'box', w: 0.9, h: 1.1 }, x: 2, y: 9, fixed: true, bees: 5 };
    expect(play([hive, hen(6)], { storm: { every: 2 } }, 1.9).bees!.count.swarms).toBe(0);
    expect(play([hive, hen(6)], { storm: { every: 2 } }, 3).bees!.count.swarms).toBe(1);
  });

  it('takes a chick that has only just hatched for a bird', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 1.2, h: 0.4 }, x: 4, y: 8.2, fixed: true, fire: true };
    const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 2, h: 0.3 }, x: 5.5, y: 8.25, fixed: true };
    const post: PieceDef = { id: 'post', shape: { kind: 'box', w: 0.2, h: 0.5 }, x: 6.4, y: 8.5, fixed: true };
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5.4, y: 8.75, skin: 'egg', fragile: 5, hatches: 1 };
    const game = play([fire, shelf, post, egg], { storm: { every: 3 } }, 4);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(game.lostMessage).toBe('Lightning struck the chick.');
  });
});

describe('an upside-down zone', () => {
  const upside = [{ x: 3, y: 0, w: 4, h: 8 }];
  const ceiling: PieceDef = { id: 'ceiling', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 6, fixed: true };

  it('has an egg hatch on the ceiling, and the chick walk along it to the hen', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 4.2, y: 5.4, skin: 'egg', fragile: 5, hatches: 1 };
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.4, h: 0.4 }, x: 3.2, y: 5.2, fixed: true, fire: true };
    const game = play([ceiling, fire, egg, hen(6.3, 5.3)], { upside }, 5);
    expect(game.hatching!.count.hatched).toBe(1);
    const chick = game.body('egg')!.getPosition();
    expect(chick.y).toBeGreaterThan(5.4);
    expect(chick.x).toBeGreaterThan(4.9);
  });

  it('is no hiding place from the bees', () => {
    const hive: PieceDef = { id: 'hive', shape: { kind: 'box', w: 0.9, h: 1.1 }, x: 1, y: 9, fixed: true, bees: 5 };
    const ball: PieceDef = { id: 'ball', shape: { kind: 'ball', r: 0.3 }, x: 1, y: 11, metal: true };
    const game = play([ceiling, hive, ball, hen(4.2, 5.3)], { upside }, 5);
    expect(game.bees!.count.swarmed).toBeGreaterThan(0);
    expect(game.body('hen')!.getPosition().x).toBeGreaterThan(5);
  });

  it('has things roll the other way there when the board is tipped', () => {
    const game = board([ceiling, hen(5, 5.4), { id: 'low', shape: { kind: 'ball', r: 0.4 }, x: 8.5, y: 0.4 }], { upside, tilt: 20 });
    game.tip(20);
    game.drawShape([[0.3, 0.1], [0.5, 0.1]]);
    for (let i = 0; i < 45; i++) game.step();
    // The right side is down, so what falls up goes to the left.
    expect(game.body('low')!.getPosition().x).toBeGreaterThan(8.7);
    expect(game.body('hen')!.getPosition().x).toBeLessThan(4.8);
  });
});

describe('mushrooms', () => {
  const patch = (x: number, y: number, mushroom: 'shrink' | 'grow'): PieceDef => ({ id: 'patch', shape: { kind: 'box', w: 1.6, h: 1 }, x, y, fixed: true, mushroom });
  const radius = (game: Game, id: string) => game.body(id)!.getFixtureList()!.getShape().getRadius();

  it('shrink an egg, and a small chick hatches', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.6, h: 0.4 }, x: 3.8, y: 0.2, fixed: true, fire: true };
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 1.6, skin: 'egg', hatches: 1 };
    const game = play([patch(5, 0.5, 'shrink'), fire, egg], {}, 4);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(radius(game, 'egg')).toBeLessThan(0.2);
  });

  it('are nothing for lightning to strike', () => {
    const game = play([patch(5, 12, 'grow'), { id: 'post', shape: { kind: 'box', w: 0.4, h: 3 }, x: 2, y: 1.5, fixed: true }], { storm: { every: 2 } }, 3);
    expect(game.check({ type: 'struck', a: 'post' })).toBe(true);
  });

  it('leave a thing falling up where it did', () => {
    const upside = [{ x: 3, y: 0, w: 4, h: 8 }];
    const ceiling: PieceDef = { id: 'ceiling', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 6, fixed: true };
    const game = play([ceiling, patch(5, 3, 'grow'), hen(5, 1)], { upside }, 5);
    expect(radius(game, 'hen')).toBeCloseTo(0.9, 2);
    expect(game.body('hen')!.getPosition().y).toBeCloseTo(6 - 0.15 - 0.9, 1);
  });

  it('are something to tip things into', () => {
    const game = board([patch(8, 0.5, 'shrink'), hen(5)], { tilt: 20 });
    game.tip(20);
    game.drawShape([[0.3, 0.1], [0.5, 0.1]]);
    for (let i = 0; i < 180; i++) game.step();
    expect(radius(game, 'hen')).toBeCloseTo(0.225, 2);
  });
});
