import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { CATALOG } from '../src/editor/catalog';
import { keepOnBoard } from '../src/editor/ops';
import { boundsOf, distanceTo } from '../src/editor/shapes';
import { gameSounds } from '../src/components/gameSounds';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import { HOTAIR_LEVELS } from '../src/game/chapters/hotair';
import type { Game } from '../src/game/engine';
import { HOVER, TOUCH, airshipPlan, describeAirships } from '../src/game/hotair';
import { Playback } from '../src/game/playback';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble } from './jumble';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const campfire = (x: number, y = 0.2, id = 'fire'): PieceDef => box(id, x, y, 0.8, 0.4, { fire: true });
const ship = (x = 5, y = 0.5, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'ship', shape: { kind: 'cup', w: 1.6, h: 1, t: 0.16 }, x, y, soars: { lift: 6, cools: 4 }, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
/** A balloon on two posts, right over a campfire. */
const over = (x = 5, more: Partial<PieceDef> = {}): PieceDef[] => [campfire(x), box('post1', x - 0.7, 0.35, 0.3, 0.7), box('post2', x + 0.7, 0.35, 0.3, 0.7), ship(x, 1.21, more)];

/** Something out of the way, so that things begin to move. */
const going = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game => {
  const g = board(pieces, extra);
  g.status = 'running';
  return g;
};
const at = (g: Game, id = 'ship') => g.body(id)!.getPosition();
const one = (g: Game) => g.airships!.ships[0];
/** The highest it gets in so many seconds. */
const peak = (g: Game, seconds: number, id = 'ship'): number => {
  let top = -Infinity;
  run(g, seconds, () => (top = Math.max(top, at(g, id).y)));
  return top;
};
const settled = (g: Game, seconds: number) => {
  run(g, seconds);
  expect(g.isMoving()).toBe(false);
  return g;
};

describe('what heats a balloon', () => {
  it('is only looked at on boards that have one', () => {
    expect(board().airships).toBeNull();
    expect(board([ship()]).airships!.ships).toHaveLength(1);
  });

  it('is nothing at all without a fire', () => {
    const g = settled(going([ship(), campfire(9)]), 5);
    expect(at(g).y).toBeLessThan(0.6);
    expect(one(g).heat).toBe(0);
  });

  it('is a line that burns in its tray', () => {
    const g = board([campfire(2.6), ship(), hen(5, 1.12)]);
    expect(g.drawShape([[2.6, 0.6], [4, 2.75], [5.6, 2.75]])).toBe(true);
    expect(peak(g, 12, 'hen')).toBeGreaterThan(4);
    expect(g.status).toBe('running');
    // And back down to where it came from.
    settled(g, 10);
    expect(at(g).y).toBeLessThan(0.6);
  });

  it('is more of it for longer', () => {
    const top = (line: Vec[]) => {
      const g = board([box('post', 8.9, 0.9, 0.5, 1.8), campfire(8.9, 2), ship(5, 0.5, { soars: { lift: 10, cools: 1 } })]);
      expect(g.drawShape(line)).toBe(true);
      return peak(g, 14);
    };
    const short = top([[8.8, 2.5], [5.2, 2.5]]);
    const long = top([[8.8, 2.5], [4.4, 2.5], [5.6, 2.75], [4.4, 3]]);
    expect(short).toBeGreaterThan(3);
    expect(long).toBeGreaterThan(short + 2);
  });

  it('is a fire below the basket, as far down as TOUCH', () => {
    const heat = (gap: number) => {
      const y = 0.4 + 0.25 + gap + 0.5;
      const g = going([campfire(5), box('l', 4.15, (y - 0.5) / 2, 0.25, y - 0.5), box('r', 5.85, (y - 0.5) / 2, 0.25, y - 0.5), ship(5, y)]);
      run(g, 1.5);
      return one(g).heat;
    };
    expect(heat(TOUCH - 0.2)).toBeGreaterThan(0.5);
    expect(heat(TOUCH + 0.4)).toBe(0);
    expect(heat(HOVER + 0.2)).toBe(0);
  });

  it('is not a fire beside it, or one with a lid on', () => {
    expect(peak(going([...over(5).slice(1), campfire(7.4)]), 4)).toBeLessThan(1.3);
    expect(peak(going([...over(), box('lid', 5, 0.55, 1, 0.1)]), 4)).toBeLessThan(1.3);
    expect(peak(going(over()), 4)).toBeGreaterThan(4);
  });
});

describe('how it flies', () => {
  it('goes up the faster the less there is in it, and not at all with too much', () => {
    const [empty, light, full] = [[], [hen(5, 1.8)], [hen(5, 1.8, { density: 2.2 })]].map((load) => peak(going([...over(), ...load]), 3));
    expect(empty).toBeGreaterThan(light + 0.8);
    expect(light).toBeGreaterThan(2.5);
    expect(full).toBeLessThan(1.3);
  });

  it('carries exactly as much line as it says', () => {
    // A block of the same weight as so many metres of plain line.
    const load = (metres: number): PieceDef => box('load', 5, 1.2, 0.8, 0.5, { fixed: false, density: (metres * 0.16) / 0.4 });
    const rises = (metres: number) => peak(going([...over(), load(metres)]), 4) > 1.5;
    expect(rises(5.5)).toBe(true);
    expect(rises(6.5)).toBe(false);
  });

  it('comes to hang still over a campfire', () => {
    const g = settled(going([...over(), hen(5, 1.8)]), 16);
    expect(at(g).y).toBeGreaterThan(1.6);
    expect(at(g).y).toBeLessThan(3);
    expect(at(g, 'hen').y).toBeGreaterThan(1.6);
  });

  it('comes to rest under a ceiling, and comes down from it', () => {
    const g = going([...over(), hen(5, 1.8), box('roof', 5, 8, 9, 0.3)]);
    const top = airshipPlan(ship()).top;
    expect(peak(g, 6)).toBeLessThan(8 - 0.15 - top + 0.05);
    settled(g, 10);
    expect(at(g).y).toBeLessThan(3);
  });

  it('stays upright, whatever leans on it', () => {
    let most = 0;
    const g = going([...over(), hen(5, 1.8), box('fan', 0.35, 6, 0.7, 2.4, { wind: { reach: 9, push: 6 } })]);
    run(g, 12, () => (most = Math.max(most, Math.abs(g.body('ship')!.getAngle()))));
    expect(most).toBeLessThan(0.35);
    // The wind took it along.
    expect(at(g).x).toBeGreaterThan(7);
    expect(at(g, 'hen').x).toBeGreaterThan(7);
  });

  it('lands softly enough for an egg', () => {
    const g = going([...over(), hen(5, 1.6, { shape: { kind: 'ball', r: 0.35 }, skin: 'egg', fragile: 4 }), box('fan', 0.35, 6, 0.7, 2.4, { wind: { reach: 9, push: 6 } })]);
    run(g, 16);
    expect(at(g).x).toBeGreaterThan(7);
    expect(at(g).y).toBeLessThan(0.6);
    expect(g.eggs!.spill).toBeFalsy();
    expect(g.status).toBe('running');
  });

  it('goes up from where things fall: on the moon, upside down and on a planet', () => {
    expect(peak(going([...over(), hen(5, 1.8)], { moon: true }), 10)).toBeGreaterThan(4);
    const head = going([campfire(5, 13.8), box('l', 4.3, 13.65, 0.3, 0.7), box('r', 5.7, 13.65, 0.3, 0.7), ship(5, 12.79, { angle: 180 })], { upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    let low = 14;
    run(head, 5, () => (low = Math.min(low, at(head).y)));
    expect(low).toBeLessThan(10);
    const world: PieceDef = { id: 'world', shape: { kind: 'ball', r: 1.3 }, x: 1.5, y: 7, fixed: true, planet: { reach: 5, pull: 10 } };
    const g = going([world, box('fire', 3, 7, 0.4, 0.8, { fire: true }), ship(4, 7, { angle: -90 })]);
    let far = 0;
    run(g, 4, () => (far = Math.max(far, at(g).x)));
    expect(far).toBeGreaterThan(5.5);
  });
});

describe('what puts it out', () => {
  it('water over the tray', () => {
    const dry = peak(going([...over(), hen(5, 1.8)]), 6);
    const wet = peak(going([...over(), hen(5, 1.8)], { water: [{ x: 0, y: 4.5, w: 10, h: 2 }] }), 6);
    expect(dry).toBeGreaterThan(5);
    expect(wet).toBeLessThan(4.5);
  });

  it('a watering can', () => {
    const g = going([ship(5, 0.5), { ...CATALOG.can.make(), id: 'can', x: 5.6, y: 6.5, angle: -120 }]);
    one(g).heat = 1;
    run(g, 1.5);
    const plain = going([ship(5, 0.5)]);
    one(plain).heat = 1;
    run(plain, 1.5);
    expect(one(g).heat).toBeLessThan(one(plain).heat - 0.1);
  });

  it('time', () => {
    const left = (cools: number) => {
      const g = going([ship(5, 0.5, { soars: { lift: 1, cools } })]);
      one(g).heat = 1;
      return run(g, 2) && one(g).heat;
    };
    expect(left(4)).toBeCloseTo(0.5, 1);
    expect(left(1)).toBe(0);
    expect(left(0)).toBe(0);
  });
});

describe('a balloon and the rest of the farm', () => {
  it('sends her up in smoke if the fire gets to the hen', () => {
    const g = board([campfire(2.9), ship(), hen(5, 0.64)]);
    expect(g.drawShape([[2.9, 0.65], [4.1, 1.4], [5.9, 1.4]])).toBe(true);
    run(g, 8);
    expect(g.status).toBe('lost');
  });

  it('is too much for a mushroom, a crow and a bubble', () => {
    const g = going([ship(5, 2.5), { ...CATALOG.mushroom.make(), id: 'shroom', x: 5, y: 0.4 }, { ...CATALOG.crow.make(), id: 'crow', x: 1.2, y: 6, drops: [8, 2] }, { ...CATALOG.wand.make(), id: 'wand', x: 7, y: 3 }]);
    const mass = g.body('ship')!.getMass();
    run(g, 8);
    expect(g.body('ship')!.getMass()).toBeCloseTo(mass, 6);
    expect(Math.abs(at(g).x - 5)).toBeLessThan(0.8);
  });

  it('floats when it comes down on a pond', () => {
    const g = settled(going([ship(5, 5), hen(5, 5.62)], { water: [{ x: 0, y: 0, w: 10, h: 2 }] }), 12);
    expect(at(g).y).toBeGreaterThan(1.4);
    expect(Math.abs(g.body('ship')!.getAngle())).toBeLessThan(0.2);
  });

  it('can be weighed down with a line, and tied down with a rope', () => {
    const tied = board([...over(), box('peg', 2.6, 1.2, 0.3, 0.3)], { inks: ['rope'] });
    expect(tied.drawShape([[2.78, 1.2], [4.1, 1.2]])).toBe(true);
    const free = going(over());
    expect(peak(tied, 5)).toBeLessThan(peak(free, 5) - 1);
  });
});

describe('getting on', () => {
  const level = bare([campfire(2.6), ship(), hen(5, 1.12)]);
  const fuse: Vec[] = [[2.6, 0.6], [4, 2.75], [5.6, 2.75]];
  const state = (g: Game) => [at(g).x, at(g).y, g.body('ship')!.getAngle(), one(g).heat, one(g).drive, at(g, 'hen').x, at(g, 'hen').y];

  it('is where it was after an undo in mid-air', () => {
    const plain = new Attempt(level);
    plain.drawShape(fuse);
    run(plain, 6.5);
    const before = state(plain);
    expect(before[1]).toBeGreaterThan(1.5);
    const played = new Attempt(level);
    played.drawShape(fuse);
    run(played, 6.5);
    played.drawShape([[8, 1], [9, 1]]);
    run(played, 1);
    const back = new Rewinder().undo(played)!;
    expect(state(back)).toEqual(before);
    back.waiting = false;
    expect(state(run(back, 4))).toEqual(state(run(plain, 4)));
  });

  it('plays back just as it went', () => {
    const l = HOTAIR_LEVELS[4];
    const played = new Attempt(l);
    for (const s of SOLUTIONS[l.id]) played.drawShape(s.points);
    for (let i = 0; i < 1200 && played.status === 'running'; i++) played.step();
    expect(played.status).toBe('won');
    const again = new Playback(played);
    for (let i = 0; i < 2400 && again.status !== 'won'; i++) again.advance(1 / 60);
    expect(again.status).toBe('won');
    expect(again.time).toBe(played.time);
  });

  it('can be heard, and put into words', () => {
    const g = going([...over(), hen(5, 1.8)]);
    expect(() => run(g, 8, gameSounds(g))).not.toThrow();
    expect(g.airships!.count).toEqual({ heatUps: 1, coolDowns: 1 });
    expect(describeAirships(g.airships!)).toMatch(/^A hot-air balloon goes up while there is fire .* 6 metres of line weighs\./);
  });

  it('flies on when a free board is changed', () => {
    const start = FreeGame.from({ level: { ...blank(1), pieces: over() }, lines: [] });
    start.go();
    run(start, 1.5);
    const heat = start.airships!.ships[0].heat;
    expect(heat).toBeGreaterThan(0.5);
    const now = start.board();
    const next = start.changed({ now, next: putIn(now, 'shelf', [1.5, 9])!.level });
    expect(next.airships!.ships[0].heat).toBeCloseTo(heat, 6);
    expect(peak(next, 2)).toBeGreaterThan(2);
  });

  it('survives a jumble', () => {
    let some = 0;
    for (let seed = 0; seed < 60; seed++) {
      const { level: extra, pieces, shapes } = jumble(seed);
      if (!pieces.some((p) => p.soars)) continue;
      some++;
      const g = board(pieces, extra);
      for (let i = 0; i < 480; i++) {
        for (const s of shapes) if (Math.round(s.at * 60) === i) {
          g.inkPick = s.ink;
          g.drawShape(s.points);
        }
        g.step();
        for (const { body } of g.airships!.ships) expect(Number.isFinite(body.getPosition().x + body.getPosition().y + body.getAngle()), `seed ${seed}`).toBe(true);
      }
    }
    expect(some).toBeGreaterThan(3);
  }, 60000);

  it('costs next to nothing', () => {
    const watch = stopwatch();
    for (let i = 0; i < 4; i++) {
      const g = going([over(1.6), over(5), over(8.4)].flatMap((p, k) => p.map((q) => ({ ...q, id: q.id + k }))).concat(box('roof', 5, 6.4, 10, 0.3)));
      watch.time(() => run(g, 5));
    }
    expect(watch.best / 300).toBeLessThan(0.3);
  });
});

describe('the workshop', () => {
  it('knows how tall it is', () => {
    const def = ship();
    const { half, top } = airshipPlan(def);
    const b = boundsOf(def);
    expect(b.y1 - b.y0).toBeCloseTo(0.5 + top, 6);
    expect(b.x1 - b.x0).toBeCloseTo(2 * half * 0.98, 6);
    expect(keepOnBoard(def, 5, 20)[1]).toBeCloseTo(14 - top, 6);
    // It can be picked up by the cloth as well, but not by thin air.
    expect(distanceTo(def, [5, 0.5 + top - 0.3])).toBe(0);
    expect(distanceTo(def, [5, 0.2])).toBe(0);
    expect(distanceTo(def, [7, 1])).toBeGreaterThan(0.5);
  });

  it('puts it in a link and gets it back', () => {
    const level = { ...bare([ship(5, 0.5, { soars: { lift: 7.5, cools: 2.5 } })]), id: 'x', title: 'Up', goal: 'Go', hint: 'Up', win: [{ type: 'above' as const, a: 'ship', y: 5 }] };
    expect((decodeLevel(encodeLevel(level)) as { level: LevelDef }).level.pieces[0].soars).toEqual({ lift: 7.5, cools: 2.5 });
  });
});

describe('the chapter', () => {
  it.each(HOTAIR_LEVELS.map((l) => [l.id, l] as const))('%s needs its balloons', (id, level) => {
    const cold = { ...level, pieces: level.pieces.map(({ soars, ...p }) => (soars ? p : p)) as PieceDef[] };
    expect(replay(level, SOLUTIONS[id], 25).game.status).toBe('won');
    expect(replay(cold, SOLUTIONS[id], 25).game.status).not.toBe('won');
  });

  it.each(['hotair-lid', 'hotair-boss'])('%s needs its lid, and one that doesn\u2019t burn', (id) => {
    const level = HOTAIR_LEVELS.find((l) => l.id === id)!;
    const [lid, ...rest] = SOLUTIONS[id];
    const other = { ...lid, points: [[9.2, 4.2], [9.6, 4.2]] as Vec[] };
    expect(replay(level, [other, ...rest], 25).game.status).not.toBe('won');
    expect(replay(level, [{ ...lid, ink: 'normal' as InkChoice }, ...rest], 25).game.status).not.toBe('won');
  });
});
