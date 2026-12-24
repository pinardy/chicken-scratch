import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { DIFFICULTIES, LEVELS } from '../src/game/levels';
import { isUnlocked } from '../src/game/storage';
import type { LevelDef, Vec } from '../src/game/types';
import { SOLUTIONS, type ScriptedShape } from './solutions';

function play(level: LevelDef, script: ScriptedShape[], seconds = 20) {
  const g = new Game(level);
  const pending = [...script];
  let drawable = true;
  for (let i = 0; i < seconds * 60; i++) {
    while (pending.length && g.time >= pending[0].at && g.status !== 'won' && g.status !== 'lost') {
      if (!g.drawShape(pending.shift()!.points)) drawable = false;
    }
    g.step();
    if (g.status === 'won' || g.status === 'lost') break;
  }
  return { game: g, drawable };
}

describe('level data', () => {
  it('has unique ids and a scripted solution for every level', () => {
    const ids = LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(SOLUTIONS[id], `solution for ${id}`).toBeDefined();
  });
});

describe('difficulty tiers', () => {
  const order = DIFFICULTIES.map((d) => d.id);

  it('has at least one level in every tier', () => {
    for (const tier of order) expect(LEVELS.some((l) => l.difficulty === tier), tier).toBe(true);
  });

  it('lists levels grouped by tier, easiest tier first', () => {
    const ranks = LEVELS.map((l) => order.indexOf(l.difficulty));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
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

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('is solved by its scripted solution, for three stars', () => {
    const { game, drawable } = play(level, SOLUTIONS[level.id]);
    expect(drawable, 'every stroke of the solution can be drawn').toBe(true);
    expect(game.status).toBe('won');
    expect(game.result().stars).toBe(3);
  });

  it('does not solve itself', () => {
    // A single dot dropped in the far corner starts the clock but should never win.
    const corner: Vec = [0.3, 13];
    const { game } = play(level, [{ at: 0, points: [corner] }], 12);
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
