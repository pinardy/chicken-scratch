import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { starter } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { CRATE_LEVELS } from '../src/game/chapters/crates';
import { BURST_TIME, HEN, henDrop, type Crate } from '../src/game/crates';
import { Game } from '../src/game/engine';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

/** A dot dropped out of the way, just to start the clock. */
const DOT: Vec[] = [[0.3, 13.5]];
/** Too tough to break, so a test can read off how hard it was hit. */
const NEVER = 1000;

const crate = (y: number, breaks = NEVER, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'crate', shape: { kind: 'box', w: 1.4, h: 1 }, x: 5, y, breaks, fixed: true, ...extra,
});
const hen = (y: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y, skin: 'hen', ...extra });

/** A bare board that nothing can win. */
function board(pieces: PieceDef[], shape: Vec[] = DOT, extra: Partial<LevelDef> = {}): Game {
  const g = new Game({
    id: 'test', title: '', difficulty: 'easy', goal: '', hint: '', pieces,
    win: [{ type: 'above', a: 'drawn', y: 99 }], hold: 1, par: { time: 1, shapes: 1 }, ...extra,
  });
  expect(g.drawShape(shape)).toBe(true);
  return g;
}
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) g.step();
  return g;
};
const first = (g: Game): Crate => g.crates!.crates[0];
/** The hardest knock so far, in m/s. */
const knock = (g: Game, seconds = 3) => first(run(g, seconds)).worst * first(g).limit;
const broken = (g: Game, id = 'crate') => g.check({ type: 'broken', a: id });
const smashedAfter = (g: Game, seconds = 3, id = 'crate') => broken(run(g, seconds), id);
/** Steps up to and including the one that breaks the first crate: how fast `body` came down, and what it had left. */
function through(g: Game, body = g.drawn[0].body): [number, number] {
  let before = 0;
  for (let i = 0; i < 300; i++) {
    before = Math.max(before, -body.getLinearVelocity().y);
    g.step();
    if (first(g).brokenAt !== null) return [before, -body.getLinearVelocity().y];
  }
  throw new Error('it held');
}

describe('how much a crate can take', () => {
  it('is the drop of a hen, fixed or loose', () => {
    for (const fixed of [true, false]) {
      for (const breaks of [5, 8, 12]) {
        const drop = henDrop(breaks);
        const from = (h: number) => board([crate(0.5, breaks, { fixed }), hen(1.45 + h)]);
        expect(smashedAfter(from(drop * 0.93)), `${breaks} ${fixed}`).toBe(false);
        expect(smashedAfter(from(drop * 1.07)), `${breaks} ${fixed}`).toBe(true);
      }
    }
  });

  it('is weight times drop for everything else', () => {
    const shapes: Array<(y: number) => Vec[]> = [
      (y) => [[4.4, y + 0.08], [5.6, y + 0.08]],
      (y) => [[3.5, y + 0.08], [6.5, y + 0.08]],
      (y) => zigzag(4.5, 5.5, y + 0.08, y + 0.7, 5),
      (y) => zigzag(4.4, 5.6, y + 0.08, y + 1.1, 10),
    ];
    for (const make of shapes) {
      for (const h of [1.5, 4, 8]) {
        const g = board([crate(0.5)], make(1 + h));
        const work = (g.drawn[0].body.getMass() / HEN) * 20 * h;
        expect(knock(g) / Math.sqrt(work)).toBeCloseTo(1, 1);
      }
    }
  });

  it('tells a dot from a scribble far more than an egg does', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 0.35, skin: 'egg', fragile: NEVER };
    const onEgg = (shape: Vec[]) => run(board([egg], shape), 1).eggs!.eggs[0].worst;
    const line: Vec[] = [[4, 5], [6, 5]];
    const scribble = zigzag(4.3, 5.7, 5, 6.4, 20);
    // To an egg, more weight stops mattering early on. A crate goes on feeling it.
    expect(knock(board([crate(0.5)], scribble)) / knock(board([crate(0.5)], line))).toBeGreaterThan(2 * (onEgg(scribble) / onEgg(line)));
    expect(smashedAfter(board([crate(0.5, 5)], [[5, 13.8]]))).toBe(false);
    expect(smashedAfter(board([crate(0.5, 15)], scribble))).toBe(true);
  });

  it('is never reached by weight alone, however heavy', () => {
    const wall = (x: number): PieceDef => ({ id: `w${x}`, shape: { kind: 'box', w: 0.3, h: 6 }, x, y: 3, fixed: true });
    for (const fixed of [true, false]) {
      const g = board([crate(0.5, 0.5, { fixed }), wall(4), wall(6)], zigzag(4.3, 5.7, 1.15, 5, 40));
      expect(g.drawn[0].body.getMass()).toBeGreaterThan(13 * HEN);
      expect(smashedAfter(g, 10)).toBe(false);
      expect(g.isMoving()).toBe(false);
      expect(g.settledFor).toBeGreaterThan(1.4);
    }
  });

  it('is halved for springy things', () => {
    const shape = zigzag(4.5, 5.5, 5, 6, 8);
    expect(knock(board([crate(0.5)], shape, { ink: 'bouncy' })) / knock(board([crate(0.5)], shape))).toBeCloseTo(0.5, 1);
  });

  it('does not wear down', () => {
    // A hen that bounces on it for a long time, never quite hard enough.
    expect(smashedAfter(board([crate(0.5, 8), hen(1.45 + 2.8, { bounce: 0.9 })]), 15)).toBe(false);
  });

  it('counts for a crate that falls, by its own weight', () => {
    const drop = (h: number, density: number) => board([crate(0.5 + h, 8, { fixed: undefined, density })]);
    // 1.4 square metres: at this density it weighs exactly as much as a hen.
    const same = HEN / 1.4;
    expect(smashedAfter(drop(2.9, same))).toBe(false);
    expect(smashedAfter(drop(3.5, same))).toBe(true);
    expect(smashedAfter(drop(2.9, same * 1.4))).toBe(true);
  });

  it('is the same every time', () => {
    const play = () => {
      const g = run(board([crate(3, 6), crate(0.5, 9, { id: 'low', fixed: undefined })], zigzag(4.2, 5.2, 9, 10, 7)), 4);
      const p = g.drawn[0].body.getPosition();
      return [p.x, p.y, ...g.crates!.crates.map((c) => c.worst)];
    };
    expect(play()).toEqual(play());
  });
});

