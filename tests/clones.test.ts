import { describe, expect, it } from 'vitest';
import { REACH, canDouble, type Side } from '../src/game/clones';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { Playback } from '../src/game/playback';
import { clone } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare } from './board';
import { jumble, tumble } from './jumble';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });
const ball = (id: string, x: number, y: number, r: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r }, x, y, ...extra });
const wall = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => box(id, x, y, w, h, { fixed: true, ...extra });
const hen = (x: number, y: number, id = 'hen'): PieceDef => ball(id, x, y, 0.45, { skin: 'hen' });
const bale = (x: number, y: number, id = 'bale', extra: Partial<PieceDef> = {}): PieceDef => box(id, x, y, 1.2, 0.7, { skin: 'hay', ...extra });
const shot = (x: number, y: number, id = 'shot', extra: Partial<PieceDef> = {}): PieceDef => ball(id, x, y, 0.3, { metal: true, ...extra });

const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => bare(pieces, { clones: 3, ...extra });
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
const where = (g: Game, id: string): Vec => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const near = ([x, y]: Vec, [u, v]: Vec, by = 0.03) => expect(Math.hypot(x - u, y - v), `${x}, ${y} is not ${u}, ${v}`).toBeLessThan(by);
const TWIN = (id: string, n = 1) => `${id}~twin${n}`;

