import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { Playback } from '../src/game/playback';
import { swap } from '../src/game/solutions/shapes';
import { NUDGE, REACH } from '../src/game/swap';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { board } from './board';
import { jumble, tumble } from './jumble';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, id = 'hen'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });
const wall = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => box(id, x, y, w, h, { fixed: true, ...extra });
const bale = (x: number, y: number, id = 'bale'): PieceDef => box(id, x, y, 1.2, 0.7, { skin: 'hay' });

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, swaps: 3, par: { time: 9, shapes: 1 }, ...extra,
});
const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step();
    each?.();
  }
};
/** Set going by a dot in a corner, where it is in nobody's way. */
const going = (level: LevelDef, seconds = 0): Game => {
  const g = new Game(level);
  expect(g.drawShape([[0.2, 0.2]])).toBe(true);
  run(g, seconds);
  return g;
};
const at = (g: Game, id = 'hen'): Vec => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity().length();
const near = ([x, y]: Vec, [u, v]: Vec, by = 0.03) => expect(Math.hypot(x - u, y - v)).toBeLessThan(by);
/** The fastest that anything gets while it runs. */
const wildest = (g: Game, seconds: number): number => {
  let most = 0;
  run(g, seconds, () => {
    for (const p of g.pieces) if (p.body.isDynamic()) most = Math.max(most, p.body.getLinearVelocity().length());
  });
  return most;
};

describe('a swap', () => {
  it('has two things change places, each where the other stood, and nothing drops', () => {
    const g = going(yard([wall('shelf', 2, 6, 3, 0.3), hen(2, 6.6), bale(7, 0.36)]), 1);
    const [h, b] = [at(g), at(g, 'bale')];
    expect(g.swap(h, b)).toBe(true);
    // Underside to underside: she is 10 cm taller from her middle down than the bale is.
    near(at(g), [b[0], b[1] + 0.09]);
    near(at(g, 'bale'), [h[0], h[1] - 0.09]);
    expect(wildest(g, 1)).toBeLessThan(0.3);
    near(at(g), [7, 0.455]);
    near(at(g, 'bale'), [2, 6.515]);
  });

  it('leaves each its own speed: what sat still drops from rest, and what fell falls on', () => {
    const g = going(yard([wall('shelf', 2, 2, 3, 0.3), hen(2, 2.6), bale(7, 13)]), 0.8);
    const fall = g.body('bale')!.getLinearVelocity().y;
    expect(fall).toBeLessThan(-7);
    const high = at(g, 'bale');
    expect(g.swap(at(g), high)).toBe(true);
    expect(speed(g)).toBeLessThan(0.05);
    expect(g.body('bale')!.getLinearVelocity().y).toBe(fall);
    expect(at(g)[1]).toBeGreaterThan(high[1] - 0.2);
    run(g, 0.1);
    // She has only just begun to fall, and the bale came down on the shelf at full tilt.
    expect(speed(g)).toBeLessThan(1.5);
    expect(at(g)[0]).toBeCloseTo(7, 1);
  });

  it('keeps spin and the way a thing is turned', () => {
    const g = going(yard([wall('ramp', 2, 6, 4, 0.3, { angle: -20 }), box('block', 2, 6.7, 1, 0.6, { angle: -20, friction: 1 }), hen(7, 9)]), 0.5);
    const block = g.body('block')!;
    const [angle, spin] = [block.getAngle(), g.body('hen')!.getAngularVelocity()];
    expect(g.swap(at(g), at(g, 'block'))).toBe(true);
    expect(block.getAngle()).toBeCloseTo(angle, 12);
    expect(g.body('hen')!.getAngularVelocity()).toBe(spin);
  });

  it('sets the board going, and is good for as many goes as the level says', () => {
    const g = new Game(yard([hen(2, 0.45), bale(7, 0.36), bale(5, 0.36, 'more')], { swaps: 2 }));
    expect(g.status).toBe('ready');
    expect(g.swap([2, 0.45], [7, 0.36])).toBe(true);
    expect([g.status, g.swaps!.left, g.swaps!.count.swapped]).toEqual(['running', 1, 1]);
    run(g, 0.5);
    expect(g.swap(at(g), at(g, 'more'))).toBe(true);
    run(g, 0.5);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(false);
    expect(g.swaps!.left).toBe(0);
  });

  it('is not there without swaps on the level, nor once it is over', () => {
    const none = new Game(yard([hen(2, 0.45), bale(7, 0.36)], { swaps: undefined }));
    expect([none.swaps, none.swap([2, 0.45], [7, 0.36])]).toEqual([null, false]);
    const won = going(yard([hen(2, 0.45), bale(7, 0.36)], { win: [{ type: 'below', a: 'hen', y: 5 }], hold: 0.1 }), 0.5);
    expect(won.status).toBe('won');
    expect(won.swap(at(won), at(won, 'bale'))).toBe(false);
  });

  it('works a little beside a thing too, on the nearest, and never on one thing twice', () => {
    const g = going(yard([hen(2, 0.45), bale(7, 0.36), bale(3.7, 0.36, 'other')]), 0.5);
    expect(g.swap([2, 0.45], [2.3, 0.5])).toBe(false);
    expect(g.swap([2, 0.45], [2, 0.45 + 0.45 + REACH + 0.2])).toBe(false);
    expect(g.swap([5, 6], [2, 0.45])).toBe(false);
    expect(g.swaps!.left).toBe(3);
    // The second place is nearer to the hen, but she is taken already.
    expect(g.swap([2.2, 0.5], [2.7, 0.45])).toBe(true);
    near(at(g), [3.7, 0.45], 0.1);
    near(at(g, 'bale'), [7, 0.36], 0.1);
  });

  it('goes through walls and chicken wire', () => {
    const cell = [wall('floor1', 2, 6, 2.4, 0.3), wall('left', 0.95, 7.2, 0.3, 2.7), wall('right', 3.05, 7.2, 0.3, 2.7), wall('lid', 2, 8.4, 2.4, 0.3)];
    const g = new Game(yard([...cell, hen(2, 6.6), bale(7, 0.36)], { noDraw: [{ x: 0, y: 5, w: 4, h: 5 }] }));
    expect(g.swap([2, 6.6], [7, 0.36])).toBe(true);
    run(g, 1);
    near(at(g), [7, 0.455]);
    near(at(g, 'bale'), [2, 6.515]);
  });
});

