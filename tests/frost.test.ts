import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { FROST_LEVELS } from '../src/game/chapters/frost';
import { LASTS } from '../src/game/frost';
import { afterInput, describe as inWords, planOf, todo } from '../src/game/hints';
import { Playback } from '../src/game/playback';
import { SOLUTIONS } from '../src/game/solutions';
import type { LevelDef, PieceDef, Rect } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { jumble, tumble } from './jumble';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, id = 'hen'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });
const bale = (x: number, y: number, id = 'bale'): PieceDef => box(id, x, y, 1.2, 1, { density: 0.5 });

/** A pond right across the board, 3 m deep. */
const POND: Rect = { x: 0, y: 0, w: 10, h: 3 };
/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, frosts: 3, water: [POND], par: { time: 9, shapes: 1 }, ...extra,
});
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) g.step();
};
/** Set going by a dot high up in a corner, which is a while on its way down. */
const going = (level: LevelDef, seconds = 0): Game => {
  const g = new Game(level);
  expect(g.drawShape([[0.2, 13.5]])).toBe(true);
  run(g, seconds);
  return g;
};
const at = (g: Game, id = 'hen'): [number, number] => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity().length();
const TAP: [number, number] = [5, 2.5];

describe('a frost', () => {
  it('makes a floor of the pond for four seconds, and then what stood on it falls in', () => {
    const g = going(yard([hen(5, 3.6)]));
    expect(g.frost(TAP)).toBe(true);
    run(g, LASTS - 0.1);
    expect(at(g)[1]).toBeCloseTo(3.45, 1);
    expect(g.isMoving()).toBe(true);
    run(g, 1);
    expect(at(g)[1]).toBeLessThan(3);
    expect(g.frosts!.sheets).toHaveLength(0);
  });

  it('is as slippery as ice ink: what slides on it is hardly slowed down', () => {
    const slid = (frozen: boolean) => {
      const g = going(yard([box('floor', 5, 2.9, 10, 0.2, { fixed: true }), box('crate', 1.5, 4, 1, 0.6)], frozen ? { water: [{ x: 0, y: 3, w: 10, h: 0.2 }] } : {}));
      if (frozen) expect(g.frost([5, 3.1])).toBe(true);
      run(g, 1);
      g.body('crate')!.setLinearVelocity({ x: 3, y: 0 });
      run(g, 1);
      return g.body('crate')!.getLinearVelocity().x;
    };
    expect(slid(true)).toBeGreaterThan(2.5);
    expect(slid(false)).toBeLessThan(0.5);
  });

  it('holds whatever floats as deep as it sat, as firm as a wall', () => {
    const g = going(yard([bale(5, 2.9), box('anvil', 5, 6, 1, 1, { density: 6 })]), 0.3);
    const from = at(g, 'bale');
    expect(from[1]).toBeLessThan(3.2);
    g.frost(TAP);
    run(g, 2);
    expect(at(g, 'bale')).toEqual(from);
    // The anvil has come down on it meanwhile, and stays up there.
    expect(at(g, 'anvil')[1]).toBeGreaterThan(from[1] + 0.9);
    run(g, LASTS);
    // Down they go together.
    expect(at(g, 'anvil')[1]).toBeLessThan(2);
    expect(at(g, 'bale')[1]).toBeLessThan(from[1] - 0.5);
  });

  it('keeps what is under water where it is, and lets it go from rest', () => {
    const g = going(yard([box('stone', 5, 5, 0.8, 0.8, { density: 3 })]), 0.75);
    const from = at(g, 'stone');
    expect(from[1]).toBeLessThan(2.5);
    expect(speed(g, 'stone')).toBeGreaterThan(1);
    g.frost(TAP);
    run(g, LASTS - 0.1);
    expect(at(g, 'stone')).toEqual(from);
    run(g, 0.15);
    expect(speed(g, 'stone')).toBeLessThan(0.6);
    run(g, 2);
    expect(at(g, 'stone')[1]).toBeLessThan(0.6);
  });

  it('holds a hen who is in the water like anything else, and does her no harm', () => {
    const g = going(yard([hen(5, 3.2)]), 0.3);
    g.frost(TAP);
    run(g, 0.1);
    const from = at(g);
    run(g, 2);
    expect(at(g)).toEqual(from);
    expect(g.status).toBe('running');
  });

  it('is good for as many goes as the level says, and a tap on the ice thaws it for nothing', () => {
    const g = going(yard([hen(5, 3.6)], { frosts: 2 }));
    expect(g.frost([5, 9])).toBe(false);
    expect(g.frost(TAP)).toBe(true);
    expect(g.frosts!.left).toBe(1);
    run(g, 1);
    // Anywhere on it, and a little above it too.
    expect(g.frost([8, 3.2])).toBe(true);
    expect([g.frosts!.left, g.frosts!.sheets.length]).toEqual([1, 0]);
    run(g, 0.5);
    expect(at(g)[1]).toBeLessThan(3.4);
    expect(g.frost(TAP)).toBe(true);
    run(g, 0.5);
    expect(g.frost(TAP)).toBe(true);
    expect(g.frost(TAP)).toBe(false);
    expect(g.frosts!.count).toEqual({ freezes: 2, thaws: 2 });
  });

  it('freezes all the water that hangs together, and no other pond', () => {
    const water = [{ x: 0, y: 0, w: 4, h: 3 }, { x: 4, y: 0, w: 2, h: 2 }, { x: 7, y: 0, w: 3, h: 3 }];
    const g = going(yard([hen(1, 3.6), hen(5, 2.6, 'two'), hen(8.5, 3.6, 'three')], { water }));
    g.frost([1, 2]);
    run(g, 2);
    expect(at(g)[1]).toBeCloseTo(3.45, 1);
    expect(at(g, 'two')[1]).toBeCloseTo(2.45, 1);
    expect(at(g, 'three')[1]).toBeLessThan(2);
    expect(g.frosts!.ponds).toHaveLength(1);
  });

  it('leaves mud alone, and does nothing without water or without frost on the level', () => {
    const muddy = going(yard([hen(5, 6)], { water: undefined, mud: [POND] }));
    expect(muddy.frost(TAP)).toBe(false);
    const none = going(yard([hen(5, 6)], { frosts: undefined }));
    expect(none.frosts).toBeNull();
    expect(none.frost(TAP)).toBe(false);
  });

  it('sets the board going like a first shape, but not where the player has to let go', () => {
    const g = new Game(yard([hen(5, 6)]));
    expect(g.status).toBe('ready');
    expect(g.frost(TAP)).toBe(true);
    expect(g.status).toBe('running');
    const held = new Game(yard([hen(5, 6)], { pins: 1 }));
    expect(held.frost(TAP)).toBe(false);
    expect([held.status, held.frosts!.left]).toEqual(['ready', 3]);
  });

  it('stops its clock with the attempt, so that a win on the ice stays one', () => {
    const g = going(yard([hen(5, 3.6)], { win: [{ type: 'above', a: 'hen', y: 3.2 }], lose: [{ type: 'below', a: 'hen', y: 3 }], hold: 1 }));
    g.frost(TAP);
    run(g, LASTS + 3);
    expect(g.status).toBe('won');
    expect(at(g)[1]).toBeCloseTo(3.45, 1);
  });

  it('lets nothing be drawn in the ice', () => {
    const g = going(yard([hen(5, 6)]));
    const wet = g.drawShape([[2, 1], [3, 1]]);
    g.frost(TAP);
    run(g, 0.1);
    expect([wet, g.drawShape([[6, 1], [7, 1]])]).toEqual([true, false]);
  });
});

