import { Vec2 } from 'planck';
import { describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { defaultGoal, defaultLost, makeGoal, subjects } from '../src/editor/goals';
import { shift, starter } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { dropIn, resized, turned } from '../src/free/toys';
import { describeBreakables } from '../src/game/crates';
import type { Game, PieceInstance } from '../src/game/engine';
import { WARM, describeIce } from '../src/game/melt';
import { nailOf } from '../src/game/snaps';
import { sfx } from '../src/game/sound';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

/** Glass panes, thin planks and blocks of ice. */

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const ball = (id: string, x: number, y: number, r = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r }, x, y, ...more });
const fixed = { fixed: true };
const pane = (breaks: number, more: Partial<PieceDef> = {}) => box('pane', 5, 4, 3, 0.2, { fixed: true, breaks, skin: 'glass', ...more });
const thin = (snaps: number, more: Partial<PieceDef> = {}) => box('thin', 5, 6, 4, 0.15, { fixed: true, snaps, skin: 'plank', ...more });
const fire = (x: number, y: number) => box('fire', x, y, 0.6, 0.4, { fixed: true, fire: true });
const DOT: Vec[] = [[0.3, 13.5]];

/** Set going by a dot in the corner. */
function going(pieces: PieceDef[], extra?: Partial<LevelDef>, shape = DOT): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(shape)).toBe(true);
  return g;
}
const broken = (g: Game, id: string) => g.check({ type: 'broken', a: id });
const at = (g: Game, id: string): Vec => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const halves = (g: Game): PieceInstance[] => g.pieces.filter((p) => p.def.half);
const lengthOf = ({ def: { shape } }: PieceInstance) => (shape.kind === 'box' ? Math.max(shape.w, shape.h) : 0);

describe('glass', () => {
  it('goes by speed alone', () => {
    // v² = 20h, so 5 m/s takes a drop of 1.25 m.
    for (const [what, r, density] of [['a chick', 0.25, 0.5], ['a boulder', 0.7, 5]] as const) {
      for (const [drop, breaks] of [[1.1, false], [1.4, true]] as const) {
        const g = run(going([pane(5), ball('b', 5, 4.1 + r + drop, r, { density })]), 2);
        expect(broken(g, 'pane'), `${what} from ${drop}`).toBe(breaks);
      }
    }
  });

  it('is broken by a single drawn dot, and a crate as tough is not', () => {
    expect(broken(run(going([pane(6)], {}, [[5, 12]]), 3), 'pane')).toBe(true);
    expect(broken(run(going([pane(6, { skin: undefined })], {}, [[5, 12]]), 3), 'pane')).toBe(false);
  });

  it('is shielded by what lies on it', () => {
    const g = run(going([pane(6), box('lid', 5, 4.25, 2, 0.3), ball('b', 5, 9)]), 3);
    expect(broken(g, 'pane')).toBe(false);
  });

  it('lets what broke it go on with what is left of its speed', () => {
    const g = going([pane(5), ball('b', 5, 10)]);
    run(g, 3);
    expect(at(g, 'b')[1]).toBeLessThan(0.6);
    expect(g.check({ type: 'touch', a: 'pane', b: 'floor' })).toBe(false);
  });

  it('cracks before it goes', () => {
    const g = run(going([pane(6), ball('b', 5, 5.8)]), 2);
    expect(broken(g, 'pane')).toBe(false);
    expect(g.crates!.chinks).toBe(1);
    expect(g.crates!.splits).toBe(0);
  });
});

