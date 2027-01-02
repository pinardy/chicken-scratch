import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { DIFFICULTIES, LEVELS, SECTIONS, sectionOf } from '../src/game/levels';
import { onBoard, stampLine } from '../src/game/stamps';
import { isUnlocked } from '../src/game/storage';
import type { LevelDef, StampId, Vec } from '../src/game/types';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

describe('level data', () => {
  it('has unique ids and a scripted solution for every level', () => {
    const ids = LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(SOLUTIONS[id], `solution for ${id}`).toBeDefined();
  });

  it('has no two levels with the same title', () => {
    const titles = LEVELS.map((l) => l.title);
    expect(titles.filter((t, i) => titles.indexOf(t) !== i)).toEqual([]);
  });
});

describe('difficulty tiers', () => {
  const order = DIFFICULTIES.map((d) => d.id);

  it('has at least one level in every section', () => {
    for (const { id } of SECTIONS) expect(LEVELS.some((l) => sectionOf(l) === id), id).toBe(true);
  });

  it('has no title twice, or looking for one would find two', () => {
    const titles = LEVELS.map((l) => l.title.toLowerCase());
    expect(titles.filter((t, i) => titles.indexOf(t) !== i)).toEqual([]);
  });

  it('ends every chapter with its boss', () => {
    // The classics have no chapter, and are sorted by difficulty.
    const chapters = SECTIONS.map(({ id }) => LEVELS.filter((l) => l.chapter === id)).filter((c) => c.length);
    expect(chapters.length).toBe(97);
    for (const c of chapters) expect(c.map((l) => Boolean(l.boss)), c[0].chapter).toEqual(c.map((_, i) => i === c.length - 1));
  });

  it('gives every level a title of its own', () => {
    expect(new Set(LEVELS.map((l) => l.title)).size).toBe(LEVELS.length);
  });

  it('lists levels grouped by section: easiest tier first, then the chapters', () => {
    const sections = SECTIONS.map((x) => x.id);
    const ranks = LEVELS.map((l) => sections.indexOf(sectionOf(l)));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('orders each chapter from gentle to tough', () => {
    for (const { id } of SECTIONS) {
      const ranks = LEVELS.filter((l) => sectionOf(l) === id).map((l) => order.indexOf(l.difficulty));
      expect(ranks, id).toEqual([...ranks].sort((a, b) => a - b));
    }
  });

  it('opens the first two levels of every tier, then two more per solve', () => {
    const firstHard = LEVELS.findIndex((l) => l.difficulty === 'hard');
    expect(isUnlocked(firstHard, LEVELS, {})).toBe(true);
    expect(isUnlocked(firstHard + 1, LEVELS, {})).toBe(true);
    expect(isUnlocked(firstHard + 2, LEVELS, {})).toBe(false);
    const solved = { [LEVELS[firstHard].id]: { stars: 1, time: 1, shapes: 1 } };
    expect(isUnlocked(firstHard + 2, LEVELS, solved)).toBe(true);
    expect(isUnlocked(firstHard + 3, LEVELS, solved)).toBe(false);
  });
});

/** One of the ready-made shapes as low down and as far to the side as there is room for it. */
function inACorner(level: LevelDef, id: StampId): Vec[] {
  const { stamps } = new Game(level);
  const spots = Array.from({ length: 28 }, (_, k) => [0, 90].flatMap((turn) => [0.3, 9.7, 0.8, 9.2, 1.4, 8.6].map((x) => onBoard({ id, turn, at: [x, k / 2] }, 14)))).flat();
  return stampLine(spots.find((pose) => stamps!.fits(pose))!);
}

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('is solved by its scripted solution, for three stars', () => {
    const { game, drawable } = replay(level, SOLUTIONS[level.id]);
    expect(drawable, 'every stroke of the solution can be drawn').toBe(true);
    expect(game.status).toBe('won');
    expect(game.result().stars).toBe(3);
    if (level.bonus) expect(game.bonusMet, 'the usual solution meets the challenge too').toBe(false);
  });

  it('does not solve itself', () => {
    // A single dot dropped out of the way starts the clock but should never win. Where chicken wire
    // covers the corner, the nearest open spot along the top will do, or failing that the first one anywhere.
    if (level.stamps) {
      // Nor should any of the shapes there are, lying in a corner.
      for (const id of new Set(level.stamps)) {
        const { game } = replay(level, [{ at: 0, points: inACorner(level, id) }], 12);
        expect(game.time, id).toBeGreaterThan(0);
        expect(game.status, id).not.toBe('won');
      }
      return;
    }
    if (level.placing) {
      // Nor should letting go without having put anything anywhere.
      const { game } = replay(level, [], 12);
      expect(game.time).toBeGreaterThan(0);
      expect(game.status).not.toBe('won');
      return;
    }
    const row = (y: number) => Array.from({ length: 48 }, (_, i): Vec => [0.3 + i * 0.2, y]);
    const spots = [...row(13), [0.3, 0.3] as Vec, ...Array.from({ length: 12 }, (_, i) => row(12 - i)).flat()];
    const corner = spots.find((p) => new Game(level).beginStroke(p))!;
    // Chicken wire all over: then nothing but the wind gets it going.
    if (!corner) return void expect(level.gusts).toBeGreaterThan(0);
    // A dot is no portal. Two that are as short as can be start the clock, and nothing fits through.
    const short = { at: 0, points: [corner, [corner[0], corner[1] + 0.55]] as Vec[] };
    const { game } = replay(level, level.ink === 'portal' ? [short, short] : [{ at: 0, points: [corner] }], 12);
    expect(game.time, 'the clock started').toBeGreaterThan(0);
    expect(game.status).not.toBe('won');
  });
});

