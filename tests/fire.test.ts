import { Vec2 } from 'planck';
import { describe, expect, it } from 'vitest';
import type { Game } from '../src/game/engine';
import { CATCH, FUSE_SPEED, SPOT_BURN, describeFires } from '../src/game/fire';
import { pathLength } from '../src/game/geometry';
import { bodiesOf } from '../src/game/stroke';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { bare, board, run } from './board';
import { Attempt, Rewinder } from '../src/game/undo';
import { loop } from './shapes';

const campfire = (x: number, y = 0.2, w = 1): PieceDef => ({ id: 'fire', shape: { kind: 'box', w, h: 0.4 }, x, y, fixed: true, fire: true });
const coal = (x: number, y: number): PieceDef => ({ id: 'coal', shape: { kind: 'ball', r: 0.3 }, x, y, fire: true });
const bale = (id: string, x: number, y: number, burns = 2): PieceDef => ({ id, shape: { kind: 'box', w: 0.8, h: 0.8 }, x, y, skin: 'hay', density: 0.6, burns });
const post = (id: string, x: number, h: number, w = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y: h / 2, fixed: true });
const hen = (x: number, y: number, skin: 'hen' | 'chick' | 'egg' = 'hen'): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.4 }, x, y, skin });

const DOT: Vec[] = [[9.7, 13]];
/** When something first became true, or null if it never did. */
function when(g: Game, seconds: number, test: () => boolean): number | null {
  for (let i = 0; i < seconds * 60; i++) {
    if (test()) return g.time;
    g.step();
  }
  return null;
}
const left = (g: Game, i = 0) => (g.drawn[i].gone ? 0 : g.fires!.fuseOf(g.drawn[i])!.bits.reduce((sum, b) => sum + b.length, 0));
/** Fire at the left end of a long block, with a line laid across the top of both. */
const fuse = (ink?: InkChoice, extra: Partial<LevelDef> = {}, more: PieceDef[] = []) => {
  const g = board([campfire(1, 3), post('b', 5.2, 3.2, 6.8), ...more], { ink: ink === 'normal' ? undefined : (ink as never), ...extra });
  expect(g.drawShape([[1, 3.32], [8.4, 3.32]])).toBe(true);
  return g;
};

