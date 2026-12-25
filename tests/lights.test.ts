import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { defaultGoal, defaultLost, kindOfGoal, makeGoal, subjects } from '../src/editor/goals';
import { dragHandle, handlesFor } from '../src/editor/handles';
import { cleanLevel } from '../src/editor/validate';
import { NIGHT_LEVELS } from '../src/game/chapters/night';
import type { Game } from '../src/game/engine';
import { FUSE_LIGHT, describeNight, isLit, lightsOf } from '../src/game/lights';
import { NIGHT_SOLUTIONS } from '../src/game/solutions/night';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[9.7, 13]];
const lantern = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'lantern', shape: { kind: 'box', w: 0.5, h: 0.7 }, x, y, lamp: 3, fixed: true, ...more,
});
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const fox = (x: number, to: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w: 1.6 }, x, y: 0.528, patrol: { to, speed: 1 }, ...more });
const started = (pieces: PieceDef[], extra: Partial<LevelDef> = {}) => {
  const g = board(pieces, extra);
  g.drawShape(DOT);
  return g;
};
const lit = (g: Game, a: string) => g.check({ type: 'lit', a });

describe('light', () => {
  it('falls on whatever has its middle within reach of a lantern, things in between or not', () => {
    const wall: PieceDef = { id: 'wall', shape: { kind: 'box', w: 0.3, h: 4 }, x: 3.5, y: 2, fixed: true };
    expect(lit(board([lantern(2, 0.35), hen(4.9, 0.45), wall]), 'hen')).toBe(true);
    expect(lit(board([lantern(2, 0.35), hen(5.1, 0.45)]), 'hen')).toBe(false);
    expect(isLit([], [1, 1])).toBe(false);
  });

  it('goes where the lantern goes', () => {
    const g = started([lantern(6, 9, { fixed: false }), hen(6.8, 0.45)]);
    expect(lit(g, 'hen')).toBe(false);
    run(g, 3);
    expect(lit(g, 'hen')).toBe(true);
  });

  it('comes from a fire as long as it burns, and from a line only where it is alight', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.8, h: 0.4 }, x: 1, y: 0.2, fixed: true, fire: true };
    const hay: PieceDef = { id: 'hay', shape: { kind: 'box', w: 1, h: 0.6 }, x: 6, y: 0.3, fixed: true, burns: 1 };
    const g = board([fire, hay]);
    expect(lightsOf(g).map((l) => l.at[0])).toEqual([1]);
    g.drawShape([[1.3, 0.55], [2, 0.12], [5.6, 0.12]]);
    let fuse = 0;
    let burning = false;
    run(g, 9, () => {
      const lights = lightsOf(g);
      const bits = lights.filter((l) => !l.item);
      for (const b of bits) expect(b.reach).toBe(FUSE_LIGHT);
      // A second and a half of it is alight at any time, not the whole line.
      if (bits.length) expect(Math.max(...bits.map((b) => b.at[0])) - Math.min(...bits.map((b) => b.at[0]))).toBeLessThan(2.2);
      fuse += bits.length;
      burning ||= lights.some((l) => Math.abs(l.at[0] - 6) < 0.01);
    });
    expect(fuse).toBeGreaterThan(0);
    expect(burning).toBe(true);
    expect(lightsOf(g).map((l) => l.at[0])).toEqual([1]);
  });

  it('can end an attempt, and win one', () => {
    const pieces = [lantern(6, 9, { fixed: false }), hen(6.8, 0.45)];
    const lost = run(started(pieces, { lose: [{ type: 'lit', a: 'hen' }], lost: 'Awake!' }), 3);
    expect([lost.status, lost.lostMessage]).toEqual(['lost', 'Awake!']);
    expect(run(started(pieces, { win: [{ type: 'lit', a: 'hen' }] }), 4).status).toBe('won');
  });
});

describe('a fox at night', () => {
  /** How far left and right his middle gets. */
  const beat = (pieces: PieceDef[], extra: Partial<LevelDef>, seconds = 20) => {
    const g = started(pieces, extra);
    let [low, high] = [10, 0];
    run(g, seconds, () => {
      const { x } = g.body('fox')!.getPosition();
      [low, high] = [Math.min(low, x), Math.max(high, x)];
    });
    return { g, low, high };
  };

  it('turns round at the edge of the light, but only in the dark', () => {
    const pieces = [fox(1, 9), lantern(7, 0.9)];
    const night = beat(pieces, { dark: true });
    // His nose is 0.8 m ahead of his middle, and the light starts at x = 4.
    expect(night.high).toBeGreaterThan(3);
    expect(night.high).toBeLessThan(3.3);
    expect(night.low).toBeLessThan(1.05);
    expect(beat([fox(1, 9), lantern(7, 1.8)], {}).high).toBeGreaterThan(8.5);
  });

  it('walks out of a light that has come to him', () => {
    expect(beat([fox(5, 9), lantern(7.5, 1.9)], { dark: true }, 5).high).toBeLessThan(5.2);
    const behind = beat([fox(5, 9), lantern(4.4, 1.9)], { dark: true }, 5);
    expect(behind.high).toBeGreaterThan(8.9);
  });

  it('is not bothered while he stands still, and costs no light on other levels', () => {
    const still = board([fox(5, 5, { patrol: undefined, fixed: true }), lantern(6, 2)], { dark: true });
    still.drawShape(DOT);
    run(still, 2);
    expect(still.body('fox')!.getPosition().x).toBeCloseTo(5, 6);
    expect(board([fox(1, 9)]).yard!.shuns).toBeNull();
  });
});