describe('where there is not enough room', () => {
  /** A nook that a hen fits in, with this much headroom. */
  const nook = (high: number) => [wall('l', 1.3, 0.9, 0.3, 1.8), wall('r', 2.7, 0.9, 0.3, 1.8), wall('top', 2, high + 0.15, 1.7, 0.3)];

  it('nothing happens, and the swap is not used up', () => {
    const g = going(yard([...nook(1.1), hen(2, 0.46), box('crate', 7, 0.71, 1.4, 1.4)]), 0.5);
    const before = [at(g), at(g, 'crate')];
    const a = new Attempt(g.level);
    a.drawShape([[0.2, 0.2]]);
    run(a, 0.5);
    expect(a.swaps!.plan(a.pieces.find((p) => p.def.id === 'hen')!, a.pieces.find((p) => p.def.id === 'crate')!)).toBe(null);
    expect(a.swap(at(a), at(a, 'crate'))).toBe(false);
    expect(a.inputs.map((i) => i.type)).toEqual(['shape']);
    expect(g.swap(at(g), at(g, 'crate'))).toBe(false);
    expect([at(g), at(g, 'crate')]).toEqual(before);
    expect(g.swaps!.left).toBe(3);
  });

  it('a thing that all but fits goes to the nearest spot with room, no further than half a metre', () => {
    // The box is 40 cm wider than the gap between the posts, and as tall as they are: it can only go on top.
    const posts = [wall('l', 1.5, 0.25, 0.2, 0.5), wall('r', 2.5, 0.25, 0.2, 0.5)];
    const g = going(yard([...posts, box('pea', 2, 0.16, 0.3, 0.3), box('crate', 7, 0.26, 1.2, 0.5)]), 0.5);
    expect(g.swap(at(g, 'pea'), at(g, 'crate'))).toBe(true);
    const [x, y] = at(g, 'crate');
    expect(Math.hypot(x - 2, y - 0.26)).toBeLessThanOrEqual(NUDGE + 0.01);
    expect(y).toBeGreaterThan(0.74);
    expect(wildest(g, 1)).toBeLessThan(1.5);
    near(at(g, 'crate'), [2, 0.765], 0.05);
    near(at(g, 'pea'), [7, 0.165], 0.05);
  });

  it('two that lie against each other change places without ending up in each other', () => {
    const g = going(yard([hen(4, 0.46), box('crate', 5.16, 0.71, 1.4, 1.4)]), 0.5);
    expect(g.swap(at(g), at(g, 'crate'))).toBe(true);
    expect(wildest(g, 1)).toBeLessThan(1.5);
    expect(at(g)[0]).toBeGreaterThan(at(g, 'crate')[0] + 1.1);
    expect(at(g)[1]).toBeLessThan(0.5);
  });

  it('nothing is put through the floor or a wall of the board', () => {
    const g = going(yard([box('long', 5, 0.21, 6, 0.4), hen(0.47, 3)]), 0.1);
    expect(g.swap(at(g), at(g, 'long'))).toBe(false);
  });
});