describe('a drawn line', () => {
  it('burns from the end that was lit, a metre a second, and is gone', () => {
    const g = fuse();
    run(g, 2);
    expect(g.fires!.busy).toBe(true);
    const before = left(g);
    run(g, 2);
    expect(before - left(g)).toBeGreaterThan(1.5 * FUSE_SPEED);
    expect(before - left(g)).toBeLessThan(2.6 * FUSE_SPEED);
    run(g, 9);
    expect(g.drawn[0].gone).toBe(true);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'b' })).toBe(false);
    run(g, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('is lit where it lies in the fire, and not at its other end', () => {
    // Two capsules that overlap are where planck's own sum for the nearest points goes wrong.
    const g = board([campfire(3.7, 0.2, 0.8)]);
    g.drawShape([[3.5, 0.9], [2.9, 0.2], [1.4, 0.2]]);
    run(g, 0.4);
    const lit = g.fires!.fuses[0].bits.filter((b) => b.litAt !== null).map((b) => b.body.getWorldPoint(new Vec2(...b.points[0])).x);
    expect(Math.min(...lit)).toBeGreaterThan(2.5);
  });

  it('weighs what is left of it', () => {
    const g = fuse();
    run(g, 3);
    expect(g.drawn[0].body.getMass()).toBeCloseTo(left(g) * 0.16, 3);
    expect(pathLength(g.drawn[0].points)).toBeCloseTo(left(g), 3);
  });

  it('stays as it was until something lights it, and keeps its weight when that happens', () => {
    const g = board([campfire(1, 0.2)]);
    g.drawShape([[4, 1], [5, 2.5], [6, 1], [7.7, 1.4]]);
    const mass = g.drawn[0].body.getMass();
    run(g, 2);
    expect(g.fires!.fuses).toHaveLength(0);
    const h = board([campfire(1, 0.2)]);
    h.drawShape([[0.8, 0.7], [1.4, 2.5], [3, 1], [4.7, 1.4]]);
    const was = h.drawn[0].body.getMass();
    when(h, 2, () => h.fires!.fuses.length > 0);
    expect(h.drawn[0].body.getMass()).toBeCloseTo(was, 6);
    expect(mass).toBeGreaterThan(0);
  });

  it('falls in two when it burns through in the middle', () => {
    const g = board([campfire(5, 2.8, 0.4), post('a', 2, 3), post('b', 8, 3)]);
    g.drawShape([[1.6, 3.2], [8.4, 3.2]]);
    run(g, SPOT_BURN + 0.3);
    expect(g.drawn[0].links).toHaveLength(2);
    expect(bodiesOf(g.drawn[0]).every((b) => b.isActive())).toBe(true);
    // Each half is a body of its own.
    const [l, r] = g.fires!.fuses[0].parts.map((p) => p.body.getWorldCenter().x).sort((a, b) => a - b);
    expect(l).toBeLessThan(4.6);
    expect(r).toBeGreaterThan(5.4);
    run(g, 8);
    expect(g.drawn[0].gone).toBe(true);
  });

  it('burns both ways round a ring, and does not come apart where its ends meet', () => {
    const g = board([campfire(5, 0.2)]);
    g.drawShape(loop(5, 1.5, 1));
    when(g, 3, () => g.fires!.fuses.length > 0);
    run(g, 1.6);
    expect(bodiesOf(g.drawn[0])).toHaveLength(1);
    // About 6.3 m the two ways round.
    expect(when(g, 6, () => g.drawn[0].gone === true)).toBeLessThan(6);
  });

  it('turns a dot into a spark that is soon gone', () => {
    const g = board([campfire(5, 0.2)]);
    g.drawShape([[5, 1]]);
    expect(when(g, 3, () => g.drawn[0].gone === true)).toBeLessThan(1.6);
  });

  it.each(['bouncy', 'honey'] as const)('burns in %s ink too', (ink) => {
    const g = fuse(ink);
    run(g, 11);
    expect(g.drawn[0].gone).toBe(true);
  });

  it('does not burn in ice', () => {
    const g = fuse('ice');
    run(g, 4);
    expect(g.fires!.fuses).toHaveLength(0);
    expect(g.drawn[0].gone).toBeFalsy();
    expect(g.isMoving()).toBe(false);
  });

  it('pops if it is a balloon', () => {
    const g = board([campfire(5, 5)], { ink: 'balloon' });
    g.drawShape([[4, 3], [6, 3.2]]);
    expect(when(g, 6, () => g.fires!.count.popped === 1)).not.toBeNull();
    expect(g.drawn[0].gone).toBe(true);
    expect(g.isMoving()).toBe(false);
  });
});

describe('rope', () => {
  const hung = () => {
    const g = board([campfire(2.2, 8.7), post('a', 2.2, 8), { id: 'beam', shape: { kind: 'box', w: 3, h: 0.3 }, x: 5.2, y: 9, fixed: true }, bale('bale', 5, 5, 3)], { ink: 'rope' });
    expect(g.drawShape([[5, 8.75], [5, 5.55]])).toBe(true);
    return g;
  };

  it('holds until it burns, and lets go where it does', () => {
    const g = hung();
    run(g, 2);
    const y = g.body('bale')!.getPosition().y;
    expect(y).toBeGreaterThan(4.5);
    // From the fire to the beam, but not to the knot.
    g.inkPick = 'rope';
    expect(g.drawShape([[2.8, 9], [3.4, 9.6], [4.2, 9.32]])).toBe(true);
    run(g, 6);
    expect(g.drawn[1].gone).toBe(true);
    expect(g.body('bale')!.getPosition().y).toBeCloseTo(y, 1);
  });

  it('is a rope either side of where it burnt through', () => {
    const g = board([campfire(5, 5.6, 0.4), post('a', 2, 7), post('b', 8, 7)], { ink: 'rope' });
    g.drawShape([[2.2, 6.6], [5, 5.95], [7.8, 6.6]]);
    expect(when(g, 3, () => g.fires!.fuses.length > 0)).not.toBeNull();
    run(g, SPOT_BURN + 0.2);
    expect(g.ropes!.ropes).toHaveLength(2);
    expect(g.ropes!.ropes.map((r) => r.ties.map(Boolean))).toEqual([[true, false], [false, true]]);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'a' })).toBe(true);
    run(g, 6);
    expect(g.ropes!.ropes).toHaveLength(0);
    expect(g.drawn[0].gone).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('catches fire from the line it is tied to, at the knot', () => {
    const g = board([campfire(1, 6), post('b', 5.2, 6, 7)], { inks: ['normal', 'rope'] });
    g.drawShape([[1.1, 6.35], [8.6, 6.35]]);
    g.inkPick = 'rope';
    g.drawShape([[8.9, 6.2], [9.2, 4]]);
    expect(g.ropes!.ropes[0].ties[0]?.body).toBe(g.drawn[0].body);
    run(g, 5);
    expect(g.fires!.fuseOf(g.drawn[1])).toBeUndefined();
    run(g, 4);
    expect(g.fires!.fuseOf(g.drawn[1])).toBeDefined();
    run(g, 4);
    expect(g.drawn.every((d) => d.gone)).toBe(true);
  });
});

