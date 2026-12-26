import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { ChainScore } from '../src/fair/chain/score';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { WAD, describeCannons, metresOf, speedOf } from '../src/game/cannon';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { loop, zigzag } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble } from './jumble';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const gun = (more: Partial<PieceDef> = {}, power = 12, fuse = 1): PieceDef => ({ id: 'gun', shape: { kind: 'box', w: 1.8, h: 1.2 }, x: 2, y: 1.05, angle: 60, fixed: true, cannon: { power, fuse }, ...more });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, ...more }) as PieceDef;
const slab = (id: string, x: number, y: number, w: number, h = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
/** Right above the mouth of `gun`. */
const OVER: Vec = [2.5, 2.9];
const hen = (x = OVER[0], y = OVER[1]): PieceDef => make('hen', { x, y });
const start = (pieces: PieceDef[], level?: Partial<LevelDef>): Game => {
  const g = board(pieces, level);
  g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
  return g;
};
const cannon = (g: Game) => g.cannons!.cannons[0];
/** Seconds until the next bang, or Infinity. */
function untilBang(g: Game, seconds = 8): number {
  const { booms } = g.cannons!.count;
  for (let i = 1; i <= seconds * 60; i++) {
    g.step();
    if (g.cannons!.count.booms > booms) return i / 60;
  }
  return Infinity;
}
/** How far to the right of the mouth the first shape is when it comes down to the height of it again. */
function range(points: Vec[], power = 10, more: Partial<PieceDef> = {}): number {
  const g = board([gun(more, power)]);
  expect(g.drawShape(points)).toBe(true);
  expect(untilBang(g)).toBeLessThan(Infinity);
  const { mouth } = cannon(g);
  const { body } = g.drawn[0];
  let out = false;
  for (let i = 0; i < 300; i++) {
    g.step();
    out ||= body.getWorldCenter().y > mouth[1];
    if (out && body.getWorldCenter().y < mouth[1]) break;
  }
  return body.getWorldCenter().x - mouth[0];
}

describe('what flies how far', () => {
  it('shares the same push among all there is to fire', () => {
    expect(speedOf(12, 0)).toBe(12);
    expect(speedOf(12, WAD)).toBe(6);
    const g = board([gun()]);
    g.drawShape([[2.2, 2.9], [2.8, 2.9]]);
    untilBang(g);
    const { body } = g.drawn[0];
    run(g, 0.05);
    expect(body.getLinearVelocity().length()).toBeCloseTo(speedOf(12, metresOf(body.getMass())), 0);
  });

  it('sends the light far and the heavy near', () => {
    const far = [range([OVER]), range([[2.2, 2.9], [2.8, 2.9]]), range([[2, 2.9], [3, 2.9]]), range(zigzag(2.2, 2.8, 2.6, 3.1, 4)), range(zigzag(2.2, 2.8, 2.6, 3.3, 9))];
    for (let i = 1; i < far.length; i++) expect(far[i]).toBeLessThan(far[i - 1] * 0.9);
    expect(far[0]).toBeGreaterThan(5);
    expect(far.at(-1)!).toBeLessThan(1.5);
  });

  it('takes as much weight the same way every time, however it fell in', () => {
    const at = [range([[2, 2.9], [3, 2.9]]), range([[2.2, 3.2], [2.9, 3.9]]), range([[2.4, 2.6], [2.5, 3.6]])];
    // As long as they all are, give or take the ends.
    for (const x of at) expect(Math.abs(x - at[0])).toBeLessThan(0.12);
  });

  it('flies where the dots are', () => {
    const g = board([gun()]);
    const arc = g.cannons!.arcOf(cannon(g));
    g.drawShape([[2, 2.9], [3, 2.9]]);
    untilBang(g);
    const { body } = g.drawn[0];
    const p = { x: arc[30][0], y: arc[30][1] };
    let near = Infinity;
    run(g, 1.2, () => (near = Math.min(near, Math.hypot(body.getWorldCenter().x - p.x, body.getWorldCenter().y - p.y))));
    expect(near).toBeLessThan(0.15);
  });

  it('works the same on the moon, only slower to come down', () => {
    const g = start([gun(), hen()], { moon: true });
    expect(untilBang(g)).toBeLessThan(4);
    let top = 0;
    run(g, 3, () => (top = Math.max(top, g.body('hen')!.getPosition().y)));
    expect(top).toBeGreaterThan(4);
    expect(g.cannons!.arcOf(cannon(g)).length).toBeGreaterThan(board([gun()]).cannons!.arcOf(cannon(board([gun()]))).length);
  });

  it('goes through no thin line, at full power', () => {
    for (const load of [[OVER], [[2.2, 2.9], [2.8, 2.9]], loop(2.5, 2.9, 0.2)] as Vec[][]) {
      const g = board([gun({}, 30), slab('wall', 7, 7, 0.1, 14)]);
      g.drawShape(load);
      let far = 0;
      run(g, 5, () => (far = Math.max(far, g.drawn[0].body.getWorldCenter().x)));
      expect(g.cannons!.count.booms).toBeGreaterThan(0);
      expect(far).toBeLessThan(7);
    }
  });
});

describe('what goes in', () => {
  it('lights the fuse, and has it wait for no other', () => {
    const g = board([gun({}, 12, 2)]);
    g.drawShape([OVER]);
    for (let i = 0; i < 200 && cannon(g).fuse === null; i++) g.step();
    expect(cannon(g).fuse).toBe(119);
    run(g, 1);
    g.drawShape([[2.2, 2.9], [2.8, 2.9]]);
    expect(untilBang(g)).toBeCloseTo(1, 1);
    run(g, 0.4);
    // Both of them, at the speed of the two together.
    const both = g.drawn.reduce((sum, d) => sum + metresOf(d.body.getMass()), 0);
    expect(cannon(g).speed).toBeCloseTo(speedOf(12, both), 5);
    expect(g.drawn.every((d) => d.body.getWorldCenter().y > 3)).toBe(true);
    expect(g.cannons!.count).toEqual({ rammed: 2, primed: 1, booms: 1 });
  });

  it('takes hens, balls, crates and chicks, but nothing that is too big or held back', () => {
    for (const kind of ['hen', 'chick', 'cannonball', 'egg', 'kernel'] as Kind[]) expect(untilBang(start([gun(), make(kind, { x: OVER[0], y: OVER[1] })])), kind).toBeLessThan(3);
    expect(untilBang(start([gun(), make('crate', { shape: { kind: 'box', w: 0.7, h: 0.7 }, x: OVER[0], y: OVER[1] })]))).toBeLessThan(3);
    const plank = board([gun()]);
    plank.drawShape([[1.2, 2.9], [3.8, 2.9]]);
    expect(untilBang(plank, 4)).toBe(Infinity);
    expect(plank.isMoving()).toBe(false);
    const pinned = board([gun()], { pins: 1 });
    pinned.drawShape([[2.2, 2], [2.7, 2]]);
    pinned.tapPin([2.45, 2]);
    pinned.start();
    expect(untilBang(pinned, 4)).toBe(Infinity);
  });

  it('catches a hen who falls from high up', () => {
    for (const x of [2.3, 2.45, 2.6]) expect(untilBang(start([gun(), hen(x, 12)]))).toBeLessThan(4);
  });

  it('is fired again if it falls back in, but not for ever', () => {
    const g = start([gun({ angle: 90 }, 12, 0.3), hen(2, 3)]);
    run(g, 30);
    expect(g.cannons!.count.booms).toBe(5);
    expect(g.cannons!.busy).toBe(false);
    run(g, 5);
    expect(g.isMoving()).toBe(false);
  });

  it('keeps the attempt going while the fuse burns', () => {
    const g = board([gun({}, 12, 5)]);
    g.drawShape([OVER]);
    run(g, 2);
    for (let i = 0; i < 150; i++) {
      expect(g.isMoving()).toBe(true);
      g.step();
    }
    expect(g.settledFor).toBe(0);
  });

  it('leaves an egg whole, until it lands', () => {
    const g = start([gun(), make('egg', { x: OVER[0], y: OVER[1], fragile: 5 })]);
    untilBang(g);
    run(g, 0.4);
    expect(g.status).toBe('running');
    run(g, 3);
    expect(g.status).toBe('lost');
  });
});

describe('together with the rest', () => {
  it('tows along what is tied to the load', () => {
    const g = board([gun({}, 30, 3), make('chick', { x: 4, y: 0.35 })], { inks: ['normal', 'rope'] });
    g.drawShape(zigzag(2.2, 2.7, 2.6, 3.1, 5));
    run(g, 1);
    g.inkPick = 'rope';
    const seat = g.drawn[0].body.getWorldCenter();
    // The end of it stops at the chick.
    g.drawShape([[seat.x + 0.1, seat.y + 0.45], [3.4, 2.4], [4, 0.5]]);
    expect(g.drawn[1].rope!.ties.every(Boolean)).toBe(true);
    const from = g.body('chick')!.getPosition().clone();
    let far = 0;
    expect(untilBang(g)).toBeLessThan(Infinity);
    run(g, 3, () => (far = Math.max(far, g.body('chick')!.getPosition().clone().sub(from).length())));
    expect(far).toBeGreaterThan(0.6);
  });

  it('takes the powder under water, and drops what it held', () => {
    expect(untilBang(start([gun(), hen()], { water: [{ x: 0, y: 0, w: 10, h: 3 }] }), 5)).toBe(Infinity);
    const g = start([gun({}, 12, 8), hen()], { flood: { to: 4, speed: 1, after: 1.5 } });
    run(g, 6);
    expect(g.cannons!.count).toMatchObject({ rammed: 1, booms: 0 });
    expect(g.cannons!.busy).toBe(false);
    expect(g.body('hen')!.isDynamic()).toBe(true);
  });

  it('goes off at once with a flame at it', () => {
    const cold = untilBang(start([gun({}, 12, 4), hen()]));
    const hot = untilBang(start([gun({}, 12, 4), make('cannonball', { x: OVER[0], y: OVER[1] }), make('fire', { x: 0.95, y: 0.6, shape: { kind: 'box', w: 0.5, h: 0.4 } })]));
    expect(cold).toBeGreaterThan(4);
    expect(hot).toBeLessThan(1);
  });

  it('lets go of ink that vanishes in the barrel', () => {
    const g = board([gun({}, 12, 9)], { ink: 'vanish' });
    g.drawShape([[2.2, 2.9], [2.8, 2.9]]);
    run(g, 8);
    expect(g.cannons!.count.rammed).toBe(1);
    expect(cannon(g).loads).toHaveLength(0);
    expect(g.cannons!.busy).toBe(false);
  });

  it('fires every other ink, and honey unless it sticks to the barrel', () => {
    for (const ink of ['bouncy', 'ice', 'balloon', 'copper'] as const) {
      const g = board([gun({ angle: ink === 'balloon' ? -60 : 60, y: ink === 'balloon' ? 5 : 1.05 })], { ink });
      g.drawShape(ink === 'balloon' ? [[2.2, 3.4], [2.8, 3.4]] : [[2.2, 2.7], [2.8, 2.7]]);
      expect(untilBang(g, 6), ink).toBeLessThan(6);
    }
    const honey = board([gun()], { ink: 'honey' });
    honey.drawShape([[2.1, 2.3], [2.6, 2.5]]);
    run(honey, 6);
    expect(honey.isMoving()).toBe(false);
  });

  it('lets a hit ring, break and press things', () => {
    const glass = start([gun({ angle: 40 }, 30), hen(2.7, 2.6), { ...slab('pane', 5, 5, 0.2, 9), breaks: 5, skin: 'glass' }]);
    run(glass, 5);
    expect(glass.body('pane')!.isActive()).toBe(false);
    const bell = board([gun({ angle: 0, y: 5 }, 20), make('bell', { x: 6, y: 5 })]);
    bell.drawShape([[3.05, 5.2]]);
    run(bell, 3);
    expect(bell.cannons!.count.booms).toBe(1);
    expect(bell.bells!.log.length).toBeGreaterThan(0);
  });

  it('hands a load on to the next cannon', () => {
    const g = start([gun({}, 22), gun({ id: 'two', x: 7.2, angle: 110 }, 20), hen()]);
    run(g, 8);
    expect(g.cannons!.cannons[1].shots.size).toBe(1);
  });

  it('scores in a chain reaction', () => {
    const g = board([gun(), hen(2.5, 3.2)]);
    const score = new ChainScore(g);
    g.drawShape([[2.4, 4.4]]);
    run(g, 4, () => score.step());
    expect(score.hits.some((h) => h.verb === 'fired')).toBe(true);
  });

  it('goes on in free play with what was in it', () => {
    const game = FreeGame.from({ level: { ...blank(1), pieces: [gun({}, 12, 4), hen()] }, lines: [] });
    game.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    run(game, 2);
    expect(cannon(game).loads).toHaveLength(1);
    // Every change makes a new board that goes on from the old one.
    const next = game.copy();
    expect(cannon(next).fuse).toBe(cannon(game).fuse);
    expect(next.pieces[1].body.isKinematic()).toBe(true);
    run(next, 4);
    expect(next.cannons!.count.booms).toBe(1);
    expect(next.pieces[1].body.getPosition().x).toBeGreaterThan(4);
  });
});

describe('getting on', () => {
  const level = bare([gun({}, 12, 2), hen()]);

  it('is where it was after an undo with a load in the barrel', () => {
    const played = new Attempt(level);
    played.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    run(played, 1.5);
    const { fuse } = cannon(played);
    expect(fuse).not.toBeNull();
    played.drawShape([[2.2, 2.9], [2.8, 2.9]]);
    run(played, 3);
    const back = new Rewinder().undo(played)!;
    expect(cannon(back).fuse).toBe(fuse);
    expect(cannon(back).loads).toHaveLength(1);
    // It waits for the player to have seen that.
    back.waiting = false;
    run(back, 4);
    expect(back.cannons!.count.booms).toBe(1);
  });

  it('plays out the same every time', () => {
    const play = () => {
      const g = start(level.pieces);
      run(g, 5);
      const { x, y } = g.body('hen')!.getPosition();
      return [x, y, g.body('hen')!.getAngle()];
    };
    expect(play()).toEqual(play());
  });

  it('can be heard, and put into words', () => {
    const g = start(level.pieces);
    expect(() => run(g, 4, gameSounds(g))).not.toThrow();
    expect(describeCannons(g.cannons!)).toMatch(/^A cannon with its mouth 2\.5 metres across and 1\.8 up fires what gets into it up to the right, 2 seconds later\./);
  });

  it('starts nothing once the attempt is over', () => {
    const g = board([gun({}, 12, 2), hen()], { win: [{ type: 'touch', a: 'drawn', b: 'floor' }], hold: 1 });
    g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    run(g, 6);
    expect(g.status).toBe('won');
    expect(g.cannons!.count.booms).toBe(0);
    expect(g.isMoving()).toBe(false);
  });

  it('survives a jumble', () => {
    let some = 0;
    for (let seed = 0; seed < 60; seed++) {
      const { level: extra, pieces, shapes } = jumble(seed);
      if (!pieces.some((p) => p.cannon)) continue;
      some++;
      const g = board(pieces, extra);
      for (let i = 0; i < 480; i++) {
        for (const s of shapes) if (Math.round(s.at * 60) === i) {
          g.inkPick = s.ink;
          g.drawShape(s.points);
        }
        g.step();
      }
      for (const { body } of g.pieces) expect(Number.isFinite(body.getPosition().x + body.getPosition().y)).toBe(true);
    }
    expect(some).toBeGreaterThan(2);
  });

  it('stays cheap', () => {
    const watch = stopwatch();
    for (let n = 0; n < 3; n++) {
      const g = board([gun({ x: 2 }), gun({ id: 'b', x: 5 }), gun({ id: 'c', x: 8, angle: 120 }), ...[1, 2, 3, 4].map((i) => ({ ...hen(2.4 + i, 4 + i), id: `h${i}` }))]);
      for (const y of [2.7, 3.5]) g.drawShape(zigzag(2.2, 2.8, y, y + 0.5, 6));
      watch.time(() => run(g, 8));
    }
    expect(watch.best / 480).toBeLessThan(2);
  });
});

describe('the levels', () => {
  it('need their cannons', () => {
    for (const level of LEVELS.filter((l) => l.chapter === 'cannon')) {
      const without = { ...level, pieces: level.pieces.map(({ cannon: _, ...p }) => p) };
      expect(replay(level, SOLUTIONS[level.id]).game.status, level.id).toBe('won');
      expect(replay(without, SOLUTIONS[level.id]).game.status, level.id).not.toBe('won');
    }
  });

  it('are not won by a dot in the corner', () => {
    for (const level of LEVELS.filter((l) => l.chapter === 'cannon')) {
      const x = level.noDraw![0].x ? 0.2 : 9.8;
      const { game } = replay(level, [{ at: 0, points: [[x, 9]] }], 16);
      expect(game.status, level.id).not.toBe('won');
    }
  });
});
