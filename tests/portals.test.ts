import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { FASTEST, LEAST, describePortals } from '../src/game/portals';
import { PORTAL_SOLUTIONS } from '../src/game/solutions/portal';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble, tumble } from './jumble';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const ink = { ink: 'portal' } as const;
const level = (x: number, y: number, w = 2): Vec[] => [[x - w / 2, y], [x + w / 2, y]];
const back = (line: Vec[]): Vec[] => [...line].reverse();
/** Drawn upwards, so that its arrow points to the right. */
const upright = (x: number, y: number, h = 2): Vec[] => [[x, y - h / 2], [x, y + h / 2]];

const start = (pieces: PieceDef[], lines: Vec[][], more: Partial<LevelDef> = ink): Game => {
  const g = board(pieces, more);
  for (const l of lines) expect(g.drawShape(l)).toBe(true);
  return g;
};
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity();
const went = (g: Game) => g.portals!.count.portalPasses;
/** Runs until something has gone through so many times, and says how fast the hen was right before the last one. */
const until = (g: Game, count = 1, seconds = 8): number => {
  let before = 0;
  for (let i = 0; i < seconds * 60 && went(g) < count; i++) {
    before = speed(g).length();
    g.step();
  }
  expect(went(g)).toBe(count);
  return before;
};

describe('a line in portal ink', () => {
  it('is straight, and hangs where it was drawn without touching anything', () => {
    const g = start([hen(5, 8)], [[[4, 5], [5, 6], [6, 5.1]], level(8.5, 2)]);
    const { from, to } = g.portals!.lines[0];
    expect(from).toEqual([4, 5]);
    expect(to[0]).toBeCloseTo(6, 1);
    expect(to[1]).toBeCloseTo(5, 9);
    run(g, 3);
    expect(g.drawn[0].body.getPosition()).toEqual(expect.objectContaining({ x: expect.closeTo(5, 1), y: expect.closeTo(5, 1) }));
    expect(g.isMoving()).toBe(false);
    // A line in another ink goes right across it.
    const both = start([], [level(5, 5), level(5, 9)], { inks: ['portal', 'normal'] });
    both.inkPick = 'normal';
    expect(both.drawShape([[5, 4], [5, 6]])).toBe(true);
  });

  it('keeps its slant when it is really slanted', () => {
    const { from, to } = start([], [[[2, 2], [4, 2.6]]]).portals!.lines[0];
    expect([from, to]).toEqual([[2, 2], [4, 2.6]]);
  });

  it('is nothing at all when it is too short, and uses nothing up', () => {
    const g = board([hen(5, 8)], { ...ink, inkLimit: 5 });
    expect(g.drawShape([[2, 2]])).toBe(false);
    expect(g.drawShape(level(5, 5, LEAST - 0.05))).toBe(false);
    expect([g.status, g.drawn.length, g.inkLeft]).toEqual(['ready', 0, 5]);
    expect(g.drawShape(level(5, 5, LEAST + 0.05))).toBe(true);
  });

  it('stops at what the pen went round', () => {
    const g = start([box('post', 5, 5, 0.4, 2)], [[[3, 5], [3, 7], [7, 7], [7, 5]]]);
    const { to } = g.portals!.lines[0];
    expect(to[0]).toBeLessThan(4.8);
    expect(to[0]).toBeGreaterThan(4.4);
  });

  it('waits for its partner before anything starts', () => {
    const g = start([hen(5, 8)], [level(5, 5)]);
    expect(g.status).toBe('ready');
    expect(g.portals!.waits).toBe(true);
    g.drawShape(level(2, 2));
    expect(g.status).toBe('running');
    expect(g.portals!.waits).toBe(false);
  });

  it('is joined in the order they are drawn, and each pair has a sign of its own', () => {
    const g = start([], [level(2, 2), level(5, 2), level(8, 2), level(2, 6)]);
    const [a, b, c, d] = g.portals!.lines;
    expect([a.mate, b.mate, c.mate, d.mate]).toEqual([b, a, d, c]);
    expect([a.sign, b.sign, c.sign, d.sign]).toEqual([0, 0, 1, 1]);
    expect(describePortals(g.portals!)).toContain('There are 4 lines');
  });

  it('leaves its partner for the next one when it is rubbed out', () => {
    const g = start([hen(5, 12)], [level(5, 4), level(2, 2)], { ...ink, erasers: 1 });
    expect(g.rubOut(g.drawn[1])).toBe(true);
    run(g, 0.1);
    expect(g.portals!.waits).toBe(true);
    g.drawShape(level(8, 6));
    until(g);
    expect(at(g).x).toBeCloseTo(8, 1);
  });

  it('is no good for a pin or the knife', () => {
    const g = board([hen(5, 8)], { ...ink, pins: 2 });
    g.drawShape(level(5, 5));
    g.drawShape(level(2, 2));
    expect(g.aimPin([5, 5])).toBeNull();
    const cut = start([], [level(5, 5), level(2, 2)], { ...ink, knives: 2 });
    cut.cut([5, 4], [5, 6]);
    expect(cut.portals!.lines).toHaveLength(2);
    expect(cut.portals!.lines[0].length).toBeCloseTo(2, 9);
  });
});