describe('a second one', () => {
  it('appears on the side that was tapped, and on top for a tap in the middle', () => {
    for (const [off, to] of [[[0, 0], [0, 0.712]], [[0.08, -0.05], [0, 0.712]], [[0.5, 0], [1.212, 0]], [[-0.5, 0.05], [-1.212, 0]], [[0, 0.5], [0, 0.712]], [[0.9, 0], [1.212, 0]], [[0, -0.32], [0, -0.712]]] as Array<[Vec, Vec]>) {
      const g = new Game(yard([bale(5, 5)]));
      expect(g.clone([5 + off[0], 5 + off[1]])).toBe(true);
      near(where(g, TWIN('bale')), [5 + to[0], 5 + to[1]], 0.002);
      near(where(g, 'bale'), [5, 5], 1e-9);
      expect(g.clones!.left).toBe(2);
    }
  });

  it('can be made before anything moves, which sets nothing going', () => {
    const g = new Game(yard([bale(5, 0.35)]));
    expect(g.clone([5, 0.35])).toBe(true);
    expect(g.clone(where(g, TWIN('bale')))).toBe(true);
    expect([g.status, g.stirring]).toEqual(['ready', true]);
    run(g, 1);
    // Nothing moves, and still the pop is over before long.
    expect([g.status, g.stirring, g.time]).toEqual(['ready', false, 0]);
    near(where(g, TWIN('bale', 2)), [5, 0.35 + 2 * 0.712], 0.01);
    g.drawShape([[0.2, 0.2]]);
    run(g, 3);
    near(where(g, TWIN('bale', 2)), [5, 0.35 + 1.4], 0.05);
    expect(g.isMoving()).toBe(false);
  });

  it('falls beside the first, as fast and with the same spin, and lands when it does', () => {
    const g = going(yard([shot(5, 12)]), 0.6);
    const body = g.body('shot')!;
    body.setAngularVelocity(3);
    const [x, y] = where(g, 'shot');
    expect(g.clone([x + 0.28, y])).toBe(true);
    const twin = g.body(TWIN('shot'))!;
    near(where(g, TWIN('shot')), [x + 0.612, y], 0.002);
    expect(twin.getLinearVelocity().y).toBe(body.getLinearVelocity().y);
    expect(twin.getAngularVelocity()).toBe(body.getAngularVelocity());
    expect(twin.getMass()).toBeCloseTo(body.getMass(), 9);
    run(g, 0.5);
    expect(twin.getPosition().y).toBeCloseTo(body.getPosition().y, 4);
  });

  it('is turned as the first is, and lies close by it', () => {
    const g = new Game(yard([box('beam', 5, 5, 3, 0.2, { angle: 45, skin: 'plank' })]));
    expect(g.clone([5, 5])).toBe(true);
    const twin = g.body(TWIN('beam'))!;
    expect(twin.getAngle()).toBe(g.body('beam')!.getAngle());
    // Straight up through a beam at that angle it is 28 cm, and not the two metres that the whole of it is high.
    near(where(g, TWIN('beam')), [5, 5 + 0.2 * Math.SQRT2 + 0.012], 0.002);
  });

  it('goes by its own sides, if it has any', () => {
    // On a slope the next bale lies further up or down the slope.
    const g = new Game(yard([bale(5, 5, 'bale', { angle: 20 })]));
    const c = Math.cos(Math.PI / 9), s = Math.sin(Math.PI / 9);
    expect(g.clone([5 + 0.5 * c, 5 + 0.5 * s])).toBe(true);
    near(where(g, TWIN('bale')), [5 + 1.212 * c, 5 + 1.212 * s], 0.002);
    // A straight line goes on where it ends, also if the finger is a little above or below it, and lies on itself for a tap in the middle.
    for (const [spot, by] of [[[6.2, 5.4], [2.17, 0.43]], [[6.1, 5.1], [2.17, 0.43]], [[4.3, 4.95], [-2.17, -0.43]], [[5.3, 5.2], [-0.03, 0.17]]] as Array<[Vec, Vec]>) {
      const h = going(yard([], { moon: true }));
      h.drawShape([[4.2, 5], [6.2, 5.4]]);
      const first = h.drawn.at(-1)!.body.getPosition().clone();
      expect(h.clone(spot)).toBe(true);
      const { x, y } = h.drawn.at(-1)!.body.getPosition();
      near([x - first.x, y - first.y], by, 0.02);
    }
  });

  it('goes to the nearest room, and where there is none nothing happens and nothing is used up', () => {
    // Against a wall: a bale needs 1.2 m, and there are 30 cm of it too little.
    const g = new Game(yard([bale(5, 0.35), bale(6.9, 0.35, 'other')]));
    expect(g.clone([5.5, 0.35])).toBe(false);
    expect(g.clones!.left).toBe(3);
    // Something low in the way is stepped on.
    const h = new Game(yard([bale(5, 0.35), wall('step', 6.3, 0.1, 1, 0.2)]));
    expect(h.clone([5.5, 0.35])).toBe(true);
    near(where(h, TWIN('bale')), [6.212, 0.56], 0.06);
    // Nor does it come out of the board.
    const i = new Game(yard([bale(9.3, 0.35)]));
    expect(i.clone([9.8, 0.35])).toBe(false);
    expect(i.clone([9.3, 0.35])).toBe(true);
  });

  it('is there as often as the level says, and a copy can be doubled too', () => {
    const g = new Game(yard([bale(5, 0.35)], { clones: 2 }));
    expect(g.clone([5, 0.35])).toBe(true);
    expect(g.clone(where(g, TWIN('bale')))).toBe(true);
    expect(g.clone([5, 0.35])).toBe(false);
    expect(g.pieces.map((p) => p.def.id)).toEqual(['bale', TWIN('bale'), TWIN('bale', 2)]);
    expect(new Game(yard([bale(5, 0.35)], { clones: undefined })).clone([5, 0.35])).toBe(false);
  });

  it('is meant for the nearest thing within reach', () => {
    const g = new Game(yard([bale(5, 5), shot(6.5, 5)]));
    expect(g.clone([5, 5 + 0.35 + REACH + 0.1])).toBe(false);
    expect(g.clone([6.1, 5])).toBe(true);
    expect(g.body(TWIN('shot'))).toBeDefined();
    expect(g.body(TWIN('bale'))).toBeUndefined();
    // What can't be doubled is only in the way of a tap that is right on it.
    const h = new Game(yard([bale(5, 5), hen(6.6, 5)]));
    expect(h.clones!.at([6.3, 5])).toMatchObject({ no: 'alive' });
    expect(h.clone([6.3, 5])).toBe(false);
    expect(h.clones!.at([6.1, 5])).toMatchObject({ no: null });
    expect(h.clone([5.05, 5.9])).toBe(true);
    // A line of an ink that does something by itself is one of a kind.
    const e = going(yard([], { ink: 'motor' }));
    e.drawShape([[3, 1], [6, 1]]);
    expect(e.clones!.at([4, 1])).toMatchObject({ no: 'single' });
  });

  it('has a spot for every side of everything, which a player’s finger is taken to', () => {
    const g = new Game(yard([bale(5, 5), shot(2, 3), box('beam', 7, 9, 3, 0.2, { angle: 30 }), { id: 'wedge', shape: { kind: 'poly', points: [[-0.6, -0.4], [0.6, -0.4], [0.6, 0.5]] }, x: 2, y: 8 }]));
    g.drawShape([[4, 11], [4.5, 10], [6, 10], [6.5, 11]]);
    for (const thing of g.clones!.candidates()) {
      for (const side of ['up', 'right', 'left', 'down'] as Side[]) {
        const spot = g.clones!.spotFor(thing, side);
        expect(spot, `${thing.piece?.def.id} ${side}`).not.toBeNull();
        const plan = g.clones!.planAt(spot!)!;
        expect([plan.side, plan.thing.body === thing.body]).toEqual([side, true]);
      }
    }
  });

  it('is on top where things fall up, and where the board is tipped a little', () => {
    const g = new Game(yard([bale(5, 9)], { upside: [{ x: 0, y: 6, w: 10, h: 8 }] }));
    expect(g.clone([5, 9])).toBe(true);
    near(where(g, TWIN('bale')), [5, 9 - 0.712], 0.01);
    const t = going(yard([bale(5, 0.35)], { tilt: 25 }));
    t.tip(5);
    run(t, 0.5);
    const [x, y] = where(t, 'bale');
    expect(t.clone([x, y])).toBe(true);
    expect(where(t, TWIN('bale'))[1]).toBeGreaterThan(y + 0.6);
  });
});

