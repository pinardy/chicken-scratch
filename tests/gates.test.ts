import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 13]];

const button = (x: number, extra: PieceDef['button'] = {}, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x, y: 0.25, fixed: true, button: { opens: 'gate', ...extra }, ...more,
});
const gate = (x: number, y: number, to: Vec, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'gate', shape: { kind: 'box', w: 0.35, h: 2.4 }, x, y, fixed: true, gate: { to }, ...more,
});
/** Standing on the floor, and opening upwards. */
const door = (x = 7) => gate(x, 1.2, [x, 3.8]);
const bale = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id, shape: { kind: 'box', w: 0.8, h: 0.8 }, x, y, skin: 'hay', density: 0.6, ...more,
});
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more,
});

/** A board that nothing can win, so a test can watch it for as long as it likes. */
function board(pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game {
  return new Game({
    id: 'test', title: '', difficulty: 'easy', goal: '', hint: '', pieces,
    win: [{ type: 'above', a: pieces[0].id, y: 99 }], hold: 1, par: { time: 1, shapes: 1 }, ...extra,
  });
}
const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    g.step();
    each?.();
  }
};
const at = (g: Game, id: string) => g.body(id)!.getPosition();
const press = (g: Game, id = 'button') => g.gates!.buttons.find((b) => b.def.id === id)!;
/** A level line of this many metres, dropped onto the button from just above it. */
const weight = (metres: number, x = 3): Vec[] => [[x - metres / 2, 0.75], [x + metres / 2, 0.75]];

