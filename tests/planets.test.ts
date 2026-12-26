import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { handlesFor } from '../src/editor/handles';
import { addPiece, full, resize } from '../src/editor/ops';
import { isBird } from '../src/fair/chain/score';
import { FreeGame } from '../src/free/freeGame';
import { SCENES } from '../src/free/scenes';
import { blank } from '../src/free/toys';
import { mirrored } from '../src/game/daily/twist';
import type { Game } from '../src/game/engine';
import { PLANET_LEVELS } from '../src/game/chapters/planets';
import { describePlanets, fallAt, pullOn, ringOf, upOn } from '../src/game/planets';
import { Playback } from '../src/game/playback';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const planet = (x: number, y: number, r = 1.4, reach = 4, pull = 12, id = 'world'): PieceDef => ({ id, shape: { kind: 'ball', r }, x, y, fixed: true, planet: { reach, pull } });
const WORLD = planet(5, 7);
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
/** How far from the middle of the planet, and on which side of it, in degrees. */
const from = (g: Game, id = 'hen', [x, y]: Vec = [5, 7]): Vec => [Math.hypot(at(g, id).x - x, at(g, id).y - y), (Math.atan2(at(g, id).y - y, at(g, id).x - x) * 180) / Math.PI];
const going = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game => {
  const g = board(pieces, extra);
  g.status = 'running';
  return g;
};
const drawn = (line: Vec[], ink: InkChoice, pieces: PieceDef[]): Game => {
  const g = board(pieces, { inks: [ink] });
  g.inkPick = ink;
  expect(g.drawShape(line)).toBeTruthy();
  g.start();
  return g;
};
const still = (g: Game) => ![...g.pieces, ...g.drawn].some(({ body }) => body.isDynamic() && body.isAwake() && body.getLinearVelocity().length() > 0.05);

describe('a little planet', () => {
  it('is only there on boards that have one', () => {
    expect(board().planets).toBeNull();
    expect(board([WORLD]).planets!.planets).toHaveLength(1);
  });

  it('pulls from every side, with the same strength all the way', () => {
    for (const [x, y] of [[5, 10], [8, 7], [5, 4], [2, 7], [7, 9]] as Vec[]) {
      const f = fallAt(board([WORLD]).world, x, y);
      const d = Math.hypot(x - 5, y - 7);
      expect(f.x).toBeCloseTo((-12 * (x - 5)) / d, 6);
      expect(f.y).toBeCloseTo((-12 * (y - 7)) / d, 6);
    }
  });

  it('leaves everything outside of its ring alone', () => {
    const plain = run(going([hen(9.4, 12)]), 3);
    const near = run(going([hen(9.4, 12), planet(4, 7)]), 3);
    expect(at(near)).toEqual(at(plain));
  });

  it('has a hen stand on the underside for good', () => {
    const g = run(going([WORLD, hen(5, 5.1)]), 20);
    expect(from(g)[0]).toBeCloseTo(1.85, 1);
    expect(from(g)[1]).toBeCloseTo(-90, 0);
    expect(g.body('hen')!.isAwake()).toBe(false);
    expect(upOn(g.body('hen')!)![1]).toBeCloseTo(-1, 2);
  });

  it('has things fly round it, but not for ever', () => {
    const g = going([planet(5, 7, 0.8, 4, 12), hen(5, 10)]);
    g.step();
    g.body('hen')!.setLinearVelocity(g.body('hen')!.getLinearVelocity().clone().set({ x: 6, y: 0 }));
    let round = 0;
    let last = from(g)[1];
    for (let i = 0; i < 40 * 60; i++) {
      g.step();
      const now = from(g)[1];
      round += ((now - last + 540) % 360) - 180;
      last = now;
    }
    expect(Math.abs(round)).toBeGreaterThan(360);
    expect(from(g)[0]).toBeCloseTo(1.25, 1);
    expect(still(g)).toBe(true);
  });

  it('brings lines, boxes and piles to rest', () => {
    const boxes = Array.from({ length: 6 }, (_, i) => box(`b${i}`, 5 + 3 * Math.cos(i), 7 + 3 * Math.sin(i), 0.7, 0.5, { fixed: undefined, angle: i * 20 }));
    const g = board([WORLD, ...boxes]);
    g.drawShape([[3, 9.5], [6.5, 9.8]]);
    g.drawShape([[7.5, 8], [7.9, 6], [7.2, 5]]);
    g.start();
    run(g, 20);
    expect(still(g)).toBe(true);
    for (const b of boxes) expect(from(g, b.id)[0]).toBeLessThan(3);
  });

  it('is felt by each end of a line for itself', () => {
    const two = [planet(3, 7, 1.2, 2.4, 12, 'left'), planet(7, 7, 1.2, 2.4, 12, 'right')];
    const g = board(two);
    g.drawShape([[2.6, 8.5], [7.4, 8.5]]);
    g.start();
    run(g, 10);
    const { body } = g.drawn[0];
    expect(body.getPosition().y).toBeCloseTo(8.3, 0);
    expect(Math.abs(body.getAngle())).toBeLessThan(0.1);
    expect(still(g)).toBe(true);
  });

  it('gives way to the one whose ground is nearer', () => {
    const { world } = board([planet(3, 7, 1, 4, 10, 'small'), planet(8, 7, 2, 4, 10, 'big')]);
    // The ground of one ends at 4, that of the other begins at 6.
    expect(fallAt(world, 4.5, 7).x).toBeCloseTo(-10, 6);
    expect(fallAt(world, 5.5, 7).x).toBeCloseTo(10, 6);
    expect(Math.abs(fallAt(world, 5, 7).x)).toBeLessThan(0.01);
  });

  it('always has some room between its ground and its ring', () => {
    expect(ringOf(planet(5, 7, 2, 1))).toBeCloseTo(2.8, 9);
    const g = run(going([planet(5, 7, 2, 1), hen(5, 4.5)]), 5);
    expect(from(g)[0]).toBeCloseTo(2.45, 1);
  });

  it('is on the moon as well', () => {
    const g = run(going([WORLD, hen(5, 4)], { moon: true }), 6);
    expect(from(g)[0]).toBeCloseTo(1.85, 1);
  });
});

