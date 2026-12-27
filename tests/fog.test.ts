import { describe, expect, it } from 'vitest';
import { FOG_LEVELS } from '../src/game/chapters/fog';
import { mirrored, twisted } from '../src/game/daily/twist';
import { FogWatch, describeFog, driftOf, fogOf } from '../src/game/fog';
import { Playback } from '../src/game/playback';
import { FOG_SOLUTIONS } from '../src/game/solutions/fog';
import { pull } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { act, replay } from './replay';

const yard: LevelDef = {
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: '', hint: '', hold: 0, fog: 3,
  pieces: [{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 9, skin: 'hen' }, { id: 'shelf', shape: { kind: 'box', w: 2, h: 0.4 }, x: 2, y: 5, fixed: true }],
  win: [{ type: 'touch', a: 'hen', b: 'floor' }],
  par: { time: 9, shapes: 1 },
};
const LINE: Vec[] = [[6, 2], [8, 2]];
const start = (extra: Partial<LevelDef> = {}) => {
  const game = new Attempt({ ...yard, ...extra });
  return { game, fog: fogOf(game)! };
};
/** Real time goes by, a frame at a time. */
const wait = (fog: FogWatch, seconds: number, more?: Parameters<FogWatch['step']>[1]) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) fog.step(1 / 60, more);
};

describe('fog', () => {
  it('comes in when the time to look is up, and takes a moment over it', () => {
    const { fog } = start();
    expect([fog.seconds, fog.isIn, fog.look]).toEqual([3, false, undefined]);
    wait(fog, 2.5);
    expect([fog.seconds, fog.look]).toEqual([1, undefined]);
    wait(fog, 0.8);
    expect(fog.isIn).toBe(true);
    expect(fog.look!.thick).toBeGreaterThan(0.2);
    expect(fog.look!.thick).toBeLessThan(1);
    wait(fog, 1);
    expect(fog.look).toEqual({ thick: 1, bump: null });
  });

  it('comes in at once when a line is begun, and stays if that is given up', () => {
    const { game, fog } = start();
    wait(fog, 0.5);
    game.beginStroke(LINE[0]);
    fog.step(1 / 60);
    expect(fog.isIn).toBe(true);
    game.cancelStroke();
    wait(fog, 1);
    expect(fog.look!.thick).toBe(1);
  });

  it('comes in when something else is taken in hand: a stamp or a slingshot', () => {
    const { fog } = start();
    fog.step(1 / 60, { held: true });
    expect(fog.isIn).toBe(true);
    const sling: PieceDef = { id: 'sling', shape: { kind: 'box', w: 0.3, h: 1.4 }, x: 3, y: 0.7, fixed: true, sling: 9 };
    const other = start({ pieces: [...yard.pieces, sling] });
    const at = other.game.slings!.slings[0].at;
    other.game.pull = { sling: 0, to: [at[0] - 1, at[1]] };
    other.fog.step(1 / 60);
    expect(other.fog.isIn).toBe(true);
    expect(pull(1, 1).pull).toBeDefined();
  });

  it('lifts for good once the first shape has landed', () => {
    const { game, fog } = start();
    wait(fog, 4.5);
    game.drawShape(LINE);
    expect([fog.isIn, fog.seconds]).toEqual([false, null]);
    wait(fog, 1);
    expect(fog.look).toBeUndefined();
    game.beginStroke([8, 6]);
    wait(fog, 1);
    expect(fog.look).toBeUndefined();
  });

  it('stays on pin levels until the player lets go', () => {
    const { game, fog } = start({ pins: 2 });
    game.drawShape(LINE);
    wait(fog, 1);
    expect(fog.look!.thick).toBe(1);
    game.tapPin([7, 2]);
    game.drawShape([[6, 4], [8, 4]]);
    wait(fog, 1);
    expect(fog.look!.thick).toBe(1);
    game.start();
    wait(fog, 1);
    expect(fog.look).toBeUndefined();
  });

  it('gives another look for the asking, also with shapes on the board', () => {
    const { game, fog } = start({ pins: 1 });
    fog.again();
    expect(fog.seconds).toBe(3);
    game.drawShape(LINE);
    wait(fog, 1);
    fog.again();
    wait(fog, 1.5);
    expect([fog.seconds, fog.look]).toEqual([2, undefined]);
    game.tapPin([7, 2]);
    fog.step(1 / 60);
    expect(fog.isIn).toBe(true);
  });

  it('gives a look after starting again and after an undo of the first shape, but not of the second on a pin level', () => {
    const { game, fog } = start();
    game.drawShape(LINE);
    wait(fog, 1);
    expect(fogOf(new Rewinder().undo(game)!)!.seconds).toBe(3);
    const held = start({ pins: 1 }).game;
    held.drawShape(LINE);
    held.drawShape([[6, 4], [8, 4]]);
    const back = fogOf(new Rewinder().undo(held)!)!;
    expect([back.isIn, back.look!.thick]).toEqual([true, 1]);
  });

  it('shows for a moment what a line has run into, or was refused by', () => {
    const { game, fog } = start();
    wait(fog, 4.5);
    game.beginStroke([2, 7]);
    game.extendStroke([2, 3]);
    fog.step(1 / 60);
    expect(fog.look!.bump!.at[1]).toBeGreaterThan(5.1);
    expect(fog.look!.bump!.at[1]).toBeLessThan(5.6);
    game.cancelStroke();
    wait(fog, 1.5);
    expect(fog.look!.bump).toBeNull();
    const denied: Vec = [2, 5];
    fog.step(1 / 60, { denied });
    expect(fog.look!.bump!.at).toBe(denied);
    wait(fog, 1.5, { denied });
    expect(fog.look!.bump).toBeNull();
  });

  it('gives the player no less of a look at a boss, whose sign hangs over the board at first', () => {
    const { fog } = start();
    fog.hold(1.8);
    wait(fog, 1.7);
    expect(fog.seconds).toBe(3);
    wait(fog, 1.3);
    expect(fog.seconds).toBe(2);
  });

  it('hides the board under a sheet while the time to look stands still', () => {
    const { fog } = start();
    wait(fog, 1.1);
    expect(fog.cover()).toBe(true);
    expect(fog.cover()).toBe(false);
    expect([fog.look!.thick, fog.seconds]).toEqual([1, 2]);
    fog.step(1 / 60);
    expect([fog.look, fog.seconds]).toEqual([undefined, 2]);
  });

  it('doesn\u2019t slide in for those who prefer less motion, nor drift, and looks no different from one step of its drift to the next', () => {
    const { game, fog } = start();
    game.beginStroke(LINE[0]);
    fog.step(1 / 60, { still: true });
    expect(fog.look!.thick).toBe(1);
    expect(driftOf(0)).toBe(0);
    const frames = new Set(Array.from({ length: 60 }, (_, i) => fog.notch(i / 60)));
    expect(frames.size).toBe(8);
  });

  it('is not there without the field, in a replay, or on a board that is already moving', () => {
    expect(fogOf(new Attempt({ ...yard, fog: undefined }))).toBeNull();
    const { game } = start();
    game.drawShape(LINE);
    for (let i = 0; i < 300 && game.status !== 'won'; i++) game.step();
    expect(game.status).toBe('won');
    expect(fogOf(new Playback(game, () => {}, false))).toBeNull();
    expect(new FogWatch(game).look).toBeUndefined();
  });

  it('makes no difference to what happens', () => {
    for (const level of FOG_LEVELS) {
      const play = (l: LevelDef) => replay(l, FOG_SOLUTIONS[l.id]).game.time;
      expect(play(level)).toBe(play({ ...level, fog: undefined }));
    }
  });

  it('comes along to the daily puzzle, and has words for screen readers', () => {
    expect(twisted(FOG_LEVELS[0], { mirror: true }).fog).toBe(FOG_LEVELS[0].fog);
    expect(mirrored(FOG_LEVELS[0]).fog).toBe(FOG_LEVELS[0].fog);
    expect(describeFog(1)).toContain('1 second ');
    expect(describeFog(7)).toContain('7 seconds');
  });
});

