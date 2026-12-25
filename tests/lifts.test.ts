import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { handlesFor, dragHandle } from '../src/editor/handles';
import { pairNumber, shareRope } from '../src/editor/liftLinks';
import { addPiece, duplicate, moveTo, remove, setPiece, setTop } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { LIFT_LEVELS } from '../src/game/chapters/lifts';
import type { Game } from '../src/game/engine';
import { HANGER, WHEEL_R, describeLifts, lowestTop, ropeOf } from '../src/game/lifts';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 0.3]];

const lift = (id: string, x: number, y: number, to?: string, more: Partial<PieceDef> = {}): PieceDef => ({
  id, shape: { kind: 'box', w: 2, h: 0.25 }, x, y, density: 0.5, lift: { top: 12, ...(to ? { to } : {}) }, ...more,
});
const pair = (ya = 5, yb = 5) => [lift('a', 2.5, ya, 'b'), lift('b', 7.5, yb, 'a')];
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const slab = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });

const y = (g: Game, id: string) => g.body(id)!.getPosition().y;
const started = (pieces: PieceDef[], extra: Partial<LevelDef> = {}) => {
  const g = board(pieces, extra);
  g.drawShape(DOT);
  return g;
};
/** So many metres of line, piled up on a platform. */
const pile = (x: number, base: number, rows: number) => zigzag(x - 0.7, x + 0.7, base, base + rows * 0.12, rows);

afterEach(() => vi.restoreAllMocks());

