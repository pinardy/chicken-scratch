import { describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame, MOST_LINES } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { INK_CHOICES } from '../src/game/inks';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { stagesOf } from '../src/game/render/vanish';
import { sfx } from '../src/game/sound';
import { VANISH_SOLUTIONS } from '../src/game/solutions/vanish';
import { bodiesOf } from '../src/game/stroke';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { LASTS } from '../src/game/vanish';
import { bare, board, run } from './board';
import { replay } from './replay';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const TRESTLES = [box('a', 2, 2, 1, 4), box('b', 8, 2, 1, 4)];
const BRIDGE: Vec[] = [[2, 4.1], [8, 4.1]];
const vanishing = { ink: 'vanish' } as const;
/** When (s) it first came true, to the step. */
const when = (g: Game, seconds: number, what: () => boolean): number => {
  let at = NaN;
  run(g, seconds, () => {
    if (Number.isNaN(at) && what()) at = g.time;
  });
  return at;
};

describe('a line in vanishing ink', () => {
  it('is plain ink to the last, and then gone, and what lay on it falls', () => {
    const plain = board([...TRESTLES, hen(5, 5)]);
    const g = board([...TRESTLES, hen(5, 5)], vanishing);
    for (const x of [plain, g]) x.drawShape(BRIDGE);
    run(plain, LASTS);
    run(g, LASTS);
    expect(g.drawn[0].gone).toBeFalsy();
    expect(g.body('hen')!.getPosition()).toEqual(plain.body('hen')!.getPosition());
    run(g, 0.05);
    expect(g.drawn[0].gone).toBe(true);
    run(g, 1.5);
    expect(g.body('hen')!.getPosition().y).toBeCloseTo(0.45, 1);
  });

  it('lasts as long whenever it was put down, and wakes a hen who had gone to sleep on it', () => {
    const g = board([...TRESTLES, hen(5, 4.8)], vanishing);
    g.drawShape([[0.5, 1]]);
    expect(g.drawShape(BRIDGE)).toBe(true);
    run(g, 2.5);
    g.drawShape([[9.5, 1]]);
    expect(when(g, 6, () => Boolean(g.drawn[1].gone))).toBeCloseTo(LASTS, 1);
    expect(g.body('hen')!.getPosition().y).toBeLessThan(1);
    expect(g.drawn[2].gone).toBe(true);
    expect(g.vanish!.count).toBe(3);
  });

  it('stays used: it counts as a shape, and its ink is not given back', () => {
    const g = board([], { ...vanishing, inkLimit: 5 });
    g.drawShape([[2, 2], [5, 2]]);
    const left = g.inkLeft;
    run(g, 6);
    expect(g.shapes).toHaveLength(1);
    expect(g.inkLeft).toBe(left);
  });

  it('has not settled while there is time on it, however quiet the board is', () => {
    const g = board([], vanishing);
    g.drawShape([[4, 0.2], [6, 0.2]]);
    run(g, LASTS - 0.5);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBe(0);
    run(g, 2);
    expect(g.settledFor).toBeGreaterThan(1);
  });

  it('only has to be painted again now and then', () => {
    const g = board([], vanishing);
    g.drawShape([[4, 0.2], [6, 0.2]]);
    const looks = new Set<string>();
    run(g, LASTS + 1, () => looks.add(stagesOf(g)));
    expect(looks.size).toBeLessThanOrEqual(12);
    expect(looks.size).toBeGreaterThan(6);
  });

  it('can win by a touch, but holds nobody after it is gone', () => {
    const level = { win: [{ type: 'above', a: 'hen', y: 3 } as const], lose: [], hold: 5 };
    const g = board([...TRESTLES, hen(5, 4.8)], { ...vanishing, ...level });
    g.drawShape(BRIDGE);
    run(g, 8);
    expect(g.status).toBe('running');
    expect(g.held).toBe(0);
    const quick = board([...TRESTLES, hen(5, 4.8)], { ...vanishing, ...level, hold: 2 });
    expect(quick.drawShape(BRIDGE)).toBe(true);
    run(quick, 8);
    expect(quick.status).toBe('won');
    // What was there when it was won stays there.
    expect(quick.drawn[0].gone).toBeFalsy();
  });

  it('makes one sound', () => {
    const heard = vi.spyOn(sfx, 'vanish').mockImplementation(() => {});
    const g = board([], vanishing);
    const play = gameSounds(g);
    g.drawShape([[4, 0.2], [6, 0.2]]);
    run(g, 6, play);
    expect(heard).toHaveBeenCalledTimes(1);
    heard.mockRestore();
  });
});

