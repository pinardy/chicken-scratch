import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { YARD_LEVELS } from '../src/game/chapters/yard';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 13]];

const hen = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...extra,
});
const fan = (x: number, y: number, angle: number, wind: { reach: number; push: number }): PieceDef => ({
  id: 'fan', shape: { kind: 'box', w: 0.7, h: 1.6 }, x, y, angle, fixed: true, wind,
});
const tramp = (spring: number, angle = 0): PieceDef => ({
  id: 'tramp', shape: { kind: 'box', w: 2.4, h: 0.5 }, x: 5, y: 0.25, angle, fixed: true, spring,
});
const fox = (x: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id: 'fox', shape: { kind: 'fox', w: 1.6 }, x, y: 0.528, ...extra,
});

/** A bare board that nothing can win, so a test can watch it for as long as it likes. */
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
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();

describe('fan', () => {
  it('blows what is in its stream, and nothing outside it', () => {
    const g = board([
      hen(3, 0.45),
      hen(9.4, 0.45, { id: 'beyond' }),
      hen(4, 4.45, { id: 'above' }),
      { id: 'shelf', shape: { kind: 'box', w: 3, h: 0.3 }, x: 4, y: 3.85, fixed: true },
      fan(1, 0.8, 0, { reach: 5, push: 9 }),
    ]);
    g.drawShape(DOT);
    run(g, 1);
    expect(at(g).x).toBeGreaterThan(4);
    expect(at(g, 'beyond').x).toBeCloseTo(9.4, 2);
    expect(at(g, 'above').x).toBeCloseTo(4, 2);
  });

  it('blows the way it is turned', () => {
    const left = board([hen(6, 0.45), fan(9, 0.8, 180, { reach: 5, push: 9 })]);
    left.drawShape(DOT);
    run(left, 1);
    expect(at(left).x).toBeLessThan(5);
    const up = board([hen(5, 3), fan(5, 0.35, 90, { reach: 6, push: 20 })]);
    up.drawShape(DOT);
    run(up, 1);
    expect(at(up).y).toBeGreaterThan(3.5);
  });

  it('is blocked by a drawn shape, and blows light shapes away', () => {
    const g = board([hen(5, 0.45), fan(1, 0.8, 0, { reach: 7, push: 9 })]);
    g.drawShape(zigzag(2.5, 3.5, 0.2, 1.4, 8));
    run(g, 3);
    expect(at(g).x).toBeLessThan(5.3);
    const light = board([hen(9.4, 6), fan(1, 0.8, 0, { reach: 7, push: 9 })]);
    light.drawShape([[3, 0.2], [3, 1.5]]);
    run(light, 2);
    expect(light.drawn[0].body.getPosition().x).toBeGreaterThan(4);
  });

  it('lets lines be drawn through its wind but not its housing', () => {
    const g = board([hen(8, 0.45), fan(1, 0.8, 0, { reach: 7, push: 9 })]);
    expect(g.beginStroke([1, 0.8])).toBe(false);
    expect(g.drawShape([[3, 0.3], [3, 3]])).toBe(true);
  });

  it('counts a hen pinned to a wall as settled', () => {
    const g = board([hen(6, 0.45), fan(3, 0.8, 0, { reach: 9, push: 9 })]);
    g.drawShape(DOT);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
  });

  it('holds a hen on an updraft until she settles, and drops her when the wind is cut off', () => {
    const g = board([hen(5.1, 3), fan(5, 0.35, 90, { reach: 6, push: 20 })]);
    g.drawShape(DOT);
    run(g, 16);
    expect(at(g).y).toBeGreaterThan(4);
    expect(g.settledFor).toBeGreaterThan(1.4);
    // A lid over the fan. She was asleep in mid-air, and has to notice.
    g.drawShape(zigzag(3.6, 6.4, 1, 1.8, 6));
    run(g, 2);
    expect(at(g).y).toBeLessThan(3);
  });
});