describe('two lifts on one rope', () => {
  it('stay put when they weigh the same, and the board settles', () => {
    const g = started(pair());
    run(g, 3);
    expect(y(g, 'a')).toBeCloseTo(5, 3);
    expect(y(g, 'b')).toBeCloseTo(5, 3);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
  });

  it('do nothing until the attempt starts', () => {
    const g = board([...pair(), hen(7.5, 5.6)]);
    run(g, 2);
    expect(y(g, 'a')).toBe(5);
    expect(g.status).toBe('ready');
  });

  it('move by as much as each other, level and straight up and down', () => {
    const g = started([...pair(), hen(7.9, 5.6)]);
    let far = 0;
    run(g, 2, () => {
      expect(Math.abs(y(g, 'a') + y(g, 'b') - 10)).toBeLessThan(0.02);
      for (const id of ['a', 'b']) {
        expect(g.body(id)!.getAngle()).toBe(0);
        expect(Math.abs(g.body(id)!.getPosition().x - (id === 'a' ? 2.5 : 7.5))).toBeLessThan(0.01);
      }
      far = y(g, 'a') - 5;
    });
    expect(far).toBeGreaterThan(2);
  });

  it('a dot is just enough to tip the balance', () => {
    const g = board(pair());
    g.drawShape([[2.5, 5.5]]);
    run(g, 3);
    expect(y(g, 'a')).toBeLessThan(4.6);
    expect(y(g, 'a')).toBeGreaterThan(3.5);
  });

  it('go faster the more one side outweighs the other', () => {
    const fall = (rows: number) => {
      const g = board(pair(8, 3));
      g.drawShape(pile(2.5, 8.4, rows));
      run(g, 2);
      return 8 - y(g, 'a');
    };
    const [few, more] = [fall(2), fall(6)];
    expect(few).toBeGreaterThan(1);
    expect(more).toBeGreaterThan(few * 1.4);
  });

  it('stop together at the floor and at the wheel', () => {
    const low = started([...pair(), hen(7.5, 5.6)]);
    run(low, 6);
    expect(y(low, 'b')).toBeCloseTo(0.14, 1);
    expect(y(low, 'a')).toBeCloseTo(9.86, 1);
    expect(low.isMoving()).toBe(false);

    const high = started([...pair(9, 5), hen(7.5, 5.6)]);
    run(high, 6);
    expect(y(high, 'a')).toBeLessThanOrEqual(12 - WHEEL_R - HANGER - 0.125 + 0.02);
    expect(y(high, 'b')).toBeGreaterThan(2.9);
    expect(high.isMoving()).toBe(false);
  });

  it('come back from being shoved past the wheel', () => {
    const g = started([...pair(5, 9), hen(2.5, 5.6)]);
    run(g, 3);
    const b = g.body('b')!;
    b.setTransform({ x: 7.5, y: 12.6 }, 0);
    run(g, 3);
    expect(y(g, 'b')).toBeLessThan(11.1);
    expect(y(g, 'a') + y(g, 'b')).toBeCloseTo(14, 1);
  });

  it('stop on whatever is in the way, without a tremble', () => {
    const g = board([...pair(), slab('block', 2.5, 1, 1, 2)]);
    g.drawShape(pile(2.5, 5.4, 14));
    run(g, 6);
    const [a, b] = [y(g, 'a'), y(g, 'b')];
    expect(a).toBeCloseTo(2.13, 1);
    run(g, 2);
    expect(Math.abs(y(g, 'a') - a) + Math.abs(y(g, 'b') - b)).toBeLessThan(0.005);
    expect(g.isMoving()).toBe(false);
  });

  it('carry what is on them without shaking it off', () => {
    const g = started([...pair(), hen(7.7, 5.6)]);
    g.drawShape(pile(2.5, 5.4, 8));
    run(g, 1.6);
    expect(y(g, 'b')).toBeGreaterThan(6.5);
    expect(Math.abs(g.body('hen')!.getPosition().x - 7.7)).toBeLessThan(0.15);
    expect(y(g, 'hen') - y(g, 'b')).toBeCloseTo(0.58, 1);
  });

  it('work just as well with a rope tied to them, and come to rest', () => {
    const g = board([...pair(), hen(7.5, 5.6), { id: 'bale', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 2.5, y: 2, density: 2 }], { inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    expect(g.drawShape([[2.5, 4.85], [2.5, 3.6], [2.5, 2.5]])).toBe(true);
    run(g, 6);
    expect(y(g, 'a')).toBeLessThan(4);
    expect(y(g, 'a') + y(g, 'b')).toBeCloseTo(10, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('are held by honey on a wall, and then so is the other end', () => {
    const g = board([...pair(), slab('wall', 0.6, 4.6, 0.6, 1), hen(7.5, 5.6)], { inks: ['normal', 'honey'] });
    g.inkPick = 'honey';
    expect(g.drawShape([[0.5, 5.22], [2, 5.22]])).toBe(true);
    g.inkPick = 'normal';
    g.drawShape(pile(7.5, 6.6, 12));
    run(g, 5);
    expect(Math.abs(y(g, 'a') - 5)).toBeLessThan(0.3);
    expect(y(g, 'a') + y(g, 'b')).toBeCloseTo(10, 1);
  });

  it('float on a pond, and the other end follows', () => {
    const g = started([...pair(), hen(7.5, 5.6)], { water: [{ x: 5, y: 0, w: 5, h: 3 }] });
    run(g, 8);
    expect(y(g, 'b')).toBeGreaterThan(2);
    expect(y(g, 'a') + y(g, 'b')).toBeCloseTo(10, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('have their wheels anywhere, even if the level says they are under the platform', () => {
    const g = started([lift('a', 2.5, 5, 'b', { lift: { top: 1, to: 'b' } }), lift('b', 7.5, 5, 'a')]);
    run(g, 1);
    expect(y(g, 'a')).toBeCloseTo(5, 2);
    expect(g.lifts!.tackles[0].lifts[0].top).toBeCloseTo(lowestTop(lift('a', 2.5, 5)), 6);
  });

  it('keep the length of the rope that is painted', () => {
    const g = started([lift('a', 2.5, 5, 'b', { lift: { top: 11, to: 'b' } }), lift('b', 7.5, 5, 'a'), hen(7.5, 5.6)]);
    const long = () => ropeOf(g.lifts!.tackles[0]).reduce((sum, p, i, all) => (i ? sum + Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) : 0), 0);
    const before = long();
    run(g, 2);
    expect(long()).toBeCloseTo(before, 1);
  });
});

describe('a lift by itself', () => {
  it('stays where it hangs, whatever is on it', () => {
    const g = board([lift('a', 2.5, 5)]);
    g.drawShape(pile(2.5, 5.4, 14));
    run(g, 3);
    expect(y(g, 'a')).toBeCloseTo(5, 2);
    expect(g.isMoving()).toBe(false);
    expect(describeLifts(g.lifts!)).toBe('');
  });
});

describe('the rope of a lift', () => {
  const blades = slab('snips', 1.6, 8, 1.8, 0.8, { snips: { every: 2 } });

  it('is cut by scissors, and both platforms come down', () => {
    const g = started([...pair(), blades]);
    run(g, 1.8);
    expect(y(g, 'a')).toBeCloseTo(5, 2);
    // The board waits for the snap.
    expect(g.isMoving()).toBe(true);
    run(g, 4);
    expect(g.lifts!.tackles[0].cut).toBe(true);
    expect(g.lifts!.count.parted).toBe(1);
    expect(y(g, 'a')).toBeLessThan(0.3);
    expect(y(g, 'b')).toBeLessThan(0.3);
    expect(g.isMoving()).toBe(false);
  });

  it('burns through a little after fire gets to it', () => {
    const g = started([...pair(), slab('fire', 2.5, 8, 0.6, 0.4, { fire: true })]);
    run(g, 0.4);
    expect(g.lifts!.tackles[0].lit).not.toBeNull();
    expect(g.lifts!.tackles[0].cut).toBe(false);
    expect(g.isMoving()).toBe(true);
    run(g, 1);
    expect(g.lifts!.tackles[0].cut).toBe(true);
  });

  it('is out of the way of everything else', () => {
    const g = board([...pair(), hen(2.5, 9)]);
    expect(g.drawShape([[1, 7], [4, 7]])).toBe(true);
    run(g, 0.5);
    expect(g.shapes[0].body.getPosition().y).toBeLessThan(6.2);
  });
});

describe('undo and replay with lifts', () => {
  const state = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle(), body.getLinearVelocity().y]);

  it('comes out the same every time', () => {
    const play = (extra: boolean) => {
      let g = new Attempt(bare([...pair(), hen(7.5, 5.6), slab('snips', 1.6, 9, 1.8, 0.8, { snips: { every: 1.2 } })]));
      g.drawShape(DOT);
      run(g, 0.8);
      if (extra) {
        g.drawShape(pile(2.5, 7, 6));
        run(g, 3);
        g = new Rewinder().undo(g)!;
        expect(g.waiting).toBe(true);
      }
      // Drawing sets it going again.
      g.drawShape([[9.5, 0.3]]);
      return g;
    };
    const [plain, undone] = [play(false), play(true)];
    expect(state(undone)).toEqual(state(plain));
    run(plain, 4);
    run(undone, 4);
    expect(state(undone)).toEqual(state(plain));
    expect(undone.lifts!.tackles[0].cut).toBe(true);
  });
});

describe('lifts in the editor', () => {
  const valid = (level: LevelDef) => {
    const clean = cleanLevel(level, { draft: true });
    expect(clean?.pieces.map((p) => p.lift?.to)).toEqual(level.pieces.map((p) => p.lift?.to));
  };
  const to = (level: LevelDef, id: string) => level.pieces.find((p) => p.id === id)?.lift?.to;
  const add = (n: number) => {
    let level: LevelDef = bare();
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const next = addPiece(level, 'lift')!;
      level = next.level;
      ids.push(next.sel as string);
    }
    return { level, ids };
  };

  it('a new one gets on a rope with one that hangs by itself', () => {
    const { level, ids: [a, b, c] } = add(3);
    expect([to(level, a), to(level, b), to(level, c)]).toEqual([b, a, undefined]);
    valid(level);
  });

  it('picking another partner leaves nobody with half a rope', () => {
    const { level, ids: [a, b, c, d] } = add(4);
    const swapped = shareRope(level, a, c);
    expect([a, b, c, d].map((id) => to(swapped, id))).toEqual([c, d, a, b]);
    valid(swapped);
    const loose = shareRope(level, a);
    expect([a, b, c, d].map((id) => to(loose, id))).toEqual([undefined, undefined, d, c]);
    valid(loose);
    expect(pairNumber(level, d)).toBe(1);
    expect(pairNumber(loose, a)).toBeNull();
  });

  it('removing or copying one leaves a valid level', () => {
    const { level, ids: [a, b] } = add(2);
    const gone = remove(level, a).level;
    expect(to(gone, b)).toBeUndefined();
    valid(gone);
    const copied = duplicate(level, a)!;
    expect(to(copied.level, copied.sel as string)).toBeUndefined();
    expect(to(copied.level, a)).toBe(b);
    valid(copied.level);
    const paired = duplicate(gone, b)!;
    expect(to(paired.level, b)).toBe(paired.sel);
    valid(paired.level);
  });

  it('the wheel can be dragged, and never gets under the platform or off the board', () => {
    const { level, ids: [a] } = add(1);
    const at = (l: LevelDef) => l.pieces.find((p) => p.id === a)!;
    const knob = handlesFor(level, a, 40).find((h) => h.knob === 'top')!;
    const lower = dragHandle(level, a, { ...knob }, [knob.at[0], knob.at[1] - 1]);
    expect(at(lower).lift!.top).toBeCloseTo(at(level).lift!.top - 1, 1);
    expect(setTop(at(level), -5).lift!.top).toBeCloseTo(lowestTop(at(level)), 6);
    expect(setTop(at(level), 50).lift!.top).toBeLessThan(14);
    const up = at(moveTo(level, a, 5, 14));
    expect(up.lift!.top + WHEEL_R).toBeLessThanOrEqual(14.001);
  });

  it('come through a shared link as they were', () => {
    const level = LIFT_LEVELS[5];
    const back = decodeLevel(encodeLevel(level));
    if (!('level' in back)) throw new Error('refused');
    const pick = (l: LevelDef) => l.pieces.flatMap((p, i) => (p.lift ? [[i, p.lift.top, l.pieces.findIndex((q) => q.id === p.lift!.to)]] : []));
    expect(pick(back.level)).toEqual(pick(level));
  });
});

describe('lifts in free play', () => {
  const yard = (pieces: PieceDef[]) => {
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    return g;
  };

  it('go on from where they were when the board changes', () => {
    const g = yard([...pair(), hen(7.5, 5.6)]);
    run(g, 1);
    const now = g.board();
    const next = g.changed({ now, next: setPiece(now, 'hen', (p) => ({ ...p, x: p.x + 0.1 })) });
    expect(y(next, 'a')).toBeCloseTo(y(g, 'a'), 3);
    run(next, 1);
    expect(y(next, 'a')).toBeGreaterThan(y(g, 'a') + 1);
    expect(y(next, 'a') + y(next, 'b')).toBeCloseTo(10, 1);
  });

  it('a rope that was cut stays cut', () => {
    const g = yard([...pair(), slab('snips', 1.6, 8, 1.8, 0.8, { snips: { every: 1 } }), slab('stone', 3.2, 0.3, 0.6, 0.6)]);
    run(g, 4);
    const tilt = g.body('a')!.getAngle();
    expect(Math.abs(tilt)).toBeGreaterThan(0.1);
    expect(g.lifts!.tackles[0].cut).toBe(true);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(next.lifts!.tackles[0].cut).toBe(true);
    expect(next.body('a')!.getAngle()).toBeCloseTo(tilt, 6);
    run(next, 1);
    expect(y(next, 'b')).toBeLessThan(0.3);
    expect(next.body('a')!.getAngle()).toBeCloseTo(tilt, 1);
  });
});

it('lifts creak now and then while they run, and not when they stand still', () => {
  const creak = vi.spyOn(sfx, 'creak').mockImplementation(() => {});
  const g = started([...pair(), hen(7.5, 5.6)]);
  const listen = gameSounds(g);
  run(g, 3, listen);
  expect(creak.mock.calls.length).toBeGreaterThan(2);
  expect(creak.mock.calls.length).toBeLessThan(8);
  const { length } = creak.mock.calls;
  run(g, 3, listen);
  expect(creak.mock.calls.length).toBeLessThanOrEqual(length + 1);
});

it('a screen reader is told what hangs on what', () => {
  expect(describeLifts(board(pair()).lifts!)).toMatch(/^Two platforms hang on one rope/);
  expect(describeLifts(board([...pair(), lift('c', 5, 5, 'd'), lift('d', 5, 9, 'c')]).lifts!)).toMatch(/2 pairs/);
});