describe('vanishing ink with other things', () => {
  it('waits for "Let go", and leaves its pin to be used again', () => {
    const g = board([box('post', 5, 6, 1, 1)], { ...vanishing, pins: 1 });
    g.drawShape([[4, 7], [5, 6.8], [6, 7]]);
    run(g, 10);
    expect(g.drawn[0].gone).toBeFalsy();
    expect(g.tapPin([5, 6.8])).toBe('pinned');
    g.start();
    expect(when(g, 6, () => Boolean(g.drawn[0].gone))).toBeCloseTo(LASTS, 1);
    expect(g.pins).toHaveLength(0);
    expect(g.tapPin([5, 6.8])).not.toBe('pinned');
  });

  it('goes with both its halves when scissors have been at it', () => {
    const snips = box('snips', 5, 4, 1.8, 0.8, { angle: 90, snips: { every: 1 } });
    const g = board([...TRESTLES, snips], vanishing);
    g.drawShape(BRIDGE);
    run(g, 1.5);
    expect(g.drawn).toHaveLength(2);
    expect(when(g, 4, () => g.drawn.every((d) => d.gone))).toBeCloseTo(LASTS, 1);
    expect(g.vanish!.count).toBe(1);
  });

  it('is not saved by fire', () => {
    const g = board([box('fire', 3, 0.2, 0.8, 0.4, { fire: true })], vanishing);
    g.drawShape([[3, 0.6], [8, 0.6]]);
    run(g, LASTS + 0.1);
    expect(g.drawn.every((d) => d.gone)).toBe(true);
    run(g, 3);
    expect(g.drawn.some((d) => bodiesOf(d).some((b) => g.fires!.isBurning(b)))).toBe(false);
  });

  it('lets go of rope and honey', () => {
    const inks: InkChoice[] = ['vanish', 'rope', 'honey'];
    const g = board([...TRESTLES, box('beam', 5, 10, 6, 0.4)], { inks });
    g.inkPick = 'vanish';
    g.drawShape(BRIDGE);
    g.inkPick = 'rope';
    g.drawShape([[5, 9.8], [5, 4.2]]);
    g.inkPick = 'honey';
    g.drawShape([[3, 4.4], [4, 4.4]]);
    run(g, LASTS + 3);
    const [bridge, rope, honey] = g.drawn;
    expect(bridge.gone).toBe(true);
    expect(rope.gone).toBeFalsy();
    expect(honey.gone).toBeFalsy();
    expect(honey.body.getPosition().y).toBeLessThan(1);
    expect(g.isMoving()).toBe(false);
  });
});

describe('undo and replay', () => {
  const level: LevelDef = { ...bare([...TRESTLES, hen(5, 5), box('belt', 5, 0.25, 10, 0.5, { belt: 1 })]), id: 'x', inks: ['vanish', 'normal'] };
  const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.filter((d) => !d.gone).flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  const steps = (a: Attempt, seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) a.step();
  };

  it.each([-0.1, -1 / 60, 0, 1 / 60, 0.3])('take back a shape that was drawn %d s from the moment another went', (by) => {
    const a = new Attempt(level);
    a.drawShape(BRIDGE);
    steps(a, LASTS + by);
    const [before, there] = [look(a), Boolean(a.drawn[0].gone)];
    a.inkPick = 'normal';
    a.drawShape([[1, 9], [2, 9]]);
    steps(a, 0.5);
    const back = new Rewinder().undo(a)!;
    expect(back.shapes).toHaveLength(1);
    expect(Boolean(back.drawn[0].gone)).toBe(there);
    expect(look(back)).toEqual(before);
    // It waits for the player, and the ink waits along.
    steps(back, 1);
    expect(Boolean(back.drawn[0].gone)).toBe(there);
    back.waiting = false;
    steps(back, 1);
    expect(back.drawn[0].gone).toBe(true);
  });

  it('a replay is the same, however the frames fall', () => {
    const a = new Attempt(level);
    a.drawShape(BRIDGE);
    steps(a, 1.3);
    a.drawShape([[1, 9], [3, 9]]);
    steps(a, 6);
    const again = new Playback(a);
    for (let i = 0; i < 400 && again.steps < a.steps - 5; i++) again.advance(0.031);
    while (again.steps < a.steps) again.step();
    expect(look(again)).toEqual(look(a));
    expect(again.vanish!.count).toBe(2);
  });
});

