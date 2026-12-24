import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { setPiece } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank, dropIn, resized } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { DEG } from '../src/game/geometry';
import { MILL_LEVELS } from '../src/game/chapters/mills';
import { cutAtMills, describeMills, sailsOf } from '../src/game/mills';
import { sfx } from '../src/game/sound';
import type { PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { loop, zigzag } from './shapes';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 13]];

const mill = (more: Partial<PieceDef> = {}, r = 2, sails = 4): PieceDef => ({
  id: 'mill', shape: { kind: 'mill', r, sails }, x: 5, y: 7, turn: 60, fixed: true, ...more,
});
const shelf = (x: number, y: number, w = 2): PieceDef => ({ id: 'shelf', shape: { kind: 'box', w, h: 0.3 }, x, y, fixed: true });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });

/** How far it has turned, in degrees. */
const turned = (g: Game, id = 'mill') => g.body(id)!.getAngle() / DEG;
const speed = (g: Game) => g.body('mill')!.getAngularVelocity() / DEG;
const started = (pieces: PieceDef[], extra = {}) => {
  const g = board(pieces, extra);
  g.drawShape(DOT);
  return g;
};

describe('a windmill', () => {
  it('stands still until the attempt starts, and then turns steadily', () => {
    for (const turn of [60, -90, 15, 360]) {
      const g = board([mill({ turn, angle: 20 })]);
      run(g, 1);
      expect(turned(g)).toBeCloseTo(20, 9);
      g.drawShape(DOT);
      run(g, 1);
      const a = turned(g);
      run(g, 3);
      expect((turned(g) - a) / 3, `${turn}`).toBeCloseTo(turn, 3);
      const { x, y } = g.body('mill')!.getPosition();
      expect(Math.hypot(x - 5, y - 7)).toBeLessThan(1e-3);
    }
  });

  it('does not keep the board from settling, and is still painted', () => {
    const g = started([mill(), hen(8.5, 0.45)]);
    run(g, 4);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(0.5);
    expect(g.restless).toBe(true);
    expect(board([hen(5, 1)]).restless).toBe(false);
  });

  it('keeps the board going while it is moving something about', () => {
    // The hen is pushed along the shelf, slowly.
    const g = started([mill({ turn: 15, angle: -100 }, 2, 2), shelf(5, 4.8, 9), hen(5.5, 5.4)]);
    let still = 0;
    run(g, 2.5, () => {
      if (g.time > 0.5 && !g.isMoving()) still++;
    });
    expect(g.body('hen')!.getPosition().x).toBeGreaterThan(5.7);
    expect(still).toBe(0);
  });

  it('is stopped by a shelf, says so, and lets the board settle', () => {
    const g = started([mill({}, 2, 2), shelf(7.4, 8)]);
    run(g, 4);
    expect(g.mills!.isStuck(g.mills!.mills[0])).toBe(true);
    expect(g.mills!.count.jams).toBe(1);
    expect(Math.abs(speed(g))).toBeLessThan(1);
    expect(g.isMoving()).toBe(false);
  });

  it('has exactly as much room as its size says', () => {
    const g = started([mill({ y: 2 })]);
    let slowest = Infinity;
    run(g, 5, () => {
      if (g.time > 0.3) slowest = Math.min(slowest, speed(g));
    });
    expect(slowest).toBeGreaterThan(59);
  });

  it('lifts what it says it lifts, and no more', () => {
    for (const [metres, lifts] of [[6, true], [26, false]] as const) {
      // Dropped on the end of a level sail. A tight scribble, with its weight near the tip.
      const g = board([mill({ turn: 30 }, 2, 2)]);
      const rows = Math.round(metres / 1.02);
      expect(g.drawShape(zigzag(5.9, 6.9, 7.5, 7.5 + rows * 0.2, rows))).toBe(true);
      let top = 0;
      run(g, 1.5, () => (top = Math.max(top, turned(g))));
      if (lifts) expect(top).toBeGreaterThan(25);
      else expect(top).toBeLessThan(20);
    }
  });

  it('goes on once what held it up is gone', () => {
    const bale: PieceDef = { id: 'bale', shape: { kind: 'box', w: 1, h: 1 }, x: 6.7, y: 8.2, fixed: true };
    const g = started([mill({}, 2, 2), bale]);
    run(g, 2);
    expect(g.mills!.isStuck(g.mills!.mills[0])).toBe(true);
    g.body('bale')!.setPosition({ x: 0.6, y: 1 });
    run(g, 1);
    expect(g.mills!.isStuck(g.mills!.mills[0])).toBe(false);
    expect(speed(g)).toBeCloseTo(60, 1);
  });

  it('stops when the attempt is over', () => {
    const g = started([mill(), hen(8.5, 0.45)], { win: [{ type: 'above', a: 'hen', y: 0 }], hold: 1 });
    run(g, 4);
    expect(g.status).toBe('won');
    expect(speed(g)).toBeCloseTo(0, 6);
    expect(g.isMoving()).toBe(false);
  });

  it('is solid exactly where its sails are drawn', () => {
    const g = board([mill({ angle: 30 }, 2, 5)]);
    const body = g.body('mill')!;
    let fixtures = 0;
    for (let f = body.getFixtureList(); f; f = f.getNext()) fixtures++;
    expect(fixtures).toBe(6);
    for (const sail of sailsOf(g.pieces[0].def)) {
      const [cx, cy] = [0, 1].map((k) => sail.reduce((s, p) => s + p[k], 0) / sail.length);
      for (const [x, y] of sail) {
        expect(Math.hypot(x, y)).toBeLessThanOrEqual(2);
        const solid = (k: number) => {
          const w = body.getWorldPoint({ x: cx + (x - cx) * k, y: cy + (y - cy) * k });
          for (let f = body.getFixtureList(); f; f = f.getNext()) if (f.testPoint(w)) return true;
          return false;
        };
        expect(solid(0.98)).toBe(true);
        if (Math.hypot(x, y) > 1) expect(solid(1.05)).toBe(false);
      }
    }
  });

  it('tells a screen reader which way it goes', () => {
    expect(describeMills(board([mill({ turn: -30 })]).mills!)).toContain('clockwise');
    expect(board([hen(5, 1)]).mills).toBeNull();
  });

  it('never flings or swallows a hen', () => {
    for (let k = 0; k < 16; k++) {
      const g = started([mill({ turn: k % 2 ? 90 : -90, y: 5 }, 2, 2 + (k % 5)), hen(3 + k * 0.25, 9), shelf(5, 2.4, 6)]);
      let top = 0;
      run(g, 5, () => (top = Math.max(top, g.body('hen')!.getLinearVelocity().length())));
      expect(top, `hen ${k}`).toBeLessThan(14);
      const { x, y } = g.body('hen')!.getPosition();
      expect(x > 0.3 && x < 9.7 && y > 0.3).toBe(true);
    }
  });
});