describe('the levels in the fog', () => {
  // A slip of memory: every shape as a whole lands somewhere else, up to so many metres off either way.
  const OFF = 0.3;

  it('leave room for a line from memory', () => {
    for (const level of FOG_LEVELS) {
      let won = 0;
      const offs: Vec[] = [[OFF, OFF], [-OFF, OFF], [OFF, -OFF], [-OFF, -OFF], [OFF, 0], [-OFF, 0], [0, OFF], [0, -OFF]];
      offs.forEach(([dx, dy], i) => {
        // Not all of them the same way.
        const script = FOG_SOLUTIONS[level.id].map((s, n) => {
          const [x, y] = n % 2 ? offs[(i + 3) % offs.length] : [dx, dy];
          const moved = (p: Vec): Vec => [p[0] + x, p[1] + y];
          return { ...s, points: s.points.map(moved), pins: s.pins?.map(moved) };
        });
        if (replay(level, script).game.status === 'won') won++;
      });
      expect(won, level.id).toBeGreaterThanOrEqual(6);
    }
  });

  it('are not solved by a dot in a corner', () => {
    for (const level of FOG_LEVELS) {
      const game = new Attempt(level);
      expect(act(game, { at: 0, points: [[9.8, 13.8]] })).toBe(true);
      game.start();
      for (let i = 0; i < 30 * 60; i++) game.step();
      expect(game.status, level.id).not.toBe('won');
      if (game.status === 'running') expect(game.isMoving(), level.id).toBe(false);
    }
  });
});
