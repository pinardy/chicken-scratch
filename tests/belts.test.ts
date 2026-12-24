import { describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { addPiece, remove, setPiece, starter, worked } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank, canTurn, dropIn, turned } from '../src/free/toys';
import { describeBelts } from '../src/game/belts';
import { BELT_LEVELS } from '../src/game/chapters/belts';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { loop } from './shapes';
import { SOLUTIONS } from './solutions';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 13]];

const belt = (x: number, y: number, w: number, speed: number, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'belt', shape: { kind: 'box', w, h: 0.5 }, x, y, fixed: true, belt: speed, ...more,
});
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'it', shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const bale = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'it', shape: { kind: 'box', w: 0.8, h: 0.8 }, x, y, ...more });
const button = (x: number, more: PieceDef['button'] = {}): PieceDef => ({
  id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x, y: 0.25, fixed: true, button: { opens: 'belt', load: 1, ...more },
});

function yard(pieces: PieceDef[], extra: Partial<LevelDef> = {}, first = DOT): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(first)).toBe(true);
  return g;
}
const at = (g: Game) => g.body('it')!.getPosition();
const speed = (g: Game) => g.body('it')!.getLinearVelocity();
/** Seconds until the board has been still for a second, or Infinity. */
function rest(g: Game, within = 20): number {
  for (let i = 0; i < within * 60; i++) {
    g.step();
    if (g.settledFor > 1) return g.time - 1;
  }
  return Infinity;
}

describe('a belt', () => {
  it('takes along what rests on it, exactly as fast as it goes itself', () => {
    for (const thing of [hen(4, 5.7), bale(4, 5.65)]) {
      for (const v of [2, -2]) {
        const g = yard([belt(4, 5, 7, v), thing]);
        run(g, 1);
        expect(speed(g).x, `${thing.shape.kind} ${v}`).toBeCloseTo(v, 2);
        // A hen rides sitting down, she doesn't roll.
        expect(Math.abs(g.body('it')!.getAngle())).toBeLessThan(0.05);
      }
    }
  });

  it('is the same with rope, where a step is made in three', () => {
    const g = yard([belt(4, 5, 7, 2), hen(2, 5.7)], { inks: ['normal', 'rope'] });
    run(g, 1.5);
    expect(speed(g).x).toBeCloseTo(2, 2);
    expect(at(g).x).toBeCloseTo(4.7, 0);
  });

  it('stands still until something is drawn', () => {
    const g = board([belt(4, 5, 7, 2), hen(2, 5.7)]);
    run(g, 2);
    expect(at(g).x).toBe(2);
    expect(g.belts!.belts[0].run).toBe(0);
  });

  it('carries uphill and brakes downhill, up to about 30 degrees', () => {
    for (const thing of [hen, bale]) {
      for (const [angle, climbs] of [[20, true], [30, true], [40, false]] as const) {
        const [c, s] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
        const g = yard([belt(5, 5, 7, 1.5, { angle }), thing(5 - 0.66 * s, 5 + 0.66 * c, { angle })]);
        run(g, 1.5);
        expect(speed(g).y > 0, `${angle} degrees`).toBe(climbs);
      }
      const g = yard([belt(5, 5, 7, 1, { angle: -20 }), thing(4, 6.1, { angle: -20 })]);
      run(g, 2);
      expect(speed(g).length()).toBeCloseTo(1, 1);
    }
  });

  it('runs round clockwise: the other way underneath, and also when it is upside down', () => {
    const under = yard([belt(5, 5, 6, 2)], { ink: 'balloon' }, [[5, 4], [6, 4]]);
    run(under, 1);
    expect(under.drawn[0].body.getLinearVelocity().x).toBeCloseTo(-2, 1);
    const over = yard([belt(4, 5, 7, 2, { angle: 180 }), hen(3, 5.7)]);
    run(over, 1);
    expect(speed(over).x).toBeCloseTo(2, 2);
  });

  it('gets no grip on ice', () => {
    const line: Vec[] = [[3, 5.4], [4.5, 5.4]];
    const [plain, ice] = [{}, { ink: 'ice' } as const].map((extra) => {
      const g = yard([belt(4, 5, 7, 2)], extra, line);
      run(g, 1);
      return g.drawn[0].body.getLinearVelocity().x;
    });
    expect(plain).toBeCloseTo(2, 1);
    expect(ice).toBeLessThan(0.5);
  });

  it('hands things on to the next one', () => {
    const g = yard([belt(2.5, 5, 4, 1.5), belt(6.8, 5, 4, 1.5, { id: 'belt2' }), hen(1.5, 5.7)]);
    run(g, 4);
    expect(at(g).x).toBeGreaterThan(6);
    expect(at(g).y).toBeCloseTo(5.7, 1);
  });
});

