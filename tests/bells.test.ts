import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { nameOf } from '../src/editor/catalog';
import { defaultGoal } from '../src/editor/goals';
import { MOST } from '../src/editor/limits';
import { addPiece, duplicate, remove, setPiece } from '../src/editor/ops';
import { freeNote, setTune, winsByTune, withTuneGoal } from '../src/editor/tune';
import { REST, describeBells, signOf } from '../src/game/bells';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn, turned } from '../src/free/toys';
import { BELL_LEVELS } from '../src/game/chapters/bells';
import type { Game } from '../src/game/engine';
import { beatsOf, startsOf } from '../src/game/melodies';
import { sfx } from '../src/game/sound';
import type { Cond, LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const bell = (note: number, x: number, y = 5, more: Partial<PieceDef> = {}): PieceDef => ({ id: `b${note}`, shape: { kind: 'box', w: 1, h: 1 }, x, y, fixed: true, bell: note, ...more });
const ball = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'ball', shape: { kind: 'ball', r: 0.3 }, metal: true, x, y, ...more });
const rung = (...ids: string[]): Cond[] => ids.map((a) => ({ type: 'rung', a }));
const notes = (g: Game) => g.bells!.log.map((r) => r.note).join('');
const dot = (g: Game, x: number, y: number) => expect(g.drawShape([[x, y]])).toBe(true);
/** Three bells in a row, and a dot on each of these with time for the one before to ring. */
const order = (g: Game, on: number[], each = 1.2) => {
  for (const n of on) {
    dot(g, 2 * n + 0.1, 7);
    run(g, each);
  }
  return g;
};
const THREE = [bell(1, 2), bell(2, 4), bell(3, 6)];