describe('button', () => {
  it('feels the weight of a line in metres, and takes what it says it takes', () => {
    for (const [metres, opens] of [[1.7, false], [2, true], [2.6, true]] as const) {
      const g = board([button(3, { load: 2 }), door()]);
      expect(g.drawShape(weight(metres))).toBe(true);
      run(g, 5);
      expect(press(g).weight).toBeCloseTo(metres, 1);
      expect(press(g).down, `${metres} m`).toBe(opens);
      expect(at(g, 'gate').y).toBeCloseTo(opens ? 3.8 : 1.2, 6);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('counts what is stacked on top of what is touching it', () => {
    const g = board([button(3, { load: 6 }), door(), bale('low', 3, 0.9), bale('mid', 3, 1.7), bale('top', 3, 2.5)]);
    g.drawShape(DOT);
    run(g, 3);
    // Each bale weighs as much as 2.4 m of line.
    expect(press(g).weight).toBeCloseTo(7.2, 1);
    expect(press(g).down).toBe(true);
    g.body('top')!.setPosition({ x: 9, y: 9 });
    run(g, 2);
    expect(press(g).down).toBe(false);
  });

  it('only counts the share of a leaning shape that it is holding up', () => {
    const g = board([button(3, { load: 9 }), door()]);
    // One end on the button, the other on the floor.
    g.drawShape([[3, 0.8], [5.4, 0.2]]);
    run(g, 3);
    expect(press(g).weight).toBeGreaterThan(0.8);
    expect(press(g).weight).toBeLessThan(2);
  });

  it('takes no notice of a knock, however hard', () => {
    // Bounced off at once by the trampoline of a line it is: 0.6 m of ink from eleven metres up.
    const g = board([button(3, { load: 2 }), door()], { ink: 'bouncy' });
    g.drawShape([[2.7, 12], [3.3, 12]]);
    let hit = 0;
    run(g, 5, () => {
      hit = Math.max(hit, g.gates!.buttons[0].recent.at(-1)!);
      expect(press(g).down).toBe(false);
    });
    expect(hit).toBeGreaterThan(2.3);
  });

  it('does not chatter once it is down', () => {
    // Exactly enough, on a shape that rocks for a while.
    const g = board([button(3, { load: 3 }), door()]);
    g.drawShape([[2.2, 1.6], [2.6, 0.9], [3.4, 0.9], [3.8, 1.6], [3.4, 1.9]]);
    run(g, 8);
    expect(g.gates!.count).toMatchObject({ press: 1, release: 0, open: 1, close: 0 });
    expect(g.isMoving()).toBe(false);
  });

  it('comes up again when the weight goes, unless it stays down', () => {
    for (const stays of [false, true]) {
      const g = board([hen(3, 0.95), button(3, stays ? { stays } : {}), door()]);
      g.drawShape(DOT);
      expect(press(g).down).toBe(true);
      g.body('hen')!.setPosition({ x: 5, y: 0.45 });
      run(g, 4);
      expect(press(g).down).toBe(stays);
      expect(at(g, 'gate').y).toBeCloseTo(stays ? 3.8 : 1.2, 6);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('can do without a gate', () => {
    const g = board([{ ...button(3), button: {} }]);
    g.drawShape(weight(1.5));
    run(g, 2);
    expect(press(g).down).toBe(true);
    expect(g.isMoving()).toBe(false);
  });
});

describe('gate', () => {
  it('is open from the start if its button has enough on it from the start', () => {
    const g = board([button(3, { load: 4 }), bale('a', 3, 0.9), bale('b', 3, 1.7), door()]);
    expect(at(g, 'gate').y).toBe(3.8);
    expect(g.pose(g.pieces[3], { x: 0, y: 0, a: 0 }).y).toBe(3.8);
    g.drawShape(DOT);
    run(g, 3);
    expect(at(g, 'gate').y).toBeCloseTo(3.8);
    expect(g.gates!.count.open).toBe(0);
  });

  it('moves at a steady speed, and the board is not settled until it is there', () => {
    const g = board([button(3), gate(7, 1.2, [7, 9])]);
    g.drawShape(weight(1.5));
    let fastest = 0;
    let last = 1.2;
    run(g, 8, () => {
      const { y } = at(g, 'gate');
      fastest = Math.max(fastest, (y - last) * 60);
      if (y !== last && y < 8.99) expect(g.isMoving()).toBe(true);
      last = y;
    });
    expect(fastest).toBeCloseTo(2.2, 3);
    expect(last).toBeCloseTo(9, 9);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1);
  });

  it('opens for any one of its buttons, and only closes when all are up', () => {
    const g = board([
      hen(3, 0.95), hen(5, 0.95, { id: 'hen2' }),
      button(3), button(5, {}, { id: 'button2' }), door(8),
    ]);
    g.drawShape(DOT);
    g.body('hen')!.setPosition({ x: 1, y: 0.45 });
    run(g, 2);
    expect(press(g).down).toBe(false);
    expect(at(g, 'gate').y).toBeCloseTo(3.8);
    g.body('hen2')!.setPosition({ x: 6.8, y: 0.45 });
    run(g, 3);
    expect(at(g, 'gate').y).toBeCloseTo(1.2);
  });

  it('stops short of whatever is under it, and carries on when that has gone', () => {
    for (const id of ['hen', 'bale']) {
      const g = board([
        id === 'hen' ? hen(7, 0.45) : bale('bale', 7, 0.4),
        hen(3, 0.95, { id: 'weight' }), button(3), gate(7, 1.2, [7, 3.8]),
      ]);
      g.drawShape(DOT);
      const start = { ...at(g, id) };
      g.body('weight')!.setPosition({ x: 1, y: 0.45 });
      run(g, 5);
      // Not squashed, not shoved, and nothing left to happen.
      expect(at(g, id).x).toBeCloseTo(start.x, 2);
      expect(at(g, id).y).toBeCloseTo(start.y, 1);
      const gap = at(g, 'gate').y - 1.2 - (id === 'hen' ? 0.9 : 0.8);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(0.1);
      expect(g.gates!.gates[0].waiting).toBe(true);
      expect(g.isMoving()).toBe(false);
      g.body(id)!.setPosition({ x: 9, y: 0.5 });
      run(g, 3);
      expect(at(g, 'gate').y).toBeCloseTo(1.2, 6);
    }
  });

  it('can be propped open with a line, and drawn on from there', () => {
    const g = board([hen(3, 0.95), button(3), door()]);
    g.drawShape([[7, 0.1], [7, 1.4]]);
    // It stands on its end for as long as nothing touches it, under a gate that is already open.
    g.body('hen')!.setPosition({ x: 1, y: 0.45 });
    run(g, 1.2);
    expect(at(g, 'gate').y).toBeGreaterThan(2.5);
  });

  it('never tunnels through or flings what gets in its way', () => {
    // Hens let go all around a gate that opens and closes on them.
    for (let k = 0; k < 24; k++) {
      const g = board([hen(6.2 + k * 0.07, [1.2, 5.5, 2.1, 7][k % 4]), hen(3, 0.95, { id: 'weight' }), button(3), door()]);
      g.drawShape(DOT);
      let top = 0;
      run(g, 5, () => {
        if (g.time > 0.3 && g.time < 0.32) g.body('weight')!.setPosition({ x: 1, y: 0.45 });
        if (g.time > 1) top = Math.max(top, g.body('hen')!.getLinearVelocity().length());
        const p = at(g, 'gate');
        const h = at(g, 'hen');
        const dx = Math.max(0, Math.abs(h.x - p.x) - 0.175);
        const dy = Math.max(0, Math.abs(h.y - p.y) - 1.2);
        expect(Math.hypot(dx, dy), `hen ${k}`).toBeGreaterThan(0.4);
      });
      expect(top).toBeLessThan(11.5);
      expect(g.gates!.busy).toBe(false);
    }
  });

  it('works as a lift, and brings its load to rest', () => {
    const lift = gate(7, 0.2, [7, 5], { shape: { kind: 'box', w: 2.4, h: 0.3 } });
    const g = board([bale('bale', 7, 0.75), bale('upper', 7, 1.55), button(3), lift]);
    g.drawShape(weight(1.4));
    let loose = 0;
    run(g, 6, () => (loose = Math.max(loose, Math.abs(at(g, 'bale').y - at(g, 'gate').y - 0.55))));
    expect(loose).toBeLessThan(0.03);
    expect(at(g, 'upper').y).toBeCloseTo(5 + 0.15 + 1.2, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('does not crush what it is lifting against something fixed', () => {
    const lift = gate(7, 0.2, [7, 5], { shape: { kind: 'box', w: 2.4, h: 0.3 } });
    const roof: PieceDef = { id: 'roof', shape: { kind: 'box', w: 3, h: 0.3 }, x: 7, y: 4, fixed: true };
    const g = board([bale('bale', 7, 0.75), bale('upper', 7, 1.55), button(3), lift, roof]);
    g.drawShape(weight(1.4));
    run(g, 6);
    expect(at(g, 'upper').y).toBeLessThan(3.86 - 0.4);
    expect(at(g, 'upper').y).toBeGreaterThan(3.35);
    expect(at(g, 'bale').y - at(g, 'gate').y).toBeGreaterThan(0.53);
    expect(g.isMoving()).toBe(false);
  });

  it('takes a bale along as a bridge', () => {
    const bridge = gate(2, 4, [6, 4], { shape: { kind: 'box', w: 2.4, h: 0.3 } });
    const g = board([bale('bale', 2, 4.55), button(8), bridge]);
    g.drawShape(weight(1.4, 8));
    run(g, 5);
    expect(at(g, 'bale').x).toBeCloseTo(6, 1);
  });

  it('drops what is standing on a trapdoor, and shuts again only when it is clear', () => {
    const trap = gate(6, 4, [8.5, 4], { shape: { kind: 'box', w: 2, h: 0.3 } });
    const g = board([bale('bale', 6, 4.55), hen(3, 0.95), button(3), trap]);
    g.drawShape(DOT);
    // Open from the start, so the bale is already on its way.
    run(g, 2);
    expect(at(g, 'bale').y).toBeLessThan(1);
    g.body('hen')!.setPosition({ x: 1, y: 0.45 });
    g.body('bale')!.setTransform({ x: 5.5, y: 4 }, 0);
    g.body('bale')!.setGravityScale(0);
    g.body('bale')!.setLinearVelocity({ x: 0, y: 0 });
    run(g, 3);
    expect(at(g, 'gate').x).toBeGreaterThan(5.5 + 0.4 + 1);
    expect(at(g, 'gate').x).toBeLessThan(5.5 + 0.4 + 1.07);
  });

  it('keeps a fox out, and does not come down on him', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 9, y: 0.462, patrol: { to: 5, speed: 2 } };
    const shut = board([fox, button(3), door()]);
    shut.drawShape(DOT);
    let least = 9;
    run(shut, 6, () => (least = Math.min(least, at(shut, 'fox').x)));
    expect(least).toBeGreaterThan(7.175 + 0.68);
    expect(least).toBeLessThan(7.175 + 0.75);
    const g = board([{ ...fox, x: 7, patrol: { to: 8, speed: 0.4 } }, hen(3, 0.95), button(3), door()]);
    g.drawShape(DOT);
    g.body('hen')!.setPosition({ x: 1, y: 0.45 });
    run(g, 1.5);
    // Above his ears for as long as he is under it.
    expect(at(g, 'gate').y - 1.2).toBeGreaterThan(0.9);
    run(g, 2);
    expect(at(g, 'gate').y).toBeCloseTo(1.2);
  });

  it('keeps lines out of where it is, not of where it was', () => {
    const g = board([button(3), door()]);
    expect(g.beginStroke([7, 1])).toBe(false);
    expect(g.drawShape([[5, 1], [8.5, 1]])).toBe(false);
    g.drawShape(weight(1.5));
    run(g, 4);
    expect(g.beginStroke([7, 4])).toBe(false);
    expect(g.drawShape([[6, 1.5], [8.5, 1.5]])).toBe(true);
  });

  it('cuts a line that it has crossed while it was being drawn, and gives the ink back', () => {
    const g = board([button(3), door()], { inkLimit: 10 });
    g.beginStroke([5, 3]);
    for (let x = 5; x <= 9; x += 0.1) g.extendStroke([x, 3]);
    const line = g.stroke!;
    g.stroke = null;
    g.cancelStroke();
    g.drawShape(weight(1.5));
    run(g, 3);
    const left = g.inkLeft;
    // The same line, begun when the gate was down.
    g.beginStroke([5, 3]);
    g.stroke = line;
    g.endStroke();
    const [a, b] = g.drawn[1].points;
    expect(b[0] - a[0]).toBeGreaterThan(1.6);
    expect(b[0] - a[0]).toBeLessThan(1.8);
    expect(left - g.inkLeft).toBeCloseTo(b[0] - a[0], 1);
  });

  it('plays the same way twice', () => {
    const play = () => {
      const g = board([hen(6.4, 4), bale('bale', 6.9, 5), button(3, { load: 2 }), door()]);
      g.drawShape(zigzag(2.6, 3.4, 1, 2, 3));
      run(g, 5);
      return g.pieces.map((p) => [p.body.getPosition().x, p.body.getPosition().y, p.body.getAngle()]);
    };
    expect(play()).toEqual(play());
  });
});
