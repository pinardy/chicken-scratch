import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { defaultGoal, kindOfGoal, makeGoal, missingFor, objects } from '../src/editor/goals';
import { addGoal, addPiece, resize, starter } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank, dropIn, resized } from '../src/free/toys';
import { cartPlan, describeCarts } from '../src/game/carts';
import { CART_LEVELS } from '../src/game/chapters/cart';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { board, run } from './board';
import { SOLUTIONS } from './solutions';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[9.7, 13]];
const SIZE = { kind: 'cart', w: 2.4, h: 1.6 } as const;
const HALF = SIZE.h / 2;

const cart = (x: number, y = HALF, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'cart', shape: SIZE, x, y, density: 0.5, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
/** A road that goes down to the right, and a cart on it. */
const hill = (angle: number, more: Partial<PieceDef> = {}): PieceDef[] => {
  const a = (angle * Math.PI) / 180;
  const up = 0.15 + HALF + 0.01;
  return [
    { id: 'road', shape: { kind: 'box', w: 14, h: 0.3 }, x: 5, y: 6, angle: -angle, fixed: true },
    cart(3 + up * Math.sin(a), 6 + 2 * Math.tan(a) + up * Math.cos(a), { angle: -angle, ...more }),
  ];
};

function yard(pieces: PieceDef[], extra: Partial<LevelDef> = {}, first = DOT): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(first)).toBe(true);
  return g;
}
const at = (g: Game, id = 'cart') => g.body(id)!.getPosition();
const speed = (g: Game) => g.body('cart')!.getLinearVelocity().length();
const inside = (g: Game, id = 'hen') => g.check({ type: 'inZone', a: id, zone: 'cart.inside' });