describe('a windmill and lines', () => {
  it('can\u2019t be drawn through, but the space between the sails can', () => {
    const g = board([mill()]);
    expect(g.drawShape([[4, 11], [6.5, 9.2], [6.2, 8.2]])).toBe(true);
    const h = board([mill()]);
    h.beginStroke([6.2, 8.2]);
    h.extendStroke([6.2, 5.8]);
    expect(h.stroke!.at(-1)![1]).toBeGreaterThan(7);
  });

  it('cuts a line that a sail has swung into while it was being drawn', () => {
    const g = started([mill({ turn: 60 }, 2, 2)]);
    // Starts well above the right sail, which is on its way up.
    g.beginStroke([6.4, 8.2]);
    g.extendStroke([6.4, 11]);
    run(g, 0.7);
    expect(turned(g)).toBeGreaterThan(35);
    expect(g.endStroke()).toBe(true);
    const line = g.drawn.at(-1)!;
    const lowest = Math.min(...line.points.map(([, y]) => line.body.getWorldPoint({ x: 0, y }).y));
    expect(lowest).toBeGreaterThan(8.3);
    // Nothing overlaps, so nothing jumps.
    g.step();
    expect(line.body.getLinearVelocity().length()).toBeLessThan(2.5);
  });

  it('leaves a clear line alone, and nothing of one inside a sail', () => {
    const { mills } = board([mill()]).mills!;
    const clear: Vec[] = [[1, 1], [2, 2]];
    expect(cutAtMills(clear, mills, 0.09)).toBe(clear);
    expect(cutAtMills([[5.5, 7], [6.5, 7]], mills, 0.09)).toBeNull();
    expect(cutAtMills([[6, 7]], mills, 0.09)).toBeNull();
    const cut = cutAtMills([[6, 4], [6, 8]], mills, 0.09)!;
    expect(cut[0]).toEqual([6, 4]);
    expect(cut.at(-1)![1]).toBeLessThan(6.85);
  });

  it('winds up a rope that is tied to a sail', () => {
    const g = board([mill({ y: 8.5, angle: 30, turn: 90 }, 1.2, 3), hen(5, 0.45)], { ink: 'rope' });
    expect(g.drawShape([[5, 0.95], [5, 7.15]])).toBe(true);
    run(g, 6);
    expect(g.body('hen')!.getPosition().y).toBeGreaterThan(6);
  });

  it('is held by a rope that is tied to the ground', () => {
    const g = board([mill({ y: 6, angle: 90, turn: -40 }, 2.2, 2)], { ink: 'rope' });
    expect(g.drawShape([[5, 3.6], [5, 0.1]])).toBe(true);
    run(g, 5);
    expect(turned(g)).toBeGreaterThan(55);
    expect(g.isMoving()).toBe(false);
  });
});

