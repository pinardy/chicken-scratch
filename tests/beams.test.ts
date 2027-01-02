import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { nameOf } from '../src/editor/catalog';
import { defaultGoal } from '../src/editor/goals';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import { MOST_TURNS, POOL, UNFOLDS, describeBeams, facetsOf, isShiny } from '../src/game/beams';
import { BEAM_LEVELS } from '../src/game/chapters/beams';
import type { Game } from '../src/game/engine';
import { DEG } from '../src/game/geometry';
import { lightsOf } from '../src/game/lights';
import { BEAM_SOLUTIONS } from '../src/game/solutions/beams';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const lamp = (x: number, y: number, angle: number, beam = 20, id = 'lamp'): PieceDef => ({ id, shape: { kind: 'box', w: 0.7, h: 0.7 }, x, y, angle, fixed: true, beam });
const bud = (x: number, y: number, seconds = 1, id = 'bud'): PieceDef => ({ id, shape: { kind: 'box', w: 0.9, h: 0.9 }, x, y, fixed: true, bud: seconds });
const wood = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const BLOOMED = { type: 'bloomed', a: 'bud' } as const;
const ray = (g: Game, i = 0) => g.beams!.rays[i];
const end = (g: Game, i = 0): Vec => ray(g, i).points.at(-1)!;
/** Which way a beam goes after so many corners, in degrees. */
const heading = (g: Game, corner: number, i = 0) => {
  const [a, b] = ray(g, i).points.slice(corner, corner + 2);
  return Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG;
};
/** The same numbers every time, between -1 and 1. */
const shaker = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 2147483648 - 1);
/** A line as a hand draws it: a point every few centimetres, each off by up to `shake` metres. */
const byHand = (from: Vec, to: Vec, shake: number, seed = 1): Vec[] => {
  const rnd = shaker(seed);
  const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.12);
  return Array.from({ length: n + 1 }, (_, i): Vec => [from[0] + ((to[0] - from[0]) * i) / n + shake * rnd(), from[1] + ((to[1] - from[1]) * i) / n + shake * rnd()]);
};
/** A lamp that shines down to the right at 45 degrees onto a shelf, and a bud where a line on the shelf sends it. */
const YARD = [lamp(1.5, 8.6, -135), wood('shelf', 5.7, 4.3, 5, 0.3), bud(8.9, 7.95)];
const LINE: Vec[] = [[4.3, 4.56], [7.1, 4.56]];