describe('what meets a planet', () => {
  it('has balloon ink hang at the edge of its ring, below', () => {
    const g = run(drawn([[4.6, 4.8], [5.4, 4.8]], 'balloon', [WORLD]), 15);
    const { x, y } = g.drawn[0].body.getPosition();
    expect(Math.hypot(x - 5, y - 7)).toBeGreaterThan(3.3);
    expect(Math.hypot(x - 5, y - 7)).toBeLessThan(4.6);
  });

  it('has rope drape itself over it', () => {
    const g = run(drawn([[3.6, 9.4], [6.4, 9.4]], 'rope', [WORLD]), 10);
    for (const l of g.drawn[0].rope!.links) expect(Math.hypot(l.body.getPosition().x - 5, l.body.getPosition().y - 7)).toBeLessThan(2.3);
  });

  it('has a trampoline on the underside throw things away from it', () => {
    const mat: PieceDef = { id: 'mat', shape: { kind: 'box', w: 1.4, h: 0.3 }, x: 5, y: 5.45, angle: 180, fixed: true, spring: 1.5 };
    const g = going([WORLD, mat, hen(5, 3.6)]);
    let [low, far] = [Infinity, 0];
    run(g, 2, () => {
      const [d] = from(g);
      if (d < low) [low, far] = [d, 0];
      far = Math.max(far, d);
    });
    expect(far - low).toBeGreaterThan(0.8);
  });

  it('walks a chick round to the hen, from either side', () => {
    for (const side of [-1, 1]) {
      const a = (90 + side * 150) * (Math.PI / 180);
      const g = going([WORLD, hen(5, 8.85), { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 5 + 1.75 * Math.cos(a), y: 7 + 1.75 * Math.sin(a), skin: 'chick', density: 0.6, follows: 1.4 }]);
      run(g, 6);
      expect(g.check({ type: 'touch', a: 'chick', b: 'hen' })).toBe(true);
      expect(from(g, 'chick')[0]).toBeCloseTo(1.75, 1);
    }
  });

  it('has a fox go right round it, and catch who stands there', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 5, y: 7 + 1.4 + 0.33 * 1.4, patrol: { to: 8 } };
    const g = going([WORLD, fox]);
    const seen = new Set<number>();
    run(g, 12, () => seen.add(Math.floor((from(g, 'fox')[1] + 180) / 90)));
    expect([...seen].filter((q) => q < 4)).toHaveLength(4);
    expect(run(going([WORLD, fox, hen(5, 5.15)]), 10).status).toBe('lost');
  });

  it('leaves pigs and lifts alone', () => {
    const pig: PieceDef = { id: 'pig', shape: { kind: 'pig', w: 1.3 }, x: 1.5, y: 1, trots: 1 };
    const plain = run(going([pig]), 3);
    const near = run(going([pig, planet(3, 4, 1, 4)]), 3);
    expect(at(near, 'pig')).toEqual(at(plain, 'pig'));
  });

  it('cracks an egg that falls too far in the ring, whichever way that is', () => {
    const egg = (y: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y, skin: 'egg', fragile: 5 });
    expect(run(going([planet(5, 7, 1.4, 4, 25), egg(4)]), 3).status).toBe('lost');
    expect(run(going([planet(5, 7, 1.4, 4, 25), egg(5.1)]), 3).status).toBe('running');
  });

  it('shares a board with an upside-down zone', () => {
    const g = run(going([planet(3, 7, 1, 2.4), hen(3, 5), hen(8, 2, { id: 'other' })], { upside: [{ x: 6, y: 0, w: 4, h: 9 }] }), 8);
    expect(from(g, 'hen', [3, 7])[0]).toBeCloseTo(1.45, 1);
    expect(at(g, 'other').y).toBeCloseTo(9, 0);
  });

  it('is no bird, although it is round', () => {
    expect(isBird(WORLD)).toBe(false);
    expect(run(going([WORLD, { id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 5, y: 8.86, fixed: true }]), 1).status).toBe('running');
  });
});

