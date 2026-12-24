import { describe, expect, it } from 'vitest';
import { POND_LEVELS } from '../src/game/chapters/pond';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { loop, zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

const SURFACE = 5;
const DOT: Vec[] = [[0.3, 13]];

const hen = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...extra,
});
const boat = (a: number, b: number, y: number, side: number): Vec[] => [[a, y + side], [a, y], [b, y], [b, y + side]];

/** A lake from wall to wall that nothing can win, so a test can watch it for as long as it likes. */
function lake(pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game {
  return new Game({
    id: 'test', title: '', difficulty: 'easy', goal: '', hint: '', pieces, water: [{ x: 0, y: 0, w: 10, h: SURFACE }],
    win: [{ type: 'above', a: 'drawn', y: 99 }], hold: 1, par: { time: 1, shapes: 1 }, ...extra,
  });
}
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) g.step();
};
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const height = (g: Game, i = 0) => g.drawn[i].body.getWorldCenter().y;

/** Draw one shape on an empty lake and say how high it ends up. */
function settle(points: Vec[], extra: Partial<LevelDef> = {}): number {
  const g = lake([], extra);
  g.drawShape(points);
  run(g, 12);
  expect(g.isMoving(), 'comes to rest').toBe(false);
  return height(g);
}

describe('floating', () => {
  it('sinks a bare line, a dot and a solid scribble, and floats a hollow shape', () => {
    expect(settle([[3, 6], [7, 6]])).toBeLessThan(0.3);
    expect(settle([[3, 6]])).toBeLessThan(0.3);
    expect(settle(zigzag(4, 5, 6, 7, 10))).toBeLessThan(1);
    expect(settle(loop(5, 6.5, 0.6))).toBeGreaterThan(SURFACE - 0.6);
  });

  it('floats a bigger hollow shape higher', () => {
    expect(settle(loop(5, 7, 1))).toBeGreaterThan(settle(loop(5, 6.5, 0.5)) + 0.2);
  });

  it('rises from the bottom as well as settling from above', () => {
    expect(settle(loop(5, 1, 0.6))).toBeCloseTo(settle(loop(5, 6.5, 0.6)), 1);
  });

  it('goes by the ink each shape was drawn with, where there is a choice', () => {
    const g = lake([], { inks: ['normal', 'ice'] });
    g.drawShape([[1, 6], [4, 6]]);
    g.inkPick = 'ice';
    g.drawShape([[6, 6], [9, 6]]);
    run(g, 10);
    const [plain, ice] = g.drawn.map((d) => d.body.getWorldCenter().y);
    expect(ice).toBeGreaterThan(SURFACE - 0.2);
    expect(plain).toBeLessThan(ice - 1);
  });

  it('floats ice even as a bare line, and sends balloons up through the water', () => {
    expect(settle([[3, 6], [7, 6]], { ink: 'ice' })).toBeGreaterThan(SURFACE - 0.2);
    const g = lake([], { ink: 'balloon' });
    g.drawShape([[3, 1], [7, 1]]);
    run(g, 8);
    expect(g.drawn[0].gone).toBe(true);
  });

  it('goes by density for the pieces of a level, and birds need to be light', () => {
    const bale: PieceDef = { id: 'bale', shape: { kind: 'box', w: 1, h: 1 }, x: 2, y: 6 };
    const g = lake([
      bale,
      { ...bale, id: 'soggy', x: 4, density: 1.5 },
      hen(6, 6),
      hen(8, 6, { id: 'light', density: 0.5 }),
    ]);
    g.drawShape(DOT);
    run(g, 12);
    expect(at(g, 'bale').y).toBeGreaterThan(SURFACE - 0.6);
    expect(at(g, 'soggy').y).toBeLessThan(0.6);
    expect(at(g).y).toBeLessThan(0.6);
    expect(at(g, 'light').y).toBeGreaterThan(SURFACE - 0.4);
  });

  it('leaves everything outside the water alone', () => {
    const g = lake([hen(8, 0.45)], { water: [{ x: 0, y: 0, w: 4, h: 5 }] });
    g.drawShape(loop(6, 2, 0.6));
    run(g, 6);
    expect(height(g)).toBeLessThan(0.8);
    expect(at(g).y).toBeCloseTo(0.45, 1);
  });
});