describe('what there can be two of', () => {
  it('is hay, wood, glass, ice, snow, iron, jelly and keys, if they are loose', () => {
    for (const extra of [{}, { skin: 'plank' }, { metal: true }, { breaks: 5 }, { breaks: 5, skin: 'glass' }, { snaps: 4 }, { melts: 5 }, { jelly: 5 }, { key: 1 }, { burns: 4 }] as Array<Partial<PieceDef>>) {
      const def = box('thing', 5, 5, 1, 0.5, extra);
      expect(canDouble(def), JSON.stringify(extra)).toBe(true);
      expect(new Game(yard([def])).clone([5, 5]), JSON.stringify(extra)).toBe(true);
      expect(canDouble({ ...def, fixed: true })).toBe(false);
    }
    expect(canDouble(ball('snow', 5, 5, 0.3, { skin: 'snow' }))).toBe(true);
  });

  it('is nothing alive, no egg, no basket, and nothing that does something by itself', () => {
    const no: PieceDef[] = [
      hen(5, 5), ball('chick', 5, 5, 0.3, { skin: 'chick' }), ball('egg', 5, 5, 0.3, { skin: 'egg', fragile: 5 }), { id: 'cup', shape: { kind: 'cup', w: 2, h: 1, t: 0.15 }, x: 5, y: 5 },
      { id: 'fox', shape: { kind: 'fox', w: 1.5 }, x: 5, y: 5 }, { id: 'pig', shape: { kind: 'pig', w: 1.5 }, x: 5, y: 5 }, box('rocket', 5, 5, 0.5, 1, { rocket: { push: 20, lasts: 1 } }), box('can', 5, 5, 1, 0.7, { pours: 3 }),
      box('battery', 5, 5, 1, 0.7, { battery: true }), box('crow', 5, 5, 1, 1.5, { scarecrow: 2 }), ball('corn', 5, 5, 0.15, { skin: 'kernel', pops: 2 }), box('seesaw', 5, 5, 3, 0.2, { pivot: [5, 5] }), ball('rival', 5, 5, 0.45, { rival: { speed: 1, to: 'hen' } }),
    ];
    for (const def of no) {
      const g = new Game(yard(def.id === 'rival' ? [def, hen(1, 0.45)] : [def]));
      expect(g.clone([5, 5]), def.id).toBe(false);
      expect(g.clones!.left).toBe(3);
    }
    // A tap right on her is not meant for the bale next to her.
    const g = new Game(yard([hen(5, 0.45), bale(6.1, 0.35)]));
    expect(g.clones!.at([5.4, 0.45])).toMatchObject({ no: 'alive' });
    expect(g.clone([5.4, 0.45])).toBe(false);
  });

  it('is nothing that is held, stuck or on fire', () => {
    const pinned = new Attempt(yard([], { pins: 1 }));
    pinned.drawShape([[3, 5], [7, 5]]);
    expect(pinned.tapPin([5, 5])).toBe('pinned');
    expect(pinned.clone([5, 5])).toBe(false);
    const stuck = new Game(yard([wall('post', 5, 5, 0.5, 2)], { ink: 'honey' }));
    stuck.drawShape([[5.4, 5], [7, 5]]);
    expect(stuck.clone([6, 5])).toBe(false);
    const roped = new Game(yard([], { ink: 'rope' }));
    roped.drawShape([[3, 5], [7, 5]]);
    expect(roped.clone([5, 5])).toBe(false);
    const caged = new Game(yard([wall('cage', 5, 5, 3, 3, { cage: 1 }), bale(5, 4)]));
    expect(caged.clone([5, 4])).toBe(false);
    expect(caged.clones!.whyNot({ body: caged.body('bale')!, piece: caged.pieces.find((p) => p.def.id === 'bale')! })).toBe('held');
    const alight = going(yard([wall('fire', 2, 0.3, 0.6, 0.6, { fire: true }), bale(3, 0.35, 'bale', { burns: 9 })]), 2);
    expect(alight.check({ type: 'burning', a: 'bale' })).toBe(true);
    expect(alight.clone([3.5, 0.35])).toBe(false);
  });

  it('is a line as well: it costs nothing, is no shape more, and lies clear of the first', () => {
    const g = new Game(yard([], { inkLimit: 10, pins: 1 }));
    g.drawShape([[3, 5], [5, 4], [7, 5]]);
    const left = g.inkLeft;
    expect(g.clone([5, 4.1])).toBe(true);
    expect(g.drawn).toHaveLength(2);
    expect(g.shapes).toHaveLength(1);
    expect(g.inkLeft).toBe(left);
    const [a, b] = g.drawn;
    // One bend lies in the other.
    expect(Math.abs(b.body.getPosition().y - a.body.getPosition().y)).toBeLessThan(0.4);
    expect(b.body.getMass()).toBeCloseTo(a.body.getMass(), 9);
    // The copy can be pinned like any other line.
    expect(g.tapPin([3, 4.7])).toBe('pinned');
    expect(g.pins[0].shape === b).toBe(true);
  });

  it('keeps the ways of its ink, and goes when the first goes', () => {
    const g = new Game(yard([], { ink: 'vanish' }));
    g.drawShape([[3, 0.1], [7, 0.1]]);
    run(g, 2);
    expect(g.clone([5, 0.3])).toBe(true);
    let first = 0;
    run(g, 20, () => {
      if (!first && g.drawn.some((d) => d.gone)) first = g.drawn.filter((d) => d.gone).length;
    });
    expect(first).toBe(2);
    const b = new Game(yard([], { ink: 'balloon' }));
    b.drawShape([[3, 2], [5, 2]]);
    expect(b.clone([4, 1.7])).toBe(true);
    run(b, 1);
    expect(b.drawn[1].body.getPosition().y).toBeGreaterThan(2);
  });
});

