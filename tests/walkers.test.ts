import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { describeWalkers } from '../src/game/walkers';
import { bare, board, run } from './board';
import { stopwatch } from './stopwatch';

const walker = (x: number, y = 0.45, walks = 0.8, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', walks, ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const xOf = (g: Game, id = 'hen') => g.body(id)!.getPosition().x;
const yOf = (g: Game, id = 'hen') => g.body(id)!.getPosition().y;

/** Under way since these lines were drawn, or a dot high up in the corner. */
function walk(pieces: PieceDef[], lines: Vec[][] = [], extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, extra);
  for (const line of lines.length ? lines : [[[9.8, 13.5]] as Vec[]]) expect(g.drawShape(line)).toBe(true);
  return g;
}

describe('a sleepwalker', () => {
  it('waits for the first shape, then walks at her own pace, upright', () => {
    const g = board([walker(1)]);
    run(g, 1);
    expect(xOf(g)).toBe(1);
    g.drawShape([[9.8, 13.5]]);
    run(g, 5);
    expect(xOf(g)).toBeCloseTo(4.95, 1);
    expect(g.body('hen')!.getAngle()).toBe(0);
  });

  it('goes the other way with a speed below 0', () => {
    expect(xOf(run(walk([walker(8, 0.45, -1)]), 3))).toBeCloseTo(5.08, 1);
  });

  it('walks up a slope of 50 degrees and is turned round by one of 68', () => {
    const slope = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      return box('slope', 3 + Math.cos(a) * 1.5, Math.sin(a) * 1.5 - 0.15, 3, 0.3, { angle: deg });
    };
    expect(yOf(run(walk([walker(1), slope(50)]), 5))).toBeGreaterThan(1.5);
    const g = run(walk([walker(1), slope(68)]), 5);
    expect(yOf(g)).toBeLessThan(0.6);
    expect(g.walkers!.turns).toBe(1);
  });

  it('takes a step of a fifth of a metre, but not of a third', () => {
    expect(run(walk([walker(1), box('step', 4, 0.1, 2, 0.2)]), 5).walkers!.turns).toBe(0);
    expect(run(walk([walker(1), box('step', 4, 0.165, 2, 0.33)]), 3).walkers!.turns).toBe(1);
  });

  it('is turned round by a line that stands on its own, and does not knock it over', () => {
    const g = run(walk([walker(1, 0.45, 2)], [[[4, 1.6], [4, 0.1], [4.4, 0.1]]]), 2);
    expect(g.walkers!.walkers[0].dir).toBe(-1);
    expect(Math.abs(g.drawn[0].body.getAngle())).toBeLessThan(0.02);
    expect(xOf(run(g, 0.5))).toBeLessThan(2.9);
  });

  it('pushes a dot along', () => {
    const g = run(walk([walker(1)], [[[4, 0.2]]]), 6);
    expect(g.walkers!.turns).toBe(0);
    expect(g.drawn[0].body.getPosition().x).toBeGreaterThan(5.5);
  });

  it('walks over bumps and bends without a stop', () => {
    const line: Vec[] = Array.from({ length: 21 }, (_, i): Vec => [3 + i * 0.22, 0.2 + 0.25 * (1 - Math.cos((i / 20) * Math.PI * 4))]);
    const g = walk([walker(1)], [line]);
    let slowest = Infinity;
    run(g, 1);
    run(g, 8, () => (slowest = Math.min(slowest, g.body('hen')!.getLinearVelocity().length())));
    expect(g.walkers!.turns).toBe(0);
    expect(slowest).toBeGreaterThan(0.3);
    expect(xOf(g)).toBeGreaterThan(7);
  });

  it('falls off an edge, lands, and walks on the way she was going', () => {
    const g = run(walk([walker(1, 5.6), box('shelf', 1, 5, 2, 0.3)]), 5);
    expect(yOf(g)).toBeCloseTo(0.45, 1);
    expect(xOf(g)).toBeGreaterThan(4);
  });

  it('meets another, and both turn round', () => {
    const g = run(walk([walker(2), { ...walker(7, 0.45, -0.8), id: 'other' }]), 6);
    expect(g.walkers!.walkers.map((w) => w.dir)).toEqual([-1, 1]);
    expect(xOf(g, 'other') - xOf(g)).toBeGreaterThan(2);
  });

  it('knows a wall from a line that is still falling', () => {
    const g = run(walk([walker(1)], [[[1.7, 1.6], [5, 1.6]]]), 4);
    expect(g.walkers!.turns).toBe(0);
    expect(xOf(g)).toBeGreaterThan(3);
  });

  it('gives up where there is no room, and goes on once there is', () => {
    const g = run(walk([walker(5), box('a', 4.4, 0.5, 0.2, 1), box('gate', 5.62, 0.6, 0.2, 1.2, { gate: { to: [5.62, 3] } }), box('button', 8, 4, 1, 0.3, { button: { opens: 'gate', load: 1 } })]), 4);
    expect(g.walkers!.walkers[0].stuck).toBe(true);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
    g.drawShape([[7.6, 5], [8.4, 5], [7.6, 5.3], [8.4, 5.3]]);
    run(g, 6);
    expect(g.walkers!.walkers[0].stuck).toBe(false);
    expect(xOf(g)).toBeGreaterThan(6);
  });

  it('lets the board settle once she only walks to and fro, but not while anything new may come of it', () => {
    const g = walk([walker(5), box('a', 3, 0.5, 0.2, 1), box('b', 7, 0.5, 0.2, 1)]);
    run(g, 6);
    expect(g.settledFor).toBe(0);
    run(g, 12);
    expect(g.settledFor).toBeGreaterThan(1.4);
    expect(g.walkers!.idle).toBe(true);
    // She is still walking, and has to be painted.
    expect(g.pacing).toBe(true);
    // A bridge over the wall is news.
    g.drawShape([[4.6, 3], [5.4, 3]]);
    run(g, 1);
    expect(g.settledFor).toBe(0);
  });

  it('settles on a little planet as well, after a round or two', () => {
    const world: PieceDef = { id: 'world', shape: { kind: 'ball', r: 1.6 }, x: 5, y: 7, fixed: true, planet: { reach: 3, pull: 10 } };
    const g = walk([world, walker(5, 9.05)]);
    run(g, 8);
    expect(yOf(g)).toBeLessThan(6);
    run(g, 16);
    expect(g.settledFor).toBeGreaterThan(1);
  });

  it('comes out the same after an undo and in a replay', () => {
    const level = bare([walker(1, 6.6), box('left', 1.7, 6, 3.4, 0.3), box('right', 8.3, 6, 3.4, 0.3)], { win: [{ type: 'touch', a: 'hen', b: 'rightWall' }], hold: 0 });
    const g = new Attempt(level);
    g.drawShape([[2.8, 6.5], [7, 6.5]]);
    run(g, 3);
    g.drawShape([[5, 8], [5, 7]]);
    run(g, 1);
    const once = new Attempt(level);
    once.drawShape([[2.8, 6.5], [7, 6.5]]);
    const again = new Rewinder().undo(g)!;
    again.waiting = false;
    for (const a of [once, again]) while (a.status === 'running' && a.steps < 1200) a.step();
    expect(once.status).toBe('won');
    expect([again.steps, xOf(again), yOf(again)]).toEqual([once.steps, xOf(once), yOf(once)]);
    const shown = new Playback(once);
    for (let i = 0; i < 2000 && shown.status !== 'won'; i++) shown.step();
    expect([shown.steps, xOf(shown)]).toEqual([once.steps, xOf(once)]);
  });

  it('tells which way she goes', () => {
    expect(describeWalkers(board([walker(1)]).walkers!)).toMatch(/to the right/);
    expect(describeWalkers(board([walker(1), { ...walker(8, 0.45, -1), id: 'b' }]).walkers!)).toMatch(/2 hens walk, 1 to the left and 1 to the right/);
  });
});

