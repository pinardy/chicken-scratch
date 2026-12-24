import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { HONEY_LEVELS } from '../src/game/chapters/honey';
import type { Game } from '../src/game/engine';
import { STICK_REACH } from '../src/game/honey';
import { HALF } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

/** An open yard that never wins, to watch honey at work. */
const yard = (pieces: PieceDef[] = [], more: Partial<LevelDef> = {}): Game => board(pieces, { ink: 'honey', ...more });

const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });
const block = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more,
});
const beam = block('beam', 5, 12, 3, 0.3);
const bale = (x: number, y: number, density = 1): PieceDef => ({ id: 'bale', shape: { kind: 'box', w: 1.2, h: 1.2 }, x, y, density });
const at = (g: Game, id: string): Vec => {
  const p = g.body(id)!.getPosition();
  return [p.x, p.y];
};
const stuckTo = (g: Game) => g.honey!.welds.map((w) => g.pieces.find((p) => p.body === w.other)?.def.id ?? (g.drawn.some((d) => d.body === w.other) ? 'drawn' : 'edge'));

describe('sticking', () => {
  it('holds what it is drawn up against from the very start', () => {
    const g = yard([beam, hen(5, 8)]);
    g.drawShape([[5, 11.7], [5, 8.6]]);
    expect(stuckTo(g).sort()).toEqual(['beam', 'hen']);
    run(g, 4);
    expect(at(g, 'hen')[1]).toBeCloseTo(8, 2);
    expect(g.isMoving()).toBe(false);
    expect(g.check({ type: 'touch', a: 'hen', b: 'drawn' })).toBe(true);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'beam' })).toBe(true);
    expect(g.check({ type: 'touch', a: 'hen', b: 'beam' }), 'joined, but not up against each other').toBe(false);
  });

  it('reaches as far as it says, and shows it while the line is drawn', () => {
    for (const [gap, sticks] of [[STICK_REACH - 0.02, true], [STICK_REACH + 0.02, false]] as const) {
      const g = yard([hen(5, 8)]);
      g.beginStroke([3, 8.45 + HALF + gap]);
      expect(g.stickySpots).toHaveLength(0);
      g.extendStroke([5, 8.45 + HALF + gap]);
      expect(g.stickySpots).toHaveLength(sticks ? 1 : 0);
      g.endStroke();
      expect(g.honey!.welds).toHaveLength(sticks ? 1 : 0);
    }
  });

  it('can be started on top of a piece, but comes to nothing if it never leaves', () => {
    const g = yard([beam, hen(5, 8)], { inkLimit: 9 });
    expect(g.beginStroke([5, 8])).toBe(true);
    g.extendStroke([5.2, 8]);
    expect(g.endStroke()).toBe(false);
    expect(g.inkLeft).toBe(9);
    expect(g.drawShape([[5, 8.1], [5, 11.7]])).toBe(true);
    expect(stuckTo(g).sort()).toEqual(['beam', 'hen']);
  });

  it('catches what flies into it, and stays where it falls', () => {
    const g = yard([hen(3, 11), bale(7, 12, 3)]);
    g.drawShape([[0.2, 6], [5, 6]]);
    g.drawShape([[7, 3], [7, 5]]);
    run(g, 5);
    expect(at(g, 'hen')[0]).toBeCloseTo(3, 1);
    expect(at(g, 'hen')[1]).toBeGreaterThan(6.4);
    // The second one landed on its end, and there it stands with the bale on top.
    expect(at(g, 'bale')[1]).toBeGreaterThan(2.4);
    expect(g.isMoving()).toBe(false);
  });

  it('holds a great weight on a small dab without giving', () => {
    const g = yard([block('post', 4, 8, 0.4, 3), bale(5, 8, 5)]);
    g.drawShape([[4.3, 8.7]]);
    run(g, 5);
    expect(at(g, 'bale')[1]).toBeCloseTo(8, 2);
    expect(Math.abs(g.body('bale')!.getAngle())).toBeLessThan(0.01);
    expect(g.isMoving()).toBe(false);
  });

  it('sticks to other shapes, whichever was drawn first, but not to ice, corn or the fox', () => {
    const g = yard([{ id: 'corn', shape: { kind: 'star', r: 0.5 }, x: 8, y: 3 }, { id: 'fox', shape: { kind: 'fox', w: 2 }, x: 2, y: 0.66 }], { ink: undefined, inks: ['honey', 'normal', 'ice'] });
    g.drawShape([[0.15, 6], [2, 6]]);
    g.inkPick = 'normal';
    g.drawShape([[2.2, 6], [5, 6]]);
    expect(stuckTo(g)).toEqual(['edge', 'drawn']);
    run(g, 3);
    expect(g.drawn[1].body.getPosition().y, 'held out by the honey').toBeGreaterThan(5.9);
    g.inkPick = 'ice';
    g.drawShape([[6, 0.2], [9, 0.2]]);
    g.inkPick = 'honey';
    g.drawShape([[7.5, 3.9], [8.5, 3.9]]);
    g.drawShape([[1.5, 3], [2.5, 3]]);
    run(g, 4);
    expect(stuckTo(g)).toEqual(['edge', 'drawn']);
    expect(g.beginStroke([2, 0.7]), 'nor can it be started on him').toBe(false);
  });

  it('is kept by chicken wire from what is behind it', () => {
    const g = yard([block('shelf', 5, 5, 2, 0.4)], { noDraw: [{ x: 0, y: 0, w: 10, h: 5.25 }] });
    g.drawShape([[4.5, 5.36], [5.5, 5.36]]);
    expect(g.honey!.welds).toHaveLength(0);
  });

  it('lets go of what is taken off the board', () => {
    const g = yard([block('crate', 5, 3, 1.2, 1, { breaks: 4 }), hen(5, 9)]);
    g.drawShape([[5.7, 3], [7, 3]]);
    expect(stuckTo(g)).toEqual(['crate']);
    run(g, 5);
    expect(g.check({ type: 'broken', a: 'crate' })).toBe(true);
    expect(g.drawn[0].body.getPosition().y).toBeLessThan(0.3);
    // Whatever way a body goes, its joints go with it.
    const h = yard([beam, hen(5, 8)]);
    h.drawShape([[5, 11.7], [5, 8.6]]);
    run(h, 2);
    h.world.destroyBody(h.drawn.pop()!.body);
    expect(h.honey!.welds).toHaveLength(0);
    run(h, 2);
    expect(at(h, 'hen')[1]).toBeLessThan(0.5);
  });

  it('makes no difference to levels without it', () => {
    expect(board([hen(5, 5)], { inks: ['normal', 'ice', 'rope'] }).honey).toBeNull();
  });
});

