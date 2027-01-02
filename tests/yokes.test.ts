import { describe, expect, it } from 'vitest';
import { aboutParts, introOfParts } from '../src/components/partNotes';
import { CATALOG } from '../src/editor/catalog';
import { NUM } from '../src/editor/limits';
import { cleanLevel } from '../src/editor/validate';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import type { Game } from '../src/game/engine';
import { dist } from '../src/game/geometry';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { SMOULDER } from '../src/game/yokes';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const hen = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const slab = (id: string, x: number, y: number, w: number, h = 0.3, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const tie = (length: number, over = false) => ({ yoke: { to: 'b', length, ...(over && { over }) } });
const DOT: Vec[] = [[9.6, 0.13]];
const at = (g: Game, id: string): Vec => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const apart = (g: Game) => dist(at(g, 'a'), at(g, 'b'));
const string = (g: Game) => g.yokes!.yokes[0];

function start(pieces: PieceDef[], level?: Partial<LevelDef>, line: Vec[] = DOT): Game {
  const g = board(pieces, level);
  expect(g.drawShape(line)).toBe(true);
  return g;
}

/** One hangs over the end of a ledge and the other stands on it. */
const LEDGE = [slab('ledge', 2, 9, 4), hen('a', 4.5, 9.6), hen('b', 1, 9.6)];
/** Two of them, one on either side of a high beam. */
const pair = (heavy = 1, length = 9) => [slab('beam', 5, 10.5, 2.6), hen('a', 3.67, 7.5, { ...tie(length, true), ...(heavy !== 1 && { density: heavy }) }), hen('b', 6.33, 7.5)];

describe('a string between two hens', () => {
  it('is only there on levels that have one', () => {
    expect(board([hen('a', 2, 2), hen('b', 4, 2)]).yokes).toBeNull();
    expect(board([hen('a', 2, 2, tie(3)), hen('b', 4, 2)]).yokes!.yokes).toHaveLength(1);
    // Not to herself, to nobody, or to something else.
    for (const to of ['a', 'nobody', 'box']) expect(board([hen('a', 2, 2, { yoke: { to, length: 3 } }), slab('box', 5, 2, 1)]).yokes!.yokes).toHaveLength(0);
  });

  it('gives until it runs out, and then it gives no more', () => {
    const falls = (length: number) => {
      const g = start([slab('shelf', 2, 9, 2), slab('wall', 2.85, 9.4, 0.3, 0.5), hen('b', 2, 9.6), hen('a', 3.6, 9.6, tie(length))]);
      let most = 0;
      run(g, 5, () => (most = Math.max(most, g.yokes!.yokes[0].joint!.span())));
      return { most, left: length - most };
    };
    for (const length of [2.5, 4, 6]) {
      const { most, left } = falls(length);
      expect(most).toBeLessThan(length + 0.06);
      expect(left).toBeLessThan(0.02);
    }
  });

  it('takes the other one along, and without it she stays where she is', () => {
    const tied = LEDGE.map((p) => (p.id === 'a' ? { ...p, ...tie(4.2) } : p));
    const g = run(start(tied), 6);
    expect(at(g, 'b')[1]).toBeLessThan(1);
    expect(g.yokes!.count.yokeTugs).toBeGreaterThan(0);
    expect(at(run(start(LEDGE), 6), 'b')).toEqual([1, expect.closeTo(9.6, 1)]);
  });

  it('is as long as it has to be at the start, if it was made too short', () => {
    const g = board([hen('a', 1, 0.45, tie(2)), hen('b', 7, 0.45)]);
    g.yokes!.pathOf(string(g));
    expect(string(g).length).toBeCloseTo(6, 3);
  });

  it('hangs over a beam with one of them on either side, and alike they stay as they are', () => {
    const g = start(pair());
    const from = [at(g, 'a')[1], at(g, 'b')[1]];
    run(g, 6);
    expect(Math.abs(at(g, 'a')[1] - from[0])).toBeLessThan(0.3);
    expect(Math.abs(at(g, 'b')[1] - from[1])).toBeLessThan(0.3);
    expect(string(g).bends.length).toBeGreaterThan(1);
    // And then there is nothing left to wait for.
    expect(g.isMoving()).toBe(false);
  });

  it('rubs on the beam, just enough for next to no difference to stay one', () => {
    const sunk = (heavy: number) => 7.5 - at(run(start(pair(heavy)), 5), 'a')[1];
    expect(Math.abs(sunk(1.06))).toBeLessThan(0.1);
    expect(sunk(1.15)).toBeGreaterThan(2);
  });

  it('lets the heavier one down, and the other up', () => {
    const g = run(start(pair(1.5)), 1.5);
    expect(at(g, 'a')[1]).toBeLessThan(6.5);
    expect(at(g, 'b')[1]).toBeGreaterThan(8.5);
    // Without `over` it runs straight from the one to the other, under the beam, and they both fall.
    const under = run(start(pair().map((p) => (p.yoke ? { ...p, yoke: { to: 'b', length: 9 } } : p))), 3);
    expect(Math.max(at(under, 'a')[1], at(under, 'b')[1])).toBeLessThan(1);
  });

  it('is caught on a post, and on a line that is drawn under it', () => {
    const fall = (more: PieceDef[], line: Vec[] = DOT) => run(start([hen('a', 3.6, 9, tie(5)), hen('b', 6.4, 9), ...more], {}, line), 5);
    const post = fall([slab('post', 5, 3, 0.6, 6)]);
    expect(Math.min(at(post, 'a')[1], at(post, 'b')[1])).toBeGreaterThan(2);
    expect(at(post, 'a')[0]).toBeLessThan(5);
    expect(at(post, 'b')[0]).toBeGreaterThan(5);
    // A bridge between two posts that stop short of it.
    const line = fall([slab('l', 4.4, 2.5, 0.3, 5), slab('r', 5.6, 2.5, 0.3, 5)], [[4.3, 5.3], [5.7, 5.3]]);
    expect(string(line).bends.some((b) => line.drawn[0].body === b.body)).toBe(true);
    const none = fall([]);
    expect(Math.max(at(none, 'a')[1], at(none, 'b')[1])).toBeLessThan(0.6);
  });

  it('runs in front of a line that is drawn across it', () => {
    const g = start([slab('left', 1.5, 5, 2), slab('right', 7.5, 5, 2), hen('a', 1.5, 5.6, tie(6)), hen('b', 7.5, 5.6)], {}, [[4.5, 7], [4.5, 4.2]]);
    run(g, 2);
    expect(at(g, 'a')[0]).toBeCloseTo(1.5, 1);
    expect(at(g, 'b')[0]).toBeCloseTo(7.5, 1);
    expect(g.drawn[0].body.getPosition().y).toBeLessThan(2.5);
  });

  it('lets other birds through', () => {
    const g = start([slab('left', 1.5, 5, 2), slab('right', 7.5, 5, 2), hen('a', 1.5, 5.6, tie(6)), hen('b', 7.5, 5.6), hen('c', 4.5, 8)]);
    run(g, 3);
    expect(at(g, 'c')[1]).toBeLessThan(0.6);
    expect(at(g, 'b')[0]).toBeCloseTo(7.5, 1);
  });

  it('holds still when one of them is whistled at, and the other hangs from her', () => {
    const g = start([hen('a', 5, 11, tie(2)), hen('b', 5, 10)], { whistles: 1 });
    run(g, 0.3);
    const y = at(g, 'a')[1];
    expect(g.whistle(at(g, 'a'))).toBe(true);
    run(g, 2.5);
    expect(at(g, 'a')[1]).toBeCloseTo(y, 2);
    expect(y - at(g, 'b')[1]).toBeGreaterThan(1.9);
    expect(y - at(g, 'b')[1]).toBeLessThan(2.06);
    run(g, 3);
    expect(Math.max(at(g, 'a')[1], at(g, 'b')[1])).toBeLessThan(1.5);
  });

  it('pulls both ways in an upside-down zone: one falls up, the other down, and alike they hang between', () => {
    const g = start([hen('a', 5, 9, tie(5)), hen('b', 5, 5)], { upside: [{ x: 0, y: 7, w: 10, h: 7 }] });
    run(g, 4);
    expect(apart(g)).toBeCloseTo(5, 1);
    expect(at(g, 'a')[1]).toBeGreaterThan(8);
    expect(at(g, 'b')[1]).toBeGreaterThan(3);
  });
});

describe('the end of a string', () => {
  const shelf = (more: PieceDef[] = []) => [slab('left', 1.5, 5, 2), slab('right', 7.5, 5, 2), hen('a', 1.5, 5.6, tie(6.2)), hen('b', 7.5, 5.6), ...more];

  it('comes with the knife, and with scissors', () => {
    const g = start(pair(), { knives: 1 });
    run(g, 0.5);
    expect(g.cut([3, 9], [4.3, 9])).toBe(true);
    expect(string(g).parted!.at[1]).toBeCloseTo(9, 1);
    expect(g.yokes!.count.yokesParted).toBe(1);
    run(g, 3);
    expect(Math.max(at(g, 'a')[1], at(g, 'b')[1])).toBeLessThan(0.6);
    // And a cut that misses costs nothing.
    const missed = start(pair(), { knives: 1 });
    run(missed, 0.5);
    expect(missed.cut([1, 9], [2, 9])).toBe(false);

    const snips: PieceDef = { ...CATALOG.snips.make(), id: 'snips', x: 4.5, y: 5.6, angle: 90 };
    const snipped = start(shelf([snips]));
    run(snipped, 2);
    expect(string(snipped).parted).not.toBeNull();
    expect(string(run(start(shelf()), 2)).parted).toBeNull();
  });

  it('comes with fire, after a moment', () => {
    const fire: PieceDef = { ...CATALOG.fire.make(), id: 'fire', x: 4.5, y: 5.5, fixed: true };
    const g = start(shelf([fire]));
    let lit = 0;
    run(g, 3, () => (lit ||= string(g).lit ? g.time : 0));
    expect(lit).toBeGreaterThan(0);
    expect(string(g).parted!.time - lit).toBeCloseTo(SMOULDER, 1);
    expect(g.isMoving()).toBe(false);
  });
});

describe('who is tied to somebody', () => {
  it('doesn\u2019t fit down a burrow', () => {
    const holes = (tied: boolean): PieceDef[] => [
      { ...CATALOG.burrow.make(), id: 'in', x: 3, y: 0.3, burrow: { to: 'out' } },
      { ...CATALOG.burrow.make(), id: 'out', x: 8, y: 0.3 },
      hen('a', 3, 2, tied ? tie(3) : {}),
      hen('b', 1.5, 0.45),
    ];
    const ends = (tied: boolean) => at(run(start(holes(tied)), 4), 'a')[0];
    expect(ends(false)).toBeGreaterThan(6);
    expect(ends(true)).toBeLessThan(5);
  });
});

describe('an attempt with a string', () => {
  const level = LEVELS.find((l) => l.id === 'yoke-boss')!;

  it('plays again just as it went, and undo takes back the cut', () => {
    const a = new Attempt(level);
    const states: string[] = [];
    const where = (g: Game) => g.pieces.map(({ body }) => `${body.getPosition().x},${body.getPosition().y},${body.getAngle()}`).join(' ');
    a.inkPick = 'normal';
    a.drawShape(SOLUTIONS[level.id][0].points);
    for (let i = 0; i < 90; i++) a.step();
    states.push(where(a));
    expect(a.cut([5.3, 9], [6.5, 9])).toBe(true);
    for (let i = 0; i < 60; i++) a.step();
    expect(a.yokes!.count.yokesParted).toBe(1);
    const back = new Rewinder().undo(a)!;
    expect(where(back)).toBe(states[0]);
    expect(back.yokes!.count.yokesParted).toBe(0);
    for (const id of ['yoke-first', 'yoke-prop', 'yoke-crane']) {
      const l = LEVELS.find((x) => x.id === id)!;
      const [one, two] = [0, 1].map(() => where(replay(l, SOLUTIONS[id], 15).game));
      expect(one).toBe(two);
    }
  });

  it('can be told from a link, thrown over the top or not', () => {
    for (const over of [false, true]) {
      const made = cleanLevel({ ...bare(pair(1, 7.3)), win: [{ type: 'touch', a: 'a', b: 'floor' }], pieces: pair(1, 7.3).map((p) => (p.yoke ? { ...p, yoke: { to: 'b', length: 7.3, ...(over && { over }) } } : p)) })!;
      const read = (decodeLevel(encodeLevel(made)) as { level: LevelDef }).level;
      expect(read.pieces.find((p) => p.yoke)!.yoke).toMatchObject({ length: 7.3, ...(over && { over }) });
      expect('over' in read.pieces.find((p) => p.yoke)!.yoke!).toBe(over);
    }
    expect(NUM.yokeLength.max).toBe(12);
  });

  it('is said in words, over the board and to who can\u2019t see it', () => {
    const l = bare(pair());
    expect(introOfParts(l)).toContain('the other has to follow');
    expect(aboutParts(board(pair())).filter(Boolean).join(' ')).toContain('tied together with a string');
  });

  it('costs little, over a beam and among all sorts of things', () => {
    const watch = stopwatch();
    for (let i = 0; i < 5; i++) {
      const g = start([...pair(1.2), ...Array.from({ length: 12 }, (_, k): PieceDef => ({ id: `c${k}`, shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 1 + (k % 6) * 1.5, y: 1 + 2 * Math.floor(k / 6), skin: 'hay' }))]);
      watch.time(() => run(g, 2));
    }
    // 120 steps.
    expect(watch.best).toBeLessThan(60);
    for (const seed of [3, 8, 13]) expect(tumble(seed, 6)).toBe(tumble(seed, 6));
  });
});