describe('a windmill and the rest of the farm', () => {
  it('takes no notice of water or wind', () => {
    const fan: PieceDef = { id: 'fan', shape: { kind: 'box', w: 1, h: 0.6 }, x: 1, y: 3, fixed: true, wind: { reach: 6, push: 3 } };
    const g = started([mill({ y: 3 }), fan], { water: [{ x: 0, y: 0, w: 10, h: 4 }] });
    run(g, 1);
    const a = turned(g);
    run(g, 2);
    expect(turned(g) - a).toBeCloseTo(120, 0);
  });

  it('can knock an egg to pieces when it is quick, and not when it is slow', () => {
    for (const [turn, breaks] of [[330, true], [30, false]] as const) {
      const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 6.55, y: 5.61, skin: 'egg', fragile: 4 };
      const g = started([mill({ turn, angle: 0 }, 2, 2), shelf(6.55, 5.1, 0.5), egg]);
      run(g, 1);
      expect(Boolean(g.eggs!.spill), `${turn}`).toBe(breaks);
    }
  });

  it('can push a gate no further than anything else can', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 1, y: 0.25, fixed: true, button: { opens: 'gate' } };
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 0.3, h: 2 }, x: 7.1, y: 7, fixed: true, gate: { to: [7.1, 11] } };
    const g = started([mill({ angle: 45 }, 2.4), button, gate]);
    run(g, 3);
    expect(g.body('gate')!.getPosition().x).toBeCloseTo(7.1, 9);
    expect(g.mills!.count.jams).toBe(1);
  });
});

describe('undo and replay with a windmill', () => {
  const state = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle(), body.getAngularVelocity()]);

  it('comes out the same every time, and undo finds the sails where they were', () => {
    const play = (extra: boolean) => {
      let g = new Attempt(bare([mill(), hen(3.4, 9.6)]));
      g.drawShape(loop(6, 11, 0.4));
      run(g, 1.3);
      if (extra) {
        // Drawn while it turns, with a sail coming through.
        g.beginStroke([3, 8.6]);
        g.extendStroke([3.2, 11]);
        run(g, 0.4);
        expect(g.endStroke()).toBe(true);
        run(g, 0.5);
        g = new Rewinder().undo(g)!;
        expect(g.waiting).toBe(true);
        const a = turned(g);
        run(g, 1);
        expect(turned(g)).toBe(a);
        expect(g.isMoving()).toBe(false);
      }
      return g;
    };
    const plain = play(false);
    const undone = play(true);
    run(plain, 0.4);
    expect(state(undone)).toEqual(state(plain));
  });
});

