import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { subjects } from '../src/editor/goals';
import { FreeGame } from '../src/free/freeGame';
import type { Game } from '../src/game/engine';
import { DITHER, SHY, describeHerd, type Sheep } from '../src/game/herd';
import { alike, marksOf } from '../src/game/marks';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const dog = (x = 1, more: Partial<PieceDef> = {}, w = 1.3): PieceDef => ({ id: 'dog', shape: { kind: 'dog', w }, x, y: 0.35 * w, density: 1, herds: 2.5, faces: 'right', ...more });
const sheep = (x: number, more: Partial<PieceDef> = {}, w = 1.3): PieceDef => ({ id: 'sheep', shape: { kind: 'sheep', w }, x, y: 0.35 * w, density: 0.8, shies: 2, faces: 'left', ...more });
const hen = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const block = (x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: `block${x}`, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
/** A one-way door that lets through what comes from the left, or from the right. */
const door = (x: number, to: 'left' | 'right'): PieceDef => ({ id: `door${x}`, shape: { kind: 'box', w: 2, h: 0.2 }, x, y: 1, fixed: true, oneway: true, angle: to === 'right' ? -90 : 90 });
/** Send the dog somewhere with a dot, which is too light to matter. */
const call = (g: Game, x: number, y = 1.5) => (expect(g.drawShape([[x, y]])).toBe(true), g);
const at = (g: Game, id: string) => g.body(id)!.getPosition();
const one = (g: Game, n = 0): Sheep => g.herd!.sheep[n];
/** From nose to tail. */
const gap = (g: Game) => Math.abs(at(g, 'sheep').x - at(g, 'dog').x) - 1.3;

describe('sheepdog', () => {
  it('waits until he is told, and then runs to where the pen came up', () => {
    const g = run(board([dog()]), 1);
    expect(at(g, 'dog').x).toBeCloseTo(1);
    expect(g.herd!.busy).toBe(false);
    g.drawShape([[2, 4], [7, 4]]);
    run(g, 5);
    expect(at(g, 'dog').x).toBeCloseTo(7, 0);
    expect(g.herd!.dogs[0].there).toBe(true);
    // The same line the other way round is another order.
    g.drawShape([[7, 4], [2, 4]]);
    run(g, 5);
    expect(at(g, 'dog').x).toBeCloseTo(2, 0);
    expect(g.herd!.count.barks).toBe(2);
  });

  it('obeys the last order only, whatever it was drawn with', () => {
    for (const ink of ['normal', 'balloon', 'rope', 'vanish', 'ice'] as InkChoice[]) {
      const g = board([dog()], { inks: ['normal', ink] });
      call(g, 9);
      run(g, 0.5);
      g.inkPick = ink;
      g.drawShape([[6, 5], [4, 5]]);
      run(g, 6);
      expect(Math.abs(at(g, 'dog').x - 4), ink).toBeLessThan(0.35);
    }
  });

  it('is not sent anywhere by a reflection', () => {
    const g = board([dog(5)], { mirror: true });
    run(call(g, 2), 4);
    expect(at(g, 'dog').x).toBeCloseTo(2, 0);
  });

  it('goes to right below a spot in the air, and over a bridge that he is given', () => {
    const land = [block(1.5, 1, 3, 2), block(8, 1, 4, 2)];
    const g = call(board([dog(1, { y: 2.455 }), ...land]), 8, 9);
    run(g, 5);
    // The gap is too wide for him, so he waits at the edge of it.
    expect(at(g, 'dog').y).toBeGreaterThan(2.3);
    expect(at(g, 'dog').x + 0.65).toBeCloseTo(3, 0);
    expect(g.herd!.dogs[0].there).toBe(false);
    g.drawShape([[2.2, 3.4], [7.5, 3.4]]);
    run(g, 5);
    expect(at(g, 'dog').x).toBeCloseTo(7.5, 0);
    expect(at(g, 'dog').y).toBeGreaterThan(2.3);
  });

  it('stops short of what is heavier than a twig, and goes on when it is gone', () => {
    const g = call(board([dog(), hen(4)]), 7);
    run(g, 4);
    expect(at(g, 'dog').x + 0.65).toBeLessThan(3.6);
    expect(at(g, 'hen').x).toBeCloseTo(4, 1);
    g.body('hen')!.setPosition({ x: 9.4, y: 3 });
    run(g, 5);
    expect(at(g, 'dog').x).toBeCloseTo(7, 0);
  });

  it('all come when one is called', () => {
    const g = call(board([dog(1), dog(9, { id: 'other', faces: 'left' })]), 5);
    run(g, 5);
    expect(Math.abs(at(g, 'other').x - at(g, 'dog').x)).toBeLessThan(1.6);
    expect(g.herd!.count.barks).toBe(1);
  });
});

describe('sheep', () => {
  it('runs from the dog, and stops once he is far enough off', () => {
    const g = call(board([dog(), sheep(4)]), 5);
    let closest = 9;
    run(g, 6, () => (closest = Math.min(closest, gap(g))));
    expect(at(g, 'dog').x).toBeCloseTo(5, 0);
    expect(closest).toBeGreaterThan(0.3);
    expect(gap(g)).toBeGreaterThanOrEqual(SHY - 0.01);
    expect(gap(g)).toBeLessThan(SHY + 0.8);
    expect(g.herd!.count.bleats).toBeGreaterThan(0);
    expect(one(g).runs).toBe(0);
  });

  it('stays calm as long as he keeps his distance, or is on another level', () => {
    const far = run(call(board([dog(), sheep(6)]), 3), 4);
    expect(at(far, 'sheep').x).toBeCloseTo(6, 1);
    const above = run(call(board([dog(1, { y: 3.455 }), block(5, 2.9, 10, 0.2), sheep(5)]), 5, 5), 5);
    expect(at(above, 'dog').x).toBeCloseTo(5, 0);
    expect(at(above, 'sheep').x).toBeCloseTo(5, 1);
  });

  it('turns round in a corner and shivers there', () => {
    const g = run(call(board([dog(), sheep(7)]), 9.3), 6);
    expect(at(g, 'sheep').x).toBeGreaterThan(9.1);
    expect(one(g)).toMatchObject({ cornered: true, dir: -1 });
    expect(g.isMoving()).toBe(false);
    // And comes out of it if there is a dog on neither side.
    run(call(g, 1), 5);
    expect(one(g)).toMatchObject({ cornered: false, runs: 0 });
  });

  it('stays where it is between two dogs', () => {
    const g = run(call(board([dog(1), sheep(5), dog(9, { id: 'other', faces: 'left' })]), 5), 5);
    expect(at(g, 'sheep').x).toBeCloseTo(5, 0);
    expect(one(g)).toMatchObject({ runs: 0, afraid: true });
  });

  it('hesitates at an edge, and steps off only if he stays', () => {
    const make = () => board([dog(1, { y: 2.455 }), sheep(4, { y: 2.455 }), block(3, 1, 6, 2)]);
    const pushed = call(make(), 4.6, 4);
    let first = 0;
    run(pushed, 6, () => {
      if (!first && one(pushed).dithers > 0) first = pushed.time;
      if (first && pushed.time < first + DITHER * 0.9) expect(at(pushed, 'sheep').y).toBeGreaterThan(2.3);
    });
    expect(first).toBeGreaterThan(0);
    expect(at(pushed, 'sheep').y).toBeLessThan(0.6);
    const spared = call(make(), 3, 4);
    run(spared, 6);
    expect(at(spared, 'sheep').y).toBeGreaterThan(2.3);
  });

  it('takes the others along, over the edge as well', () => {
    const g = call(board([dog(1), sheep(3.4), sheep(5.2, { id: 'next' }), sheep(9.2, { id: 'far' })]), 3);
    run(g, 5);
    expect(at(g, 'next').x).toBeGreaterThan(6);
    expect(at(g, 'far').x).toBeCloseTo(9.2, 1);
    const high = call(board([dog(1, { y: 2.455 }), sheep(3.2, { y: 2.455 }), sheep(4.9, { id: 'next', y: 2.455 }), block(3, 1, 6, 2)]), 4.7, 4);
    run(high, 8);
    expect(at(high, 'next').y).toBeLessThan(0.6);
    expect(at(high, 'sheep').y).toBeLessThan(1.5);
  });

  it('walks over the bridge ahead of him', () => {
    const g = board([dog(0.8, { y: 2.455 }), sheep(2.4, { y: 2.455 }), block(2, 1, 4, 2), block(8.25, 1, 3.5, 2)]);
    g.drawShape([[3.2, 2.3], [7.2, 2.3]]);
    run(g, 7);
    expect(at(g, 'sheep').y).toBeGreaterThan(2.3);
    expect(at(g, 'sheep').x).toBeGreaterThan(8);
  });
});

describe('the herd and the rest of the farm', () => {
  it('sheep run from foxes too, until one has had enough', () => {
    const g = call(board([sheep(4), { id: 'fox', shape: { kind: 'fox', w: 1.5 }, x: 1, y: 0.5, patrol: { to: 4 } }]), 9.6);
    run(g, 10);
    expect(at(g, 'sheep').x).toBeGreaterThan(6);
    expect(at(g, 'sheep').y).toBeCloseTo(0.46, 1);
  });

  it('a sheep floats and paddles off, while he wades', () => {
    const g = call(board([dog(1), sheep(4, { y: 0.7 })], { water: [{ x: 0, y: 0, w: 10, h: 0.7 }] }), 4.5);
    run(g, 6);
    expect(at(g, 'dog').y).toBeLessThan(0.5);
    expect(at(g, 'sheep').y).toBeGreaterThan(0.6);
    expect(at(g, 'sheep').x).toBeGreaterThan(5.3);
  });

  it('a one-way door lets a sheep into the pen and not out of it', () => {
    const g = call(board([dog(1), sheep(3), door(6, 'right')]), 6.5);
    run(g, 8);
    expect(at(g, 'sheep').x).toBeGreaterThan(6.6);
    const shut = call(board([dog(1), sheep(3), door(6, 'left')]), 6.5);
    run(shut, 6);
    expect(at(shut, 'sheep').x).toBeLessThan(6);
  });

  it('a sheep is heavy enough for a button', () => {
    const g = call(board([dog(1), sheep(4), { id: 'button', shape: { kind: 'box', w: 1.6, h: 0.12 }, x: 7, y: 0.06, fixed: true, button: { opens: 'gate' } }, { ...block(9.5, 6, 0.4, 2), id: 'gate', fixed: undefined, gate: { to: [9.5, 9] } }]), 4.6);
    let open = false;
    run(g, 6, () => (open ||= at(g, 'gate').y > 6.5));
    expect(open).toBe(true);
  });

  it('can be butted, tipped, lightened, swept along and turned upside down', () => {
    const goat: PieceDef = { id: 'goat', shape: { kind: 'goat', w: 1.6 }, x: 8.6, y: 0.68, fixed: true, butts: 8, faces: 'left' };
    const farms: Array<[PieceDef[], Partial<LevelDef>]> = [
      [[dog(), sheep(5), goat], {}],
      [[dog(1, { y: 0.9 }), sheep(5, { y: 0.9 }), block(5, 0.2, 10, 0.4, { belt: 1.2 })], {}],
      [[dog(1, { y: 0.9 }), sheep(4, { y: 0.9 }), block(5, 0.2, 10, 0.4, { coat: 'ice' })], {}],
      [[dog(), sheep(4)], { moon: true }],
      [[dog(3), sheep(5)], { upside: [{ x: 2, y: 0, w: 5, h: 5 }] }],
      [[dog(3), sheep(5)], { mud: [{ x: 2, y: 0, w: 6, h: 0.8 }] }],
      [[dog(), sheep(4)], { storm: { every: 2 }, flood: { to: 4, speed: 1, after: 1 } }],
    ];
    for (const [pieces, extra] of farms) {
      const g = call(board(pieces, extra), 7, 4);
      run(g, 12, () => {
        for (const id of ['dog', 'sheep']) {
          const { x, y } = at(g, id);
          expect(Number.isFinite(x) && x > -0.5 && x < 10.5 && y > -0.5 && y < 14.5).toBe(true);
        }
      });
    }
  });

  it('comes to an end by itself, even on a belt that carries him off again and again', () => {
    const g = call(board([dog(1, { y: 0.87 }), sheep(5, { y: 0.87 }), block(5, 0.2, 9.8, 0.4, { belt: -1.2 })]), 5);
    run(g, 60);
    expect(g.herd!.busy).toBe(false);
  });
});

describe('an attempt with a herd', () => {
  const farm = [dog(1), sheep(3.5), sheep(5.2, { id: 'next' }), block(8, 0.4, 1, 0.8)];
  const where = (g: Game) => JSON.stringify([...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition(), body.getAngle(), body.getLinearVelocity()]));

  it('plays out the same every time, also after an undo', () => {
    const play = (g: Attempt, line: Vec[]) => (g.drawShape(line), run(g, 1.2), g);
    const a = play(play(new Attempt(bare(farm)), [[5, 3]]), [[4, 4], [2, 4]]);
    const b = play(play(new Attempt(bare(farm)), [[5, 3]]), [[4, 4], [2, 4]]);
    expect(where(a)).toBe(where(b));
    const c = play(play(new Attempt(bare(farm)), [[5, 3]]), [[9, 9]]);
    const back = new Rewinder().undo(c)!;
    while (back.time < 1.2 - 1e-6) back.step();
    play(back, [[4, 4], [2, 4]]);
    run(back, a.time - back.time);
    expect(where(back)).toBe(where(a));
    expect(back.herd!.count).toEqual(a.herd!.count);
  });

  it('does without repaints once everybody is where they want to be', () => {
    const g = run(call(board(farm), 3), 8);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
    expect(where(run(g, 0.2))).toBe(where(run(g, 2)));
  });

  it('is cheap, also with ropes about', () => {
    const flock = [0, 1, 2, 3, 4].map((i) => sheep(2.6 + 1.4 * i, { id: `s${i}` }));
    let best = Infinity;
    for (let k = 0; k < 4; k++) {
      const g = board([dog(0.7), dog(9.3, { id: 'other', faces: 'left' }), ...flock], { inks: ['normal', 'rope'] });
      for (let i = 0; i < 6; i++) g.drawShape([[1 + i, 3], [1.6 + i, 3.5]]);
      const start = performance.now();
      run(g, 4);
      best = Math.min(best, (performance.now() - start) / 240);
    }
    expect(best).toBeLessThan(1);
  });

  it('tells hints which way round a line goes', () => {
    const marks = (level: LevelDef, line: Vec[]) => {
      const g = new Attempt(level);
      g.drawShape(line);
      return marksOf(g)[0];
    };
    const line: Vec[] = [[3, 4], [6, 4]];
    const turned = line.toReversed();
    expect(alike(marks(bare(farm), line), marks(bare(farm), turned))).toBe(false);
    expect(alike(marks(bare(farm), line), marks(bare(farm), line))).toBe(true);
    expect(alike(marks(bare([hen(4)]), line), marks(bare([hen(4)]), turned))).toBe(true);
  });
});