describe('a thin plank', () => {
  it('takes the same knock as a crate', () => {
    for (const [drop, snaps] of [[1.1, false], [1.45, true]] as const) {
      const g = run(going([thin(5), ball('hen', 5, 6.075 + 0.45 + drop)]), 2);
      expect(broken(g, 'thin'), `${drop}`).toBe(snaps);
    }
  });

  it('breaks where it was hit, and each half swings from its own end', () => {
    const g = run(going([thin(5), ball('hen', 6, 9, 0.45, { density: 2 })]), 5);
    const [left, right] = halves(g);
    expect(lengthOf(left)).toBeCloseTo(2.98, 1);
    expect(lengthOf(right)).toBeCloseTo(0.98, 1);
    // They hang straight down, or lean on the floor, still by the nail that was at the end of the plank.
    for (const [p, x] of [[left, 3], [right, 7]] as const) {
      const nail = p.body.getWorldPoint(new Vec2(...nailOf(p.def)));
      expect(Math.abs(nail.x - x)).toBeLessThan(0.1);
      expect(nail.y).toBeCloseTo(6, 1);
      expect(p.body.getPosition().y).toBeLessThan(6 - 0.4 * lengthOf(p));
    }
    expect(g.isMoving()).toBe(false);
  });

  it('is nowhere once it is broken, and its halves never break again', () => {
    const g = run(going([thin(3), ball('a', 5, 9), ball('b', 4.4, 13, 0.6, { density: 4 })]), 4);
    expect(broken(g, 'thin')).toBe(true);
    expect(g.check({ type: 'above', a: 'thin', y: 0 })).toBe(false);
    expect(halves(g)).toHaveLength(2);
  });

  it('falls apart if it is loose', () => {
    const g = run(going([box('l', 3.2, 5, 0.4, 0.2, fixed), box('r', 6.8, 5, 0.4, 0.2, fixed), thin(5, { fixed: undefined, y: 5.175 }), ball('hen', 5, 11)]), 4);
    expect(broken(g, 'thin')).toBe(true);
    expect(halves(g).every((p) => !p.def.pivot && p.body.getPosition().y < 5)).toBe(true);
  });

  it('gets past whatever it was nailed on', () => {
    // Flush between two walls, and through the edge of one of them.
    const walls = [box('l', 2.5, 4, 1, 8, fixed), box('r', 7.3, 4, 1, 8, fixed)];
    const g = run(going([...walls, thin(5), ball('hen', 5, 10)]), 4);
    for (const p of halves(g)) expect(Math.abs(Math.cos(p.body.getAngle()))).toBeLessThan(0.45);
    expect(at(g, 'hen')[1]).toBeLessThan(1);
  });

  it('snaps when it stands upright or slants, too', () => {
    const g = going([box('thin', 5, 3, 0.15, 4, { fixed: true, snaps: 4 }), ball('b', 2, 3, 0.45)]);
    g.body('b')!.setLinearVelocity(new Vec2(12, 0));
    run(g, 3);
    expect(broken(g, 'thin')).toBe(true);
    expect(halves(g).map((p) => p.def.half!.along)).toEqual([false, false]);
  });

  it('leaves everything that is tied or stuck to it on the half it was on', () => {
    const g = board([thin(5), box('bale', 3.6, 4, 0.6, 0.6), ball('hen', 5.8, 12)], { inks: ['rope', 'honey'] });
    g.inkPick = 'rope';
    expect(g.drawShape([[3.6, 5.75], [3.6, 4.45]])).toBe(true);
    run(g, 4);
    const [left] = halves(g);
    expect(broken(g, 'thin')).toBe(true);
    const tied = g.drawn[0].rope!.ties.map((t) => t?.body);
    expect(tied).toContain(left.body);
    // The knot is still on it.
    expect(at(g, 'bale')[1]).toBeGreaterThan(0.29);
    for (const b of bodiesOf(g.drawn[0])) expect(Number.isFinite(b.getPosition().x)).toBe(true);
  });

  it('keeps honey on the half it is on', () => {
    const g = board([thin(5), ball('hen', 6.2, 12)], { inks: ['honey'] });
    expect(g.drawShape([[3.8, 6.2], [4.4, 6.2]])).toBe(true);
    run(g, 4);
    const [left, right] = halves(g).map((p) => p.body);
    expect(g.honey!.welds.some((w) => w.other === left)).toBe(true);
    expect(g.honey!.welds.some((w) => w.other === right)).toBe(false);
  });

  it('burns on in both halves', () => {
    const g = board([thin(5, { burns: 6 }), fire(3.4, 5.6), ball('hen', 5, 13.4)]);
    run(g, 0.1);
    g.drawShape(DOT);
    run(g, 3);
    expect(broken(g, 'thin')).toBe(true);
    const here = () => halves(g).filter((p) => p.body.isActive()).length;
    expect(here()).toBe(2);
    run(g, 12);
    expect(here()).toBe(0);
    expect(g.check({ type: 'burnt', a: 'thin' })).toBe(false);
  });

  it('floats in halves', () => {
    const g = run(going([thin(5, { fixed: undefined, y: 3.1, density: 0.5 }), ball('hen', 5, 12, 0.45, { density: 3 })], { water: [{ x: 0, y: 0, w: 10, h: 3 }] }), 8);
    expect(broken(g, 'thin')).toBe(true);
    for (const p of halves(g)) expect(p.body.getPosition().y).toBeGreaterThan(2.5);
  });
});