describe('undo and replay at night', () => {
  const state = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]).concat([[g.time]]);

  it('comes out the same every time, on rope as well', () => {
    for (const id of ['night-lighthouse', 'night-slow', 'night-darkest']) {
      const level = NIGHT_LEVELS.find((l) => l.id === id)!;
      const script = NIGHT_SOLUTIONS[id];
      const play = (stray: boolean) => {
        let g = new Attempt(level);
        for (let i = 0; i < 270; i++) {
          for (const s of script) if (i === Math.round(s.at * 60)) g.drawShape(s.points);
          g.step();
        }
        if (stray) {
          expect(g.drawShape([[0.4, 5], [1, 5]]), id).toBe(true);
          run(g, 0.5);
          g = new Rewinder().undo(g)!;
        }
        return g;
      };
      const plain = state(play(false));
      expect(state(play(false)), id).toEqual(plain);
      expect(state(play(true)), id).toEqual(plain);
    }
  });
});

describe('the levels at night', () => {
  it('are all dark, and end with the boss', () => {
    expect(NIGHT_LEVELS).toHaveLength(8);
    expect(NIGHT_LEVELS.every((l) => l.dark)).toBe(true);
    expect(NIGHT_LEVELS.map((l) => Boolean(l.boss)).lastIndexOf(true)).toBe(7);
  });

  it('need the foxes to shun the light', () => {
    for (const id of ['night-slow', 'night-lighthouse', 'night-darkest']) {
      const { dark: _, ...day } = NIGHT_LEVELS.find((l) => l.id === id)!;
      expect(replay(day, NIGHT_SOLUTIONS[id]).game.status, id).not.toBe('won');
    }
  });

  it('are described for a screen reader', () => {
    expect(describeNight([lantern(1, 1), fox(5, 9)])).toBe('It is night, and there is a lantern on the board. A fox on his round won\u2019t walk into the light.');
    expect(describeNight([lantern(1, 1), lantern(2, 1)])).toBe('It is night, and there are 2 lanterns on the board.');
    expect(describeNight([])).toBe('It is night. Fire gives light.');
  });
});

describe('night in the editor', () => {
  const level = { ...bare([hen(2, 1), lantern(5, 5, { fixed: undefined, density: 0.6 }), fox(8, 5)]), dark: true };

  it('offers light as a goal and as a way to lose, and has words for both', () => {
    const c = makeGoal(level, 'lit')!;
    expect(c).toEqual({ type: 'lit', a: 'hen' });
    expect(kindOfGoal(c, level)).toBe('lit');
    expect(subjects(level, 'lit').map((o) => o.id)).toEqual(['hen', 'fox']);
    expect(defaultGoal({ ...level, win: [c], hold: 0 })).toBe('Bring some light to the hen.');
    expect(defaultLost({ ...level, lose: [c] })).toBe('The light fell on the hen.');
    expect(makeGoal(bare([hen(2, 1)]), 'lit')).toBeNull();
  });

  it('has a knob for how far a lantern reaches', () => {
    const knob = handlesFor(level, 'lantern', 40).find((h) => h.knob === 'reach')!;
    expect(knob.at).toEqual([8, 5]);
    const drag = (x: number) => dragHandle(level, 'lantern', knob, [x, 5]).pieces.find((p) => p.id === 'lantern')!.lamp;
    expect([drag(7), drag(5.1), drag(20)]).toEqual([2, 1, 8]);
  });

  it('goes into a link and comes out again', () => {
    const clean = cleanLevel({ ...level, win: [{ type: 'lit', a: 'hen' }], lose: [{ type: 'lit', a: 'fox' }] })!;
    expect(clean).toMatchObject({ dark: true, win: [{ type: 'lit' }], lose: [{ type: 'lit' }] });
    expect(decodeLevel(encodeLevel(clean))).toMatchObject({ ok: true, level: { dark: true, win: [{ type: 'lit' }], lose: [{ type: 'lit' }], pieces: [{}, { lamp: 3 }, {}] } });
  });
});