describe('it meets', () => {
  it('rising water, which waits and makes up for none of it', () => {
    const level = yard([box('shelf', 9, 12, 2, 0.3, { fixed: true }), hen(9, 12.6)], { water: undefined, flood: { to: 8, speed: 1, after: 0 } });
    const top = (g: Game) => Math.max(...g.pond!.water.map((r) => r.y + r.h));
    const free = going(level, 6);
    const g = going(level, 2);
    const from = top(g);
    expect(from).toBeGreaterThan(1.5);
    expect(g.frost([5, from - 0.2])).toBe(true);
    run(g, LASTS);
    expect(top(g)).toBeCloseTo(from, 1);
    run(g, 2);
    expect(top(g)).toBeGreaterThan(from + 1.5);
    // Four seconds behind the one that nobody froze.
    expect(top(free) - top(g)).toBeGreaterThan(0.3);
    run(g, LASTS - 2);
    expect(top(g)).toBeCloseTo(top(free), 0);
  });

  it('a whistle: what both hold stays put until both have let go', () => {
    const g = going(yard([bale(5, 2.9)], { whistles: 1 }), 0.3);
    const from = at(g, 'bale');
    expect(g.whistle(from)).toBe(true);
    g.frost(TAP);
    run(g, LASTS + 0.5);
    expect(g.frosts!.sheets).toHaveLength(0);
    expect(g.body('bale')!.isDynamic()).toBe(true);
    run(g, 8);
    expect(at(g, 'bale')[1]).toBeGreaterThan(2.4);
    expect(g.isMoving()).toBe(false);
  });

  it('a board that is tipped: the ice stays, and things slide down it', () => {
    const g = going(yard([hen(5, 3.6)], { tilt: 20 }));
    g.frost(TAP);
    run(g, 0.5);
    g.tip(20);
    run(g, 2);
    expect(Math.abs(at(g)[0] - 5)).toBeGreaterThan(1);
    expect(at(g)[1]).toBeCloseTo(3.45, 1);
  });

  it('a fox, who has to wait at what is frozen in, and gets a hen who is', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 1.5, y: 0.5, patrol: { to: 8 } };
    const shallow = [{ x: 0, y: 0, w: 10, h: 0.7 }];
    const g = going(yard([fox, box('crate', 5, 0.75, 1, 1, { density: 0.5 })], { water: shallow }), 0.2);
    g.frost([5, 0.5]);
    let far = 0;
    for (let i = 0; i < 200; i++) {
      g.step();
      far = Math.max(far, at(g, 'fox')[0]);
    }
    expect(far).toBeLessThan(4.6);
    const caught = going(yard([{ ...fox, x: 1 }, hen(4, 0.6)], { water: shallow }), 0.2);
    caught.frost([5, 0.5]);
    run(caught, 3);
    expect(caught.status).toBe('lost');
  });

  it('a boat: who sits in it dry is free to get out', () => {
    const boat: PieceDef = { id: 'boat', shape: { kind: 'cup', w: 2.4, h: 1.2, t: 0.2 }, x: 5, y: 3.1, density: 0.6 };
    const g = going(yard([boat, hen(5, 3.5)]), 1.5);
    g.frost(TAP);
    run(g, 0.2);
    expect(g.body('boat')!.isKinematic()).toBe(true);
    expect(g.body('hen')!.isDynamic()).toBe(true);
    g.body('hen')!.setLinearVelocity({ x: 0, y: 7 });
    run(g, 0.5);
    expect(at(g)[1]).toBeGreaterThan(4.5);
  });

  it('a rope that is tied to the ice, and comes loose when it thaws', () => {
    const g = going(yard([box('beam', 5, 9, 2, 0.4, { fixed: true })], { inks: ['rope', 'normal'] }));
    g.frost(TAP);
    run(g, 0.1);
    g.inkPick = 'rope';
    expect(g.drawShape([[5, 8.9], [5, 6], [5, 3.1]])).toBe(true);
    const rope = g.drawn[g.drawn.length - 1].rope!;
    expect(rope.ties.filter(Boolean)).toHaveLength(2);
    run(g, LASTS);
    expect(rope.ties.filter(Boolean)).toHaveLength(1);
    expect(g.world.getJointCount()).toBeGreaterThan(0);
  });

  it('an upside-down part of the board, where the ice is a ceiling like any other', () => {
    const g = going(yard([hen(5, 6)], { upside: [{ x: 0, y: 0, w: 10, h: 14 }], water: [{ x: 0, y: 11, w: 10, h: 3 }] }));
    expect(g.frost([5, 12])).toBe(true);
    run(g, 2.5);
    expect(at(g)[1]).toBeCloseTo(10.55, 1);
  });
});

