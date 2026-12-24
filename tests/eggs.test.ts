import { describe, expect, it } from 'vitest';
import { EGG_LEVELS } from '../src/game/chapters/eggs';
import { safeDrop } from '../src/game/eggs';
import { Game } from '../src/game/engine';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import { zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

const R = 0.35;
const LIMIT = 5;
/** A dot dropped out of the way, just to start the clock. */
const DOT: Vec[] = [[0.3, 13.5]];

/** An egg whose underside is `drop` metres above y = 0. */
const egg = (drop: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'egg', shape: { kind: 'ball', r: R }, x: 5, y: drop + R, skin: 'egg', fragile: LIMIT, ...extra,
});
/** Too tough to break, so a test can read off how hard it was knocked. */
const tough = (drop: number, extra: Partial<PieceDef> = {}) => egg(drop, { fragile: 1000, ...extra });
const tramp = (spring: number): PieceDef => ({
  id: 'tramp', shape: { kind: 'box', w: 3, h: 0.5 }, x: 5, y: 0.25, fixed: true, spring,
});

/** A bare board that nothing can win. */
function board(pieces: PieceDef[], shape: Vec[] = DOT, extra: Partial<LevelDef> = {}): Game {
  const g = new Game({
    id: 'test', title: '', difficulty: 'easy', goal: '', hint: '', pieces,
    win: [{ type: 'above', a: pieces[0].id, y: 99 }], hold: 1, par: { time: 1, shapes: 1 }, ...extra,
  });
  g.drawShape(shape);
  return g;
}
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) g.step();
  return g;
};
const breaks = (g: Game, seconds = 4) => run(g, seconds).eggs!.spill !== null;
/** The hardest knock so far, in m/s. */
const knock = (g: Game, seconds = 4) => {
  const e = run(g, seconds).eggs!.eggs[0];
  return e.worst * e.limit;
};

describe('how much an egg can take', () => {
  it('is a known height onto something hard, wherever it lands and however it bounces', () => {
    const safe = safeDrop(LIMIT);
    expect(safe).toBeCloseTo(1.25);
    for (let i = 0; i < 20; i++) {
      const x = 2 + i * 0.31;
      const bounce = (i % 4) * 0.25;
      expect(breaks(board([egg(safe * 0.9 - i * 0.004, { x, bounce })])), `below, ${i}`).toBe(false);
      expect(breaks(board([egg(safe * 1.1 + i * 0.004, { x, bounce })])), `above, ${i}`).toBe(true);
    }
  });

  it('counts the landing speed, to within a few percent', () => {
    for (let h = 0.5; h < 8; h += 0.37) {
      const ratio = knock(board([tough(h)])) / Math.sqrt(20 * h);
      expect(ratio, `${h} m`).toBeGreaterThan(0.95);
      expect(ratio, `${h} m`).toBeLessThan(1.03);
    }
  });

  it('does not count a dive into water, only what it hits down there', () => {
    const pond = { water: [{ x: 0, y: 0, w: 10, h: 6 }] };
    expect(breaks(board([egg(10)]))).toBe(true);
    // Heavy enough to go all the way down.
    expect(breaks(board([egg(10, { density: 1.5 })], DOT, pond), 10)).toBe(false);
  });

  it('is the same every time', () => {
    const play = () => knock(board([tough(3.3)], [[3, 0.4], [6.5, 1.2]]));
    expect(play()).toBe(play());
  });

  it('is less on a slope, by what the slope lets past', () => {
    const slope = (angle: number): PieceDef => ({ id: 's', shape: { kind: 'box', w: 6, h: 0.3 }, x: 5, y: 2, angle, fixed: true });
    const lean = (45 * Math.PI) / 180;
    // 3 m down to the face of the slope, and no time to reach the ground.
    const g = board([tough(5 + (0.15 + R) / Math.cos(lean) - R), slope(45)]);
    expect(knock(g, 0.9) / Math.sqrt(60)).toBeCloseTo(Math.cos(lean), 1);
  });

  it('is halved by springy things: bouncy ink and trampolines', () => {
    const line: Vec[] = [[3.5, 0.1], [6.5, 0.1]];
    const plain = knock(board([tough(4)], line), 1.2);
    const bouncy = knock(board([tough(4)], line, { ink: 'bouncy' }), 1.2);
    expect(bouncy / plain).toBeCloseTo(0.5, 1);
    // The throw itself doesn't hurt; coming back down from it does, at the same half rate.
    expect(knock(board([tough(4.5), tramp(6)]), 1.2) / Math.sqrt(80)).toBeCloseTo(0.5, 1);
    expect(knock(board([tough(1), tramp(6)]), 4) / Math.sqrt(120)).toBeCloseTo(0.5, 1);
  });

  it('is less when what it meets gives way', () => {
    // Caught in mid-air by a line that is falling too.
    const g = board([tough(8)], [[3.6, 6], [6.4, 6]], { ink: 'balloon' });
    const speed = () => -g.body('egg')!.getLinearVelocity().y;
    let before = 0;
    while (g.eggs!.eggs[0].worst === 0 && g.time < 2) {
      before = speed();
      g.step();
    }
    const e = g.eggs!.eggs[0];
    expect(e.worst * e.limit).toBeLessThan(0.75 * (before + 4));
    expect(speed()).toBeLessThan(before);
  });

  it('depends on the weight of what hits it, up to the speed of the blow', () => {
    const hit = (shape: Vec[]) => knock(board([tough(0)], shape), 1.4);
    const light = hit([[4.8, 3], [5.2, 3]]);
    const heavy = hit([[3, 3], [7, 3]]);
    expect(light).toBeLessThan(0.4 * heavy);
    expect(heavy).toBeLessThan(8);
    expect(breaks(board([egg(0)], [[4.8, 3], [5.2, 3]]))).toBe(false);
    expect(breaks(board([egg(0)], zigzag(4.3, 5.7, 3, 4, 10)))).toBe(true);
  });
});