describe('going through', () => {
  it('turns a fall into a throw just as fast, the way the arrow points', () => {
    const g = start([hen(2.4, 9)], [level(2, 4), upright(5, 5)]);
    const angle = () => g.body('hen')!.getAngle();
    g.body('hen')!.setAngularVelocity(3);
    run(g, 0.9);
    const turned = angle();
    const by = () => (angle() - turned + 4 * Math.PI) % (2 * Math.PI);
    const before = until(g);
    const spin = g.body('hen')!.getAngularVelocity();
    expect(speed(g).x).toBeCloseTo(before, 0);
    expect(Math.abs(speed(g).y)).toBeLessThan(0.5);
    expect(spin).toBeGreaterThan(2);
    // As far along the one as along the other: 1.4 m of 2.
    expect(at(g).y).toBeCloseTo(5.4, 1);
    // And turned by the corner between the two.
    expect(by()).toBeGreaterThan(Math.PI / 2);
    expect(by()).toBeLessThan(Math.PI / 2 + 0.7);
  });

  it('goes the other way out of a line that was drawn the other way', () => {
    const g = start([hen(2, 9)], [level(2, 4), back(upright(7, 5))]);
    until(g);
    expect(speed(g).x).toBeLessThan(-8);
  });

  it('works from both sides, and in against the arrow is out against it', () => {
    const g = start([hen(2, 9)], [back(level(2, 4)), upright(7, 5)]);
    until(g);
    expect(speed(g).x).toBeLessThan(-8);
    const second = start([hen(8, 9)], [level(2, 4), level(8, 4)]);
    until(second);
    expect(at(second).x).toBeCloseTo(2, 1);
  });

  it('takes as much as is between the ends, and lets everything else pass', () => {
    const g = start([hen(3.2, 9)], [level(2, 4), level(8, 4)]);
    run(g, 2);
    expect(went(g)).toBe(0);
    expect(at(g).x).toBeCloseTo(3.2, 1);
    // Right at the end it goes in, and comes out a little further in, where it fits.
    const edge = start([hen(2.95, 9)], [level(2, 4), level(8, 4)]);
    until(edge);
    expect(at(edge).x).toBeCloseTo(8.55, 1);
  });

  it('is only for what is no longer than either line', () => {
    for (const [a, b, n] of [[0.85, 2, 0], [2, 0.85, 0], [0.95, 0.95, 1]]) {
      const g = start([hen(2, 9)], [level(2, 4, a), level(8, 4, b)]);
      run(g, 2);
      expect(went(g), `${a} and ${b}`).toBe(n);
    }
    // A plank that would fit end on doesn't, whichever way round it comes.
    const plank = start([box('plank', 2, 9, 0.3, 2.4, { fixed: false })], [level(2, 4), level(8, 4)]);
    run(plank, 1.2);
    expect(went(plank)).toBe(0);
  });

  it('carries lines in other inks, and nothing that is pinned', () => {
    const g = start([], [level(2, 4), level(8, 4)], { inks: ['portal', 'normal'] });
    g.inkPick = 'normal';
    g.drawShape(level(2, 8, 1));
    run(g, 2);
    expect(went(g)).toBe(1);
    expect(g.drawn[2].body.getPosition().x).toBeCloseTo(8, 0);
    const pivot = start([box('arm', 2, 5, 1.2, 0.3, { fixed: false, pivot: [0.5, 0] })], [upright(1.9, 2.5), level(8, 4)]);
    run(pivot, 2);
    expect(went(pivot)).toBe(0);
  });

  it('works for a line that lies on the floor, and throws things up out of one', () => {
    const g = start([hen(2, 9)], [level(2, 0.1), back(level(8, 0.1))]);
    const before = until(g);
    expect(speed(g).y).toBeCloseTo(before, 0);
    let top = 0;
    run(g, 1.5, () => (top = Math.max(top, at(g).y)));
    expect(top).toBeGreaterThan(7.5);
    // With its arrow down there is no way out. So the first one is nothing but a picture on the floor.
    const shut = start([hen(2, 9)], [level(2, 0.1), level(8, 0.1)]);
    run(shut, 4);
    expect(went(shut)).toBe(0);
    expect(at(shut).y).toBeCloseTo(0.45, 1);
  });

  it('touches nothing beyond the line on its way in', () => {
    const plate = { type: 'touch', a: 'hen', b: 'plate' } as const;
    const g = start([hen(2, 6), box('plate', 2, 1, 3, 0.4)], [level(2, 1.3), level(8, 9)]);
    let hit = false;
    run(g, 1.2, () => (hit ||= g.check(plate)));
    expect([went(g), hit]).toEqual([1, false]);
    const without = start([hen(2, 6), box('plate', 2, 1, 3, 0.4)], [level(5, 1.3), level(8, 9)]);
    run(without, 3);
    expect(without.check(plate)).toBe(true);
  });

  it('lets in what lies on a line once the way out is free', () => {
    // A block stands on the way out until it is taken away.
    const g = start([hen(2, 3), box('lid', 8, 1.2, 2.6, 1, { fixed: false, metal: true })], [level(2, 0.1), back(level(8, 0.1))]);
    run(g, 2);
    expect(went(g)).toBe(0);
    expect(g.isMoving()).toBe(false);
    g.body('lid')!.setPosition({ x: 5, y: 3 });
    run(g, 1);
    expect(went(g)).toBeGreaterThan(0);
  });

  it('is never faster than it can be, and comes to an end', () => {
    const g = start([hen(2, 6)], [level(2, 0.1), level(2, 12)]);
    let most = 0;
    let n = 0;
    run(g, 12, () => {
      if (went(g) > n) most = Math.max(most, speed(g).length());
      n = went(g);
    });
    expect(n).toBe(10);
    // One step of falling comes on top.
    expect(most).toBeLessThanOrEqual(FASTEST + 0.2);
    expect(most).toBeGreaterThan(FASTEST - 0.5);
    expect(g.isMoving()).toBe(false);
  });

  it('doesn\u2019t go straight back in where it came out', () => {
    // Thrown up out of a line in the air, she comes down on it again.
    const g = start([hen(2, 9)], [level(2, 5), back(level(8, 3))]);
    until(g);
    run(g, 4);
    expect(went(g)).toBe(1);
    expect(at(g).x).toBeCloseTo(8, 0);
    expect(at(g).y).toBeLessThan(1);
  });

  it('is a way through a fence of chicken wire, and past a fox', () => {
    const g = start([hen(2, 9), { id: 'fox', shape: { kind: 'fox', w: 1.8 }, x: 2, y: 0.594, fixed: true }], [level(2, 4), level(8, 9)], { ...ink, noDraw: [{ x: 4, y: 0, w: 1, h: 14 }] });
    run(g, 4);
    expect(g.status).toBe('running');
    expect(at(g).x).toBeCloseTo(8, 0);
  });

  it('is the same in both halves of a mirror: a line and its reflection are a pair', () => {
    const g = start([hen(2, 9)], [upright(2, 5)], { ...ink, mirror: true });
    expect(g.status).toBe('running');
    const [a, b] = g.portals!.lines;
    expect(a.mate).toBe(b);
    expect(a.arrow).toEqual([1, -0]);
    expect(b.arrow[0]).toBeCloseTo(-1, 9);
  });

  it('is no knock for an egg', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.3 }, x: 2, y: 9, fragile: 2 };
    const g = start([egg], [level(2, 1), upright(4, 8)]);
    run(g, 1.3);
    expect(went(g)).toBe(1);
    expect(g.status).toBe('running');
  });

  it('works from lines that are there from the start, with the first one drawn as the partner', () => {
    const g = board([hen(2, 9)], { ...ink, sketch: [{ points: level(2, 4), ink: 'portal' }] });
    expect(g.status).toBe('ready');
    g.drawShape(level(8, 6));
    until(g);
    expect(at(g).x).toBeCloseTo(8, 1);
  });
});