describe('a piece that burns', () => {
  it('takes a moment to catch, burns for as long as it says, and is gone', () => {
    const g = board([campfire(2), bale('hay', 2.92, 0.4, 2)]);
    g.drawShape(DOT);
    expect(g.check({ type: 'burning', a: 'hay' })).toBe(false);
    expect(when(g, 3, () => g.check({ type: 'burning', a: 'hay' }))).toBeCloseTo(CATCH, 1);
    expect(when(g, 3, () => g.check({ type: 'burnt', a: 'hay' }))).toBeCloseTo(CATCH + 2, 1);
    expect(g.check({ type: 'burning', a: 'hay' })).toBe(false);
    expect(g.check({ type: 'touch', a: 'hay', b: 'floor' })).toBe(false);
  });

  it('lights what it touches, one after another', () => {
    const g = board([campfire(1.5), ...[0, 1, 2, 3].map((i) => bale(`h${i}`, 2.42 + i * 0.82, 0.4, 2))]);
    g.drawShape(DOT);
    const times = [0, 1, 2, 3].map((i) => when(g, 6, () => g.check({ type: 'burning', a: `h${i}` }))!);
    for (let i = 1; i < 4; i++) expect(times[i] - times[i - 1]).toBeCloseTo(CATCH, 1);
  });

  it('is not lit across a gap, nor through a shelf', () => {
    const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 3, h: 0.1 }, x: 5, y: 0.5, fixed: true };
    const g = board([campfire(5), shelf, bale('up', 5, 0.95), bale('far', 6.2, 0.4)]);
    g.drawShape(DOT);
    run(g, 3);
    expect(g.check({ type: 'burning', a: 'up' })).toBe(false);
    expect(g.check({ type: 'burning', a: 'far' })).toBe(false);
  });

  it('drops what it held up', () => {
    const g = board([campfire(2), { ...bale('hay', 2.95, 0.4, 1), fixed: true }, bale('top', 2.95, 1.2, 9)]);
    g.drawShape(DOT);
    run(g, 2);
    expect(g.check({ type: 'burnt', a: 'hay' })).toBe(true);
    expect(g.body('top')!.getPosition().y).toBeLessThan(0.6);
  });

  it('does not burn without `burns`', () => {
    const g = board([campfire(2), { ...bale('hay', 2.92, 0.4), burns: undefined }]);
    g.drawShape(DOT);
    run(g, 3);
    expect(g.check({ type: 'burning', a: 'hay' })).toBe(false);
    expect(g.isMoving()).toBe(false);
  });

  it('carries fire along a line to another', () => {
    const g = fuse('normal', {}, [bale('beacon', 7.6, 3.9, 5)]);
    run(g, 5);
    expect(g.check({ type: 'burning', a: 'beacon' })).toBe(false);
    run(g, 3);
    expect(g.check({ type: 'burning', a: 'beacon' })).toBe(true);
  });

  it('smashed while it burns is not burnt', () => {
    const crate: PieceDef = { ...bale('crate', 2.92, 0.4, 5), breaks: 2, fixed: true };
    const g = board([campfire(2), crate, { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 3, y: 9, metal: true }]);
    g.drawShape(DOT);
    run(g, 3);
    expect(g.check({ type: 'broken', a: 'crate' })).toBe(true);
    expect(g.check({ type: 'burning', a: 'crate' })).toBe(false);
    expect(g.check({ type: 'burnt', a: 'crate' })).toBe(false);
  });
});