describe('a beam', () => {
  it('goes straight out of the top of its spotlight until something stops it', () => {
    const g = board([lamp(2, 5, -90), wood('wall', 8, 5, 0.3, 4)]);
    expect(ray(g).points).toHaveLength(2);
    expect(ray(g).points[0][0]).toBeCloseTo(2.35);
    expect(end(g)[0]).toBeCloseTo(7.85);
    expect(end(g)[1]).toBeCloseTo(5);
    expect(ray(g).on).toBe(g.body('wall'));
  });

  it('is there before the first shape, and follows what is drawn before anything moves', () => {
    const g = board(YARD, { pins: 1 });
    expect(ray(g).on).toBe(g.body('shelf'));
    g.drawShape(LINE);
    expect(g.status).toBe('ready');
    expect(ray(g).on).toBe(g.body('bud'));
  });

  it('runs out after its metres, corners and all', () => {
    const g = board([lamp(2, 5, -90, 3)]);
    expect(ray(g).on).toBeNull();
    expect(end(g)[0]).toBeCloseTo(5.35);
    const far = (r: { points: Vec[] }) => r.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - r.points[i][0], p[1] - r.points[i][1]), 0);
    const bent = board([lamp(1.5, 8.6, -135, 9), wood('shelf', 5.7, 4.3, 5, 0.3)]);
    bent.drawShape(LINE);
    run(bent, 1);
    expect(ray(bent).points).toHaveLength(3);
    expect(far(ray(bent))).toBeCloseTo(9, 3);
  });

  it('leaves a line at the angle it came in at', () => {
    const g = board(YARD);
    g.drawShape(LINE);
    run(g, 0.5);
    expect(heading(g, 0)).toBeCloseTo(-45, 3);
    expect(heading(g, 1)).toBeCloseTo(45, 1);
    // In the middle of the ink, not on its skin.
    expect(ray(g).points[1][1]).toBeCloseTo(g.drawn[0].body.getPosition().y, 3);
  });

  it('is sent on by both sides of a line, and by every ink but ice, rope and elastic', () => {
    const under = board([lamp(5, 1, 0), wood('a', 3.8, 6, 0.3, 0.3), wood('b', 6.2, 6, 0.3, 0.3)]);
    under.drawShape([[3.5, 6.3], [6.5, 6.3]]);
    run(under, 1);
    expect(ray(under).points).toHaveLength(3);
    expect(heading(under, 1)).toBeCloseTo(-90, 0);
    expect((['normal', 'bouncy', 'balloon', 'honey', 'vanish', 'copper', 'ice', 'rope', 'elastic', 'glider', 'echo', 'magnet', 'sprout', 'portal', 'clay', 'motor'] as const).filter(isShiny)).toEqual(['normal', 'bouncy', 'balloon', 'honey', 'vanish', 'copper', 'glider', 'echo', 'magnet', 'sprout', 'clay', 'motor']);
  });

  it('goes through ice ink, glass, a block of ice, corn and its own spotlight', () => {
    const g = board(
      [
        lamp(1, 5, -90),
        wood('pane', 3, 5, 0.2, 2, { skin: 'glass' }),
        wood('block', 4.5, 5, 0.8, 1.6, { fixed: false, melts: 4 }),
        wood('under', 4.5, 4.05, 1.2, 0.3),
        { id: 'corn', shape: { kind: 'star', r: 0.4 }, x: 6, y: 5 },
        wood('ledge', 7.5, 4.4, 1.6, 0.3),
        wood('wall', 9.5, 5, 0.3, 4),
      ],
      { inks: ['normal', 'ice'] },
    );
    g.inkPick = 'ice';
    g.drawShape([[7, 4.7], [8, 5.4]]);
    run(g, 1);
    expect(ray(g).points).toHaveLength(2);
    expect(ray(g).on).toBe(g.body('wall'));
    // Back through the spotlight it came from.
    const back = board([lamp(5, 8, 180), wood('shelf', 5, 4, 3, 0.3)]);
    back.drawShape([[4, 4.26], [6, 4.26]]);
    run(back, 1);
    expect(ray(back).points).toHaveLength(3);
    expect(heading(back, 1)).toBeCloseTo(90, 3);
    expect(end(back)[1]).toBeGreaterThan(9);
  });

  it('is stopped by wood, birds, dots, rope and a line that has been alight', () => {
    const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 6, y: 5.6, skin: 'hen' };
    const g = board([lamp(1, 5.6, -90), wood('shelf', 6, 5, 3, 0.3), hen]);
    expect(ray(g).on).toBe(g.body('hen'));
    const dot = board([lamp(1, 5.25, -90), wood('shelf', 6, 5, 3, 0.3)]);
    dot.drawShape([[6, 5.3]]);
    run(dot, 1);
    expect(ray(dot).points).toHaveLength(2);
    expect(ray(dot).on).toBe(dot.drawn[0].body);
    const rope = board([lamp(1, 5, -90), wood('beam', 6, 8, 3, 0.3), wood('wall', 9.5, 5, 0.3, 4)], { inks: ['rope'] });
    rope.drawShape([[6, 7.8], [6, 4]]);
    run(rope, 2);
    expect(ray(rope).points).toHaveLength(2);
    expect(end(rope)[0]).toBeLessThan(6.5);
    const fuse = board([lamp(1, 5.36, -90), wood('shelf', 6, 5, 5, 0.3), wood('fire', 8, 5.35, 0.6, 0.4, { fire: true })]);
    fuse.drawShape([[4, 5.26], [7.9, 5.26]]);
    run(fuse, 0.3);
    expect(fuse.fires!.fuseOf(fuse.drawn[0])).toBeTruthy();
    expect(ray(fuse).points).toHaveLength(2);
  });

  it('is sent on by metal, by the face it meets', () => {
    const g = board([lamp(1.5, 8.6, -135), wood('plate', 5.7, 4.3, 5, 0.3, { metal: true }), bud(8.9, 7.95)]);
    expect(heading(g, 1)).toBeCloseTo(45, 2);
    expect(ray(g).on).toBe(g.body('bud'));
  });

  it('gives up after so many corners between two mirrors', () => {
    const g = board([lamp(5, 7, 0, 40), wood('top', 5, 8, 3, 0.3, { metal: true }), wood('bottom', 5, 6, 3, 0.3, { metal: true })]);
    // The spotlight lets its own light through, so the beam goes up and down for ever.
    expect(ray(g).points).toHaveLength(MOST_TURNS + 1);
    expect(ray(g).on).toBeNull();
  });

  it('moves with a mirror that moves', () => {
    const g = board([lamp(1.5, 8.6, -135), wood('shelf', 5.7, 4.3, 5, 0.3), bud(8.9, 7.95)]);
    g.drawShape([[3.5, 6.5], [6.3, 6.5]]);
    run(g, 0.1);
    const high = ray(g).points[1][1];
    run(g, 1.5);
    expect(ray(g).points[1][1]).toBeLessThan(high - 1);
    expect(ray(g).on).toBe(g.body('bud'));
  });
});