describe('a sleepwalker and the rest of the farm', () => {
  it('is held up by a belt that is slower than she is, and turned round by one that is faster', () => {
    const belt = (speed: number) => box('belt', 5, 0.1, 4, 0.2, { belt: speed });
    expect(xOf(run(walk([walker(2), belt(-0.3)]), 8))).toBeGreaterThan(4);
    expect(run(walk([walker(2), belt(-1.6)]), 4).walkers!.turns).toBeGreaterThan(0);
  });

  it('walks on the ceiling where things fall up', () => {
    const g = run(walk([walker(3), box('ceiling', 5, 5, 5, 0.3)], [], { upside: [{ x: 1, y: 0, w: 8, h: 8 }] }), 4);
    expect(yOf(g)).toBeCloseTo(4.4, 1);
    expect(xOf(g)).toBeGreaterThan(4);
  });

  it('sticks to honey and stays there', () => {
    const g = run(walk([walker(1)], [[[3, 0.1], [5, 0.1]]], { inks: ['honey'] }), 9);
    expect(xOf(g)).toBeLessThan(3.2);
    expect(g.isMoving()).toBe(false);
  });

  it('holds a button down on her way over it', () => {
    const g = walk([walker(1), box('button', 3.5, 0.1, 1.6, 0.2, { button: { opens: 'gate', load: 3 } }), box('gate', 7, 1, 0.3, 2, { gate: { to: [7, 4] } })]);
    let highest = 0;
    run(g, 8, () => (highest = Math.max(highest, yOf(g, 'gate'))));
    expect(highest).toBeGreaterThan(1.5);
  });

  it('has a chick come after her', () => {
    const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 1, y: 0.35, skin: 'chick', density: 0.6, follows: 1.2 };
    const g = run(walk([walker(2.4), chick]), 6);
    expect(xOf(g)).toBeGreaterThan(6);
    expect(xOf(g) - xOf(g, 'chick')).toBeLessThan(1);
  });

  it('walks into a burrow, and on from where it comes out', () => {
    const burrows = [box('in', 3.6, 2.15, 1.6, 0.7, { burrow: { to: 'out' } }), box('out', 6.5, 0.35, 1.6, 0.7, { burrow: { to: 'in' } })];
    const g = run(walk([walker(1, 2.95), box('shelf', 1.5, 2.2, 2.6, 0.6), ...burrows]), 5);
    expect(xOf(g)).toBeGreaterThan(7);
    expect(g.walkers!.walkers[0].dir).toBe(1);
  });

  it('is caught by the fox', () => {
    const fox: PieceDef = { ...CATALOG.fox.make(), id: 'fox', x: 6, y: 0.528 };
    expect(run(walk([walker(3), fox]), 6).status).toBe('lost');
  });

  it('costs next to nothing, also where she is wedged in', () => {
    const wedged = walk([walker(5), box('a', 4.45, 0.5, 0.2, 1), box('b', 5.55, 0.5, 0.2, 1), { ...walker(1), id: 'w2' }, { ...walker(9, 0.45, -1), id: 'w3' }]);
    const watch = stopwatch();
    for (let i = 0; i < 3; i++) watch.time(() => run(wedged, 5));
    expect(watch.best / 300).toBeLessThan(0.5);
  });
});