describe('the second one and everything else', () => {
  it('is as good as the first to a goal', () => {
    const zone = { id: 'mat', x: 8, y: 1, w: 2, h: 2 };
    const g = new Game(yard([bale(6, 0.35), shot(2, 5)], { zones: [zone] }));
    expect(g.check({ type: 'inZone', a: 'bale', zone: 'mat' })).toBe(false);
    g.clone([6.5, 0.35]);
    expect(g.check({ type: 'inZone', a: 'bale', zone: 'mat' })).toBe(true);
    expect(g.check({ type: 'not', cond: { type: 'inZone', a: 'bale', zone: 'mat' } })).toBe(false);
    expect(g.check({ type: 'below', a: 'shot', y: 4.6 })).toBe(false);
    g.clone([2, 4.72]);
    expect(g.check({ type: 'below', a: 'shot', y: 4.6 })).toBe(true);
    g.drawShape([[0.2, 0.2]]);
    run(g, 0.1);
    // The first is in the air by itself: it is the second that the hen, whichever of them is named first, and the shelf are touched by.
    const h = new Game(yard([shot(2, 5), wall('shelf', 2, 4, 3, 0.2), hen(8, 0.45)]));
    h.clone([2.28, 5]);
    h.drawShape([[0.2, 0.2]]);
    h.body('shot')!.setActive(false);
    run(h, 1);
    for (const [a, b] of [['shot', 'shelf'], ['shelf', 'shot'], ['shot', 'floor']]) expect(h.check({ type: 'touch', a, b }), `${a} ${b}`).toBe(b !== 'floor');
  });

  it('is a crate, a snowball, metal and a key like the first', () => {
    // A weight falls on the copy of a crate, and not on the crate.
    const c = new Game(yard([box('crate', 3, 0.5, 1, 1, { breaks: 5 }), shot(4.1, 9, 'weight', { shape: { kind: 'ball', r: 0.45 } })]));
    expect(c.clone([3.45, 0.5])).toBe(true);
    c.drawShape([[0.2, 0.2]]);
    run(c, 3);
    expect(c.crates!.isBroken(c.body(TWIN('crate'))!)).toBe(true);
    expect(c.crates!.isBroken(c.body('crate')!)).toBe(false);
    expect(c.check({ type: 'broken', a: 'crate' })).toBe(true);

    const s = going(yard([wall('slope', 5, 2, 9, 0.3, { angle: -15, coat: 'snow' }), ball('snow', 1.5, 3.4, 0.2, { skin: 'snow' })]), 2);
    const r = s.snow!.balls[0].r;
    expect(r).toBeGreaterThan(0.22);
    expect(s.clone(where(s, 'snow'))).toBe(true);
    expect(s.snow!.balls[1].r).toBeCloseTo(r, 6);
    run(s, 2);
    expect(s.snow!.balls[1].r).toBeGreaterThan(r + 0.01);

    const m = new Game(yard([wall('magnet', 5, 12, 1, 0.5, { magnet: { reach: 6, pull: 40 } }), shot(4.5, 9)]));
    m.clone([4.78, 9]);
    m.drawShape([[0.2, 0.2]]);
    run(m, 2);
    expect(where(m, TWIN('shot'))[1]).toBeGreaterThan(11);

    const k = new Game(yard([wall('door', 7, 1, 0.3, 2, { locked: 2 }), wall('ramp', 4, 2, 4, 0.2, { angle: -20 }), ball('key', 3, 3.1, 0.3, { key: 2 })]));
    k.clone([3, 3.1]);
    k.drawShape([[0.2, 0.2]]);
    k.body('key')!.setActive(false);
    run(k, 4);
    expect(k.check({ type: 'unlocked', a: 'door' })).toBe(true);
  });

  it('burns, melts and wobbles by itself', () => {
    // Only the second one is near enough to the fire.
    for (const extra of [{ burns: 9 }, { melts: 3 }] as Array<Partial<PieceDef>>) {
      const g = new Game(yard([wall('fire', 2, 0.3, 0.6, 0.6, { fire: true }), bale(5, 0.35, 'bale', { ...extra, skin: undefined })]));
      expect(g.clone([4.5, 0.35])).toBe(true);
      g.drawShape([[9.8, 0.2]]);
      const high = () => [TWIN('bale'), 'bale'].map((id) => g.body(id)!.getFixtureList()!.getAABB(0).upperBound.y);
      const was = high();
      g.body(TWIN('bale'))!.setPosition({ x: 3, y: 0.35 });
      run(g, 2);
      if (extra.burns) expect([g.fires!.isBurning(g.body(TWIN('bale'))!), g.fires!.isBurning(g.body('bale')!)]).toEqual([true, false]);
      else expect(high()[0]).toBeLessThan(was[0] - 0.05);
    }
    const j = new Game(yard([box('jelly', 5, 0.5, 1, 1, { jelly: 5 })]));
    expect(j.clone([5.45, 0.5])).toBe(true);
    expect(j.jellies!.jellies.map((x) => x.body)).toEqual([j.body('jelly'), j.body(TWIN('jelly'))]);
  });

  it('waits until what has to be given its place has been let go', () => {
    const g = new Game(yard([bale(5, 0.35), hen(2, 5)], { placing: { piece: 'hen', x: 1, y: 3, w: 3, h: 4 } }));
    expect(g.clone([5, 0.35])).toBe(false);
    g.start();
    expect(g.clone([5, 0.35])).toBe(true);
  });

  it('is as big as the first has become, and of the colour it has', () => {
    const size = (g: Game, id: string) => g.body(id)!.getFixtureList()!.getShape().getRadius();
    for (const mushroom of ['grow', 'shrink'] as const) {
      const g = going(yard([wall('shroom', 5, 3, 2, 1, { mushroom }), shot(5, 5), wall('deck', 5, 1, 4, 0.2)], { clones: 1 }), 3);
      expect(g.mushrooms!.sizeOf(g.body('shot')!)).not.toBe(0);
      expect(size(g, 'shot')).not.toBeCloseTo(0.3, 2);
      expect(g.clone(g.clones!.spotFor([...g.clones!.candidates()].find((t) => t.piece)!, 'up')!)).toBe(true);
      expect(size(g, TWIN('shot'))).toBeCloseTo(size(g, 'shot'), 9);
      expect(g.body(TWIN('shot'))!.getMass()).toBeCloseTo(g.body('shot')!.getMass(), 9);
      expect(g.mushrooms!.sizeOf(g.body(TWIN('shot'))!)).toBe(g.mushrooms!.sizeOf(g.body('shot')!));
    }
    const p = going(yard([wall('pot', 5, 6, 0.9, 1, { dye: 1 }), bale(5, 0.35)]), 2);
    expect(p.paint!.colourOf(p.body('bale')!)).toBe(1);
    expect(p.clone([5.5, 0.35])).toBe(true);
    expect(p.paint!.colourOf(p.body(TWIN('bale'))!)).toBe(1);
  });

  it('weighs as much again on scales and buttons, and floats by itself', () => {
    const g = new Game(yard([wall('button', 5, 0.1, 1.6, 0.2, { button: { opens: 'gate', load: 7 } }), wall('gate', 8, 2, 0.3, 2, { gate: { to: [8, 5] } }), bale(5, 0.55)]));
    const h = new Game(g.level);
    h.clone([5, 0.55]);
    for (const [x, open] of [[g, false], [h, true]] as const) {
      x.drawShape([[0.2, 0.2]]);
      run(x, 2);
      expect(x.gates!.gates[0].open).toBe(open);
    }
    const w = new Game(yard([bale(5, 3), shot(2, 3)], { water: [{ x: 0, y: 0, w: 10, h: 2 }] }));
    w.clone([5.5, 3]);
    w.clone([2.28, 3]);
    w.drawShape([[9.8, 3]]);
    run(w, 5);
    expect(where(w, TWIN('bale'))[1]).toBeGreaterThan(1.5);
    expect(Math.abs(where(w, TWIN('shot'))[1] - where(w, 'shot')[1])).toBeLessThan(0.1);
  });

  it('leaves a board that comes to rest, and costs next to nothing', () => {
    const g = new Game(yard([bale(5, 0.35), shot(8, 4)], { clones: 9 }));
    g.drawShape([[1, 3], [2, 2], [3, 2], [4, 3]]);
    for (let i = 0; i < 9; i++) {
      run(g, 0.2);
      const all = [...g.clones!.candidates()];
      const spot = g.clones!.spotFor(all[i % all.length], 'up');
      if (spot) g.clone(spot);
    }
    expect(g.clones!.left).toBeLessThan(4);
    run(g, 12);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
  });

  it('looks for room in no time, also for a long scrawl with none', () => {
    const g = new Game(yard([wall('lid', 5, 7, 10, 2.1), wall('under', 5, 3.7, 10, 2.2)]));
    const scrawl: Vec[] = Array.from({ length: 90 }, (_, i): Vec => [0.5 + 0.1 * i, 5 + (i % 2) * 0.7]);
    g.drawShape(scrawl);
    expect(g.drawn[0].points.length).toBeGreaterThan(60);
    const thing = [...g.clones!.candidates()][0];
    expect(g.clones!.plan(thing, 'up').at).toBeNull();
    const watch = stopwatch();
    watch.time(() => {
      for (let i = 0; i < 20; i++) g.clones!.plan(thing, 'up');
    });
    expect(watch.best / 20).toBeLessThan(6);
  });
});