describe('making things with a herd', () => {
  it('goes into a link and comes out the same, with the sheep first in line for a goal', async () => {
    const level = { ...bare([{ ...CATALOG.dog.make(), id: 'dog', x: 2, y: 0.455 }, { ...CATALOG.sheep.make(), id: 'sheep', x: 5, y: 0.455, shies: 3.2 }]), zones: [{ id: 'pen', x: 8.5, y: 1, w: 3, h: 2 }] };
    expect(subjects(level, 'zone')[0].id).toBe('sheep');
    const back = decodeLevel(encodeLevel(level));
    if (!('level' in back)) throw new Error('not read');
    expect(back.level.pieces.map((p) => [p.shape.kind, p.herds, p.shies])).toEqual([['dog', 2.5, undefined], ['sheep', undefined, 3.2]]);
  });

  it('carries on in free play when something else is put there', () => {
    const level = bare([dog(1), sheep(4)], { free: true });
    const g = FreeGame.from({ level, lines: [] });
    g.go();
    g.drawShape([[6, 2]]);
    run(g, 0.8);
    const now = g.board();
    const next = g.changed({ now, next: { ...now, pieces: [...now.pieces, hen(9)] } });
    expect(next.herd!.dogs[0].order).toEqual(g.herd!.dogs[0].order);
    expect(next.herd!.dogs[0].pace).toBe(g.herd!.dogs[0].pace);
    run(next, 4);
    expect(at(next, 'dog').x).toBeCloseTo(6, 0);
  });

  it('is told to those who cannot see it', () => {
    expect(describeHerd(board([dog(), sheep(4)]).herd!)).toMatch(/sheepdog runs to wherever a line ends.*The sheep keeps/);
    expect(describeHerd(board([sheep(3), sheep(6, { id: 'two' })]).herd!)).toMatch(/^The 2 sheep keep/);
  });
});