describe('a block of ice', () => {
  const block = (x: number, y: number, more: Partial<PieceDef> = {}) => box('ice', x, y, 1, 1, { density: 0.9, melts: 2, ...more });

  it('melts next to a fire, for as long as it says, and not away from one', () => {
    const g = going([fire(4, 0.2), block(5, 0.5), { ...block(8, 0.5), id: 'far' }]);
    run(g, 1.9);
    const { now } = g.ice!.blocks[0];
    expect(g.check({ type: 'melted', a: 'ice' })).toBe(false);
    expect(now.shape.kind === 'box' && now.shape.w).toBeLessThan(0.5);
    run(g, 0.2);
    expect(g.check({ type: 'melted', a: 'ice' })).toBe(true);
    expect(g.check({ type: 'touch', a: 'ice', b: 'floor' })).toBe(false);
    expect(g.ice!.blocks[1].thawed).toBe(0);
    run(g, 2);
    expect(g.isMoving()).toBe(false);
  });

  it('feels a fire half a metre off, and no lantern', () => {
    const near = (gap: number, what: Partial<PieceDef>) => run(going([box('f', 3, 0.2, 0.6, 0.4, { fixed: true, ...what }), block(3.8 + gap, 0.5)]), 3);
    expect(near(WARM - 0.05, { fire: true }).check({ type: 'melted', a: 'ice' })).toBe(true);
    expect(near(WARM + 0.05, { fire: true }).check({ type: 'melted', a: 'ice' })).toBe(false);
    expect(near(0, { lamp: 3 }).check({ type: 'melted', a: 'ice' })).toBe(false);
  });

  it('adds up the time in the warmth', () => {
    const g = going([box('bale', 3.8, 0.4, 0.6, 0.8, { fixed: true, burns: 1 }), fire(3.2, 0.2), block(4.9, 0.5, { melts: 20 })]);
    run(g, 12);
    const { thawed } = g.ice!.blocks[0];
    expect(thawed).toBeGreaterThan(0.5);
    expect(thawed).toBeLessThan(5);
    run(g, 2);
    expect(g.ice!.blocks[0].thawed).toBe(thawed);
  });

  it('melts by a line that burns', () => {
    const g = board([block(5, 0.5, { melts: 1 }), fire(0.95, 0.2)]);
    expect(g.drawShape([[1.4, 0.15], [4.3, 0.15]])).toBe(true);
    run(g, 12);
    expect(g.check({ type: 'melted', a: 'ice' })).toBe(true);
  });

  it('melts by the flame of a rocket as it goes past', () => {
    const rocket = box('rocket', 7, 1.2, 0.5, 1.2, { rocket: { push: 25, lasts: 1 } });
    const thawed = (x: number) => {
      const g = going([box('ice', x, 2.4, 0.8, 0.8, { ...fixed, melts: 3 }), rocket, fire(7, 0.2), box('stand', 7, 0.5, 0.2, 0.1, fixed)]);
      run(g, 3);
      return g.ice!.blocks[0].thawed;
    };
    expect(thawed(6.1)).toBeGreaterThan(0.03);
    expect(thawed(4)).toBe(0);
  });

  it('lets down what stands on it, gently', () => {
    const g = going([block(5, 0.5), fire(4.1, 0.2), ball('egg', 5, 1.4, 0.4, { fragile: 4 })]);
    let fastest = 0;
    for (let i = 0; i < 115; i++) {
      g.step();
      fastest = Math.max(fastest, -g.body('egg')!.getLinearVelocity().y);
    }
    expect(fastest).toBeLessThan(0.9);
    run(g, 2);
    expect(g.eggs!.spill).toBeNull();
    expect(at(g, 'egg')[1]).toBeCloseTo(0.4, 1);
  });

  it('is slippery, and nothing sticks to it', () => {
    const slope: PieceDef = { id: 's', shape: { kind: 'box', w: 8, h: 0.3 }, x: 5, y: 2, angle: -4, fixed: true };
    expect(at(run(going([slope, block(2.5, 2.9)]), 4), 'ice')[0]).toBeGreaterThan(5);
    const g = board([block(5, 5, { fixed: true })], { inks: ['honey'] });
    expect(g.drawShape([[4.6, 5.75], [5.4, 5.75]])).toBe(true);
    run(g, 1);
    expect(g.honey!.welds).toHaveLength(0);
  });

  it('floats, and stays as it is in the water', () => {
    const g = run(going([block(5, 1)], { water: [{ x: 0, y: 0, w: 10, h: 3 }] }), 6);
    expect(at(g, 'ice')[1]).toBeGreaterThan(2);
    expect(g.ice!.blocks[0].thawed).toBe(0);
  });

  it('holds on to a rope while it shrinks', () => {
    const g = board([block(5, 6, { melts: 4 }), box('beam', 5, 10, 3, 0.3, fixed), fire(4.4, 5)], { ink: 'rope' });
    expect(g.drawShape([[5, 9.7], [5, 6.65]])).toBe(true);
    run(g, 2);
    const now = g.ice!.blocks[0].now.shape;
    expect(now.kind === 'box' && now.w).toBeLessThan(0.95);
    const tie = g.drawn[0].rope!.ties.find((t) => t?.body === g.body('ice'))!;
    expect(Math.abs(tie.local[1])).toBeLessThan(now.kind === 'box' ? now.h / 2 + 0.12 : 0);
  });
});