describe('honey and the rest of the farm', () => {
  const egg = (y: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y, skin: 'egg', fragile: 3 });
  const button = block('button', 5, 0.15, 1.2, 0.3, { button: { opens: 'gate', load: 3 } });
  const gate = block('gate', 2, 5, 2, 0.4, { gate: { to: [2, 8] } });

  it('spares an egg, but only from what it is stuck to', () => {
    const g = yard([egg(12)]);
    g.drawShape([[4, 1], [6, 1]]);
    expect(run(g, 4).status).toBe('running');
    const h = yard([egg(12)]);
    h.drawShape([[4.5, 12.5], [5.5, 12.5]]);
    expect(run(h, 4).status, 'honey on top is no help against the floor').toBe('lost');
  });

  it('weighs on the button it is stuck to, with everything it holds', () => {
    const g = yard([button, gate, hen(5, 1.2)]);
    g.drawShape([[4.8, 0.5], [5.2, 0.5]]);
    run(g, 4);
    expect(g.gates!.buttons[0].weight).toBeCloseTo((Math.PI * 0.45 ** 2) / 0.16 + 0.4, 0);
    expect(at(g, 'gate')[1]).toBeCloseTo(8, 3);
  });

  it('goes along with a gate, and jams one that is stuck to a wall as well', () => {
    const g = yard([button, gate, { ...hen(5, 1), id: 'weight' }, hen(2, 3)]);
    g.drawShape([[2, 4.7], [2, 3.6]]);
    run(g, 5);
    expect(at(g, 'gate')[1]).toBeCloseTo(8, 3);
    expect(at(g, 'hen')[1]).toBeCloseTo(6, 1);
    const h = yard([button, gate, { ...hen(5, 1), id: 'weight' }]);
    h.drawShape([[0.15, 5], [0.9, 5]]);
    run(h, 5);
    expect(h.gates!.buttons[0].down).toBe(true);
    expect(at(h, 'gate')).toEqual([2, 5]);
    expect(h.isMoving()).toBe(false);
  });

  it('is thrown by a trampoline along with what it is on, unless it is stuck to it', () => {
    const tramp = block('tramp', 5, 0.3, 2, 0.6, { spring: 3 });
    const g = yard([tramp, hen(5, 4)]);
    g.drawShape([[4.7, 4.6], [5.3, 4.6]]);
    let top = 0;
    run(g, 2.5, () => (top = g.time > 1 ? Math.max(top, at(g, 'hen')[1]) : 0));
    expect(top).toBeGreaterThan(3.7);
    const h = yard([tramp, hen(5, 6)]);
    h.drawShape([[4.5, 2], [5.5, 2]]);
    run(h, 4);
    expect(at(h, 'hen')[1]).toBeLessThan(1.4);
    expect(h.isMoving()).toBe(false);
  });

  it('hangs a hen from a balloon', () => {
    const g = yard([hen(5, 1)], { ink: undefined, inks: ['honey', 'balloon'] });
    g.drawShape([[5, 1.6]]);
    g.inkPick = 'balloon';
    g.drawShape(zigzag(4.5, 5.5, 1.9, 3.2, 7));
    run(g, 2);
    expect(at(g, 'hen')[1]).toBeGreaterThan(3);
  });

  it('hangs from a rope, swings, and comes to rest', () => {
    const g = yard([beam, hen(3, 9)], { ink: undefined, inks: ['honey', 'rope'] });
    g.drawShape([[3, 9.6]]);
    g.inkPick = 'rope';
    g.drawShape([[3, 9.9], [5, 11.7]]);
    run(g, 15);
    expect(at(g, 'hen')[1]).toBeGreaterThan(7);
    expect(g.isMoving()).toBe(false);
  });

  it('turns about a pin with what it holds, and sticks before letting go', () => {
    const g = yard([hen(6, 5)], { pins: 1 });
    g.drawShape([[5, 6], [6, 5.6]]);
    expect(stuckTo(g)).toEqual(['hen']);
    expect(g.tapPin([5, 6])).toBe('pinned');
    g.start();
    run(g, 12);
    expect(at(g, 'hen')[0]).toBeCloseTo(5, 0);
    expect(at(g, 'hen')[1]).toBeGreaterThan(4);
  });

  it('is torn by two things that nothing can stop, once, and not before', () => {
    const g = yard([block('post', 5, 5, 0.4, 2)]);
    const crank = g.world.createBody({ type: 'kinematic', position: { x: 6, y: 5 } });
    crank.createFixture({ shape: g.body('post')!.getFixtureList()!.getShape() });
    g.drawShape([[5.4, 5], [5.6, 5]]);
    expect(g.honey!.welds).toHaveLength(2);
    crank.setLinearVelocity({ x: 0.5, y: 0 });
    run(g, 3);
    expect(g.honey!.welds.length).toBeLessThan(2);
    expect(g.honey!.count).toBe(2);
  });
});

