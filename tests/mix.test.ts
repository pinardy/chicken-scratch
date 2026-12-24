import { describe, expect, it } from 'vitest';
import { MIX_LEVELS } from '../src/game/chapters/mix';
import { Game } from '../src/game/engine';
import { INK_CHOICES } from '../src/game/inks';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const ALL: InkChoice[] = ['normal', 'bouncy', 'ice', 'balloon'];

/** An open yard that never wins, with every pot of ink on offer unless told otherwise. */
function yard(options: Partial<LevelDef> = {}): Game {
  return new Game({
    id: 'mix-test',
    title: '',
    difficulty: 'easy',
    inks: ALL,
    goal: '',
    hint: '',
    pieces: [],
    win: [{ type: 'above', a: 'drawn', y: 1000 }],
    hold: 0,
    par: { time: 1, shapes: 1 },
    ...options,
  });
}

const draw = (g: Game, ink: InkChoice, points: Vec[]) => {
  g.inkPick = ink;
  expect(g.drawShape(points)).toBe(true);
  return g.drawn[g.drawn.length - 1].body;
};
const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    g.step();
    each?.();
  }
};

describe('picking an ink', () => {
  it('starts with the first one on offer and ignores any that are not', () => {
    const g = yard({ inks: ['ice', 'balloon'] });
    expect(g.inkPick).toBe('ice');
    g.inkPick = 'balloon';
    expect(g.inkPick).toBe('balloon');
    g.inkPick = 'bouncy';
    expect(g.inkPick).toBe('balloon');
  });

  it('leaves no choice on levels with one ink, special or not', () => {
    const special = yard({ inks: undefined, ink: 'ice' });
    expect(special.inks).toEqual(['ice']);
    special.inkPick = 'normal';
    expect(special.inkPick).toBe('ice');
    const plain = yard({ inks: undefined });
    expect(plain.inks).toEqual(['normal']);
    plain.inkPick = 'balloon';
    expect(plain.inkPick).toBe('normal');
  });

  it('gives each shape the physics of its own ink', () => {
    const g = yard();
    ALL.forEach((ink, i) => {
      const body = draw(g, ink, [[2, 2 + i * 2], [5, 2 + i * 2]]);
      expect(g.drawn[i].ink).toBe(ink);
      expect(body.getGravityScale()).toBe(INK_CHOICES[ink].gravityScale);
      expect(body.getLinearDamping()).toBe(INK_CHOICES[ink].damping);
      expect(body.getFixtureList()!.getFriction()).toBe(INK_CHOICES[ink].friction);
      expect(body.getFixtureList()!.getRestitution()).toBe(INK_CHOICES[ink].restitution);
    });
  });

  it('does not change a line that is already being drawn', () => {
    const g = yard();
    g.inkPick = 'ice';
    g.beginStroke([2, 3]);
    g.extendStroke([3, 3]);
    g.inkPick = 'balloon';
    expect(g.strokeInk).toBe('ice');
    g.extendStroke([4, 3]);
    g.endStroke();
    expect(g.drawn[0].ink).toBe('ice');
    draw(g, g.inkPick, [[2, 6], [4, 6]]);
    expect(g.drawn[1].ink).toBe('balloon');
  });
});

describe('inks meeting each other', () => {
  /** How far a body comes back up after it has first touched down below y. */
  const rebound = (g: Game, body: ReturnType<typeof draw>, seconds: number) => {
    let falling = true;
    let low = Infinity;
    let peak = -Infinity;
    run(g, seconds, () => {
      const { y } = body.getPosition();
      if (falling && y > low) falling = false;
      low = Math.min(low, y);
      if (!falling) peak = Math.max(peak, y - low);
    });
    return peak;
  };

  it('springs a plain or icy shape off a bouncy mat', () => {
    for (const ink of ['normal', 'ice'] as const) {
      const g = yard();
      draw(g, 'bouncy', [[2, 0.1], [8, 0.1]]);
      expect(rebound(g, draw(g, ink, [[5, 5]]), 3), ink).toBeGreaterThan(1.5);
    }
  });

  it('lets a bouncy line land softly on other shapes, so it can be laid across them', () => {
    const g = yard();
    draw(g, 'normal', [[2, 0.1], [8, 0.1]]);
    expect(rebound(g, draw(g, 'bouncy', [[3, 3], [7, 3]]), 3)).toBeLessThan(0.3);
  });

  it('lets a balloon push up under a bouncy line and carry it', () => {
    const roof: PieceDef = { id: 'roof', shape: { kind: 'box', w: 8, h: 0.3 }, x: 5, y: 9, fixed: true };
    const ledge = (id: string, x: number): PieceDef => ({ id, shape: { kind: 'box', w: 0.6, h: 0.3 }, x, y: 4, fixed: true });
    const g = yard({ pieces: [roof, ledge('l', 2.5), ledge('r', 7.5)] });
    const line = draw(g, 'bouncy', [[2.4, 4.3], [7.6, 4.3]]);
    draw(g, 'balloon', [[3.2, 2], [6.8, 2], [6.8, 2.3], [3.2, 2.3], [3.2, 2.6], [6.8, 2.6]]);
    run(g, 6);
    expect(line.getPosition().y).toBeGreaterThan(8);
    expect(g.isMoving()).toBe(false);
  });

  it('keeps ice slippery against plain ink', () => {
    const slide = (ink: InkChoice) => {
      const g = yard({ pieces: [{ id: 'slope', shape: { kind: 'box', w: 9, h: 0.3 }, x: 5, y: 3, angle: -10, fixed: true }] });
      draw(g, 'normal', [[1, 4.2], [8, 2.95]]);
      run(g, 0.5);
      const body = draw(g, ink, [[2, 4.5], [3, 4.32]]);
      const from = body.getPosition().x;
      run(g, 1.5);
      return body.getPosition().x - from;
    };
    expect(slide('normal')).toBeLessThan(0.5);
    expect(slide('ice')).toBeGreaterThan(1);
  });

  it('lets go of balloons that drift away, but not of the other shapes', () => {
    const g = yard();
    draw(g, 'normal', [[2, 13.8], [4, 13.8]]);
    draw(g, 'balloon', [[6, 3], [8, 3]]);
    run(g, 8);
    expect(g.drawn.map((d) => Boolean(d.gone))).toEqual([false, true]);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
  });
});

/** Every way to hand out the level's inks to the solution's shapes. */
function handouts(inks: readonly InkChoice[], shapes: number): InkChoice[][] {
  if (shapes === 0) return [[]];
  return handouts(inks, shapes - 1).flatMap((rest) => inks.map((ink) => [...rest, ink]));
}

describe.each(MIX_LEVELS.map((l) => [l.id, l] as const))('%s', (_id, level) => {
  it('is solved with the scripted inks and with no other combination of them', () => {
    const script = SOLUTIONS[level.id];
    expect(new Set(script.map((s) => s.ink)).size, 'needs two inks').toBeGreaterThan(1);
    const wins = handouts(level.inks!, script.length).filter(
      (inks) => replay(level, script.map((s, i) => ({ ...s, ink: inks[i] }))).game.status === 'won',
    );
    expect(wins).toEqual([script.map((s) => s.ink)]);
  });
});