describe('a hand-drawn mirror', () => {
  it('is a ruler where the line is all but straight', () => {
    const wobbly: Vec[] = [[0, 0], [0.5, 0.04], [1, -0.03], [1.5, 0.05], [2, 0], [2.5, -0.04], [3, 0.02]];
    const f = facetsOf(wobbly);
    expect(f).toHaveLength(4);
    expect(Math.abs(Math.atan2(f[3] - f[1], f[2] - f[0]))).toBeLessThan(1 * DEG);
  });

  it('sends the light the same way however the hand shakes', () => {
    // Five centimetres either way is two pixels on a phone.
    for (let seed = 1; seed <= 12; seed++) {
      const line = byHand([0, 0], [2.8, 0], 0.05, seed);
      const f = facetsOf(line);
      expect(f).toHaveLength(4);
      expect(Math.abs(Math.atan2(f[3] - f[1], f[2] - f[0]))).toBeLessThan(1.5 * DEG);
    }
  });

  it('is made straight as it is let go, so that it lies flat: only where there is light, and room', () => {
    const wobbly = byHand([4.3, 5], [7.1, 5], 0.06, 9);
    const g = board(YARD);
    g.drawShape(wobbly);
    expect(g.drawn[0].points).toHaveLength(2);
    run(g, 2);
    expect(Math.abs(g.drawn[0].body.getAngle())).toBeLessThan(0.2 * DEG);
    expect(Math.abs(Math.atan2(g.drawn[0].points[1][1] - g.drawn[0].points[0][1], g.drawn[0].points[1][0] - g.drawn[0].points[0][0]))).toBeLessThan(1.5 * DEG);
    const plain = board([wood('shelf', 5.7, 4.3, 5, 0.3)]);
    plain.drawShape(wobbly);
    expect(plain.drawn[0].points.length).toBeGreaterThan(4);
    // A line round the corner of a peg stays round it. So does one in an ink that is no mirror.
    const peg = board([...YARD, wood('peg', 5.7, 5.1, 0.1, 0.2)]);
    peg.drawShape([[4.3, 5], [5.7, 5.34], [7.1, 5]]);
    expect(peg.drawn[0].points).toHaveLength(3);
    const ice = board(YARD, { inks: ['ice'] });
    ice.drawShape(wobbly);
    expect(ice.drawn[0].points.length).toBeGreaterThan(4);
    // And a flat loop stays a loop.
    const loop = board(YARD);
    loop.drawShape([[4.3, 5], [7.1, 5], [7.1, 5.25], [4.3, 5.25], [4.3, 5.02]]);
    expect(loop.drawn[0].points.length).toBeGreaterThan(3);
  });

  it('keeps its corners: each side of one is a mirror of its own', () => {
    const f = facetsOf([[0, 0], [1.5, 1.5], [3, 0]]);
    expect(f).toEqual([0, 0, 1.5, 1.5, 1.5, 1.5, 3, 0]);
    const shaky = facetsOf([...byHand([0, 0], [1.5, 1.5], 0.02, 3), ...byHand([1.5, 1.5], [3, 0], 0.02, 4).slice(1)]);
    expect(shaky).toHaveLength(8);
  });

  it('is smooth where the line is a curve, without a gap', () => {
    const arc: Vec[] = Array.from({ length: 30 }, (_, i): Vec => [2 * Math.cos((i / 29) * Math.PI), 2 * Math.sin((i / 29) * Math.PI) + 0.02 * Math.sin(i * 7)]);
    const f = facetsOf(arc);
    expect(f.length / 4).toBeGreaterThan(10);
    for (let i = 4; i < f.length; i += 4) {
      expect(f[i]).toBe(f[i - 2]);
      expect(f[i + 1]).toBe(f[i - 1]);
      const turn = Math.atan2(f[i + 3] - f[i + 1], f[i + 2] - f[i]) - Math.atan2(f[i - 1] - f[i - 3], f[i - 2] - f[i - 4]);
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(14 * DEG);
    }
  });

  it('wins the first level with a hand that shakes', () => {
    const [level] = BEAM_LEVELS;
    const [[from, to]] = BEAM_SOLUTIONS[level.id].map((s) => s.points);
    for (let seed = 1; seed <= 8; seed++) expect(replay(level, [{ at: 0, points: byHand(from, to, 0.05, seed) }], 8).game.status).toBe('won');
  });
});