describe('a board with belts comes to rest', () => {
  it('with something held up against a wall for ever', () => {
    const wall: PieceDef = { id: 'wall', shape: { kind: 'box', w: 0.3, h: 2 }, x: 7, y: 6, fixed: true };
    for (const thing of [hen(4, 5.7), bale(4, 5.65)]) {
      const g = yard([belt(5, 5, 7, 2), wall, thing]);
      expect(rest(g)).toBeLessThan(9);
      expect(g.isMoving()).toBe(false);
      expect(at(g).x).toBeGreaterThan(6);
    }
    const g = yard([belt(5, 5, 7, 2), wall], {}, loop(4, 5.9, 0.5));
    expect(rest(g)).toBeLessThan(9);
  });

  it('but goes on being painted while something spins on the spot', () => {
    const g = yard([belt(5, 5, 6, 2), hen(5, 8, { pivot: [5, 8] })]);
    const spin = () => g.body('it')!.setAngularVelocity(3);
    run(g, 2.5, spin);
    expect(g.settledFor).toBe(0);
    run(g, 5, spin);
    expect(g.isMoving()).toBe(true);
    expect(g.belts!.idle).toBe(true);
    expect(g.settledFor).toBeGreaterThan(1);
    // Something new to look at.
    g.drawShape([[2.5, 9], [3.5, 9]]);
    run(g, 0.5, spin);
    expect(g.settledFor).toBe(0);
  });
});

describe('a button for a belt', () => {
  /** Something to press it with, a second after the start. */
  const press = (g: Game) => {
    run(g, 1);
    g.drawShape([[8.2, 0.75], [9.6, 0.75]]);
  };

  it('turns it round while it is down, and wakes what had come to rest on it', () => {
    const wall: PieceDef = { id: 'wall', shape: { kind: 'box', w: 0.3, h: 2 }, x: 6.5, y: 6, fixed: true };
    const g = yard([belt(4, 5, 6, 2), wall, hen(4, 5.7), button(8.9)]);
    expect(rest(g)).toBeLessThan(9);
    expect(g.gates!.buttons[0].sign).toBe(g.belts!.belts[0].sign);
    g.drawShape([[8.2, 0.75], [9.6, 0.75]]);
    run(g, 2);
    expect(g.belts!.belts[0].speed).toBe(-2);
    expect(speed(g).x).toBeLessThan(-1);
    expect(g.belts!.turns).toBe(1);
  });

  it('turns it back when it comes up, unless it stays down', () => {
    for (const stays of [false, true]) {
      const g = yard([belt(4, 5, 6, 2), button(8.9, stays ? { stays } : {})]);
      press(g);
      run(g, 2);
      g.drawn[1].body.setPosition({ x: 5, y: 1 });
      run(g, 2);
      expect(g.belts!.belts[0].speed).toBe(stays ? -2 : 2);
    }
  });

  it('starts out turned round if the button starts out pressed', () => {
    const g = board([belt(4, 5, 6, 2), button(8.9), bale(8.9, 0.9)]);
    expect(g.belts!.belts[0].speed).toBe(-2);
    expect(g.belts!.turning).toBe(false);
  });

  it('has a sign of its own next to those of the gates, and says so to a screen reader', () => {
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 0.4, h: 2 }, x: 8, y: 6, fixed: true, gate: { to: [8, 8] } };
    const g = board([belt(2, 9, 3, 1, { id: 'plain' }), belt(4, 5, 6, 2), gate, button(8.9), { ...button(2, { opens: 'gate' }), id: 'other' }]);
    expect(g.belts!.belts.map((b) => b.sign)).toEqual([null, 1]);
    expect(g.gates!.buttons.map((b) => b.sign)).toEqual([1, 0]);
    expect(describeBelts(g.belts!)).toBe('Conveyor belts carry things to the right. Pressing the button with the same sign turns a belt round.');
  });

  it('can be heard', () => {
    const turn = vi.spyOn(sfx, 'turnRound').mockImplementation(() => {});
    const g = yard([belt(4, 5, 6, 2), button(8.9)]);
    const sounds = gameSounds(g);
    press(g);
    run(g, 2, sounds);
    expect(turn).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});