describe('what never cracks an egg', () => {
  it('rolling, and coming to rest', () => {
    const ramp: PieceDef = { id: 'r', shape: { kind: 'box', w: 9, h: 0.3 }, x: 5, y: 4, angle: -20, fixed: true };
    const g = board([tough(0, { x: 1.2, y: 5.93 }), ramp]);
    run(g, 0.3);
    g.eggs!.eggs[0].worst = 0;
    let rolled = 0;
    while (g.body('egg')!.getPosition().x < 8.5 && g.time < 6) {
      g.step();
      rolled = g.eggs!.eggs[0].worst * 1000;
    }
    expect(g.body('egg')!.getLinearVelocity().length()).toBeGreaterThan(4);
    expect(rolled).toBeLessThan(0.5);
  });

  it('weight, however heavy and however long it presses', () => {
    const wall = (x: number): PieceDef => ({ id: `w${x}`, shape: { kind: 'box', w: 0.3, h: 5 }, x, y: 2.5, fixed: true });
    // A dense column let down onto it, in a slot that keeps it there.
    const g = board([egg(0), wall(4.45), wall(5.55)], zigzag(4.75, 5.25, 0.84, 4.5, 80));
    expect(g.drawn[0].body.getMass()).toBeGreaterThan(5);
    expect(breaks(g, 12)).toBe(false);
    expect(g.eggs!.eggs[0].worst).toBeLessThan(0.3);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
  });

  it('being caught under something many times its weight, as long as that comes down gently', () => {
    const g = board([egg(0)], zigzag(4, 6, 0.8, 1.6, 40));
    expect(g.drawn[0].body.getMass()).toBeGreaterThan(10);
    expect(breaks(g, 10)).toBe(false);
    // Dropped from higher, it is the speed that counts, and the weight adds nothing to that.
    expect(knock(board([tough(0)], zigzag(4, 6, 1.3, 2.1, 40)), 8)).toBeLessThan(1.05 * Math.sqrt(20 * 0.52));
  });

  it('small knocks, however many', () => {
    expect(breaks(board([egg(1, { bounce: 0.95 })]), 15)).toBe(false);
  });
});

describe('jolts through what the egg lies on', () => {
  it('a gentle weight on the seesaw is fine, a heavy one kicks it to pieces', () => {
    const pieces: PieceDef[] = [
      egg(0, { x: 2.7, y: 1.1 + R }),
      { id: 'beam', shape: { kind: 'plank', w: 6, h: 0.2, lip: 0.3 }, x: 5, y: 1, pivot: [5, 1], pivotLimit: 15 },
    ];
    expect(breaks(board(pieces, zigzag(6.5, 7.3, 2, 2.6, 6)), 1)).toBe(false);
    expect(breaks(board(pieces, zigzag(6.5, 7.3, 5, 6.5, 24)), 2)).toBe(true);
  });

  it('riding down in a cradle is no protection from the ground', () => {
    const cradle = (h: number): Vec[] => [[4.4, h + 0.9], [4.5, h], [5.5, h], [5.6, h + 0.9]];
    expect(breaks(board([egg(3.1)], cradle(3)))).toBe(true);
    expect(breaks(board([egg(0.7)], cradle(0.6)))).toBe(false);
  });
});

describe('a broken egg', () => {
  it('ends the attempt, and leaves its mess on whatever was underneath', () => {
    const g = board([egg(4), { id: 'shelf', shape: { kind: 'box', w: 3, h: 0.3 }, x: 5, y: 1, fixed: true }]);
    run(g, 3);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The egg cracked.');
    const { on, spot } = g.eggs!.spill!;
    expect(on).toBe(g.body('shelf'));
    expect(on.getWorldPoint({ x: spot[0], y: spot[1] }).y).toBeCloseTo(1.15);
    expect(g.eggs!.spilling).toBe(false);
    expect(g.isMoving()).toBe(false);
  });

  it('lets a level put it in its own words, unless those are about its own lose rules', () => {
    const lost = 'Scrambled.';
    expect(run(board([egg(4)], DOT, { lost }), 3).lostMessage).toBe(lost);
    const lose: LevelDef['lose'] = [{ type: 'touch', a: 'egg', b: 'leftWall' }];
    expect(run(board([egg(4)], DOT, { lost, lose }), 3).lostMessage).toBe('The egg cracked.');
  });

  it('is of no interest to the fox', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 2.5, y: 0.528, patrol: { to: 7 } };
    const g = run(board([egg(0), fox]), 5);
    expect(g.yard!.caught).toBeNull();
    expect(g.status).toBe('running');
  });

  it('cannot spoil a win', () => {
    const g = board([egg(4)], DOT, { win: [{ type: 'above', a: 'egg', y: 0 }], hold: 0.1 });
    run(g, 3);
    expect(g.status).toBe('won');
    expect(g.eggs!.spill).toBeNull();
  });
});

describe('egg levels', () => {
  it('leave a margin: no scripted solution comes within 3% of breaking the egg', () => {
    for (const level of EGG_LEVELS) {
      const { game } = replay(level, SOLUTIONS[level.id]);
      expect(game.eggs!.eggs[0].worst, level.id).toBeLessThan(0.97);
    }
  });

  it('need no Eggs at all when nothing is fragile', () => {
    expect(board([tough(1, { fragile: undefined })]).eggs).toBeNull();
  });
});