describe('a house on wheels', () => {
  it('stays where it is on the level, and comes to rest', () => {
    const g = yard([cart(5), hen(5.2, 1.2)]);
    run(g, 5);
    expect(at(g).x).toBeCloseTo(5, 1);
    expect(g.isMoving()).toBe(false);
    expect(g.body('cart')!.isAwake()).toBe(false);
  });

  it('rolls down a slope that a basket stays on, and not down one of 2 degrees', () => {
    const gone = (angle: number, more: Partial<PieceDef> = {}) => {
      const g = yard(hill(angle, more));
      const x = at(g).x;
      run(g, 2);
      return at(g).x - x;
    };
    expect(gone(2)).toBeLessThan(0.05);
    expect(gone(12)).toBeGreaterThan(2);
    expect(gone(12, { shape: { kind: 'cup', w: 2.4, h: 1.6, t: 0.16 } })).toBeLessThan(0.1);
  });

  it('turns its wheels as far as it rolls', () => {
    const g = yard(hill(10));
    const x = at(g).x;
    run(g, 1.5);
    const [{ wheels, r }] = g.carts!.carts;
    const way = (at(g).x - x) / Math.cos((10 * Math.PI) / 180);
    expect(way).toBeGreaterThan(1);
    for (const w of wheels) expect(-w.turn * r).toBeCloseTo(way, 1);
  });

  it('slows down on the level, all by itself', () => {
    const g = yard([cart(2)]);
    run(g, 0.5);
    g.body('cart')!.setLinearVelocity({ x: 2, y: 0 });
    run(g, 1);
    expect(speed(g)).toBeCloseTo(1.5, 1);
    run(g, 4);
    expect(speed(g)).toBeLessThan(0.01);
  });

  it('takes in what is dropped into it, and has room for it', () => {
    const g = yard([cart(5), hen(5.3, 5)]);
    expect(inside(g)).toBe(false);
    run(g, 3);
    expect(inside(g)).toBe(true);
    const { room, parts, axles, r } = cartPlan(SIZE);
    expect(room.w).toBeGreaterThan(1.8);
    for (const [x, y] of [...parts.flat(), ...axles.flatMap(([ax, ay]): Vec[] => [[ax - r, ay - r], [ax + r, ay + r]])]) {
      expect(Math.abs(x)).toBeLessThanOrEqual(SIZE.w / 2 + 1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual(HALF + 1e-9);
    }
  });

  it('can be built in every size the editor allows', () => {
    for (const w of [1.4, 3, 5]) {
      for (const h of [0.8, 1.6, 3]) {
        const g = yard([cart(5, h / 2, { shape: { kind: 'cart', w, h } })]);
        run(g, 3);
        expect(at(g).y, `${w} x ${h}`).toBeCloseTo(h / 2, 1);
        expect(g.isMoving(), `${w} x ${h}`).toBe(false);
      }
    }
  });
});

describe('what moves it, and what does not', () => {
  it('goes with the wind, and with a belt', () => {
    const blown = yard([cart(4), { id: 'fan', shape: { kind: 'box', w: 0.7, h: 1.4 }, x: 0.6, y: 0.9, fixed: true, wind: { reach: 5, push: 9 } }]);
    run(blown, 3);
    expect(at(blown).x).toBeGreaterThan(6);
    const carried = yard([{ id: 'belt', shape: { kind: 'box', w: 6, h: 0.5 }, x: 4, y: 2, fixed: true, belt: 1.5 }, cart(2, 2.25 + HALF)]);
    run(carried, 1.5);
    expect(speed(carried)).toBeCloseTo(1.5, 1);
    // As if the brake was on: the wheels stand still.
    expect(carried.carts!.carts[0].wheels[0].spin).toBeCloseTo(0, 0);
  });

  it('is pushed along by a chick that is after the hen inside', () => {
    const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 1, y: 0.35, skin: 'chick', density: 0.6, follows: 1.2 };
    const g = yard([cart(4), hen(4, 1.1), chick]);
    run(g, 8);
    expect(at(g).x).toBeGreaterThan(5.5);
    expect(inside(g)).toBe(true);
  });

  it('is towed by a rope', () => {
    // From the house over the edge of the table to a weight that hangs in the air.
    const g = yard(
      [
        { id: 'table', shape: { kind: 'box', w: 7, h: 0.4 }, x: 3.5, y: 6, fixed: true, friction: 0.05 },
        cart(2, 6.2 + HALF),
        { id: 'weight', shape: { kind: 'ball', r: 0.4 }, x: 8, y: 6.5, density: 4, metal: true },
      ],
      { ink: 'rope' },
      [[3.35, 6.75], [7.5, 6.55]],
    );
    run(g, 2);
    expect(at(g).x).toBeGreaterThan(3);
  });

  it('is not for magnets, nor for burrows', () => {
    const magnet: PieceDef = { id: 'magnet', shape: { kind: 'box', w: 0.8, h: 1 }, x: 8, y: 0.5, fixed: true, magnet: { reach: 6, pull: 20 } };
    const g = yard([cart(4), magnet]);
    run(g, 3);
    expect(at(g).x).toBeCloseTo(4, 1);
    const hole = (id: string, x: number, y: number, to?: string): PieceDef => ({ id, shape: { kind: 'box', w: 1.4, h: 0.5 }, x, y, fixed: true, burrow: { to } });
    const h = yard([hole('in', 5, 0.25, 'out'), hole('out', 2, 8), cart(5, 3)]);
    run(h, 3);
    expect(at(h).y).toBeLessThan(3);
    expect(h.burrows!.count).toBe(0);
  });

  it('stops at a chock, and sets off again once that is rubbed out', () => {
    const down = hill(6);
    const c = down[1];
    const x = c.x + 1.55;
    const y = 6 - (x - 5) * Math.tan((6 * Math.PI) / 180) + 0.3;
    const g = yard(down, { erasers: 1 }, [[x + 0.5, y], [x, y], [x, y + 0.5], [x + 0.5, y + 0.5], [x + 0.5, y]]);
    run(g, 3);
    expect(speed(g)).toBeLessThan(0.05);
    const was = at(g).x;
    expect(g.rubOut(g.drawn[0])).toBeTruthy();
    run(g, 2);
    expect(at(g).x - was).toBeGreaterThan(0.8);
  });
});

describe('made of boards', () => {
  it('floats, and keeps what is inside dry', () => {
    const g = yard([cart(5, 3.5), hen(5, 4)], { water: [{ x: 1.5, y: 0, w: 7, h: 2.5 }] });
    run(g, 10);
    expect(at(g).y).toBeGreaterThan(1.8);
    expect(inside(g)).toBe(true);
  });

  it('only catches fire if the level says so', () => {
    const coals: PieceDef = { id: 'coals', shape: { kind: 'box', w: 1, h: 0.4 }, x: 3.2, y: 0.2, fixed: true, fire: true };
    for (const burns of [undefined, 2]) {
      const g = yard([coals, cart(5, HALF, { burns })]);
      run(g, 6);
      expect(g.fires!.isBurnt(g.body('cart')!), `${burns}`).toBe(burns !== undefined);
    }
  });
});

