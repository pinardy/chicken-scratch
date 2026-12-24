import { describe, expect, it } from 'vitest';
import { MAGNET_LEVELS } from '../src/game/chapters/magnets';
import { Game } from '../src/game/engine';
import { fieldAt } from '../src/game/magnets';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

const DOT: Vec[] = [[0.3, 13]];

const magnet = (x: number, y: number, pull = 25, reach = 6, id = 'magnet'): PieceDef => ({
  id, shape: { kind: 'box', w: 1, h: 1 }, x, y, fixed: true, magnet: { reach, pull },
});
const ball = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'iron', shape: { kind: 'ball', r: 0.35 }, x, y, metal: true, ...extra,
});
const weight = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'iron', shape: { kind: 'box', w: 0.8, h: 0.8 }, x, y, metal: true, ...extra,
});
const bucket = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'iron', shape: { kind: 'cup', w: 1.6, h: 1.3, t: 0.15 }, x, y, metal: true, ...extra,
});
const wood = (id: string, x: number, y: number, w: number, h: number): PieceDef => ({
  id, shape: { kind: 'box', w, h }, x, y, fixed: true,
});

/** A yard that nothing can win, with the clock already started by a dot in the corner. */
function yard(pieces: PieceDef[], extra: Partial<LevelDef> = {}, first = DOT): Game {
  const g = new Game({
    id: 'test', title: '', difficulty: 'easy', goal: '', hint: '', pieces,
    win: [{ type: 'above', a: 'drawn', y: 99 }], hold: 1, par: { time: 1, shapes: 1 }, ...extra,
  });
  g.drawShape(first);
  return g;
}
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) g.step();
};
const at = (g: Game, id = 'iron') => g.body(id)!.getPosition();
/** Seconds until the board has been still for a second, or Infinity. */
function rest(g: Game, within = 20): number {
  for (let i = 0; i < within * 60; i++) {
    g.step();
    if (g.settledFor > 1) return g.time - 1;
  }
  return Infinity;
}

describe('the field', () => {
  it('is full at the magnet, half halfway out and nothing at the edge, with no jumps on the way', () => {
    expect(fieldAt(0.5, 10)).toBeGreaterThan(0.99);
    expect(fieldAt(5, 10)).toBeCloseTo(0.5, 5);
    expect(fieldAt(10, 10)).toBe(0);
    expect(fieldAt(0, 10)).toBe(0);
    for (const reach of [1, 6, 14]) {
      for (let d = 0; d < reach + 1; d += 0.01) {
        const f = fieldAt(d, reach);
        expect(f >= 0 && f <= 1).toBe(true);
        expect(Math.abs(fieldAt(d + 0.01, reach) - f)).toBeLessThan(0.06);
      }
    }
  });

  it('lifts metal from inside the solid ring and not from outside it', () => {
    const { lifts } = yard([magnet(5, 9)]).magnets!.magnets[0];
    expect(lifts).toBeGreaterThan(2);
    for (const [gap, up] of [[-0.3, true], [0.3, false]] as const) {
      const y = 9 - lifts - gap;
      const g = yard([magnet(5, 9), wood('shelf', 5, y - 0.5, 2, 0.28), ball(5, y)]);
      run(g, 5);
      expect(at(g).y > 8, `${gap} m outside`).toBe(up);
    }
    expect(yard([magnet(5, 9, 9)]).magnets!.magnets[0].lifts).toBe(0);
  });

  it('moves big and small metal alike', () => {
    const height = (p: PieceDef) => {
      const g = yard([magnet(5, 9), p]);
      run(g, 0.5);
      return g.body('iron')!.getWorldCenter().y;
    };
    expect(height(weight(5, 6))).toBeCloseTo(height(ball(5, 6)), 2);
    expect(height(weight(5, 6, { density: 9 }))).toBeCloseTo(height(weight(5, 6)), 2);
  });

  it('leaves hens, hay, wood and drawn shapes alone', () => {
    const things: PieceDef[] = [
      { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 2, y: 0.45 },
      { id: 'hay', shape: { kind: 'box', w: 0.9, h: 0.9 }, x: 8, y: 0.45 },
      { id: 'basket', shape: { kind: 'cup', w: 1.4, h: 1, t: 0.15 }, x: 6, y: 0.5 },
    ];
    const g = yard([magnet(5, 3, 40, 14), ...things], {}, [[3.5, 0.1], [4.5, 0.1]]);
    run(g, 3);
    for (const t of things) expect(Math.hypot(at(g, t.id).x - t.x, at(g, t.id).y - t.y), t.id).toBeLessThan(0.02);
    expect(g.drawn[0].body.getPosition().y).toBeLessThan(0.12);
  });

  it('works straight through a wall, and pushes as well as it pulls', () => {
    const wall = wood('wall', 5, 7, 0.3, 14);
    const pulled = yard([magnet(4.2, 5), wall, weight(6.2, 5)]);
    expect(rest(pulled, 5)).toBeLessThan(4);
    expect(at(pulled).x).toBeCloseTo(5.55, 1);
    // Held up by its grip on the wall alone.
    expect(at(pulled).y).toBeGreaterThan(3.5);
    const pushed = yard([magnet(4.2, 0.5, -25), wall, weight(6, 0.4)]);
    rest(pushed);
    expect(at(pushed).x).toBeGreaterThan(7);
  });

  it('adds up where two fields overlap', () => {
    const g = yard([magnet(3, 6, 14, 8, 'a'), magnet(7, 6, 14, 8, 'b'), ball(5, 4)]);
    const one = yard([magnet(3, 6, 14, 8, 'a'), ball(5, 4)]);
    run(g, 0.3);
    run(one, 0.3);
    // Dead between the two the sideways parts cancel.
    expect(at(g).x).toBeCloseTo(5, 3);
    expect(at(one).x).toBeLessThan(4.95);
    expect(at(g).y).toBeGreaterThan(at(one).y);
  });
});