describe('a blow', () => {
  it('goes through what is lying on the crate', () => {
    const plank: PieceDef = { id: 'plank', shape: { kind: 'plank', w: 4, h: 0.2 }, x: 5, y: 1.1 };
    const shape = zigzag(4.5, 5.5, 6, 7, 10);
    expect(knock(board([crate(0.5), plank], shape)) / knock(board([crate(0.5)], shape))).toBeGreaterThan(0.85);
    // A light tap on something heavy is still a light tap.
    const lump: PieceDef = { id: 'lump', shape: { kind: 'box', w: 2, h: 2 }, x: 5, y: 2, density: 3 };
    expect(smashedAfter(board([crate(0.5, 5), lump], [[5, 13.5]]))).toBe(false);
  });

  it('goes through a tough crate into a flimsy one under it, but not through one that breaks', () => {
    const shape = zigzag(4.5, 5.5, 7, 8, 10);
    const tough = run(board([crate(0.5, 5, { id: 'under' }), crate(1.5, 40, { fixed: undefined })], shape), 3);
    expect([broken(tough, 'under'), broken(tough)]).toEqual([true, false]);
    const g = board([crate(0.5, 5, { id: 'under' }), crate(1.5, 5, { fixed: undefined })], shape);
    while (!broken(g)) g.step();
    expect(broken(g, 'under')).toBe(false);
  });

  it('leaves the thing that dealt it part of its speed: at least about half, and more the harder it hit', () => {
    const kept = (breaks: number) => {
      const [before, after] = through(board([crate(0.5, breaks)], zigzag(4.5, 5.5, 7, 8, 10)));
      return after / before;
    };
    const full = knock(board([crate(0.5)], zigzag(4.5, 5.5, 7, 8, 10)));
    const [just, half, easily] = [kept(full * 0.98), kept(full * 0.5), kept(full * 0.2)];
    expect(just).toBeGreaterThan(0.45);
    expect(just).toBeLessThan(0.65);
    expect(half).toBeGreaterThan(just + 0.2);
    expect(easily).toBeGreaterThan(0.95);
    expect(easily).toBeLessThan(1.02);
  });

  it('can bring down one crate after another', () => {
    const at = [7.5, 5.5, 3.5, 1.5];
    const g = run(board(at.map((y, i) => crate(y, 6, { id: `c${i}` })), zigzag(4.5, 5.5, 10, 11, 8)), 4);
    const when = g.crates!.crates.map((c) => c.brokenAt!);
    expect(when).toEqual([...when].sort((a, b) => a - b));
    expect(new Set(when).size).toBe(4);
    expect(g.crates!.smashed).toBe(4);
    expect(g.status).toBe('running');
  });
});