describe('water', () => {
  const pond = [{ x: 4, y: 0, w: 6, h: 2 }];

  it('puts out a coal for good', () => {
    const g = board([coal(5, 4)], { water: pond });
    g.drawShape(DOT);
    expect(g.check({ type: 'burning', a: 'coal' })).toBe(true);
    run(g, 3);
    expect(g.check({ type: 'burning', a: 'coal' })).toBe(false);
    expect(g.fires!.count.quenched).toBe(1);
  });

  it('puts out burning hay, which then stays', () => {
    const g = board([{ ...campfire(3, 3), w: 1 } as PieceDef, { id: 'ledge', shape: { kind: 'box', w: 0.4, h: 0.2 }, x: 3.95, y: 3.2, angle: -30, fixed: true, friction: 0 }, { ...bale('hay', 4.1, 3.8, 6), friction: 0 }], { water: pond });
    g.drawShape(DOT);
    run(g, 8);
    expect(g.check({ type: 'burnt', a: 'hay' })).toBe(false);
    expect(g.check({ type: 'burning', a: 'hay' })).toBe(false);
  });

  it('keeps a fire under water from ever burning', () => {
    const g = board([{ ...campfire(7), id: 'fire' }], { water: pond });
    expect(g.check({ type: 'burning', a: 'fire' })).toBe(false);
    expect(g.fires!.count.quenched).toBe(0);
  });

  it('does not reach a coal that is dry in a boat of ice', () => {
    const g = board([coal(7, 3)], { water: pond, ink: 'ice' });
    g.drawShape([[5.8, 3.4], [6.2, 2.2], [7.8, 2.2], [8.2, 3.4]]);
    run(g, 6);
    expect(g.body('coal')!.getPosition().y).toBeLessThan(2.4);
    expect(g.check({ type: 'burning', a: 'coal' })).toBe(true);
  });

  it('stops a fuse that runs down into it', () => {
    const g = board([campfire(2.4, 2.1), post('a', 3.6, 2.2)], { water: pond });
    g.drawShape([[2.5, 2.45], [4.3, 2.45], [5.2, 0.4], [8, 0.4]]);
    run(g, 8);
    expect(g.drawn[0].gone).toBeFalsy();
    expect(left(g)).toBeGreaterThan(2);
    expect(g.isMoving()).toBe(false);
  });
});

describe('birds', () => {
  it.each(['hen', 'chick', 'egg'] as const)('ends the attempt when a %s touches fire', (skin) => {
    const g = board([campfire(5), hen(5, 3, skin)]);
    g.drawShape(DOT);
    run(g, 2);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe(`That was too hot for the ${skin}.`);
  });

  it('is safe on the far end of a line that is burning', () => {
    const g = fuse('normal', {}, [{ ...hen(7.9, 3.85), density: 0.4 }]);
    run(g, 3);
    expect(g.status).toBe('running');
    expect(g.fires!.busy).toBe(true);
  });

  it('is safe behind ice', () => {
    const g = board([campfire(5), hen(5, 3)], { ink: 'ice' });
    g.drawShape([[4, 0.1], [4, 1.1], [6, 1.1], [6, 0.1]]);
    run(g, 4);
    expect(g.status).toBe('running');
  });

  it('leaves iron alone, and the fox has no taste for coal', () => {
    const ball: PieceDef = { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 5, y: 3, metal: true };
    const g = board([campfire(5), ball, coal(2, 2), { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 2, y: 0.53, fixed: true }]);
    g.drawShape(DOT);
    run(g, 3);
    expect(g.status).toBe('running');
  });
});