describe('hints', () => {
  const level = LEVELS.find((l) => l.id === 'vanish-steps')!;
  const plan = planOf(level, VANISH_SOLUTIONS[level.id]);
  const draw = (a: Attempt, i: number) => {
    a.inkPick = plan[i].ink;
    expect(a.drawShape(plan[i].points)).toBe(true);
  };

  it('say when the next line is due, and give up on a board where one went too early', () => {
    const a = new Attempt(level);
    draw(a, 0);
    expect(todo(plan, a)).toEqual({ type: 'draw', at: 1, due: 120 });
    for (let i = 0; i < 120; i++) a.step();
    draw(a, 1);
    const late = todo(plan, a);
    expect(late).toMatchObject({ type: 'draw', at: 2 });
    for (let i = 0; i < 600; i++) a.step();
    expect(todo(plan, a)).toEqual({ type: 'restart' });
  });
});

describe('free play', () => {
  const play = () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [...TRESTLES, hen(5, 5)] }, lines: [] });
    g.go();
    g.inkPick = 'vanish';
    return g;
  };
  const steps = (g: FreeGame, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) g.step();
  };

  it('keeps the hour of a line when the board is changed under it', () => {
    const g = play();
    g.drawShape(BRIDGE);
    steps(g, 2);
    const now = g.board();
    const next = g.changed({ now, next: now });
    steps(next, 1.9);
    expect(next.drawn[0].gone).toBeFalsy();
    steps(next, 0.2);
    expect(next.drawn[0].gone).toBe(true);
  });

  it('never fills up with ink that has gone', () => {
    const g = play();
    for (let i = 0; i < 2 * MOST_LINES; i++) {
      expect(g.crowded).toBe(false);
      expect(g.drawShape([[1, 9], [2, 9]])).toBe(true);
      steps(g, 0.5);
    }
    expect(g.setup.lines).toHaveLength(MOST_LINES);
    steps(g, 5);
    // "Again" brings back what vanished, with all of its time.
    const again = FreeGame.from(g.setup);
    expect(again.drawn.filter((d) => !d.gone)).toHaveLength(MOST_LINES);
  });
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'vanish');

  it('say in words how long the ink lasts, as it is', () => {
    expect(INK_CHOICES.vanish.blurb).toContain(`${LASTS} seconds`);
    expect(levels[0].intro).toContain(`${LASTS} seconds`);
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s can be sent as a link', (_, l) => {
    const back = decodeLevel(encodeLevel(l));
    expect(back.ok && [back.level.ink, back.level.inks]).toEqual([l.ink, l.inks]);
    expect(cleanLevel(l)).not.toBeNull();
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s needs ink that goes, and no more of it than that', (id, l) => {
    const script = VANISH_SOLUTIONS[id];
    // The same lines, with every way of choosing the inks.
    const wins = Array.from({ length: 2 ** script.length }, (_, n) => script.map((_, i): InkChoice => ((n >> i) & 1 ? 'vanish' : 'normal'))).filter(
      (inks) => replay({ ...l, ink: undefined, inks: ['normal', 'vanish'] }, script.map((s, i) => ({ ...s, ink: inks[i] })), 20).game.status === 'won',
    );
    expect(wins).toEqual([script.map((s) => s.ink ?? 'vanish')]);
  });
});