describe('what a swap sets off', () => {
  it('wakes what rested on a thing that has gone', () => {
    // The plank lies on the post and on the hen, and sleeps.
    const g = going(yard([wall('post', 1, 0.45, 0.4, 0.9), hen(3, 0.46), box('plank', 2, 1.02, 3, 0.2), box('pea', 8, 0.16, 0.3, 0.3)]), 4);
    expect(g.body('plank')!.isAwake()).toBe(false);
    expect(g.isMoving()).toBe(false);
    const up = at(g, 'plank')[1];
    expect(g.swap(at(g), at(g, 'pea'))).toBe(true);
    run(g, 1);
    expect(at(g, 'plank')[1]).toBeLessThan(up - 0.1);
  });

  it('leaves a pile standing when the thing at the bottom is changed for one of the same height', () => {
    const pile = [box('base', 3, 0.41, 1.2, 0.8), box('two', 3, 1.22, 1, 0.8), box('three', 3, 2.03, 0.8, 0.8)];
    const g = going(yard([...pile, box('same', 7.5, 0.41, 1.4, 0.8)]), 2);
    const top = at(g, 'three');
    expect(g.swap(at(g, 'base'), at(g, 'same'))).toBe(true);
    expect(wildest(g, 2)).toBeLessThan(0.5);
    near(at(g, 'three'), top, 0.02);
    near(at(g, 'same'), [3, 0.415], 0.02);
  });

  it('nothing is thrown about or pushed through anything when the newcomer is wedged in', () => {
    // A bale taller than the hen, under a plank that the hen held up: the bale is set down beside or on top, but never in it.
    const g = going(yard([wall('post', 1, 0.45, 0.4, 0.9), hen(3, 0.46), box('plank', 2, 1.02, 3, 0.2, { density: 4 }), box('tall', 8, 0.71, 0.8, 1.4)]), 4);
    const done = g.swap(at(g), at(g, 'tall'));
    expect(wildest(g, 2)).toBeLessThan(6);
    for (const id of ['hen', 'plank', 'tall']) expect(at(g, id)[1]).toBeGreaterThan(0);
    expect(typeof done).toBe('boolean');
  });

  it('a weight that comes with its own speed breaks what a hen only sat on', () => {
    const lid = box('lid', 2, 3.15, 2.4, 0.3, { breaks: 6 });
    const level = yard([wall('l', 0.9, 1.5, 0.2, 3), wall('r', 3.1, 1.5, 0.2, 3), lid, hen(2, 3.76), box('weight', 7, 13.5, 0.8, 0.8, { density: 6, metal: true })]);
    const still = going(level, 2);
    expect(still.check({ type: 'broken', a: 'lid' })).toBe(false);
    const g = going(level, 1.2);
    expect(g.body('weight')!.getLinearVelocity().y).toBeLessThan(-9);
    expect(g.swap(at(g), at(g, 'weight'))).toBe(true);
    run(g, 1);
    expect(g.check({ type: 'broken', a: 'lid' })).toBe(true);
  });

  it('an egg is not hurt by the swap itself', () => {
    const g = going(yard([{ ...hen(2, 0.36, 'egg'), shape: { kind: 'ball', r: 0.35 }, skin: 'egg', fragile: 5 }, bale(7, 0.36)], { lose: [{ type: 'broken', a: 'egg' }] }), 0.5);
    expect(g.swap(at(g, 'egg'), at(g, 'bale'))).toBe(true);
    run(g, 1);
    expect(g.status).toBe('running');
    expect(g.eggs!.spill).toBeFalsy();
  });

  it('comes to rest again', () => {
    const g = going(yard([hen(2, 0.46), bale(7, 5)]), 0.3);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
    expect(g.settledFor).toBe(0);
    run(g, 5);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
    expect(g.stirring).toBe(false);
  });
});

