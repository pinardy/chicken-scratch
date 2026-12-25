import { describe, expect, it } from 'vitest';
import { Camera } from '../src/game/camera';
import { Game } from '../src/game/engine';
import { BOARD_H, type LevelDef } from '../src/game/types';

const level = (more: Partial<LevelDef> = {}): LevelDef => ({
  id: 'tower',
  title: 'Tower',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces: [
    { id: 'shelf', x: 5, y: 30, shape: { kind: 'box', w: 6, h: 0.4 }, fixed: true },
    { id: 'hen', x: 5, y: 31, shape: { kind: 'ball', r: 0.45 }, skin: 'hen' },
  ],
  win: [{ type: 'above', a: 'hen', y: 50 }],
  hold: 1,
  par: { time: 1, shapes: 1 },
  tall: 40,
  ...more,
});

describe('boards taller than the screen', () => {
  it('can be drawn on all the way up, and no further', () => {
    const game = new Game(level());
    expect(game.drawShape([[1, 35], [2, 60]])).toBe(true);
    const top = Math.max(...game.drawn[0].points.map(([, y]) => y + game.drawn[0].body.getPosition().y));
    expect(top).toBeGreaterThan(39);
    expect(top).toBeLessThanOrEqual(40);
  });

  it('starts with the hen on screen, follows her and never leaves the board', () => {
    const game = new Game(level());
    const camera = new Camera(game.height);
    camera.snap(game);
    const hen = game.body('hen')!;
    const seen = () => hen.getPosition().y > camera.low && hen.getPosition().y < camera.low + BOARD_H;
    expect(seen()).toBe(true);
    for (const [y, low] of [[1, 0], [39.5, 26]]) {
      hen.getPosition().y = y;
      hen.setPosition({ x: 5, y });
      for (let i = 0; i < 300; i++) camera.follow(game, 1 / 60);
      expect(seen()).toBe(true);
      expect(camera.low).toBeCloseTo(low);
    }
    expect(camera.follow(game, 1 / 60)).toBe(false);
  });

  it('holds still while a line is being drawn', () => {
    const game = new Game(level());
    const camera = new Camera(game.height);
    camera.snap(game);
    game.body('hen')!.setPosition({ x: 5, y: 5 });
    expect(game.beginStroke([1, 35])).toBe(true);
    expect(camera.follow(game, 1 / 60)).toBe(false);
    game.cancelStroke();
    expect(camera.follow(game, 1 / 60)).toBe(true);
  });
});