describe('a smashed crate', () => {
  it('drops whatever was on it, wakes the neighbours, and lets the board settle', () => {
    const top: PieceDef = { id: 'bale', shape: { kind: 'box', w: 0.5, h: 0.5 }, x: 4.6, y: 4.75, skin: 'hay' };
    const g = board([crate(4, 8), top]);
    run(g, 3);
    expect(g.body('bale')!.isAwake()).toBe(false);
    g.drawShape(zigzag(5.2, 5.6, 9, 11, 14));
    run(g, 5);
    expect(broken(g)).toBe(true);
    expect(g.body('bale')!.getPosition().y).toBeLessThan(2);
    expect(g.isMoving()).toBe(false);
    expect(g.crates!.bursting).toBe(false);
    expect(BURST_TIME).toBeLessThan(1);
  });

  it('is out of reach of wind and water', () => {
    const fan: PieceDef = { id: 'fan', shape: { kind: 'box', w: 0.5, h: 1.2 }, x: 0.5, y: 0.9, fixed: true, wind: { reach: 6, push: 5 } };
    const windy = board([crate(0.5, 6, { fixed: undefined }), fan], zigzag(4.5, 5.5, 9, 10, 8));
    const wet = board([crate(1.4, 6, { fixed: undefined, density: 0.5 })], zigzag(4.5, 5.5, 9, 10, 8), { water: [{ x: 5, y: 0, w: 5, h: 1.5 }] });
    for (const g of [windy, wet]) {
      while (!broken(g) && g.time < 5) g.step();
      expect(broken(g)).toBe(true);
      const { x, y } = g.body('crate')!.getPosition();
      const [x0, y0] = [x, y];
      run(g, 12);
      expect([g.body('crate')!.getPosition().x, g.body('crate')!.getPosition().y]).toEqual([x0, y0]);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('can be drawn through, and a whole one cannot', () => {
    const g = board([crate(5, 6)]);
    expect(g.beginStroke([5, 5])).toBe(false);
    expect(g.drawShape([[3, 5], [7, 5]])).toBe(false);
    g.drawShape(zigzag(4.5, 5.5, 9, 10, 8));
    expect(smashedAfter(g)).toBe(true);
    expect(g.drawShape([[3, 5], [7, 5]])).toBe(true);
  });

  it('is nowhere and touches nothing: only "broken" is true of it', () => {
    const zones = [{ id: 'here', x: 5, y: 0.5, w: 3, h: 3 }];
    const g = board([crate(0.5, 6, { fixed: undefined })], zigzag(4.5, 5.5, 9, 10, 8), { zones });
    const facts = () => [
      g.check({ type: 'touch', a: 'crate', b: 'floor' }),
      g.check({ type: 'inZone', a: 'crate', zone: 'here' }),
      g.check({ type: 'above', a: 'crate', y: 0 }),
      g.check({ type: 'below', a: 'crate', y: 9 }),
      g.check({ type: 'tilted', a: 'crate', min: 0 }),
    ];
    run(g, 0.2);
    expect([...facts(), broken(g)]).toEqual([true, true, true, true, true, false]);
    run(g, 3);
    expect([...facts(), broken(g)]).toEqual([false, false, false, false, false, true]);
  });

  it('can be what wins or loses a level', () => {
    const shape = zigzag(4.5, 5.5, 9, 10, 8);
    expect(run(board([crate(0.5, 6)], shape, { win: [{ type: 'broken', a: 'crate' }], hold: 0 }), 3).status).toBe('won');
    expect(run(board([crate(0.5, 6)], shape, { lose: [{ type: 'broken', a: 'crate' }] }), 3).status).toBe('lost');
  });

  it('never takes the board from under a broken egg', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 5, skin: 'egg', fragile: 5 };
    const play = (breaks: number) => run(board([crate(0.5, breaks), egg], zigzag(4.5, 5.5, 9, 10, 8)), 4);
    // The egg is the first to land. The scribble after it would smash either crate.
    const holds = play(9);
    expect([holds.status, broken(holds)]).toEqual(['lost', false]);
    expect(holds.eggs!.spill!.on === holds.body('crate')).toBe(true);
    // When the egg takes the crate with it, the mess goes on down to the floor.
    const gives = play(6);
    expect([gives.status, broken(gives)]).toEqual(['lost', true]);
    expect(gives.eggs!.spill!.on === gives.body('floor')).toBe(true);
  });
});

describe('crates in the editor', () => {
  const base = starter(7);
  const make = (extra: object) => cleanLevel({ ...base, pieces: [...base.pieces, { id: 'c', shape: { kind: 'box', w: 1, h: 1 }, x: 8, y: 9, ...extra }], win: [{ type: 'broken', a: 'c' }] });

  it('can be a goal, and go in a link', () => {
    const level = make({ breaks: 7.5 })!;
    expect(level.win).toEqual([{ type: 'broken', a: 'c' }]);
    const back = decodeLevel(encodeLevel({ ...level, lose: [{ type: 'not', cond: { type: 'broken', a: 'c' } }] }));
    expect(back.ok && back.level.win).toEqual([{ type: 'broken', a: 'p3' }]);
    expect(back.ok && back.level.lose).toEqual([{ type: 'not', cond: { type: 'broken', a: 'p3' } }]);
  });

  it('are the only things that can be smashed', () => {
    expect(make({})).toBeNull();
    expect(make({ shape: { kind: 'ball', r: 0.4 }, breaks: 5 })).toBeNull();
    // One or the other: an egg ends the attempt and a crate doesn't.
    expect(make({ fragile: 5, breaks: 5 })).toBeNull();
  });
});

describe('crate levels', () => {
  it('need their crates to break', () => {
    for (const level of CRATE_LEVELS) {
      const solid = { ...level, pieces: level.pieces.map(({ breaks: _, ...p }) => p) };
      expect(replay(solid, SOLUTIONS[level.id], 15).game.status, level.id).not.toBe('won');
    }
  });

  it('need no Crates at all when nothing breaks', () => {
    expect(board([crate(0.5, NEVER, { breaks: undefined })]).crates).toBeNull();
  });
});