describe('undo', () => {
  it('sticks to the very same places when an attempt is played again', () => {
    const level = bare([beam, hen(5, 8), bale(2, 3)], { inks: ['honey', 'normal'] });
    const state = (g: Game) =>
      [...g.pieces, ...g.drawn].map(({ body: b }) => [b.getPosition().x, b.getPosition().y, b.getAngle()].join()).join(' ') +
      JSON.stringify(g.honey!.welds.map((w) => w.spots));
    const g = new Attempt(level);
    // Begun on top of the hen, and run right into the beam.
    g.drawShape([[5.1, 8], [5.1, 11.95]]);
    run(g, 0.5);
    g.drawShape([[2, 3.7], [4.4, 7.8]]);
    run(g, 0.7);
    const before = state(g);
    g.drawShape([[8, 8], [9, 8]]);
    run(g, 1);
    const undone = new Rewinder().undo(g)!;
    expect(undone.drawn).toHaveLength(2);
    expect(state(undone)).toBe(before);
  });
});

describe('the honey levels', () => {
  it('cannot be won by their solutions in plain ink', () => {
    for (const level of HONEY_LEVELS) {
      const { ink: _, ...rest } = level;
      const plain = SOLUTIONS[level.id].map((s) => ({ ...s, ink: s.ink === 'honey' ? undefined : s.ink }));
      const without = level.ink ? rest : { ...level, inks: level.inks!.map((i) => (i === 'honey' ? ('normal' as const) : i)) };
      expect(replay(without, plain, 14).game.status, level.id).not.toBe('won');
    }
  });

  it('survive a trip through a link', () => {
    for (const { bonus: _, chapter: _c, ...level } of HONEY_LEVELS) {
      const back = decodeLevel(encodeLevel(level));
      expect(back.ok && [back.level.ink, back.level.inks], level.id).toEqual([level.ink, level.inks]);
    }
  });
});