describe('a sunflower bud', () => {
  const level = (seconds: number, more: Partial<LevelDef> = {}) => bare([lamp(1.5, 8.6, -135), wood('shelf', 5.7, 4.3, 5, 0.3), bud(8.9, 7.95, seconds)], { win: [BLOOMED], hold: 0, ...more });

  it('opens after its seconds of light, and wins a level that asks for it', () => {
    const g = new Attempt(level(1));
    const { buds } = g.beams!;
    g.drawShape(LINE);
    run(g, 0.9);
    expect(buds[0]).toMatchObject({ lit: true, open: false });
    expect(g.check(BLOOMED)).toBe(false);
    expect(g.isMoving()).toBe(true);
    run(g, 0.3);
    expect(buds[0]).toMatchObject({ lit: false, open: true });
    expect(g.status).toBe('won');
    expect(g.beams!.count).toEqual({ shimmers: 1, sunflowers: 1 });
    run(g, UNFOLDS + 0.5);
    expect(g.isMoving()).toBe(false);
  });

  it('takes no light before the first shape, and keeps what it has had when the light goes', () => {
    const g = board([lamp(2, 5, -90), bud(8, 5, 2), wood('ledge', 5, 7, 1, 0.3)]);
    expect(ray(g).on).toBe(g.body('bud'));
    run(g, 2);
    expect(g.beams!.buds[0].light).toBe(0);
    // A dot on the ledge starts the clock, and a line that falls through the beam takes the light away for a moment.
    g.drawShape([[5, 7.3]]);
    run(g, 1);
    expect(g.beams!.buds[0].light).toBeCloseTo(1);
    g.drawShape([[5, 6.1], [5.3, 6.7]]);
    let dark = 0;
    run(g, 0.8, () => (dark += g.beams!.buds[0].lit ? 0 : 1));
    expect(dark).toBeGreaterThan(3);
    expect(g.beams!.buds[0].light).toBeCloseTo(1.8 - dark / 60);
    run(g, 1);
    expect(g.beams!.buds[0].open).toBe(true);
    expect(g.beams!.count.shimmers).toBe(2);
    // Once open it stays open, light or no light.
    g.drawShape([[4, 5.2], [4, 6.6]]);
    run(g, 3);
    expect(g.check(BLOOMED)).toBe(true);
  });

  it('is no quicker with two beams on it', () => {
    const g = board([lamp(2, 5, -90), lamp(8, 9, 180, 20, 'lamp2'), bud(8, 5, 1)]);
    g.drawShape([[1, 1]]);
    run(g, 0.75);
    expect(g.beams!.buds[0].light).toBeCloseTo(0.75);
  });

  it('is told about, and so are its sounds', () => {
    const g = board(YARD);
    expect(describeBeams(g.beams!)).toBe(
      'A spotlight shines from 1.5 across and 8.6 up. Light bounces off the lines you draw and off metal, goes through glass and ice, and stops at everything else. There is a sunflower bud at 8.9 across and 8 up. A bud opens once it has had enough light.',
    );
    expect(nameOf(bare(YARD), YARD[0])).toBe('spotlight');
    expect(defaultGoal({ ...bare(YARD), win: [BLOOMED] })).toMatch(/until it opens/);
    // Nothing to be heard on a board without them, and no trouble either.
    expect(() => gameSounds(g)()).not.toThrow();
  });
});

