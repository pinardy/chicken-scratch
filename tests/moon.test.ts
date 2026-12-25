import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { FreeGame } from '../src/free/freeGame';
import { SCENES } from '../src/free/scenes';
import { henDrop } from '../src/game/crates';
import { safeDrop } from '../src/game/eggs';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { EARTH, gravityOf, MOON, paceIn, weightIn } from '../src/game/moon';
import { Playback } from '../src/game/playback';
import { powerOf } from '../src/game/rockets';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const up = (g: Game, id = 'hen'): number => g.pieces.find((p) => p.def.id === id)!.body.getPosition().y;
/** The same board on the farm and on the moon, both set going by a dot in the corner. */
const both = (pieces: PieceDef[]): Game[] =>
  [undefined, true].map((moon) => {
    const g = board(pieces, { moon });
    g.drawShape([[0.3, 0.3]]);
    return g;
  });
/** Seconds until something is so, or a minute. */
const until = (g: Game, yes: () => boolean): number => {
  let n = 0;
  while (!yes() && n++ < 3600) g.step();
  return n / 60;
};
const highest = (g: Game, seconds: number, id = 'hen'): number => {
  let top = 0;
  run(g, seconds, () => (top = Math.max(top, up(g, id))));
  return top;
};

describe('weight on the moon', () => {
  it('is a quarter, and falls take twice as long', () => {
    const [farm, moon] = both([hen(5, 10)]);
    expect([weightIn(farm.world), paceIn(farm.world)]).toEqual([1, 1]);
    expect([weightIn(moon.world), paceIn(moon.world)]).toEqual([0.25, 0.5]);
    expect([gravityOf({}), gravityOf({ moon: true })]).toEqual([EARTH, MOON]);
    const [a, b] = [farm, moon].map((g) => until(g, () => up(g) < 0.6));
    expect(b / a).toBeCloseTo(2, 1);
  });

  it('leaves the height of a trampoline what the level says', () => {
    const mat: PieceDef = { id: 'mat', shape: { kind: 'box', w: 3, h: 0.5 }, x: 5, y: 0.25, fixed: true, spring: 6 };
    const [a, b] = both([mat, hen(5, 2)]).map((g) => {
      until(g, () => up(g) < 1);
      return highest(g, 6);
    });
    expect(a).toBeGreaterThan(5);
    expect(b).toBeCloseTo(a, 0);
  });

  it('is so little that a gentle fan lifts a hen', () => {
    const fan: PieceDef = { id: 'fan', shape: { kind: 'box', w: 0.7, h: 2.4 }, x: 5, y: 0.35, angle: 90, fixed: true, wind: { reach: 12, push: 6 } };
    const [a, b] = both([fan, hen(5, 1.2)]).map((g) => highest(g, 8));
    expect(a).toBeLessThan(1.5);
    expect(b).toBeGreaterThan(6);
  });

  it('presses a button with as many metres of line', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.2 }, x: 5, y: 0.1, fixed: true, button: { load: 3 } };
    const down = (g: Game, metres: number) => {
      g.drawShape([[5 - metres / 2, 1], [5 + metres / 2, 1]]);
      run(g, 5);
      return g.gates!.buttons[0].down;
    };
    for (const metres of [2.2, 3.8]) {
      const [a, b] = both([button]).map((g) => down(g, metres));
      expect(a, `${metres}`).toBe(metres > 3);
      expect(b, `${metres}`).toBe(a);
    }
  });

  it('sends a shot four times as high', () => {
    const sling: PieceDef = { id: 'sling', shape: { kind: 'box', w: 1.4, h: 1.6 }, x: 5, y: 0.8, fixed: true, sling: 6 };
    const [a, b] = both([sling, hen(5, 1.35)]).map((g) => {
      const [x, y] = g.slings!.slings[0].at;
      g.shoot({ sling: 0, to: [x, y - 2] });
      return highest(g, 6) - y;
    });
    expect(b / a).toBeGreaterThan(3.3);
  });
});

describe('what breaks', () => {
  const egg = (y: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y, skin: 'egg', fragile: 5 });

  it('takes four times the drop, and says so', () => {
    expect(safeDrop(5, MOON)).toBeCloseTo(4 * safeDrop(5));
    expect(henDrop(4, MOON)).toBeCloseTo(4 * henDrop(4));
  });

  it('holds just as far as the pale egg shows', () => {
    const drop = safeDrop(5, MOON);
    for (const [more, status] of [[-0.3, 'running'], [0.3, 'lost']] as const) {
      const g = board([egg(0.35 + drop + more)], { moon: true });
      g.drawShape([[1, 0.3]]);
      expect(run(g, 8).status).toBe(status);
    }
  });
});