describe('trampoline', () => {
  const MAT = 0.5;
  /** Highest point of each bounce, measured from where she rests on the mat. */
  const peaks = (from: number, spring = 3) => {
    const g = board([hen(5, from), tramp(spring)]);
    g.drawShape(DOT);
    const out: number[] = [];
    let rising = false;
    let last = from;
    run(g, 6, () => {
      const { y } = at(g);
      if (rising && y < last) out.push(last - MAT - 0.45);
      // Exactly level for one step counts as still rising, or a peak could slip through.
      rising = y > last || (rising && y === last);
      last = y;
    });
    return out;
  };

  it('throws a hen to the same height, however far she fell', () => {
    expect(peaks(2.5)[0]).toBeCloseTo(3, 0);
    expect(Math.abs(peaks(2.5)[0] - peaks(9)[0])).toBeLessThan(0.15);
    expect(peaks(4, 5)[0]).toBeGreaterThan(4.7);
  });

  it('loses height with every repeat, so she comes to rest', () => {
    const p = peaks(5);
    expect(p.length).toBeGreaterThan(3);
    for (let i = 1; i < 4; i++) expect(p[i]).toBeLessThan(p[i - 1] * 0.75);
    const g = board([hen(5, 5), tramp(3)]);
    g.drawShape(DOT);
    run(g, 14);
    expect(g.settledFor).toBeGreaterThan(1.4);
    expect(at(g).y).toBeCloseTo(MAT + 0.45, 1);
  });

  it('throws drawn shapes too, level or not', () => {
    for (const tilt of [0, 0.03, 0.3]) {
      const g = board([hen(1, 0.45), tramp(4)]);
      g.drawShape([[4.6, 2.5 - tilt], [5.4, 2.5 + tilt]]);
      let top = 0;
      run(g, 1);
      run(g, 1, () => (top = Math.max(top, g.drawn[0].body.getPosition().y)));
      expect(top, `tilt ${tilt}`).toBeGreaterThan(4);
    }
  });

  it('is only springy on top', () => {
    const g = board([hen(2.5, 0.45), tramp(4), fan(1, 0.8, 0, { reach: 5, push: 9 })]);
    g.drawShape(DOT);
    let top = 0;
    run(g, 4, () => (top = Math.max(top, at(g).y)));
    expect(top).toBeLessThan(1.2);
  });
});

describe('fox', () => {
  it('ends the attempt when he touches a hen or a chick', () => {
    const g = board([hen(5, 3), fox(5)]);
    g.drawShape(DOT);
    run(g, 2);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The fox got the hen.');
    const c = board([hen(5, 3, { skin: 'chick' }), fox(5)]);
    c.drawShape(DOT);
    run(c, 2);
    expect(c.lostMessage).toBe('The fox got the chick.');
  });

  it('uses the level\u2019s own message unless that is about something else', () => {
    const own = board([hen(5, 3), fox(5)], { lost: 'Snap.' });
    own.drawShape(DOT);
    run(own, 2);
    expect(own.lostMessage).toBe('Snap.');
    const floor: Partial<LevelDef> = { lose: [{ type: 'touch', a: 'hen', b: 'floor' }], lost: 'She fell.' };
    const caught = board([hen(5, 3), fox(5)], floor);
    caught.drawShape(DOT);
    run(caught, 2);
    expect(caught.lostMessage).toBe('The fox got the hen.');
    const fell = board([hen(2, 3), fox(6)], floor);
    fell.drawShape(DOT);
    run(fell, 2);
    expect(fell.lostMessage).toBe('She fell.');
  });

  it('takes no notice of shapes and hay', () => {
    const g = board([{ id: 'bale', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 5, y: 3 }, fox(5)]);
    g.drawShape([[4.5, 5], [5.5, 5]]);
    run(g, 5);
    expect(g.status).toBe('running');
  });

  it('is solid to draw against', () => {
    const g = board([hen(1, 0.45), fox(5)]);
    expect(g.beginStroke([5, 0.5])).toBe(false);
    expect(g.drawShape([[3, 0.5], [7, 0.5]])).toBe(false);
  });

  it('waits for the first shape, then stays between the ends of his patrol', () => {
    const g = board([hen(0.5, 0.45), fox(8, { patrol: { to: 4 } })]);
    run(g, 2);
    expect(at(g, 'fox').x).toBe(8);
    g.drawShape(DOT);
    let lo = 99;
    let hi = 0;
    run(g, 12, () => {
      lo = Math.min(lo, at(g, 'fox').x);
      hi = Math.max(hi, at(g, 'fox').x);
    });
    expect(lo).toBeCloseTo(4, 3);
    expect(hi).toBeCloseTo(8, 3);
  });

  it('turns back at a shape in his way', () => {
    const g = board([hen(1, 0.45), fox(8, { patrol: { to: 1 } })]);
    g.drawShape([[4, 0.3], [4.4, 1.4], [4.8, 0.3]]);
    run(g, 12);
    expect(g.status).toBe('running');
    expect(g.yard!.foxes[0].walked).toBeGreaterThan(5);
  });

  it('lets the board settle while he paces', () => {
    const g = board([hen(1, 0.45), fox(8, { patrol: { to: 5 } })]);
    g.drawShape([[2, 0.2], [3, 0.2]]);
    run(g, 5);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(1.4);
  });

  it('stops where he is once the attempt is over', () => {
    const g = board([hen(4, 0.45), fox(8, { patrol: { to: 1 } })]);
    g.drawShape(DOT);
    run(g, 6);
    expect(g.status).toBe('lost');
    const { x } = at(g, 'fox');
    run(g, 1);
    expect(at(g, 'fox').x).toBeCloseTo(x, 5);
  });
});

describe('yard levels', () => {
  it('replay exactly the same way every time', () => {
    for (const level of YARD_LEVELS) {
      const [a, b] = [new Game(level), new Game(level)];
      for (const g of [a, b]) {
        g.drawShape([[6, 2.5], [7, 2.8]]);
        run(g, 5);
      }
      for (const p of a.pieces) expect(at(b, p.def.id), `${level.id} ${p.def.id}`).toEqual(at(a, p.def.id));
    }
  });
});