describe('what cannot change places', () => {
  const can = (g: Game, id: string) => g.swaps!.canSwap(g.pieces.find((p) => p.def.id === id)!);

  it('what is nailed down, hinged or has a will of its own', () => {
    const g = going(
      yard([
        hen(2, 0.46),
        wall('wall', 5, 0.5, 0.4, 1),
        box('seesaw', 7, 2, 2, 0.2, { pivot: [7, 2] }),
        { id: 'fox', shape: { kind: 'fox', w: 1.2 }, x: 8.5, y: 0.4, fixed: true },
        { ...hen(4, 0.3, 'chick'), shape: { kind: 'ball', r: 0.28 }, skin: 'chick', follows: 1 },
        { ...hen(9.3, 6, 'walker'), walks: 1 },
        wall('ledge', 9, 5.4, 2, 0.3),
      ]),
      0.3,
    );
    expect(['hen', 'wall', 'seesaw', 'fox', 'chick', 'walker'].map((id) => can(g, id))).toEqual([true, false, false, false, false, false]);
    expect(g.swap(at(g), at(g, 'seesaw'))).toBe(false);
    expect(g.swap(at(g), at(g, 'chick'))).toBe(false);
  });

  it('what the player drew', () => {
    const g = new Game(yard([hen(2, 0.46)]));
    g.drawShape([[6, 0.5], [7, 0.5]]);
    run(g, 1);
    expect(g.swap(at(g), [6.5, 0.1])).toBe(false);
  });

  it('what is tied to a rope or stuck in honey', () => {
    const roped = new Game(yard([hen(2, 0.46), bale(7, 0.36), wall('hook', 7, 4, 0.4, 0.4)], { inks: ['rope', 'honey'] }));
    roped.inkPick = 'rope';
    roped.drawShape([[7, 3.9], [7.2, 2.5], [7, 0.8]]);
    run(roped, 1);
    expect(can(roped, 'bale')).toBe(false);
    expect(roped.swap(at(roped), at(roped, 'bale'))).toBe(false);

    const stuck = new Game(yard([hen(2, 0.46), bale(7, 0.36)], { inks: ['honey'] }));
    stuck.drawShape([[6.2, 1.2], [7.8, 1.2]]);
    run(stuck, 1.5);
    expect(can(stuck, 'bale')).toBe(false);
  });

  it('what a whistle holds still', () => {
    const g = going(yard([hen(2, 5), bale(7, 0.36)], { whistles: 1 }), 0.3);
    expect(g.whistle(at(g))).toBe(true);
    expect(can(g, 'hen')).toBe(false);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(false);
    run(g, 3.2);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
  });

  it('what is in a cage that is shut, until a key has opened it', () => {
    const cage = box('cage', 2, 1.1, 1.6, 1.6, { fixed: true, cage: 1 });
    const key: PieceDef = box('key', 7, 0.2, 0.9, 0.3, { key: 1, metal: true });
    const level = yard([wall('stand', 2, 0.15, 1.8, 0.3), cage, hen(2, 0.95), key, bale(5, 0.36)]);
    const g = going(level, 0.5);
    expect(can(g, 'hen')).toBe(false);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(false);
    // Nor does anything get in by being set down beside it.
    expect(g.keys!.shuts(at(g))).toBe(true);
    // The key changes places with a bale that lies on the cage, and that opens it.
    const on = going({ ...level, pieces: [...level.pieces.filter((p) => p.id !== 'bale'), bale(2, 2.3)] }, 1);
    expect(on.swap(at(on, 'key'), at(on, 'bale'))).toBe(true);
    run(on, 1.5);
    expect(can(on, 'hen')).toBe(true);
    expect(on.swap(at(on), at(on, 'bale'))).toBe(true);
  });

  it('nothing is nudged into a shut cage either, when there is no room beside it', () => {
    // A pea lies on the cage, under a slab that leaves no room for anything bigger. The nearest free spot for the nut would be between the bars.
    const ball = (id: string, x: number, y: number, r: number): PieceDef => ({ id, shape: { kind: 'ball', r }, x, y, skin: 'egg' });
    const pieces = [wall('stand', 5, 0.5, 2, 1), box('cage', 5, 2, 2, 2, { fixed: true, cage: 1 }), wall('slab', 5, 3.45, 4, 0.3), ball('pea', 5, 3.15, 0.15), ball('nut', 8.5, 0.18, 0.18)];
    const g = going(yard(pieces), 0.5);
    const [pea, nut] = [g.pieces.find((p) => p.def.id === 'pea')!, g.pieces.find((p) => p.def.id === 'nut')!];
    expect(g.swaps!.plan(pea, nut)).toBeNull();
    expect(g.swap(at(g, 'pea'), at(g, 'nut'))).toBe(false);
    expect(g.swaps!.left).toBe(3);
  });
});