describe('with the rest of the board', () => {
  it('settles with a fire that burns for ever, and is busy while anything else is alight', () => {
    const g = board([campfire(2)]);
    g.drawShape([[6, 0.5], [7, 0.5]]);
    run(g, 4);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
    const h = board([campfire(2), { ...bale('hay', 2.95, 0.4, 4), fixed: true }]);
    h.drawShape([[6, 0.5], [7, 0.5]]);
    run(h, 3.5);
    expect(h.isMoving()).toBe(true);
    run(h, 3);
    expect(h.isMoving()).toBe(false);
  });

  it('lets a pin fall out of a line that has burnt away under it, to be used again', () => {
    const g = board([campfire(2, 2)], { pins: 2 });
    g.drawShape([[2, 2.4], [6, 3.5]]);
    expect(g.tapPin([2.4, 2.51])).toBe('pinned');
    expect(g.tapPin([5.5, 3.36])).toBe('pinned');
    g.start();
    run(g, 2.2);
    expect(g.pins).toHaveLength(1);
    expect(g.pinsLeft).toBe(1);
    // What is left still hangs on the other one.
    const p = g.drawn[0].body.getWorldCenter();
    expect(Math.hypot(p.x - 5.5, p.y - 3.36)).toBeLessThan(2.2);
    run(g, 6);
    expect(g.pins).toHaveLength(0);
  });

  it('keeps both halves on their pins when it burns through between them', () => {
    const g = board([campfire(5, 5, 0.4)], { pins: 2 });
    g.drawShape([[1.5, 5.32], [8.5, 5.32]]);
    g.tapPin([2, 5.32]);
    g.tapPin([8, 5.32]);
    g.start();
    run(g, SPOT_BURN + 0.6);
    expect(g.pins).toHaveLength(2);
    expect(new Set(g.pins.map((p) => p.joint.getBodyB())).size).toBe(2);
    for (const pin of g.pins) {
      const at = pin.joint.getAnchorB();
      expect(Math.hypot(at.x - pin.at[0], at.y - pin.at[1])).toBeLessThan(0.05);
    }
  });

  it('lets a button up once the weight on it has burnt', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.2, h: 0.3 }, x: 5, y: 0.15, fixed: true, button: { opens: 'gate' } };
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 1, h: 0.3 }, x: 8, y: 5, fixed: true, gate: { to: [8, 1] } };
    const g = board([campfire(3.9, 0.7), post('b', 3.9, 0.5), button, gate, bale('hay', 5, 0.7, 1)]);
    g.drawShape([[4, 1.05], [4.55, 1.05]]);
    expect(g.gates!.gates[0].open).toBe(true);
    run(g, 5);
    expect(g.fires!.isBurnt(g.pieces.find((p) => p.def.id === 'hay')!.body)).toBe(true);
    expect(g.gates!.gates[0]).toMatchObject({ open: false, out: 0 });
  });

  it('is put into words for a screen reader', () => {
    expect(describeFires(board([campfire(1)]).fires!)).toMatch(/^There is fire on the board\. /);
    expect(describeFires(board([campfire(1), bale('a', 4, 0.4), bale('b', 6, 0.4)]).fires!)).toContain('2 things that can burn');
  });

  it('comes out the same when it is undone and played again', () => {
    const level = bare([campfire(5, 4.8, 0.4), post('a', 2, 5), post('b', 8, 5), bale('hay', 8, 5.9, 2), coal(1, 8)], { inks: ['normal', 'rope'], water: [{ x: 0, y: 0, w: 4, h: 1 }] });
    const play = (g: Attempt) => {
      g.drawShape([[1.6, 5.2], [7.4, 5.2]]);
      run(g, 1.5);
      g.inkPick = 'rope';
      g.drawShape([[2, 5.3], [3, 7]]);
      run(g, 2);
      return g;
    };
    const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle(), b.isActive()]);
    const g = play(new Attempt(level));
    expect(look(play(new Attempt(level)))).toEqual(look(g));
    g.drawShape([[6, 9], [7, 9]]);
    run(g, 0.5);
    const back = new Rewinder().undo(g)!;
    expect(back.drawn).toHaveLength(2);
    expect(back.fires!.count.lit).toBeGreaterThan(0);
  });
});