describe('coming to rest', () => {
  it('settles wherever metal ends up: stuck on, held to a wall, hanging, rolling over it or hovering', () => {
    const shaft = [wood('l', 4, 4.5, 0.2, 8), wood('r', 6, 4.5, 0.2, 8)];
    const boards: Record<string, PieceDef[]> = {
      ...Object.fromEntries(
        [ball, weight, bucket].flatMap((make) =>
          ([[5, 5.5], [7.6, 8], [5.3, 11], [3, 6.2]] as Vec[]).map(([x, y]) => [`${make(0, 0).shape.kind} from ${x},${y}`, [magnet(5, 8, 25, 7), make(x, y)]]),
        ),
      ),
      'under a shelf': [wood('shelf', 5, 3, 8, 0.3), magnet(5, 2.2, 15, 5), ball(2.4, 3.5)],
      'hovering bucket': [magnet(5, 0.5, -30, 7), ...shaft, bucket(5, 6)],
      'pulled two ways': [magnet(3, 6, 25, 6, 'a'), magnet(7, 6, 25, 6, 'b'), weight(5.2, 6)],
      'as strong as they come': [magnet(5, 8, 40, 14), ball(1, 0.35)],
    };
    for (const [name, pieces] of Object.entries(boards)) expect(rest(yard(pieces)), name).toBeLessThan(12);
  });

  it('is woken when what holds it goes away', () => {
    // Pressed up against a ceiling, fast asleep. Then the ceiling is gone.
    const g = yard([magnet(5, 9, 25, 7), wood('ceiling', 5, 7.6, 1.2, 0.3), bucket(5, 6.7)]);
    expect(rest(g)).toBeLessThan(5);
    expect(at(g).y).toBeGreaterThan(6.5);
    g.world.destroyBody(g.body('ceiling')!);
    run(g, 2);
    expect(at(g).y).toBeGreaterThan(7);
    expect(g.isMoving()).toBe(false);
  });

  it('drops a bucket that is given too much to carry', () => {
    const hang = (rows: number) => {
      const g = yard([wood('wall', 4, 5, 0.35, 10), magnet(3.2, 6.6, 32, 4), bucket(4.99, 6.6, { density: 1.8 })]);
      rest(g);
      const held = at(g).y;
      if (rows) g.drawShape(zigzag(4.6, 5.4, 6.7, 6.7 + rows * 0.14, rows));
      run(g, 5);
      return held - at(g).y;
    };
    expect(hang(0)).toBeLessThan(0.05);
    expect(hang(10)).toBeGreaterThan(4);
  });
});

