import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { INK_LEVELS } from '../src/game/chapters/inks';
import { NORMAL_INK } from '../src/game/inks';
import type { InkId, LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

/** An open yard that never wins, to watch one ink at work. */
function yard(ink: InkId | undefined, pieces: PieceDef[] = []): Game {
  const level: LevelDef = {
    id: 'ink-test',
    title: '',
    difficulty: 'easy',
    ink,
    goal: '',
    hint: '',
    pieces,
    win: [{ type: 'above', a: 'drawn', y: 1000 }],
    hold: 0,
    par: { time: 1, shapes: 1 },
  };
  return new Game(level);
}

const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    g.step();
    each?.();
  }
};

const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });

describe('normal ink', () => {
  it('keeps the values the classic levels were tuned against', () => {
    expect(NORMAL_INK).toEqual({ friction: 0.5, restitution: 0.05, gravityScale: 1, damping: 0 });
    const g = yard(undefined);
    g.drawShape([[3, 5], [5, 5]]);
    const { body } = g.drawn[0];
    expect(body.getGravityScale()).toBe(1);
    expect(body.getLinearDamping()).toBe(0);
    expect(body.getMass()).toBeCloseTo(2 * 0.16, 5);
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      expect(f.getFriction()).toBe(0.5);
      expect(f.getRestitution()).toBe(0.05);
    }
  });
});

describe('bouncy ink', () => {
  /** Drop a hen from 6 m onto a line on the floor; how high does she come back up? */
  const bounce = (ink?: InkId) => {
    const g = yard(ink, [hen(5, 6)]);
    g.drawShape([[3, 0.1], [7, 0.1]]);
    const body = g.body('hen')!;
    let hit = false;
    let peak = 0;
    run(g, 3, () => {
      const vy = body.getLinearVelocity().y;
      if (vy > 0) hit = true;
      if (hit) peak = Math.max(peak, body.getPosition().y);
    });
    return { g, peak };
  };

  it('sends a dropped hen far higher than normal ink does', () => {
    expect(bounce().peak).toBeLessThan(1.2);
    expect(bounce('bouncy').peak).toBeGreaterThan(3.5);
  });

  it('lets her come to rest in the end', () => {
    const { g } = bounce('bouncy');
    run(g, 15);
    expect(g.isMoving()).toBe(false);
  });

  it('does not hop away when the shape itself lands', () => {
    const g = yard('bouncy');
    g.drawShape([[3, 5], [7, 5]]);
    let landed = false;
    let peak = 0;
    run(g, 4, () => {
      const { y } = g.drawn[0].body.getPosition();
      if (y < 0.12) landed = true;
      if (landed) peak = Math.max(peak, y);
    });
    expect(landed).toBe(true);
    expect(peak).toBeLessThan(0.5);
  });
});

describe('ice ink', () => {
  it('slides down a slope that normal ink sticks to', () => {
    const slide = (ink?: InkId) => {
      const g = yard(ink, [{ id: 'ramp', shape: { kind: 'box', w: 9, h: 0.3 }, x: 5, y: 3, angle: -10, fixed: true }]);
      g.drawShape([[1.5, 4.2], [2.5, 4.0]]);
      const from = g.drawn[0].body.getPosition().x;
      run(g, 2.5);
      return g.drawn[0].body.getPosition().x - from;
    };
    expect(slide()).toBeLessThan(0.5);
    expect(slide('ice')).toBeGreaterThan(3);
  });
});

describe('balloon ink', () => {
  const height = (points: Vec[], pieces: PieceDef[] = []) => {
    const g = yard('balloon', pieces);
    g.drawShape(points);
    const from = g.drawn[0].body.getPosition().y;
    run(g, 1);
    return g.drawn[0].body.getPosition().y - from;
  };

  it('rises, dots included', () => {
    expect(height([[4, 2], [6, 2]])).toBeGreaterThan(1);
    expect(height([[5, 2]])).toBeGreaterThan(1);
  });

  it('lifts more with more ink', () => {
    // A weight guided by two walls, so only the lift matters.
    const wall = (id: string, x: number): PieceDef => ({ id, shape: { kind: 'box', w: 0.3, h: 9 }, x, y: 7, fixed: true });
    const shaft: PieceDef[] = [
      wall('l', 3.8),
      wall('r', 6.2),
      { id: 'bale', shape: { kind: 'box', w: 2, h: 0.6 }, x: 5, y: 4.3, density: 0.6 },
      { id: 'stop', shape: { kind: 'box', w: 0.3, h: 0.3 }, x: 4.1, y: 3.8, fixed: true },
      { id: 'stop2', shape: { kind: 'box', w: 0.3, h: 0.3 }, x: 5.9, y: 3.8, fixed: true },
    ];
    const lift = (rows: number) => {
      const g = yard('balloon', shaft);
      g.drawShape(Array.from({ length: rows + 1 }, (_, i): Vec => [i % 2 ? 5.4 : 4.6, 1 + (2 * i) / rows]));
      const from = g.body('bale')!.getPosition().y;
      run(g, 2.5);
      return g.body('bale')!.getPosition().y - from;
    };
    // Too little ink can tip one end up a touch, but not carry it.
    expect(lift(3)).toBeLessThan(0.2);
    const some = lift(8);
    expect(some).toBeGreaterThan(0.4);
    expect(lift(14)).toBeGreaterThan(some + 0.3);
  });

  it('lets go of a balloon that drifts off the top, so the board can settle', () => {
    const g = yard('balloon', [hen(2, 0.45)]);
    g.drawShape([[4, 2], [6, 2.5]]);
    run(g, 8);
    const [d] = g.drawn;
    expect(d.gone).toBe(true);
    expect(d.body.isActive()).toBe(false);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
    const { y } = d.body.getPosition();
    run(g, 5);
    expect(d.body.getPosition().y).toBe(y);
    // It is still a shape the player spent, but it can no longer meet a goal.
    expect(g.result().shapes).toBe(1);
    expect(g.check({ type: 'above', a: 'drawn', y: 0 })).toBe(false);
  });

  it('keeps a balloon that is resting against something', () => {
    const g = yard('balloon', [{ id: 'roof', shape: { kind: 'box', w: 6, h: 0.3 }, x: 5, y: 10, fixed: true }]);
    g.drawShape([[4, 5], [6, 5]]);
    run(g, 8);
    expect(g.drawn[0].gone).toBeFalsy();
    expect(g.isMoving()).toBe(false);
  });
});

describe.each(INK_LEVELS.map((l) => [l.id, l] as const))('%s', (_id, level) => {
  it('needs its ink: the same solution fails with the normal kind', () => {
    const { game } = replay({ ...level, ink: undefined }, SOLUTIONS[level.id]);
    expect(game.status).not.toBe('won');
  });
});