describe('as part of an attempt', () => {
  const level = yard([hen(5, 3.6), bale(2, 2.9)]);
  const played = () => {
    const g = new Attempt(level);
    g.frost([7, 1]);
    run(g, 1);
    g.frost([1, 2]);
    run(g, 0.5);
    g.frost(TAP);
    run(g, 0.3);
    return g;
  };

  it('writes down the pond and not the place of the finger', () => {
    const g = played();
    expect(g.inputs.map((i) => i.type)).toEqual(['frost', 'frost', 'frost']);
    expect(new Set(g.inputs.map((i) => JSON.stringify((i as { at: unknown }).at))).size).toBe(1);
  });

  it('it can be taken back', () => {
    const g = played();
    const back = new Rewinder().undo(g)!;
    expect([back.frosts!.sheets.length, back.frosts!.left]).toEqual([0, 2]);
    const twice = new Rewinder().undo(back)!;
    expect([twice.frosts!.sheets.length, twice.frosts!.left]).toEqual([1, 2]);
    expect(twice.frosts!.leftOf(twice.frosts!.sheets[0])).toBeCloseTo(LASTS - 1, 1);
  });

  it('it is the same in a replay', () => {
    const g = played();
    const film = new Playback(g);
    for (let i = 0; i < 2000 && film.steps < g.steps; i++) film.step();
    expect(film.inputs).toEqual(g.inputs);
    expect(at(film)).toEqual(at(g));
    expect(at(film, 'bale')).toEqual(at(g, 'bale'));
    expect(film.frosts!.sheets).toHaveLength(1);
  });

  it('a hint says which pond, and waits for the right moment', () => {
    const plan = planOf(level, [{ at: 0, points: [], frost: [5, 2.7] }, { at: 1, points: [], frost: [5, 2.7] }]);
    expect(plan).toBeTruthy();
    const g = new Attempt(level);
    expect(todo(plan, g)).toMatchObject({ type: 'frost', at: 0 });
    g.frost([8, 1]);
    run(g, 0.2);
    expect(todo(plan, g)).toMatchObject({ type: 'frost', at: 1 });
  });

  // tests/hints.test.ts follows the levels of other parts, and knows of no frost: here are mine.
  it.each(FROST_LEVELS.map((l) => [l.id, l] as const))('%s: its hints can be followed to the end, each at its moment', (id, level) => {
    const plan = planOf(level, SOLUTIONS[id]);
    const attempt = new Attempt(level);
    plan.forEach((step, i) => {
      const next = todo(plan, attempt);
      expect(next).toMatchObject({ type: step.frost ? 'frost' : 'draw', at: i, ...(i > 0 && step.wait !== undefined && { due: attempt.steps + Math.round(step.wait * 60) }) });
      expect(inWords(plan, next as { type: 'frost'; at: number })).toMatch(/\d/);
      if (i > 0) {
        expect(afterInput(next)).toBe(step.wait === undefined ? 'more' : 'where');
        if ('due' in next && next.due !== undefined) attempt.holdAt = next.due;
        else attempt.waiting = true;
        // However long it takes to find the pond.
        run(attempt, 20);
        expect(attempt.waiting).toBe(true);
        expect(todo(plan, attempt)).toEqual(next);
      }
      if (step.frost) expect(attempt.frost(step.frost)).toBe(true);
      else expect(attempt.drawShape(step.points)).toBe(true);
    });
    run(attempt, 20);
    expect(attempt.status).toBe('won');
  });

  it('leaves a board alone that has come to rest, and asks for no repaint when nothing is frozen', () => {
    const g = going(yard([hen(5, 6)]));
    run(g, 12);
    expect(g.isMoving()).toBe(false);
    expect(g.frosts!.notch).toBe('');
    g.frost(TAP);
    run(g, 1);
    expect(g.isMoving()).toBe(true);
    expect(g.frosts!.notch).not.toBe('');
    run(g, LASTS + 8);
    expect(g.isMoving()).toBe(false);
    expect(g.frosts!.notch).toBe('');
  });

  it('costs next to nothing', () => {
    const g = going(yard(Array.from({ length: 12 }, (_, i) => bale(0.8 + (i % 6) * 1.6, 2.9 + Math.floor(i / 6) * 1.5, `bale${i}`))), 0.5);
    g.frost(TAP);
    run(g, 0.1);
    const watch = stopwatch();
    watch.time(() => {
      for (let i = 0; i < 2000; i++) {
        g.frosts!.before(1 / 60, true);
        void g.frosts!.notch;
      }
    });
    expect(watch.best / 2000).toBeLessThan(0.1);
  });

  it('comes through a jumble', () => {
    const frosty = [1, 4, 7, 10, 13, 16, 19, 22].filter((seed) => jumble(seed).level.water || jumble(seed).level.flood).slice(0, 3);
    expect(frosty.length).toBeGreaterThan(1);
    for (const seed of frosty) expect(tumble(seed, 5)).toBe(tumble(seed, 5));
  });
});