describe('a board with planets', () => {
  const start: LevelDef = bare([planet(3.4, 8, 1.2, 2.6), planet(7, 5, 1.4, 3, 20, 'other'), hen(2.6, 12)]);
  const where = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

  it('goes back a line, and plays the same again', () => {
    const g = new Attempt(start);
    g.drawShape([[3, 10.8], [6.6, 7]]);
    run(g, 2);
    const then = where(g);
    g.drawShape([[6, 8], [8, 7.6]]);
    run(g, 2);
    expect(where(new Rewinder().undo(g)!)).toEqual(then);
    const again = new Playback(g);
    for (let i = 0; i < 3000 && again.time < g.time; i++) again.advance(1 / 60);
    expect(where(again)).toEqual(where(g));
  });

  it('is on the other side in a mirrored level', () => {
    expect(mirrored(start).pieces[0]).toMatchObject({ x: 6.6, y: 8, planet: { reach: 2.6, pull: 12 } });
  });

  it('can be built, resized and shared', () => {
    let level: LevelDef = bare([hen(5, 5)], { win: [{ type: 'above', a: 'hen', y: 3 }] });
    const made = addPiece(level, 'planet')!;
    level = { ...made.level, pieces: made.level.pieces.map((p) => (p.id === made.sel ? resize(p, { w: 5 }) : p)) };
    const big = level.pieces.find((p) => p.planet)!;
    expect(big.shape).toMatchObject({ r: 2.5 });
    // Other balls stay as small as they were.
    expect((resize(hen(5, 5), { w: 5 }).shape as { r: number }).r).toBeLessThan(2.5);
    expect(handlesFor(level, made.sel, 40).map((h) => h.knob)).toEqual(['size', 'reach']);
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok && back.level.pieces.find((p) => p.planet)).toMatchObject({ shape: { r: 2.5 }, planet: big.planet });
    while (!full(level, 'planet')) level = addPiece(level, 'planet')!.level;
    expect(level.pieces.filter((p) => p.planet)).toHaveLength(4);
  });

  it('wakes what lies on it when it is taken away in free play', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [WORLD, hen(5, 5.1)] }, lines: [] });
    g.go();
    run(g, 5);
    expect(from(g)[0]).toBeCloseTo(1.85, 1);
    const now = g.board();
    const next = g.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => !p.planet) } });
    run(next, 3);
    expect(at(next).y).toBeCloseTo(0.45, 1);
  });

  it('has a board to start from in free play that comes to rest', () => {
    const g = FreeGame.from({ level: SCENES.find((s) => s.id === 'worlds')!.level, lines: [] });
    g.go();
    run(g, 20);
    expect(g.pieces.filter((p) => pullOn(p.body)).length).toBeGreaterThan(3);
    expect(still(g)).toBe(true);
  });

  it('is told to who can’t see it', () => {
    expect(describePlanets(new Attempt(start).planets!)).toContain('2 little planets');
  });

  it('costs next to nothing', () => {
    const many = Array.from({ length: 60 }, (_, i) => box(`b${i}`, 0.8 + (i % 10) * 0.9, 1 + Math.floor(i / 10) * 2.2, 0.5, 0.5, { fixed: undefined, angle: i * 7 }));
    const g = going([planet(2.5, 10, 1, 4, 12, 'a'), planet(7.5, 10, 1, 4, 12, 'b'), planet(2.5, 4, 1, 4, 12, 'c'), planet(7.5, 4, 1, 4, 12, 'd'), ...many]);
    const watch = stopwatch();
    for (let n = 0; n < 12; n++) {
      watch.time(() => {
        for (let i = 0; i < 60; i++) g.planets!.before(1 / 60);
      });
      run(g, 0.1);
    }
    expect(watch.best / 60).toBeLessThan(0.6);
  });
});

describe('its levels', () => {
  it('can’t be won without the pull', () => {
    for (const level of PLANET_LEVELS) {
      const flat = { ...level, pieces: level.pieces.map((p) => (p.planet ? { ...p, planet: undefined } : p)) };
      expect(replay(flat, SOLUTIONS[level.id], 20).game.status, level.id).not.toBe('won');
      expect(replay(level, SOLUTIONS[level.id], 20).game.status, level.id).toBe('won');
    }
  });
});