describe('a swap and the rest of the game', () => {
  it('is right on a board with rope, where a step is made in three rounds', () => {
    const g = new Game(yard([wall('shelf', 2, 6, 3, 0.3), hen(2, 6.6), box('block', 7, 0.46, 1.2, 0.9), box('crate', 7, 1.32, 0.8, 0.8)], { inks: ['normal', 'rope'] }));
    g.drawShape([[0.2, 0.2]]);
    run(g, 1);
    expect(g.swap(at(g), at(g, 'block'))).toBe(true);
    expect(wildest(g, 2)).toBeLessThan(1);
    near(at(g), [7, 0.455], 0.05);
    near(at(g, 'crate'), [7, 1.32], 0.05);
  });

  it('where everything falls upwards, a thing is set against the ceiling that the other lay against', () => {
    const g = going(yard([wall('ceiling', 2.5, 8.15, 5, 0.3), hen(2, 6), bale(7.5, 0.36)], { upside: [{ x: 0, y: 3, w: 5, h: 5 }] }), 3);
    near(at(g), [2, 7.545], 0.05);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
    // Top to top up there, and underside to underside down here.
    near(at(g, 'bale'), [2, 7.64], 0.03);
    near(at(g), [7.5, 0.45], 0.03);
    expect(wildest(g, 1)).toBeLessThan(0.5);
  });

  it('mud lets go of what has left, and takes hold of what came', () => {
    const g = going(yard([hen(2, 2), bale(7, 0.36)], { mud: [{ x: 0, y: 0, w: 4, h: 1.2 }] }), 3);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
    run(g, 2);
    near(at(g), [7, 0.455], 0.05);
    expect(at(g, 'bale')[0]).toBeCloseTo(2, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('a button feels the weight that has taken the place of a light thing', () => {
    const button = wall('button', 2, 0.1, 1.2, 0.2, { button: { opens: 'gate', load: 6 } });
    const gate = wall('gate', 6, 1, 0.3, 2, { gate: { to: [6, 4] } });
    const g = going(yard([button, gate, hen(2, 0.66), box('weight', 8.5, 0.41, 0.8, 0.8, { density: 6, metal: true })]), 1.5);
    const shut = at(g, 'gate')[1];
    expect(g.swap(at(g), at(g, 'weight'))).toBe(true);
    run(g, 3);
    expect(at(g, 'gate')[1]).toBeGreaterThan(shut + 1);
  });

  it('makes no noise by itself: a sleeping dog sleeps on', () => {
    const dog: PieceDef = { id: 'dog', shape: { kind: 'dog', w: 1.2 }, x: 3.4, y: 0.4, naps: 4 };
    const g = going(yard([dog, hen(2, 0.46), bale(7, 0.36)]), 1);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
    run(g, 2);
    expect(g.check({ type: 'woken', a: 'dog' })).toBe(false);
  });
});

describe('a swap is one of the things an attempt is made of', () => {
  const level = yard([wall('shelf', 2, 6, 3, 0.3), hen(2, 6.6), bale(7, 13), box('crate', 7, 0.41, 1, 0.8)]);
  const played = (): Attempt => {
    const g = new Attempt(level);
    g.drawShape([[0.2, 0.2]]);
    run(g, 0.6);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
    run(g, 0.5);
    expect(g.swap(at(g, 'crate'), at(g, 'bale'))).toBe(true);
    run(g, 1);
    return g;
  };

  it('it is noted with the step it came at, and can be taken back', () => {
    const g = played();
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['shape', 0], ['swap', 36], ['swap', 66]]);
    const back = new Rewinder().undo(g)!;
    expect([back.swaps!.left, back.steps, back.inputs.length]).toEqual([2, 66, 2]);
    const again = new Attempt(level);
    again.drawShape([[0.2, 0.2]]);
    run(again, 0.6);
    again.swap(at(again), at(again, 'bale'));
    run(again, 0.5);
    expect(stateOf(back)).toBe(stateOf(again));
    const twice = new Rewinder().undo(back)!;
    expect([twice.swaps!.left, twice.steps]).toEqual([3, 36]);
    near(at(twice), [2, 6.605], 0.01);
  });

  it('it is the same in a replay', () => {
    const g = played();
    const film = new Playback(g);
    for (let i = 0; i < 2000 && film.steps < g.steps; i++) film.step();
    expect(film.inputs).toEqual(g.inputs);
    expect(['hen', 'bale', 'crate'].map((id) => at(film, id))).toEqual(['hen', 'bale', 'crate'].map((id) => at(g, id)));
    expect(film.swap()).toBe(false);
  });

  it('a swap before anything else is the first of them, at step 0', () => {
    const g = new Attempt(yard([hen(2, 0.46), bale(7, 0.36)]));
    expect(g.swap([2, 0.46], [7, 0.36])).toBe(true);
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['swap', 0]]);
    run(g, 1);
    const back = new Rewinder().undo(g)!;
    expect([back.status, back.swaps!.left, back.inputs.length]).toEqual(['ready', 3, 0]);
    near(at(back), [2, 0.46], 0.001);
  });

  it('what is only for show is no part of it', () => {
    const [a, b] = [played(), played()];
    a.swaps!.inHand = true;
    a.swaps!.picked = a.pieces[1];
    a.swaps!.refused = [[1, 1]];
    run(a, 1);
    run(b, 1);
    a.swaps!.inHand = false;
    a.swaps!.picked = null;
    a.swaps!.refused = null;
    expect(stateOf(a)).toBe(stateOf(b));
  });

  it('a hint says which two, and waits for the moment', () => {
    const plan = planOf(level, [{ at: 0, points: [[0.2, 0.2]] }, swap(0.6, [2, 6.45], [7, 11.3])]);
    expect(plan).toMatchObject([{}, { swap: { a: [2, 6.45], b: [7, 11.3] }, wait: 0.6 }]);
    const g = new Attempt(level);
    g.drawShape([[0.2, 0.2]]);
    expect(todo(plan, g)).toEqual({ type: 'swap', at: 1, due: 36 });
  });

  it('costs next to nothing, on a full board too', () => {
    const many = Array.from({ length: 40 }, (_, i) => box(`b${i}`, 1.2 + (i % 10) * 0.85, 0.4 + Math.floor(i / 10) * 0.8, 0.7, 0.7));
    const g = going(yard([...many, hen(5, 9)]), 2);
    const [a, b] = [g.pieces[12], g.pieces[40]];
    // What the painter asks with the tool in hand, every time it paints.
    const rims = stopwatch();
    rims.time(() => {
      for (let i = 0; i < 2000; i++) for (const _ of g.swaps!.candidates()) void _;
    });
    expect(rims.best / 2000).toBeLessThan(0.05);
    // And what a tap asks, once.
    const watch = stopwatch();
    watch.time(() => {
      for (let i = 0; i < 300; i++) {
        g.swaps!.plan(a, b);
        g.swaps!.aim([5, 5], 2);
      }
    });
    expect(watch.best / 300).toBeLessThan(1);
    // And a step after one is a step like any other.
    expect(g.swap(at(g, 'b33'), at(g))).toBe(true);
    const steps = stopwatch();
    steps.time(() => run(g, 1));
    expect(steps.best / 60).toBeLessThan(1);
  });
});