describe('all three', () => {
  const pieces = [
    thin(5, { x: 3, y: 7 }), pane(5, { x: 7.4, y: 3 }), ball('hen', 3.6, 12), ball('rock', 7.4, 9, 0.3, { density: 3 }),
    box('ice', 8.6, 0.5, 1, 1, { melts: 3, density: 0.9 }), fire(9.5, 0.2),
  ];
  const poses = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => `${body.getPosition().x},${body.getPosition().y},${body.getAngle()}`).join(' ');

  it('undo brings back the plank, the pane and the ice, and it all happens again the same way', () => {
    const a = new Attempt(bare(pieces));
    a.drawShape(DOT);
    run(a, 0.4);
    const before = poses(a);
    a.drawShape([[1, 13], [1.5, 13]]);
    run(a, 4);
    expect([broken(a, 'thin'), broken(a, 'pane'), a.check({ type: 'melted', a: 'ice' })]).toEqual([true, true, true]);
    const end = poses(a);
    const back = new Rewinder().undo(a);
    expect(back).not.toBeNull();
    expect(poses(back!)).toBe(before);
    back!.waiting = false;
    back!.drawShape([[1, 13], [1.5, 13]]);
    run(back!, 4);
    expect(poses(back!)).toBe(end);
  });

  it('can be heard, and read out', () => {
    const heard: string[] = [];
    for (const name of Object.keys(sfx)) vi.spyOn(sfx as unknown as Record<string, () => void>, name).mockImplementation(() => void heard.push(name));
    const g = going(pieces);
    run(g, 5, gameSounds(g));
    vi.restoreAllMocks();
    expect(heard).toEqual(expect.arrayContaining(['snapPlank', 'shatter', 'drip', 'meltedAway']));
    expect(describeBreakables(g.crates!)).toMatch(/pane of glass.*thin plank/);
    expect(describeIce(g.ice!)).toMatch(/block of ice/);
  });
});

describe('in free play', () => {
  const pieces = [thin(5), ball('hen', 5.8, 12), box('ice', 8, 0.5, 1, 1, { melts: 4, density: 0.9 }), fire(7.1, 0.2)];
  const begin = () => {
    const game = FreeGame.from({ level: bare(pieces), lines: [] });
    game.go();
    return run(game, 2) as FreeGame;
  };
  const copied = (game: FreeGame) => {
    const now = game.board();
    return game.changed({ now, next: now });
  };
  const state = (g: Game) => g.pieces.filter((p) => p.body.isActive()).map(({ def, body }) => [def.id, ...[body.getPosition().x, body.getPosition().y, body.getAngle(), body.getLinearVelocity().y].map((n) => n.toFixed(9))]);

  it('halves and half-melted ice carry on on a new board just as they were', () => {
    const game = begin();
    expect(halves(game)).toHaveLength(2);
    const next = copied(game);
    expect(state(next)).toEqual(state(game));
    expect(next.ice!.blocks[0].thawed).toBeCloseTo(game.ice!.blocks[0].thawed, 9);
    for (const g of [game, next]) run(g, 1.5);
    const [a, b] = [game, next].map((g) => g.ice!.blocks[0]);
    expect(b.now.shape).toEqual({ kind: 'box', w: expect.closeTo(a.now.shape.kind === 'box' ? a.now.shape.w : 0, 6), h: expect.closeTo(a.now.shape.kind === 'box' ? a.now.shape.h : 0, 6) });
    for (const g of [game, next]) run(g, 1);
    expect([game, next].map((g) => g.ice!.isMelted(g.body('ice')!))).toEqual([true, true]);
  });

  it('halves can be moved, turned and stretched, and still hang by the nail', () => {
    const changes: ((p: PieceDef) => PieceDef)[] = [(p) => shift(p, p.x + 0.5, p.y + 1), (p) => turned(p, 1), (p) => resized(p, 1)];
    for (const change of changes) {
      const game = begin();
      const now = game.board();
      const half = now.pieces.find((p) => p.half)!;
      const next = game.changed({ now, next: { ...now, pieces: now.pieces.map((p) => (p === half ? change(p) : p)) } });
      run(next, 1);
      const { def, body } = next.piece(half.id)!;
      const nail = body.getWorldPoint(new Vec2(...nailOf(def)));
      expect(Vec2.distance(nail, body.getJointList()!.joint!.getAnchorB())).toBeLessThan(0.01);
    }
  });

  it('a new toy never takes the name of a plank that is in two', () => {
    let game = FreeGame.from({ level: bare([{ ...thin(5), id: 'p0' }, ball('hen', 5.8, 12)]), lines: [] });
    game.go();
    run(game, 2);
    expect(halves(game)).toHaveLength(2);
    const now = game.board();
    const made = dropIn(game, now, 'thin')!;
    game = game.changed({ now, next: made.level });
    expect(game.setup.level.pieces.map((p) => p.id)).toEqual(['p0', 'hen', made.id]);
  });

  it('nor that of a smashed crate, which "Again" brings back', () => {
    let game = FreeGame.from({ level: bare([box('p0', 7, 0.6, 1.2, 1.2, { breaks: 6 }), ball('weight', 7, 13, 0.5, { metal: true })]), lines: [] });
    game.go();
    run(game, 3);
    expect(game.crates!.smashed).toBe(1);
    const now = game.board();
    const made = dropIn(game, now, 'thin')!;
    game = game.changed({ now, next: made.level });
    expect(game.setup.level.pieces.map((p) => [p.id, p.breaks])).toEqual([['p0', 6], ['weight', undefined], [made.id, undefined]]);
  });

  it('"Again" brings back the whole plank, and not its halves', () => {
    const next = copied(begin());
    expect(next.setup.level.pieces.map((p) => p.id)).toEqual(['thin', 'hen', 'ice', 'fire']);
  });
});