describe('undo and replay', () => {
  it('play a level with a belt and a button the same way again', () => {
    const level = BELT_LEVELS.find((l) => l.id === 'belt-parcel')!;
    const play = () => {
      const g = new Attempt(level);
      g.drawShape(SOLUTIONS[level.id][0].points);
      run(g, 5);
      g.drawShape([[5, 9], [5.6, 9]]);
      return g;
    };
    const g = play();
    // The belt has been turned round by now, and undoing the second shape has to bring that back.
    expect(g.belts!.turns).toBe(1);
    const then = [at2(g), g.belts!.belts[0].run];
    const back = new Rewinder().undo(g)!;
    expect([at2(back), back.belts!.belts[0].run]).toEqual(then);

    const won = replay(level, SOLUTIONS[level.id]).game;
    const first = new Attempt(level);
    first.drawShape(SOLUTIONS[level.id][0].points);
    while (first.status === 'running') first.step();
    const again = new Playback(first);
    for (let i = 0; i < 60 * 30 && again.status !== 'won'; i++) again.step();
    expect(again.status).toBe('won');
    expect(again.time).toBe(won.time);
  });
  const at2 = (g: Game) => ({ ...g.body('hen')!.getPosition() });
});

describe('belts in free play', () => {
  const free = (pieces: PieceDef[]) => {
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    return g;
  };

  it('run when they come off the shelf, and carry on with whatever rides on them on the next board', () => {
    const empty = free([hen(5, 1)]);
    const now = empty.board();
    const made = dropIn(empty, now, 'belt')!;
    expect(canTurn(made.level.pieces.find((p) => p.id === made.id)!)).toBe(true);
    const dropped = empty.changed({ now, next: made.level });
    expect(dropped.belts!.belts[0].speed).toBe(1.5);

    const g = free([belt(4, 5, 7, 2), hen(2, 5.7)]);
    run(g, 1);
    const next = g.copy();
    expect(next.belts!.belts[0].run).toBe(g.belts!.belts[0].run);
    run(g, 1);
    run(next, 1);
    expect(at(next).x).toBeCloseTo(at(g).x, 1);
  });

  it('stay turned round for good on the next board, without turning round again', () => {
    const g = free([belt(4, 5, 6, 2), button(8.9, { stays: true }), bale(8.9, 1.2)]);
    run(g, 2);
    expect(g.belts!.belts[0].speed).toBe(-2);
    const now = g.board();
    const next = g.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p.id !== 'it') } });
    expect([next.belts!.belts[0].speed, next.belts!.turning]).toEqual([-2, false]);
    run(next, 1);
    expect([next.belts!.belts[0].speed, next.belts!.turns]).toEqual([-2, 0]);
    // Also when the belt is put up again somewhere else.
    const moved = g.changed({ now, next: setPiece(now, 'belt', (p) => turned(p, 1)) });
    expect([moved.belts!.belts[0].speed, moved.belts!.turning]).toEqual([-2, false]);
  });

  it('can be lifted from under what rides on them, even if that has come to rest', () => {
    const wall: PieceDef = { id: 'wall', shape: { kind: 'box', w: 0.3, h: 2 }, x: 7, y: 6, fixed: true };
    for (const seconds of [1, 12]) {
      const g = free([belt(5, 5, 7, 2), wall, hen(4, 5.7)]);
      run(g, seconds);
      const now = g.board();
      const gone = g.changed({ now, next: { ...now, pieces: now.pieces.filter((p) => p.id !== 'belt') } });
      run(gone, 3);
      expect(at(gone).y, `after ${seconds} s`).toBeLessThan(1);
    }
  });
});

describe('belts in the editor', () => {
  it('are joined up with buttons, whichever comes first, and let go of when they go', () => {
    const opens = (l: LevelDef, id: string) => l.pieces.find((p) => p.id === id)!.button!.opens;
    const one = addPiece(starter(1), 'button')!;
    expect(opens(one.level, one.sel)).toBeUndefined();
    const two = addPiece(one.level, 'belt')!;
    expect(opens(two.level, one.sel)).toBe(two.sel);
    const three = addPiece(addPiece(two.level, 'gate')!.level, 'button')!;
    expect(worked(three.level).map((p) => p.id)[0]).toBe(opens(three.level, three.sel));
    expect(cleanLevel(three.level, { draft: true })).not.toBeNull();
    expect(opens(remove(three.level, two.sel).level, one.sel)).toBeUndefined();
  });

  it('fit in a link, wires and all', () => {
    for (const level of BELT_LEVELS) {
      const back = decodeLevel(encodeLevel(level));
      expect(back.ok && back.level.pieces.map((p) => [p.belt, p.button?.opens !== undefined]), level.id).toEqual(level.pieces.map((p) => [p.belt, p.button !== undefined]));
    }
  });

  it('are what a level says, whatever else it says', () => {
    const pieces = [belt(4, 5, 6, 99), hen(1, 5)];
    const clean = cleanLevel(bare(pieces, { win: [{ type: 'above', a: 'it', y: 3 }] }))!;
    expect(clean.pieces[0].belt).toBe(6);
  });
});
