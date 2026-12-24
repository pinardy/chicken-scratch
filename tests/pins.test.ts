import { describe, expect, it } from 'vitest';
import { Game, PIN_REACH } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

/** An empty yard with nothing to win, so only the pin rules are at work. */
const yard = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard',
  title: 'Yard',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces: [],
  win: [{ type: 'above', a: 'floor', y: 99 }],
  hold: 1,
  pins: 2,
  par: { time: 1, shapes: 1 },
  ...extra,
});
const LINE: Vec[] = [[3, 8], [7, 8]];
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) g.step();
};

describe('letting go', () => {
  it('keeps the board frozen after drawing, until start()', () => {
    const g = new Game(yard());
    expect(g.start(), 'nothing drawn yet').toBe(false);
    g.drawShape(LINE);
    run(g, 1);
    expect(g.status).toBe('ready');
    expect(g.time).toBe(0);
    expect(g.drawn[0].body.getPosition().y).toBe(8);
    expect(g.start()).toBe(true);
    expect(g.start(), 'a second press does nothing').toBe(false);
    run(g, 0.5);
    expect(g.time).toBeCloseTo(0.5);
    expect(g.drawn[0].body.getPosition().y).toBeLessThan(7.5);
  });

  it('still starts on the first shape on levels without pins', () => {
    const g = new Game(yard({ pins: undefined }));
    expect(g.start()).toBe(false);
    g.drawShape(LINE);
    expect(g.status).toBe('running');
    expect(g.tapPin([5, 8])).toBe('missed');
    expect(g.pins).toHaveLength(0);
  });
});

describe('pins', () => {
  it('hold their spot on the shape in place while the rest swings', () => {
    const g = new Game(yard());
    g.drawShape(LINE);
    expect(g.tapPin([3.5, 8])).toBe('pinned');
    const { shape, at } = g.pins[0];
    const spot = shape.body.getLocalPoint({ x: at[0], y: at[1] });
    g.start();
    let turned = 0;
    for (let i = 0; i < 240; i++) {
      g.step();
      const w = shape.body.getWorldPoint(spot);
      expect(Math.hypot(w.x - at[0], w.y - at[1])).toBeLessThan(0.03);
      turned = Math.max(turned, Math.abs(shape.body.getAngle()));
    }
    expect(turned).toBeGreaterThan(Math.PI / 2);
  });

  it('come out again when tapped, frozen or running, and go back in hand', () => {
    const g = new Game(yard());
    g.drawShape(LINE);
    expect(g.pinsLeft).toBe(2);
    g.tapPin([5, 8]);
    expect(g.pinsLeft).toBe(1);
    expect(g.tapPin([5.1, 8.1])).toBe('unpinned');
    expect(g.pinsLeft).toBe(2);
    g.tapPin([5, 8]);
    g.start();
    run(g, 3);
    expect(g.drawn[0].body.getPosition().y).toBeCloseTo(8, 1);
    expect(g.tapPin([5, 8])).toBe('unpinned');
    run(g, 1);
    expect(g.drawn[0].body.getPosition().y).toBeLessThan(6);
  });

  it('snap to the ink from a near miss, and leave far taps alone', () => {
    const g = new Game(yard());
    g.drawShape(LINE);
    expect(g.tapPin([5, 8 + PIN_REACH + 0.05])).toBe('missed');
    expect(g.tapPin([5, 8 + PIN_REACH - 0.05])).toBe('pinned');
    expect(g.pins[0].at[0]).toBeCloseTo(5);
    expect(g.pins[0].at[1]).toBeCloseTo(8);
  });

  it('go to the nearest of two shapes', () => {
    const g = new Game(yard());
    g.drawShape(LINE);
    g.drawShape([[3, 8.5], [7, 8.5]]);
    g.tapPin([5, 8.35]);
    expect(g.pins[0].shape).toBe(g.drawn[1]);
    g.tapPin([5, 8.15]);
    expect(g.pins[1].shape).toBe(g.drawn[0]);
  });

  it('are refused when none are left, or behind chicken wire', () => {
    const g = new Game(yard({ pins: 1, noDraw: [{ x: 0, y: 0, w: 10, h: 6 }] }));
    g.drawShape(LINE);
    g.drawShape([[3, 10], [7, 10]]);
    expect(g.tapPin([5, 10])).toBe('pinned');
    expect(g.tapPin([5, 8])).toBe('denied');
    expect(g.tapPin([5, 10])).toBe('unpinned');
    g.start();
    while (g.drawn[0].body.getPosition().y > 5) g.step();
    expect(g.tapPin([5, g.drawn[0].body.getPosition().y])).toBe('denied');
    expect(g.pinsLeft).toBe(1);
  });

  it('follow a spot on a shape that moves between press and release', () => {
    const g = new Game(yard());
    g.drawShape(LINE);
    g.start();
    const aim = g.aimPin([4, 8])!;
    run(g, 0.3);
    expect(g.togglePin(aim)).toBe('pinned');
    expect(g.pins[0].at[0]).toBeCloseTo(4, 1);
    expect(g.pins[0].at[1]).toBeLessThan(7.8);
  });

  it('fix a shape rigidly when there are two', () => {
    const g = new Game(yard());
    g.drawShape([[3, 8], [7, 6]]);
    g.tapPin([3, 8]);
    g.tapPin([5, 7]);
    g.start();
    run(g, 3);
    expect(Math.abs(g.drawn[0].body.getAngle())).toBeLessThan(0.02);
    expect(g.isMoving()).toBe(false);
  });

  it('let a shape still land on the floor', () => {
    const g = new Game(yard());
    g.drawShape([[3, 1], [7, 1.2]]);
    g.tapPin([3, 1]);
    g.start();
    run(g, 4);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'floor' })).toBe(true);
  });

  it('let a swinging shape come to rest, hanging straight down', () => {
    for (const end of [5.6, 8, 9.5]) {
      const g = new Game(yard());
      g.drawShape([[5, 11], [end, 11]]);
      g.tapPin([5, 11]);
      g.start();
      run(g, 30);
      expect(g.isMoving(), `line to ${end}`).toBe(false);
      expect(g.settledFor).toBeGreaterThan(1);
      expect(g.drawn[0].body.getWorldCenter().x).toBeCloseTo(5, 0);
    }
  });

  it('do not get in the way of dots', () => {
    const g = new Game(yard());
    expect(g.drawShape([[2, 5]])).toBe(true);
    expect(g.drawn[0].points).toHaveLength(1);
    expect(g.tapPin([2.2, 5])).toBe('pinned');
  });
});

describe('pin levels', () => {
  it.each(LEVELS.filter((l) => l.pins).map((l) => [l.id, l] as const))('%s cannot be won by its solution without the pins', (_id, level) => {
    const bare = SOLUTIONS[level.id].map(({ at, points }) => ({ at, points }));
    expect(replay(level, bare).game.status).not.toBe('won');
  });
});
