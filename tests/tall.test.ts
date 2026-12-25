import { describe, expect, it } from 'vitest';
import { Camera } from '../src/game/camera';
import { Game } from '../src/game/engine';
import { ROWS } from '../src/game/daily/rows';
import { planOf, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { backdropDpr } from '../src/game/render/tall';
import { makeView } from '../src/game/render/theme';
import { BOARD_H, type LevelDef } from '../src/game/types';
import { Attempt, Rewinder, flagGoal } from '../src/game/undo';
import { isDue, replay } from './replay';
import { SOLUTIONS } from './solutions';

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

describe('looking around', () => {
  const at = (more: Partial<LevelDef> = {}) => {
    const game = new Attempt(level(more));
    const camera = new Camera(game.height);
    camera.snap(game);
    const after = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        game.step();
        camera.follow(game, 1 / 60);
      }
      return camera.low;
    };
    return { game, camera, after, start: camera.low };
  };

  it('goes where the player looks, stays there, and never leaves the board', () => {
    const { game, camera, after, start } = at();
    camera.move(game, -9);
    expect(camera.low).toBe(start);
    expect(after(3)).toBeCloseTo(start - 9);
    expect(after(5)).toBeCloseTo(start - 9);
    camera.move(game, 1, true);
    expect(camera.low).toBeCloseTo(start - 8);
    camera.move(game, -Infinity);
    expect(after(5)).toBeCloseTo(0);
    camera.move(game, Infinity);
    expect(after(5)).toBeCloseTo(camera.most);
  });

  it('goes back to the hen once something happens to her', () => {
    const { game, camera, after, start } = at();
    camera.move(game, -20);
    after(2);
    // Something that lands elsewhere is no reason to.
    expect(game.drawShape([[1, 35], [1.5, 35]])).toBe(true);
    expect(after(3)).toBeCloseTo(start - 20);
    game.body('hen')!.setPosition({ x: 5, y: 33 });
    expect(after(4)).toBeGreaterThan(start - 3);
  });

  it('brings into view what it is shown, going no further than that takes', () => {
    const { game, camera, after, start } = at();
    camera.show(game, 27, 29);
    expect(after(2)).toBe(start);
    camera.show(game, 5, 8);
    expect(after(5)).toBeCloseTo(4);
    camera.show(game, 38, 39);
    expect(after(5)).toBeCloseTo(camera.most);
  });

  it('starts where the guide is', () => {
    const { start } = at({ guide: [[2, 12], [4, 13]] });
    expect(start).toBeLessThan(12);
    expect(start + BOARD_H).toBeGreaterThan(13);
  });

  it('cuts instead of gliding for those who prefer less motion, and does so rarely', () => {
    const { game, camera, start } = at();
    camera.calm = true;
    camera.move(game, -9);
    expect(camera.low).toBe(start - 9);
    camera.snap(game);
    const hen = game.body('hen')!;
    let cuts = 0;
    for (let y = 31; y > 1; y -= 0.05) {
      hen.setPosition({ x: 5, y });
      if (camera.follow(game, 1 / 60)) cuts++;
      expect(y).toBeGreaterThan(camera.low);
      expect(y).toBeLessThan(camera.low + BOARD_H);
    }
    expect(cuts).toBeLessThanOrEqual(4);
  });

  it('stays put through an undo', () => {
    const { game, camera, after } = at();
    game.drawShape([[1, 35], [1.5, 35]]);
    after(2);
    camera.move(game, -15);
    const low = after(3);
    const back = new Rewinder().undo(game)!;
    camera.meet(back);
    for (let i = 0; i < 120; i++) camera.follow(back, 1 / 60);
    expect(camera.low).toBe(low);
  });

  it('has no backdrop of more than twelve million pixels', () => {
    for (const [width, dpr, tall] of [[430, 2, 14], [900, 2, 50], [390, 3, 38]]) {
      const { width: w, height: h } = makeView(width, backdropDpr(width, dpr, tall), tall);
      expect(w * h).toBeLessThan(12.1e6);
      expect(w).toBeGreaterThan(width);
    }
  });
});