describe('the rest of the game with it', () => {
  const two = LEVELS.find((l) => l.id === 'portal-round')!;

  const look = (g: Game) => [...g.pieces, ...g.drawn].map(({ body: b }) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  const steps = (a: Attempt, n: number) => {
    for (let i = 0; i < n; i++) a.step();
  };

  // Before the hen is at the line, half through it, and long after.
  it.each([30, 74, 77, 110])('undo puts it all back after %i steps', (n) => {
    const made = bare([hen(2, 9), hen(2.2, 10.5, { id: 'two' })], ink);
    const a = new Attempt(made);
    for (const l of [level(2, 4), upright(4, 6)]) a.drawShape(l);
    steps(a, n);
    const before = stateOf(a);
    a.drawShape(level(8, 1));
    steps(a, 40);
    const back = new Rewinder().undo(a)!;
    expect(stateOf(back)).toBe(before);
    expect(back.portals!.waits).toBe(false);
    back.waiting = false;
    steps(back, 100);
    const straight = new Attempt(made);
    for (const l of [level(2, 4), upright(4, 6)]) straight.drawShape(l);
    steps(straight, n + 100);
    expect(stateOf(back)).toBe(stateOf(straight));
    expect(back.portals!.count).toEqual(straight.portals!.count);
  });

  it('comes out the same in a replay', () => {
    const a = new Attempt(two);
    for (const { points } of PORTAL_SOLUTIONS['portal-round']) a.drawShape(points);
    steps(a, 150);
    const again = new Playback(a);
    for (let i = 0; i < 400 && again.steps < a.steps - 5; i++) again.advance(i % 7 === 0 ? 0.25 : 0.031);
    while (again.steps < a.steps) again.step();
    expect(look(again)).toEqual(look(a));
    expect(again.portals!.count).toEqual(a.portals!.count);
  });

  it('free play keeps the pairs when the board is changed under them', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [hen(2, 9)] }, lines: [] });
    g.go();
    g.inkPick = 'portal';
    for (const l of [level(5, 2), level(8, 2), level(2, 4), upright(4, 6)]) g.drawShape(l);
    // Half through.
    until(g);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(next.portals!.lines.map((l) => [l.sign, next.portals!.lines.indexOf(l.mate!)])).toEqual([[0, 1], [0, 0], [1, 3], [1, 2]]);
    expect(next.portals!.crossing(next.body('hen')!)?.at).toBe(next.portals!.lines[3]);
    run(next, 0.3);
    expect(speed(next).x).toBeGreaterThan(8);
  });

  it('survives the editor and a shared link', () => {
    const made = cleanLevel({ ...bare([hen(2, 9), box('shelf', 7, 2, 2, 0.3)], ink), sketch: [{ points: level(2, 4), ink: 'portal' }] });
    expect(made).toBeTruthy();
    const again = decodeLevel(encodeLevel(made!));
    expect(again.ok && again.level.sketch).toEqual(made!.sketch);
    expect(again.ok && again.level.ink).toBe('portal');
  });

  it('holds together among everything else', () => {
    for (const seed of [3, 7, 11]) {
      expect(jumble(seed).level.inks).toContain('portal');
      expect(tumble(seed, 6)).toBe(tumble(seed, 6));
    }
  });

  it('costs next to nothing', () => {
    const watch = stopwatch();
    const g = start(Array.from({ length: 20 }, (_, i) => hen(1 + (i % 9), 7 + Math.floor(i / 9) * 1.5, { id: `h${i}` })), [level(2, 4), level(8, 4), level(5, 1), level(5, 12)]);
    for (let k = 0; k < 5; k++) watch.time(() => run(g, 2));
    expect(watch.best / 120).toBeLessThan(1);
  });
});