describe('a bell', () => {
  it('rings at a knock, once, and the board settles after it', () => {
    const g = board([bell(4, 5)]);
    expect(g.check(rung('b4')[0])).toBe(false);
    dot(g, 5.1, 8);
    run(g, 6);
    expect(notes(g)).toBe('4');
    expect(g.check(rung('b4')[0])).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('says nothing to what only touches it, rests on it or leans against it', () => {
    // 4 cm above it, a plank laid across two of them, and a hen that comes to rest against one.
    const g = board([bell(1, 3), bell(2, 5), bell(3, 8, 0.5), { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 6.95, y: 0.45 }]);
    expect(g.drawShape([[2.4, 5.62], [5.6, 5.62]])).toBe(true);
    run(g, 5);
    expect(notes(g)).toBe('');
    expect(g.isMoving()).toBe(false);
  });

  it('counts a bounce with the hit it came from', () => {
    for (const bounce of [0.2, 0.5, 0.8]) {
      const g = board([bell(1, 5, 0.5), { id: 'wall1', shape: { kind: 'box', w: 0.2, h: 6 }, x: 4.55, y: 4, fixed: true }, { id: 'wall2', shape: { kind: 'box', w: 0.2, h: 6 }, x: 5.45, y: 4, fixed: true }, ball(5, 3, { bounce })]);
      dot(g, 9, 0.5);
      let quick = 0;
      let last = -Infinity;
      let n = 0;
      run(g, 8, () => {
        if (g.bells!.log.length === n) return;
        n = g.bells!.log.length;
        if (g.time - last < REST) quick++;
        last = g.time;
      });
      expect(quick).toBe(0);
      expect(n).toBeGreaterThan(0);
      // A springy ball is in the air for longer than that. Even so there is an end to it.
      expect(n).toBeLessThanOrEqual(bounce > 0.6 ? 6 : 2);
    }
  });

  it('rings again when something else hits it, or the same thing after a while', () => {
    const g = order(board(THREE), [1, 1, 1], 1);
    expect(notes(g)).toBe('111');
  });

  it('takes a knock from anything: a line that swings, a mill, a thing that is thrown', () => {
    const swing = board([bell(1, 5.6, 5.4)], { pins: 1 });
    expect(swing.drawShape([[4.5, 9], [2.5, 6]])).toBe(true);
    expect(swing.tapPin([4.5, 9])).toBe('pinned');
    swing.start();
    run(swing, 4);
    expect(notes(swing)).toMatch(/^1/);
    const mill = board([bell(2, 5, 5), { id: 'mill', shape: { kind: 'mill', r: 1.2, sails: 2 }, x: 3.4, y: 5, turn: 120, angle: 90 }]);
    dot(mill, 9, 1);
    run(mill, 3);
    expect(notes(mill)).toBe('2');
    const mole = board([bell(3, 5, 5), { id: 'hill', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 5, y: 0.25, fixed: true, mole: { every: 2, kick: 11 } }, { id: 'hen', shape: { kind: 'ball', r: 0.4 }, x: 5, y: 0.9 }]);
    dot(mole, 9, 1);
    run(mole, 3.5);
    expect(notes(mole)).toMatch(/^3/);
  });

  it('is rung by lightning', () => {
    const g = board([bell(6, 5, 12)], { storm: { every: 1 } });
    dot(g, 1, 0.3);
    run(g, 1.5);
    expect(notes(g)).toBe('6');
  });

  it('needs a harder fall on the moon, where the same drop is half as fast', () => {
    const from = (y: number, moon: boolean) => {
      const g = board([bell(1, 5)], { moon });
      dot(g, 5.05, y);
      return notes(run(g, 4));
    };
    // The speed that counts is halved as well, so it is the height that matters.
    for (const moon of [false, true]) {
      expect(from(5.68, moon)).toBe('');
      expect(from(6, moon)).toBe('1');
    }
  });

  it('is rung by a rope as one thing, however many links it has', () => {
    const g = board([bell(1, 5)], { ink: 'rope' });
    expect(g.drawShape([[3, 7.5], [7, 7.5]])).toBe(true);
    run(g, 3);
    expect(notes(g)).toBe('1');
  });
});

describe('a tune', () => {
  const tune = ['b1', 'b2', 'b3', 'b1'];

  it('is won by ringing all of it in order, and not before the last note', () => {
    const g = board(THREE, { tune, win: rung('b1', 'b2', 'b3'), hold: 0 });
    order(g, [1, 2, 3]);
    expect([g.status, g.bells!.played]).toEqual(['running', 3]);
    expect(rung('b1', 'b2', 'b3').map((c) => g.check(c))).toEqual([false, true, true]);
    order(g, [1], 1);
    expect(g.status).toBe('won');
  });

  it('starts over at a wrong note, which can be the first of the new start', () => {
    const g = board(THREE, { tune });
    order(g, [1, 2, 2]);
    expect([g.bells!.played, g.bells!.slips, g.bells!.next]).toEqual([0, 1, 1]);
    expect(g.check(rung('b2')[0])).toBe(false);
    order(g, [1, 1]);
    expect([g.bells!.played, g.bells!.slips, g.bells!.next]).toEqual([1, 2, 2]);
    expect(g.bells!.log.map((r) => r.verdict)).toEqual(['right', 'right', 'wrong', 'right', 'wrong']);
  });

  it('stays played, whatever else rings', () => {
    const g = order(board(THREE, { tune: ['b1', 'b2'] }), [1, 2, 3, 1]);
    expect([g.bells!.played, g.bells!.next]).toEqual([2, null]);
    expect(rung('b1', 'b2', 'b3').every((c) => g.check(c))).toBe(true);
  });

  it('goes by the note, so two bells with the same one are as good as each other', () => {
    const g = board([bell(1, 2), bell(1, 4, 5, { id: 'other' })], { tune: ['b1', 'b1'] });
    order(g, [2, 1]);
    expect(g.bells!.played).toBe(2);
    expect(rung('b1', 'other').every((c) => g.check(c))).toBe(true);
  });

  it('takes two at the very same moment in the order that fits', () => {
    for (const t of [['b1', 'b3'], ['b3', 'b1']]) {
      const g = board(THREE, { tune: t });
      dot(g, 2.1, 7);
      dot(g, 6.1, 7);
      run(g, 1);
      expect(g.bells!.played).toBe(2);
    }
  });

  it('is told in words', () => {
    const words = describeBells(board(THREE, { tune }).bells!);
    expect(words).toContain('circle, triangle, square, circle');
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(signOf)).size).toBe(8);
  });

  it('comes back with undo as it was', () => {
    const level: LevelDef = bare(THREE, { tune, win: rung('b1', 'b2', 'b3'), hold: 0 });
    const a = new Attempt(level);
    order(a, [1, 2]);
    const before = [a.bells!.played, notes(a), a.steps];
    order(a, [1]);
    expect(a.bells!.played).toBe(1);
    const back = new Rewinder().undo(a)!;
    expect([back.bells!.played, notes(back), back.steps]).toEqual(before);
    back.start();
    order(back, [3, 1]);
    expect(back.status).toBe('won');
  });
});