describe('doubling, taken back and done again', () => {
  const level = yard([shot(5, 11), wall('shelf', 5, 4, 3, 0.2)]);
  const play = () => {
    const g = new Attempt(level);
    g.drawShape([[2, 3], [3.5, 3]]);
    run(g, 0.5);
    const [x, y] = where(g, 'shot');
    expect(g.clone([x - 0.28, y])).toBe(true);
    run(g, 0.4);
    return g;
  };

  it('goes back to one and comes out the same the second time', () => {
    const g = play();
    const back = new Rewinder().undo(g)!;
    expect(back.pieces).toHaveLength(2);
    expect(back.clones!.left).toBe(3);
    expect(play().inputs).toEqual(g.inputs);
    expect(stateOf(play())).toEqual(stateOf(g));
  });

  it('is there in a replay, step by step', () => {
    const g = new Attempt({ ...level, win: [{ type: 'above', a: 'shot', y: 0 }], hold: 1.5 });
    g.drawShape([[2, 3], [3.5, 3]]);
    run(g, 0.5);
    const [x, y] = where(g, 'shot');
    g.clone([x - 0.28, y]);
    while (g.status === 'running') g.step();
    const p = new Playback(g, () => {});
    for (let i = 0; i < 2000 && p.status !== 'won'; i++) p.advance(1 / 60);
    expect(p.status).toBe('won');
    expect(where(p, TWIN('shot'))).toEqual(where(g, TWIN('shot')));
  });

  it('is what a hint says next, in its moment', () => {
    const plan = planOf(level, [{ at: 0, points: [[2, 3], [3.5, 3]] }, clone(0.5, 4.72, 9.75)]);
    const g = new Attempt(level);
    expect(todo(plan, g)).toMatchObject({ at: 0 });
    g.drawShape([[2, 3], [3.5, 3]]);
    expect(todo(plan, g)).toMatchObject({ type: 'clone', at: 1, due: 30 });
  });
});

describe('a jumble of everything', () => {
  it('holds together with things doubled right and left, the same way every time', () => {
    const seeds = Array.from({ length: 400 }, (_, i) => i).filter((s) => jumble(s).level.clones).slice(0, 12);
    expect(seeds.length).toBe(12);
    for (const s of seeds) expect(tumble(s, 4)).toBe(tumble(s, 4));
  });
});