describe('boats', () => {
  it('carry a hen, drawn above the water or in it', () => {
    for (const y of [5.5, 4]) {
      const g = lake([hen(5, 7)]);
      g.drawShape(boat(3.6, 6.4, y, 1));
      run(g, 12);
      expect(at(g).y, `drawn at ${y}`).toBeGreaterThan(SURFACE - 0.4);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('are lifted once for the room inside, not again for the hen in it', () => {
    const g = lake([hen(5, 6)]);
    g.drawShape(boat(4, 6, 5.2, 1));
    run(g, 12);
    // Weight of boat and hen over the water's density, spread over the boat's width, is how deep it sits.
    const weight = g.drawn[0].body.getMass() + g.body('hen')!.getMass();
    const draught = weight / (1.2 * 0.7 * 2.16);
    expect(g.drawn[0].body.getWorldPoint({ x: 0, y: g.drawn[0].points[1][1] }).y - 0.08).toBeCloseTo(SURFACE - draught, 1);
  });

  it('heel towards the side the hen is on', () => {
    const g = lake([hen(4.2, 6.2)]);
    g.drawShape(boat(3.6, 6.8, 5.2, 1));
    run(g, 12);
    expect(g.drawn[0].body.getAngle()).toBeGreaterThan(0.05);
  });

  it('carry cargo drawn into them, which sinks on its own', () => {
    const g = lake([]);
    g.drawShape(boat(3, 7, 5.2, 1.2));
    run(g, 3);
    g.drawShape([[4, 5.6], [6, 5.6]]);
    run(g, 12);
    expect(height(g, 1)).toBeGreaterThan(SURFACE - 1);
  });
});

describe('water', () => {
  it('slows a fall', () => {
    const wet = lake([hen(5, 9)]);
    wet.drawShape(DOT);
    let fastest = 0;
    for (let i = 0; i < 240; i++) {
      wet.step();
      if (at(wet).y < SURFACE - 2) fastest = Math.max(fastest, -wet.body('hen')!.getLinearVelocity().y);
    }
    expect(fastest).toBeGreaterThan(0);
    expect(fastest).toBeLessThan(2);
  });

  it('splashes once when something falls in, and not for what starts out there', () => {
    const g = lake([hen(5, 8), { id: 'bale', shape: { kind: 'box', w: 1, h: 1 }, x: 2, y: 4.7 }]);
    g.drawShape(loop(8, 2, 0.5));
    run(g, 2);
    expect(g.pond!.splashCount).toBe(1);
    expect(g.pond!.splashes[0].at).toEqual([5, SURFACE]);
  });

  it('lets floating things sleep, and wakes them when something lands on them', () => {
    const g = lake([]);
    g.drawShape(boat(3.5, 6.5, 5.3, 0.8));
    run(g, 10);
    expect(g.settledFor).toBeGreaterThan(1);
    const before = height(g);
    g.drawShape(zigzag(4.5, 5.5, 6.5, 7, 5));
    expect(g.isMoving()).toBe(true);
    run(g, 10);
    expect(height(g)).toBeLessThan(before - 0.1);
    expect(g.isMoving()).toBe(false);
  });

  it('comes to rest with the wind holding a boat against the wall', () => {
    const fan: PieceDef = {
      id: 'fan', shape: { kind: 'box', w: 0.7, h: 1.4 }, x: 0.5, y: 6.5, fixed: true, wind: { reach: 11, push: 6 },
    };
    const g = lake([hen(3, 5.6), fan]);
    g.drawShape([[1.4, 5.5], [1.4, 4.8], [4.6, 4.8], [4.6, 8]]);
    run(g, 25);
    expect(at(g).x).toBeGreaterThan(6);
    expect(g.isMoving()).toBe(false);
  });

  it('is only there on levels that have some', () => {
    expect(new Game(LEVELS[0]).pond).toBeNull();
  });
});

describe('pond levels', () => {
  it.each(POND_LEVELS.map((l) => [l.id, l] as const))('%s is a different puzzle with the water drained', (id, level) => {
    const { game } = replay({ ...level, water: undefined }, SOLUTIONS[id]);
    // Sinking a basket is the one thing that is easier without water: it is on the bottom already.
    expect(game.status === 'won').toBe(id === 'pond-ballast');
  });
});