describe('metal and everything else', () => {
  it('sinks in the pond unless it is an empty bucket, which floats until it is loaded', () => {
    const water = [{ x: 0, y: 0, w: 10, h: 5 }];
    const end = (pieces: PieceDef[]) => {
      const g = yard([magnet(9.4, 13, 5, 1), ...pieces], { water });
      run(g, 12);
      return at(g).y;
    };
    expect(end([ball(3, 6)])).toBeLessThan(0.5);
    expect(end([weight(3, 6)])).toBeLessThan(0.5);
    expect(end([bucket(3, 6)])).toBeGreaterThan(4);
    expect(end([bucket(3, 6), weight(3, 6.1, { id: 'load' })])).toBeLessThan(1);
  });

  it('lifts metal out of the water', () => {
    const g = yard([magnet(5, 6.5, 30, 8), weight(5, 3)], { water: [{ x: 0, y: 0, w: 10, h: 4 }] });
    run(g, 5);
    expect(at(g).y).toBeGreaterThan(5);
  });

  it('is blown less than a hen, and bounces as high as one', () => {
    const fan: PieceDef = { id: 'fan', shape: { kind: 'box', w: 0.7, h: 1.6 }, x: 0.4, y: 1, fixed: true, wind: { reach: 8, push: 9 } };
    const blown = (metal: boolean) => {
      const g = yard([fan, ball(2, 0.35, { metal, id: 'iron' })]);
      run(g, 1.5);
      return at(g).x;
    };
    expect(blown(true)).toBeLessThan(blown(false) - 0.5);
    const tramp: PieceDef = { id: 'tramp', shape: { kind: 'box', w: 2.4, h: 0.5 }, x: 5, y: 0.25, fixed: true, spring: 4 };
    const top = (metal: boolean) => {
      const g = yard([tramp, ball(5, 3, { metal })]);
      let best = 0;
      for (let i = 0; i < 150; i++) {
        g.step();
        if (i > 60) best = Math.max(best, at(g).y);
      }
      return best;
    };
    expect(top(true)).toBeCloseTo(top(false), 1);
  });

  it('is of no interest to the fox', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 6, y: 0.528, faces: 'left', fixed: true };
    const g = yard([fox, magnet(8, 3, 20, 9), ball(3, 0.35)]);
    run(g, 5);
    expect(g.check({ type: 'touch', a: 'iron', b: 'fox' })).toBe(true);
    expect(g.status).toBe('running');
  });

  it('clanks once when it arrives, and not while it hangs there', () => {
    const g = yard([magnet(5, 8), weight(5, 5.6)]);
    expect(g.magnets!.clankCount).toBe(0);
    run(g, 8);
    expect(g.magnets!.clankCount).toBe(1);
    expect(g.magnets!.clankSize).toBeGreaterThan(0.1);
  });
});

describe('the chapter', () => {
  it.each(MAGNET_LEVELS.map((l) => [l.id, l] as const))('%s needs its magnets, and plays out the same every time', (id, level) => {
    const bare = { ...level, pieces: level.pieces.map(({ magnet: _, ...p }) => p) };
    const shapes = SOLUTIONS[id];
    const without = replay(bare, shapes).game;
    // The bucket on the wall would simply fall. Everything else can't be done.
    expect(without.status === 'won').toBe(['magnet-kick', 'magnet-shove'].includes(id));
    const [a, b] = [replay(level, shapes).game, replay(level, shapes).game];
    expect(b.time).toBe(a.time);
    for (const { def } of a.pieces) expect(at(b, def.id)).toEqual(at(a, def.id));
  });
});