describe('bells in the editor', () => {
  const start = (): LevelDef => bare([], { win: [] });
  const withBells = (n: number): LevelDef => Array.from({ length: n }).reduce<LevelDef>((level) => addPiece(level, 'bell')!.level, start());
  const ids = (level: LevelDef) => level.pieces.map((p) => p.id);

  it('come with the next note each, copies too, and no more than eight', () => {
    const level = withBells(7);
    expect(level.pieces.map((p) => p.bell)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const more = duplicate(level, ids(level)[2])!;
    expect(more.level.pieces.at(-1)!.bell).toBe(8);
    expect(addPiece(more.level, 'bell')).toBeNull();
    // Below the original only once there is nothing left above.
    expect(freeNote([bell(3, 2), bell(8, 4)], 8)).toBe(1);
  });

  it('get a goal along with the tune', () => {
    const level = withBells(3);
    const [a, b, c] = ids(level);
    const next = setTune(level, [c, a, c]);
    expect(next.win).toEqual(rung(c, a));
    expect(winsByTune(next)).toBe(true);
    expect(defaultGoal(next)).toBe('Play the tune on the bells.');
    expect(defaultGoal({ ...next, win: rung(c, a, b) })).toBe('Play the tune and ring the other bells.');
    expect(defaultGoal({ ...next, win: rung(a) })).toBe('Ring one of the bells in the right order.');
    expect(defaultGoal({ ...level, win: rung(a, b, c) })).toBe('Ring all three bells.');
    expect(setTune(next, []).tune).toBeUndefined();
    expect(remove(next, c).level.tune).toEqual([a]);
  });

  it('leave other goals alone until they are asked for one, and always keep the last note in it', () => {
    const level: LevelDef = { ...withBells(8), win: [{ type: 'above', a: 'x', y: 3 }] };
    const all = ids(level);
    const next = setTune(level, all);
    expect([next.win.length, winsByTune(next)]).toEqual([1, false]);
    const made = withTuneGoal(next);
    expect([made.win.length, winsByTune(made)]).toEqual([MOST.goals, true]);
    expect(setTune(level, [...all, ...all]).tune).toHaveLength(MOST.tune);
  });

  it('go by their signs in a list', () => {
    const level = withBells(2);
    expect(level.pieces.map((p) => nameOf(level, p))).toEqual(['circle bell', 'triangle bell']);
    const same = { ...level, pieces: level.pieces.map((p) => ({ ...p, bell: 4 })) };
    expect(same.pieces.map((p) => nameOf(same, p))).toEqual(['bell 1', 'bell 2']);
  });
});

describe('bells in free play', () => {
  it('ring when they are tapped or given another note, and otherwise take no notice of what is done to the board', () => {
    const start = FreeGame.from({ level: { ...blank(1), pieces: [bell(3, 5)] }, lines: [] });
    start.go();
    for (let i = 0; i < 60; i++) start.step();
    start.poke('b3');
    for (let i = 0; i < 20; i++) start.step();
    expect(notes(start)).toBe('3');
    const { since } = start.bells!.bells[0];
    const more = putIn(start.board(), 'shelf', [2, 2])!;
    const next = start.changed({ now: start.board(), next: more.level });
    expect([notes(next), next.bells!.bells[0].since]).toEqual(['3', since]);
    const now = next.board();
    const higher = next.changed({ now, next: setPiece(now, 'b3', (p) => turned(p, -1)) });
    expect(notes(higher)).toBe('34');
  });
});

describe('what the bells sound like', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is their notes, and one that is wrong is heard to be', () => {
    const heard: string[] = [];
    vi.spyOn(sfx, 'bell').mockImplementation((n, _hard, _at, wrong) => void heard.push(`${n}${wrong ? '!' : ''}`));
    const g = board(THREE, { tune: ['b1', 'b2'] });
    const sounds = gameSounds(g);
    dot(g, 2.1, 7);
    run(g, 1.2, sounds);
    dot(g, 6.1, 7);
    run(g, 1.2, sounds);
    expect(heard).toEqual(['1', '3!']);
  });

  it('is a rhythm for the tunes that everybody knows, and an even one for the rest', () => {
    expect(beatsOf([3, 2, 1])).toEqual([1, 1, 2]);
    expect(beatsOf([4, 8])).toEqual([1, 2]);
    for (const level of BELL_LEVELS) {
      const g = board(level.pieces, { tune: level.tune });
      expect(beatsOf(g.bells!.tune)).toHaveLength(level.tune!.length);
      expect(startsOf(g.bells!.tune)).toHaveLength(level.tune!.length + 1);
    }
  });
});