describe('coming to rest', () => {
  const pour = (level: Partial<LevelDef>, pieces: PieceDef[], ink?: InkChoice): Game => {
    const g = board(pieces, { ...level, moon: true, ...(ink && { inks: ['normal', ink] }) });
    if (ink) g.inkPick = ink;
    g.drawShape([[2, 3], [4, 3.4]]);
    return g;
  };

  it('never happens in mid-air', () => {
    // At the top of a throw it hardly moves for longer than on the farm.
    const mat: PieceDef = { id: 'mat', shape: { kind: 'box', w: 3, h: 0.5 }, x: 7, y: 0.25, fixed: true, spring: 9 };
    const g = pour({}, [mat, hen(7, 4)]);
    run(g, 14, () => up(g) > 1.5 && expect(g.settledFor).toBe(0));
  });

  it('does happen in the end, whatever is about', () => {
    const cases: Array<[string, Partial<LevelDef>, InkChoice?]> = [
      ['plain', {}],
      ['pond', { water: [{ x: 0, y: 0, w: 10, h: 2 }] }],
      ['mud', { mud: [{ x: 0, y: 0, w: 10, h: 2 }] }],
      ['rope', {}, 'rope'],
      ['honey', {}, 'honey'],
      ['bouncy', {}, 'bouncy'],
    ];
    for (const [name, level, ink] of cases) {
      const g = pour(level, [hen(7, 4)], ink);
      run(g, 45);
      expect(g.settledFor, name).toBeGreaterThan(0);
    }
  });
});

describe('undo and replay', () => {
  const level = bare([hen(3, 9), { id: 'post', shape: { kind: 'box', w: 0.4, h: 3 }, x: 6, y: 1.5, fixed: true }], { moon: true });
  const points: Vec[] = [[1.5, 5], [4.5, 4.4]];
  const state = (g: Game) => g.pieces.map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

  it('bring back the same slow fall', () => {
    const g = new Attempt(level);
    g.drawShape(points);
    run(g, 2);
    const then = state(g);
    g.drawShape([[8, 6]]);
    run(g, 2);
    expect(state(new Rewinder().undo(g)!)).toEqual(then);

    const again = new Playback(g);
    for (let i = 0; i < 3000 && again.time < g.time; i++) again.advance(1 / 60);
    expect(again.time).toBeCloseTo(g.time);
    expect(state(again)).toEqual(state(g));
  });
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'moon');

  it('are all on the moon, and need it', () => {
    expect(levels).toHaveLength(6);
    for (const level of levels) {
      expect(level.moon, level.id).toBe(true);
      expect(replay({ ...level, moon: undefined }, SOLUTIONS[level.id]).game.status, level.id).not.toBe('won');
    }
  });

  it('stay there in a link', () => {
    for (const { boss: _boss, bonus: _bonus, ...level } of levels) {
      const back = decodeLevel(encodeLevel(level));
      expect(back.ok && back.level.moon, level.id).toBe(true);
    }
  });
});

describe('free play', () => {
  const state = (g: Game) => g.pieces.map(({ body }) => [body.getPosition().x, body.getPosition().y]);

  it('can go to the moon and back with everything on the board', () => {
    const g = FreeGame.from({ level: SCENES[0].level, lines: [] });
    g.go();
    run(g, 1);
    const now = g.board();
    const there = g.changed({ now, next: { ...now, moon: true } });
    expect(weightIn(there.world)).toBe(0.25);
    expect(state(there)).toEqual(state(g));
    expect(there.pieces.filter(({ body }) => body.isDynamic()).every(({ body }) => body.isAwake())).toBe(true);
    expect(weightIn(there.changed({ now: there.board(), next: { ...there.board(), moon: undefined } }).world)).toBe(1);
  });
});

describe('what was made without the moon in mind', () => {
  const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
  const lifts = [box('a', 3, 6, 2, 0.25, { lift: { top: 11, to: 'b' } }), box('b', 7, 6, 2, 0.25, { lift: { top: 11, to: 'a' } })];
  const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 3, y: 6.6, skin: 'hen' };
  /** Steps until `a` has sunk by a metre. */
  const sinks = (moon: boolean) => {
    const g = board([...lifts, hen], { moon });
    g.drawShape([[0.4, 0.3]]);
    for (let i = 1; i < 3000; i++) {
      g.step();
      if (g.body('a')!.getPosition().y < 5) return i;
    }
    return Infinity;
  };

  it('lets lifts run at half the speed, and stay put with as little on them', () => {
    expect(sinks(true) / sinks(false)).toBeCloseTo(2, 1);
    const g = board([...lifts], { moon: true });
    g.drawShape([[2.95, 7], [3.1, 7]]);
    for (let i = 0; i < 600; i++) g.step();
    expect(g.body('a')!.getPosition().y).toBeCloseTo(6, 1);
  });

  it('gives a rocket that is too weak for the farm enough to fly', () => {
    const rocket = box('rocket', 5, 1.3, 0.5, 1.2, { rocket: { push: 8, lasts: 1 } });
    const top = (moon: boolean) => {
      const g = board([rocket, box('stand', 5, 0.6, 0.2, 0.2, { fixed: true }), box('fire', 5, 0.25, 0.6, 0.4, { fixed: true, fire: true })], { moon });
      g.drawShape([[0.4, 0.3]]);
      let y = 0;
      for (let i = 0; i < 900; i++) {
        g.step();
        y = Math.max(y, g.body('rocket')!.getPosition().y);
      }
      return y - 1.3;
    };
    expect(top(false)).toBeLessThan(0.1);
    expect(powerOf(rocket, 2.5).climb).toBeGreaterThan(5);
    expect(Math.abs(top(true) - powerOf(rocket, 2.5).climb)).toBeLessThan(1.2);
  });
});
