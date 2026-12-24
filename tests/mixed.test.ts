import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { Attempt, Rewinder } from '../src/game/undo';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';

/** Mechanics that were built apart from each other, on one board. */

function level(pieces: PieceDef[], extra: Pick<LevelDef, 'inks' | 'pins' | 'inkLimit' | 'bonus'> = {}): LevelDef {
  return {
    id: 'test', title: '', difficulty: 'easy', goal: '', hint: '', hold: 0.5, pieces, par: { shapes: 1, time: 5 },
    win: [{ type: 'below', a: pieces[0].id, y: -5 }], ...extra,
  };
}
const run = (g: Game, s: number) => { for (let i = 0; i < s * 60; i++) g.step(); };
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef =>
  ({ id, shape: { kind: 'box', w, h }, x, y, ...more });

describe('rope and buttons', () => {
  const board = [box('b', 5, 0.25, 1.4, 0.5, { fixed: true, button: { load: 2 } })];
  it.each(['normal', 'rope'] satisfies InkChoice[])('a button weighs the same thing the same on a board with %s ink', (ink) => {
    const hen = new Game(level([...board, { id: 'hen', shape: { kind: 'ball', r: 0.3 }, x: 5, y: 0.8 }], { inks: [ink] }));
    // A dot far away sets things going.
    hen.drawShape([[1, 1]]);
    run(hen, 4);
    // 0.283 kg, and a metre of line is 0.16 kg.
    expect(hen.gates!.buttons[0].weight).toBeCloseTo((Math.PI * 0.09) / 0.16, 1);
  });
});

describe('rope and gates', () => {
  const gate = box('gate', 5, 5, 2, 0.4, { fixed: true, gate: { to: [5, 8] } });
  const button = box('b', 1.5, 0.25, 1.4, 0.5, { fixed: true, button: { opens: 'gate', load: 1 } });
  const bale = box('bale', 5, 2, 0.8, 0.8);
  const shelf = box('shelf', 5, 1.5, 2, 0.2, { fixed: true });
  const setUp = () => {
    const g = new Game(level([bale, gate, button, shelf], { inks: ['rope', 'normal'] }));
    // From the middle of the gate down to the bale.
    expect(g.drawShape([[5, 5], [5, 4], [5, 3], [5, 2.5]])).toBe(true);
    expect(g.drawn[0].rope!.ties.map((t) => t && (t.body === g.pieces[0].body ? 'bale' : 'other'))).toEqual(['other', 'bale']);
    return g;
  };
  it('a gate hoists what is tied to it, and lets it down again', () => {
    const g = setUp();
    g.inkPick = 'normal';
    expect(g.drawShape([[1, 1.2], [2, 1.2], [2, 2], [1, 2]])).toBe(true);
    run(g, 4);
    expect(g.gates!.gates[0].out).toBe(3);
    expect(g.pieces[0].body.getPosition().y).toBeGreaterThan(4.5);
    g.drawn[1].body.setPosition({ x: 9, y: 3 });
    run(g, 6);
    expect(g.gates!.gates[0].out).toBe(0);
    expect(g.pieces[0].body.getPosition().y).toBeLessThan(2.3);
  });

  const weigh = (g: Game) => {
    g.inkPick = 'normal';
    expect(g.drawShape([[1, 1.2], [2, 1.2], [2, 2], [1, 2]])).toBe(true);
    return g.drawn[g.drawn.length - 1].body;
  };

  it('a lift goes up with a hen on it who is tied to it', () => {
    const lift = box('gate', 5, 1, 3, 0.4, { fixed: true, gate: { to: [5, 6] } });
    const g = new Game(level([{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 1.65 }, lift, button], { inks: ['rope', 'normal'] }));
    expect(g.drawShape([[5, 1.65], [5.7, 1.7], [6.2, 1.6], [6.3, 1.4]])).toBe(true);
    expect(g.drawn[0].rope!.ties.every(Boolean)).toBe(true);
    run(g, 1);
    weigh(g);
    run(g, 5);
    expect(g.gates!.gates[0].out).toBe(5);
    expect(g.pieces[0].body.getPosition().y).toBeGreaterThan(5);
  });

  it('a gate that slides sideways takes along the rope that hangs down its front', () => {
    const door = box('gate', 4, 5, 0.4, 3, { fixed: true, gate: { to: [7, 5] } });
    const g = new Game(level([door, button], { inks: ['rope', 'normal'] }));
    expect(g.drawShape([[4, 6], [4.6, 6.1], [4.45, 5.5], [4.45, 4]])).toBe(true);
    run(g, 3);
    weigh(g);
    run(g, 5);
    expect(g.gates!.gates[0].out).toBe(3);
  });

  it('a gate that comes down on the rope tied to it does not crush it, and all is quiet', () => {
    const door = box('gate', 5, 1.05, 0.4, 2, { fixed: true, gate: { to: [5, 4] } });
    const g = new Game(level([door, button], { inks: ['rope', 'normal'] }));
    const weight = weigh(g);
    run(g, 4);
    expect(g.gates!.gates[0].out).toBeCloseTo(2.95);
    g.inkPick = 'rope';
    expect(g.drawShape([[5, 4], [5, 2.5], [5, 0.5], [7, 0.5]])).toBe(true);
    expect(g.drawn[1].rope!.ties[0]).not.toBeNull();
    run(g, 5);
    weight.setPosition({ x: 9, y: 3 });
    run(g, 20);
    expect(g.gates!.gates[0].out).toBeLessThan(0.6);
    expect(g.isMoving()).toBe(false);
  });
});