describe('light', () => {
  it('melts the ice it goes through, and the snowball it lands on', () => {
    const g = board([lamp(1, 5, -90), wood('block', 4.5, 5, 0.8, 1.6, { fixed: false, melts: 2 }), wood('under', 4.5, 4.05, 1.2, 0.3), wood('wall', 9.5, 5, 0.3, 4)]);
    g.drawShape([[1, 1]]);
    run(g, 1);
    expect(g.ice!.blocks[0].melting).toBe(true);
    run(g, 3);
    expect(g.ice!.melted).toBe(1);
    const snow = board([lamp(1, 5.3, -90), { id: 'ball', shape: { kind: 'ball', r: 0.4 }, x: 6, y: 5.56, skin: 'snow', density: 0.5 }, wood('shelf', 6, 5, 3, 0.3)]);
    snow.drawShape([[1, 1]]);
    run(snow, 0.2);
    expect(snow.snow!.balls[0].melting).toBe(true);
  });

  it('lights up the place where it lands at night, and nowhere else', () => {
    const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 8.3, y: 5.75, skin: 'hen' };
    const g = board([lamp(2, 6, -90), wood('wall', 9.5, 6, 0.3, 4), wood('shelf', 8.3, 5.15, 1.6, 0.3), hen, { id: 'far', shape: { kind: 'ball', r: 0.3 }, x: 5, y: 0.3 }], { dark: true });
    expect(ray(g).on).toBe(g.body('hen'));
    const pools = lightsOf(g).filter((l) => l.pool);
    expect(pools).toEqual([{ at: end(g), reach: POOL, item: null, fire: false, pool: true }]);
    expect(g.check({ type: 'lit', a: 'hen' })).toBe(true);
    expect(g.check({ type: 'lit', a: 'far' })).toBe(false);
    // A beam that runs out lands nowhere.
    expect(lightsOf(board([lamp(2, 6, -90, 3)], { dark: true }))).toEqual([]);
  });
});

describe('a look ahead while drawing', () => {
  it('shows where the beam would go, and changes nothing', () => {
    const g = board(YARD);
    const before = ray(g);
    const plan = g.beams!.preview([LINE], 'normal')!;
    expect(plan[0].on).toBe(g.body('bud'));
    expect(g.beams!.rays[0]).toBe(before);
    expect(g.beams!.preview([LINE], 'ice')).toBeNull();
    expect(g.beams!.preview([[[4, 4]]], 'normal')).toBeNull();
    // With what is on the board already.
    g.drawShape(LINE);
    run(g, 0.5);
    const light = g.beams!.buds[0].light;
    const twice = g.beams!.preview([[[7.5, 5.5], [7.5, 7.5]]], 'normal')!;
    expect(twice[0].points).toHaveLength(4);
    expect(g.beams!.buds[0].light).toBe(light);
  });
});