describe('in the editor', () => {
  const base = starter(7);
  const make = (extra: PieceDef[], more: Partial<LevelDef> = {}) => cleanLevel({ ...base, pieces: [...base.pieces, ...extra], ...more })!;
  const three = () => make([pane(4), thin(5, { y: 8 }), box('ice', 8, 9, 1, 1, { melts: 3 }), box('crate', 2, 9, 1, 1, { breaks: 6 })]);
  const said = (level: LevelDef, ...ids: string[]) => defaultGoal({ ...level, win: ids.map((a) => ({ type: 'broken', a })) });

  it('has a goal for each, in words that fit', () => {
    const level = three();
    expect(subjects(level, 'smash').map((o) => o.id)).toEqual(['pane', 'thin', 'crate']);
    expect(said(level, 'pane')).toBe('Shatter the pane.');
    expect(said(level, 'thin')).toBe('Snap the thin plank.');
    expect(said(level, 'crate')).toBe('Smash the crate.');
    expect(said(level, 'pane', 'crate')).toBe('Break the pane and the crate.');
    const melt = makeGoal(level, 'melt')!;
    expect(melt).toEqual({ type: 'melted', a: 'ice' });
    expect(defaultGoal({ ...level, win: [melt] })).toBe('Melt the block of ice.');
    expect(defaultLost({ ...level, lose: [melt] })).toBe('The block of ice melted away.');
    expect(defaultLost({ ...level, lose: [{ type: 'broken', a: 'thin' }] })).toBe('The thin plank snapped.');
    expect(makeGoal(make([]), 'melt')).toBeNull();
  });

  it('goes through a link and back', () => {
    const level = { ...three(), win: [{ type: 'broken', a: 'thin' }, { type: 'melted', a: 'ice' }] } as LevelDef;
    level.pieces = level.pieces.map((p) => (p.id === 'thin' ? { ...p, burns: 3 } : p));
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    const find = (key: 'snaps' | 'melts' | 'breaks') => back.level.pieces.filter((p) => p[key] !== undefined);
    expect(find('snaps')).toMatchObject([{ snaps: 5, burns: 3, fixed: true }]);
    expect(find('melts')).toMatchObject([{ melts: 3 }]);
    expect(find('breaks').map((p) => p.skin)).toEqual(['glass', undefined]);
    expect(back.level.win).toEqual([{ type: 'broken', a: find('snaps')[0].id }, { type: 'melted', a: find('melts')[0].id }]);
  });

  it('takes nothing that makes no sense', () => {
    // Glass doesn't burn, and nobody can send half a plank in a link.
    const level = make([pane(4, { burns: 3 }), box('h', 2, 9, 1, 0.2, { half: { broken: 1, along: true } })]);
    expect(level.pieces.find((p) => p.id === 'pane')!.burns).toBeUndefined();
    expect(level.pieces.find((p) => p.id === 'h')!.half).toBeUndefined();
  });
});