describe('rope and crates', () => {
  it('what hangs from a crate falls once the crate is smashed, even if all was at rest', () => {
    const crate = box('crate', 5, 8, 2, 1.2, { fixed: true, breaks: 6 });
    const bale = box('bale', 5.8, 5, 0.8, 0.8);
    const g = new Game(level([bale, crate], { inks: ['rope', 'normal'] }));
    expect(g.drawShape([[5.8, 8], [5.8, 7], [5.8, 6], [5.8, 5.5]])).toBe(true);
    run(g, 25);
    expect(g.pieces[0].body.getPosition().y).toBeGreaterThan(4.5);
    expect(g.isMoving()).toBe(false);
    g.inkPick = 'normal';
    expect(g.drawShape([[4.1, 13], [4.7, 13], [4.7, 12.5], [4.1, 12.5], [4.1, 12], [4.7, 12]])).toBe(true);
    run(g, 5);
    expect(g.crates!.smashed).toBe(1);
    expect(g.pieces[0].body.getPosition().y).toBeLessThan(1);
  });
});

describe('challenges', () => {
  const board = [box('bale', 5, 0.4, 0.8, 0.8)];
  it('count the ink of a rope like that of any other line', () => {
    const g = new Game(level(board, { inks: ['rope'], bonus: { type: 'ink', max: 3 } }));
    g.drawShape([[1, 3], [3, 3]]);
    expect(g.inkSpent).toBeCloseTo(2);
    expect(g.bonus!.missed).toBe(false);
    g.drawShape([[1, 5], [3, 5]]);
    expect(g.bonus!.missed).toBe(true);
  });
  it('are back within reach once the shape that spoiled them is undone', () => {
    const g = new Attempt(level(board, { bonus: { type: 'dots' } }));
    g.drawShape([[1, 3]]);
    run(g, 1);
    g.drawShape([[1, 5], [3, 5]]);
    expect(g.bonus!.missed).toBe(true);
    const back = new Rewinder().undo(g)!;
    expect(back.bonus!.missed).toBe(false);
    expect(back.bonus!.shapes).toBe(1);
  });
});

describe('everything at once', () => {
  it('can still be undone, to the very same board', () => {
    const l = level(
      [
        { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 3, y: 6 },
        box('perch', 3, 5.4, 1.6, 0.2, { fixed: true }),
        box('gate', 6, 3, 0.4, 2, { fixed: true, gate: { to: [6, 5.5] } }),
        box('b', 1.5, 0.25, 1.4, 0.5, { fixed: true, button: { opens: 'gate', load: 1 } }),
        box('crate', 8, 0.6, 1.2, 1.2, { breaks: 6 }),
        box('magnet', 9, 9, 1, 1, { fixed: true, magnet: { reach: 5, pull: 20 } }),
        box('iron', 7, 0.4, 0.6, 0.6, { metal: true }),
      ],
      { inks: ['rope', 'normal'], pins: 1, inkLimit: 14 },
    );
    const g = new Attempt(l);
    const lines: Array<['rope' | 'normal', Vec[]]> = [
      ['rope', [[3, 6], [3.5, 7.2], [5.6, 4]]],
      ['normal', [[1, 1.2], [2, 1.2], [2, 2]]],
      ['rope', [[7, 0.4], [7, 1.2], [7.6, 1.6]]],
    ];
    const poses = (a: Game) =>
      [...a.pieces.map((p) => p.body), ...a.drawn.flatMap((d) => d.links ?? [d.body])].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
    const seen: number[][][] = [];
    lines.forEach(([ink, line], i) => {
      g.inkPick = ink;
      seen.push(poses(g));
      expect(g.drawShape(line), `line ${i}`).toBe(true);
      if (i === 0) {
        expect(g.togglePin(g.aimPin([3.5, 7.2])!)).toBe('pinned');
        g.start();
      }
      run(g, 1.2);
    });
    const back = new Rewinder().undo(g)!;
    expect(poses(back)).toEqual(seen[2]);
    const further = new Rewinder().undo(back)!;
    expect(poses(further)).toEqual(seen[1]);
  });
});