describe('a windmill in free play', () => {
  const yard = (pieces: PieceDef[]) => {
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    return g;
  };
  /** The next board, with something done to the mill or nothing at all. */
  const changed = (g: FreeGame, change?: (p: PieceDef) => PieceDef) => {
    const now = g.board();
    return g.changed({ now, next: change ? setPiece(now, 'mill', change) : now });
  };

  it('keeps turning from where it was when the board changes', () => {
    const g = yard([mill(), hen(8.5, 0.45)]);
    run(g, 1.3);
    const other = changed(g);
    expect(other.mills!.idle).toBe(g.mills!.idle);
    expect(other.mills!.mills[0].body.getPosition()).toMatchObject({ x: 5, y: 7 });
    for (const b of [g, other]) run(b, 2);
    expect(Math.cos(turned(other) * DEG)).toBeCloseTo(Math.cos(turned(g) * DEG), 6);
    expect(other.mills!.count.jams).toBe(0);
    // "Again" puts it back as it was put there.
    expect(other.setup.level.pieces[0].angle).toBeUndefined();
  });

  it('is still stuck after a change, and does not groan again', () => {
    const g = yard([mill({}, 2, 2), shelf(7.4, 8)]);
    run(g, 3);
    const other = changed(g);
    expect(other.mills!.isStuck(other.mills!.mills[0])).toBe(true);
    run(other, 2);
    expect(other.mills!.count.jams).toBe(0);
  });

  it('can be moved and resized while it turns', () => {
    const g = yard([mill()]);
    run(g, 1);
    // It is picked up as a whole, not tugged at.
    expect(g.grab(g.body('mill')!, [5, 7])).toBe(false);
    let next = changed(g, (p) => ({ ...p, x: 3 }));
    expect(turned(next)).toBeCloseTo(turned(g), 6);
    next = changed(next, (p) => resized(p, -1));
    run(next, 1);
    expect(speed(next)).toBeCloseTo(60, 1);
    expect(next.pieces[0].def).toMatchObject({ x: 3, y: 7, shape: { kind: 'mill', r: 1.6 } });
  });

  it('comes out of the box with a place of its own, not from the sky', () => {
    const g = yard([hen(5, 0.45)]);
    const made = dropIn(g, g.board(), 'mill', () => 0.5)!;
    const p = made.level.pieces.find((q) => q.id === made.id)!;
    expect(p).toMatchObject({ fixed: true, shape: { kind: 'mill' } });
    const next = g.changed({ now: g.board(), next: made.level });
    run(next, 1);
    expect(Math.abs(next.body(made.id)!.getAngularVelocity())).toBeGreaterThan(0.9);
  });
});

describe('what a windmill sounds like', () => {
  afterEach(() => vi.restoreAllMocks());
  const listen = () => ({ sweep: vi.spyOn(sfx, 'sweep').mockImplementation(() => {}), jam: vi.spyOn(sfx, 'jam').mockImplementation(() => {}) });

  it('swishes now and then, however fast it goes', () => {
    const { sweep, jam } = listen();
    const g = started([mill({ turn: 360 }, 2, 6)]);
    run(g, 6, gameSounds(g));
    expect(sweep.mock.calls.length).toBeGreaterThan(2);
    expect(sweep.mock.calls.length).toBeLessThanOrEqual(6);
    expect(jam).not.toHaveBeenCalled();
  });

  it('groans once when it gets stuck', () => {
    const { jam } = listen();
    const g = started([mill({}, 2, 2), shelf(7.4, 8)]);
    run(g, 5, gameSounds(g));
    expect(jam).toHaveBeenCalledTimes(1);
  });
});

it('a windmill comes through a shared link as it was', () => {
  const level = MILL_LEVELS[1];
  const back = decodeLevel(encodeLevel(level));
  expect('level' in back && back.level.pieces.find((p) => p.shape.kind === 'mill')).toMatchObject({ shape: { kind: 'mill', r: 2.2, sails: 4 }, angle: 40, turn: 25 });
});