describe('seen and heard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('squeaks as it goes, but not all the time, and not at rest', () => {
    const squeak = vi.spyOn(sfx, 'axle').mockImplementation(() => {});
    const still = yard([cart(5)]);
    run(still, 3, gameSounds(still));
    expect(squeak).not.toHaveBeenCalled();
    const g = yard(hill(12));
    run(g, 2.5, gameSounds(g));
    expect(g.carts!.squeaks).toBeGreaterThan(1);
    expect(squeak.mock.calls.length).toBeGreaterThan(0);
    expect(squeak.mock.calls.length).toBeLessThan(4);
  });

  it('is told to those who cannot see it', () => {
    expect(describeCarts(board([cart(5)]).carts!)).toBe('A hen house on wheels rolls down whatever slopes. It is open at the top.');
    expect(board([hen(5, 1)]).carts).toBeNull();
  });
});

describe('undo and replay', () => {
  const level = CART_LEVELS.find((l) => l.id === 'cart-moving-day')!;
  const [brake, road] = SOLUTIONS[level.id];
  const play = (seconds: number) => {
    const g = new Attempt(level);
    g.drawShape(brake.points);
    run(g, 1);
    g.drawShape(road.points);
    run(g, brake.rub! - 1);
    g.rubOut(g.drawn[0]);
    run(g, seconds);
    return g;
  };
  const state = (g: Game) => [
    ...g.pieces.map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]),
    ...g.carts!.carts.map((c) => c.wheels.map((w) => w.turn)),
  ];

  it('bring the houses back to where they were, wheels and all', () => {
    const g = play(3);
    const then = state(g);
    expect(g.carts!.carts[1].wheels[0].turn).not.toBe(0);
    g.drawShape([[0.5, 12], [1, 12]]);
    run(g, 1);
    expect(state(new Rewinder().undo(g)!)).toEqual(then);
  });

  it('play the last level of the chapter the same way again', () => {
    const first = play(0);
    while (first.status === 'running' && first.time < 30) first.step();
    expect(first.status).toBe('won');
    const again = new Playback(first);
    for (let i = 0; i < 60 * 30 && again.status !== 'won'; i++) again.step();
    expect([again.status, again.time]).toEqual(['won', first.time]);
    expect(state(again)).toEqual(state(first));
  });
});

describe('houses in free play', () => {
  it('come off the shelf, get bigger, and roll on on the next board', () => {
    const empty = FreeGame.from({ level: { ...blank(1), pieces: [hen(1, 1)] }, lines: [] });
    empty.go();
    const now = empty.board();
    const made = dropIn(empty, now, 'cart')!;
    const piece = made.level.pieces.find((p) => p.id === made.id)!;
    expect(empty.changed({ now, next: made.level }).carts!.carts).toHaveLength(1);
    const bigger = resized(piece, 1).shape as typeof SIZE;
    expect(bigger.w).toBeGreaterThan(SIZE.w);
    expect(bigger.h).toBeGreaterThan(SIZE.h);

    const g = FreeGame.from({ level: { ...blank(1), pieces: hill(10) }, lines: [] });
    g.go();
    run(g, 1);
    const next = g.copy();
    expect(next.carts!.carts[0].wheels).toEqual(g.carts!.carts[0].wheels);
    run(g, 0.5);
    run(next, 0.5);
    expect(at(next).x).toBeCloseTo(at(g).x, 1);
  });
});

describe('houses in the editor', () => {
  it('are something to get things into', () => {
    const { level, sel } = addPiece(starter(1), 'cart')!;
    const birds = level.pieces.some((p) => p.skin === 'hen') ? level : addPiece(level, 'hen')!.level;
    expect(objects(birds, 'basket').map((o) => [o.id, o.label])).toContainEqual([`${sel}.inside`, 'the house on wheels']);
    const hatch = birds.pieces.find((p) => p.skin === 'hen')!.id;
    const goal = makeGoal(birds, 'basket', hatch, `${sel}.inside`)!;
    expect(kindOfGoal(goal, birds)).toBe('basket');
    const done = addGoal({ ...birds, win: [] }, 'win', goal);
    expect(defaultGoal(done)).toContain('in the house on wheels');
    expect(missingFor('basket')).toContain('house on wheels');
  });

  it('keep their size within bounds and survive a link', () => {
    const big = resize(cart(5), { w: 9, h: 9 }).shape as typeof SIZE;
    expect([big.w, big.h]).toEqual([5, 3]);
    for (const level of CART_LEVELS) {
      const clean = cleanLevel(level);
      expect(clean, level.id).not.toBeNull();
      const back = decodeLevel(encodeLevel(clean!));
      expect(back.ok && back.level.pieces.map((p) => p.shape), level.id).toEqual(clean!.pieces.map((p) => p.shape));
    }
  });
});