describe('flags', () => {
  const tall = LEVELS.filter((l) => l.checkpoints);
  /** Play the solution up to `seconds` after flag number `flag` went up. */
  const upTo = ({ id, ...rest }: LevelDef, flag: number, seconds: number) => {
    const game = new Attempt({ id, ...rest });
    const script = SOLUTIONS[id].filter((s) => (s.flag ?? 0) < flag);
    let after = 0;
    for (let i = 0; i < 60 * 60 && after < seconds * 60; i++) {
      while (script.length && isDue(game, script[0])) {
        const { points, ink = game.inkPick } = script.shift()!;
        game.inkPick = ink;
        expect(game.drawShape(points)).toBe(true);
      }
      game.step();
      if (game.flags!.reached >= flag) after++;
    }
    return game;
  };
  const shot = (game: Attempt) => JSON.stringify([game.time, game.pieces.map((p) => [p.body.getPosition(), p.body.getAngle(), p.body.getLinearVelocity()]), game.drawn.map((d) => [d.body.getPosition(), d.body.getAngle()])]);

  it('go up one after the other, and are passed on the way to a win', () => {
    for (const l of tall) {
      const { game } = replay(l, SOLUTIONS[l.id]);
      const times = game.flags!.flags.map((f) => f.raisedAt!);
      expect(times, l.id).toEqual([...times].sort((a, b) => a - b));
      expect(times[0], l.id).toBeGreaterThan(0);
    }
  });

  it.each(tall.map((l) => [l.id, l] as const))('%s goes on from every one of them, just as it was', (_, l) => {
    for (let flag = 1; flag <= l.checkpoints!.length; flag++) {
      const game = upTo(l, flag, 2);
      const before = shot(game);
      const until = game.steps;
      expect(flagGoal(game)).toBeNull();
      const shapes = game.drawn.length;
      // A dot somewhere out of the way, if there is room for one.
      let drawn = false;
      for (let y = l.tall! - 1; y > 0 && !drawn; y--) for (let x = 0.5; x < 10 && !drawn; x++) drawn = game.drawShape([[x, y]]);
      expect(drawn).toBe(true);
      const { step } = flagGoal(game)!;
      for (let i = 0; i < 90 && game.status === 'running'; i++) game.step();
      const back = new Rewinder().toFlag(game)!;
      expect(back.steps).toBe(step);
      expect(back.drawn).toHaveLength(shapes);
      expect(back.flags!.reached).toBe(flag);
      // Carrying on from there leads to where it was.
      back.waiting = false;
      while (back.steps < until) back.step();
      expect(shot(back)).toBe(before);
    }
  });

  it('can be gone back to after a loss, and all of it is replayed after a win', () => {
    const l = LEVELS.find((x) => x.id === 'tall-rube-goldbird')!;
    const game = upTo(l, 1, 2);
    // Turning the belt round without a bridge sends her down to the fox.
    expect(game.drawShape(SOLUTIONS[l.id][2].points)).toBe(true);
    for (let i = 0; i < 60 * 20 && game.status !== 'lost'; i++) game.step();
    expect(game.status).toBe('lost');
    let back = new Rewinder().toFlag(game)!;
    expect(back.status).toBe('running');
    back.waiting = false;
    const rest = SOLUTIONS[l.id].slice(1);
    for (let i = 0; i < 60 * 60 && back.status === 'running'; i++) {
      while (rest.length && isDue(back, rest[0])) expect(back.drawShape(rest.shift()!.points)).toBe(true);
      back.step();
    }
    expect(back.status).toBe('won');
    expect(back.result().shapes).toBe(SOLUTIONS[l.id].length);
    expect(flagGoal(back)).toBeNull();
    const again = new Playback(back);
    while (again.status !== 'won' && again.steps < back.steps + 10) again.step();
    expect(again.steps).toBe(back.steps);
    expect(again.flags!.reached).toBe(l.checkpoints!.length);
  });

  it('get a hint for the next puzzle, not for the ones behind her', () => {
    const l = LEVELS.find((x) => x.id === 'tall-way-down')!;
    const plan = planOf(l, SOLUTIONS[l.id]);
    // Some other bridge than the one in the plan did it.
    const game = new Attempt(l);
    game.drawShape([[2.8, 25.2], [8.6, 24.4]]);
    expect(todo(plan, game).type).toBe('restart');
    for (let i = 0; i < 60 * 20 && !game.flags!.reached; i++) game.step();
    expect(todo(plan, game)).toEqual({ type: 'draw', at: 1 });
    game.drawShape([[5, 20], [7, 20]]);
    expect(todo(plan, game)).toEqual({ type: 'restart', flag: true });
  });

  it('are never on the daily puzzle', () => {
    const bases = new Set(ROWS.map((r) => r.base));
    for (const l of LEVELS.filter((x) => x.tall)) expect(bases.has(l.id), l.id).toBe(false);
  });
});