describe('an attempt with beams', () => {
  const level = bare([lamp(1.5, 8.6, -135), wood('shelf', 5.7, 4.3, 5, 0.3), bud(8.9, 7.95, 2)], { win: [BLOOMED], hold: 0 });
  const state = (g: Game) => JSON.stringify([g.status, g.time, g.beams!.buds.map((b) => [b.light, b.lit, b.open, b.openedAt]), g.beams!.rays.map((r) => r.points), g.beams!.count]);

  it('can be undone: the bud has had what it had then', () => {
    let g = new Attempt(level);
    g.drawShape(LINE);
    run(g, 1);
    const then = state(g);
    g.drawShape([[6.5, 6.5], [8.2, 6.5]]);
    run(g, 0.4);
    expect(state(g)).not.toBe(then);
    g = new Rewinder().undo(g)!;
    expect(state(g)).toBe(then);
    // The board waits for the player there, bud and all.
    expect(g.waiting).toBe(true);
    run(g, 1);
    expect(state(g)).toBe(then);
    g.start();
    run(g, 1.2);
    expect(g.status).toBe('won');
  });

  it('plays the same every time, with or without a look ahead', () => {
    const play = (peek: boolean) => {
      const g = new Attempt(level);
      g.drawShape(byHand(LINE[0], LINE[1], 0.03, 5));
      run(g, 1.5, () => peek && g.beams!.preview([[[7, 6], [8, 7]]], 'normal'));
      return state(g);
    };
    expect(play(true)).toBe(play(false));
    expect(play(false)).toBe(play(false));
  });

  it('counts the same seconds on a level with rope, which steps in three rounds', () => {
    const g = board([lamp(2, 5, -90), bud(8, 5, 5)], { inks: ['normal', 'rope'] });
    g.drawShape([[1, 1]]);
    run(g, 1);
    expect(g.beams!.buds[0].light).toBeCloseTo(1);
  });
});

describe('beams in free play', () => {
  it('shine on while the board is changed, and a bud keeps the light it has had', () => {
    const start = FreeGame.from({ level: { ...blank(1), pieces: [lamp(2, 5, -90), bud(8, 5, 2)] }, lines: [] });
    start.go();
    for (let i = 0; i < 60; i++) start.step();
    expect(start.beams!.buds[0].light).toBeCloseTo(1);
    const more = putIn(start.board(), 'shelf', [5, 9])!;
    const next = start.changed({ now: start.board(), next: more.level });
    expect(next.beams!.buds[0].light).toBeCloseTo(1);
    for (let i = 0; i < 70; i++) next.step();
    expect(next.beams!.buds[0].open).toBe(true);
    // A shelf in the way, and it stays open all the same.
    const shut = putIn(next.board(), 'shelf', [5, 5])!;
    const last = next.changed({ now: next.board(), next: shut.level });
    expect(last.beams!.rays[0].on).not.toBe(last.body('bud'));
    expect(last.beams!.buds[0].open).toBe(true);
    expect(last.beams!.count.sunflowers).toBe(1);
  });
});

describe('the cost of a beam', () => {
  it('is far under a millisecond a step with three spotlights among a hundred shapes', () => {
    const lamps = [lamp(0.5, 13, -120, 40, 'l1'), lamp(9.5, 13, 120, 40, 'l2'), lamp(5, 13.4, 180, 40, 'l3')];
    const g = board([...lamps, bud(5, 0.5, 5)]);
    // Scribbles all over the board, piling up on the floor.
    const rnd = shaker(7);
    for (let i = 0; i < 1000 && g.drawn.length < 100; i++) {
      const [x, y] = [5 + 4 * rnd(), 6.5 + 5.5 * rnd()];
      g.drawShape(Array.from({ length: 6 }, (_, k): Vec => [x + k * 0.12 + 0.03 * rnd(), y + 0.25 * rnd()]));
    }
    run(g, 2);
    expect(g.drawn).toHaveLength(100);
    const beams = g.beams!;
    const watch = stopwatch();
    for (let n = 0; n < 7; n++) {
      watch.time(() => {
        for (let i = 0; i < 200; i++) beams.after(0, true);
      });
    }
    expect(beams.rays.some((r) => r.points.length > 2)).toBe(true);
    expect(watch.best / 200).toBeLessThan(0.4);
  });
});