describe('drawing rules', () => {
  const byId = (id: string) => LEVELS.find((l) => l.id === id)!;

  it('keeps the board frozen until the first shape lands', () => {
    const g = new Game(byId('catch'));
    const y0 = g.body('ball')!.getPosition().y;
    for (let i = 0; i < 120; i++) g.step();
    expect(g.status).toBe('ready');
    expect(g.time).toBe(0);
    expect(g.body('ball')!.getPosition().y).toBe(y0);
  });

  it('refuses to start a line inside a piece', () => {
    const g = new Game(byId('nudge'));
    expect(g.beginStroke([5.5, 0.45])).toBe(false);
    expect(g.beginStroke([2, 3])).toBe(true);
  });

  it('stops a line at an obstacle instead of passing through it', () => {
    const g = new Game(byId('topple'));
    // Try to draw straight through the tower from left to right.
    expect(g.drawShape([[2, 3], [7, 3]])).toBe(false);
    const xs = g.drawn[0].points.map((p) => p[0] + g.drawn[0].body.getPosition().x);
    expect(Math.max(...xs)).toBeLessThan(4.1);
  });

  it('refuses lines in a no-draw area', () => {
    const g = new Game(byId('hands-off'));
    expect(g.beginStroke([6, 8])).toBe(false);
    expect(g.drawShape([[1, 8], [6, 8]])).toBe(false);
    const xs = g.drawn[0].points.map((p) => p[0] + g.drawn[0].body.getPosition().x);
    expect(Math.max(...xs)).toBeLessThanOrEqual(3.4);
  });

  it('makes weight proportional to ink', () => {
    const g = new Game(byId('reach'));
    g.drawShape([[1, 9], [2, 9]]);
    g.drawShape([[1, 11], [4, 11]]);
    const [short, long] = g.drawn.map((d) => d.body.getMass());
    expect(long / short).toBeCloseTo(3, 1);
  });

  it('reports the board as settled once everything has come to rest', () => {
    // Star levels matter here: a star is a static body, and static bodies never "sleep".
    const g = new Game(byId('twins'));
    g.drawShape([[1, 1], [3, 1]]);
    expect(g.isMoving()).toBe(true);
    for (let i = 0; i < 60 * 6; i++) g.step();
    expect(g.status).toBe('running');
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
  });

  it('turns a tap into a dot', () => {
    const g = new Game(byId('reach'));
    expect(g.drawShape([[2, 5]])).toBe(true);
    expect(g.drawn[0].points).toHaveLength(1);
  });
});