describe('on a board with everything on it', () => {
  it('things change places whatever they are, nothing loses its way, and it comes out the same every time', () => {
    for (const seed of [0, 2, 5]) expect(tumble(seed, 5), `seed ${seed}`).toBe(tumble(seed, 5));
  });

  it('a swap goes through often enough there, and nothing loses its way', () => {
    let done = 0;
    for (let seed = 0; seed < 12; seed++) {
      const { level, pieces, shapes } = jumble(seed);
      if (!level.swaps) continue;
      const g = board(pieces, level);
      for (let i = 0; i < 300; i++) {
        for (const s of shapes) if (Math.round(s.at * 60) === i) {
          g.inkPick = s.ink;
          g.drawShape(s.points);
        }
        if (i % 13 === 5) {
          const [a, b] = [g.pieces[(i * 5 + seed) % g.pieces.length].body.getPosition(), g.pieces[(i * 11 + 3) % g.pieces.length].body.getPosition()];
          g.swap([a.x, a.y], [b.x, b.y]);
        }
        g.step();
      }
      done += g.swaps!.count.swapped;
      for (const { body } of g.pieces) expect(Number.isFinite(body.getPosition().x + body.getPosition().y + body.getAngle()), `seed ${seed}`).toBe(true);
    }
    expect(done).toBeGreaterThan(8);
  });
});
