import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { dragHandle, handlesFor, pick } from '../src/editor/handles';
import { addPiece, keepOnBoard } from '../src/editor/ops';
import { fitScale } from '../src/editor/scales';
import { boundsOf } from '../src/editor/shapes';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank, resized } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { isHeld } from '../src/game/gates';
import { DEG } from '../src/game/geometry';
import { LEVELS } from '../src/game/levels';
import { BEAM_H, DIAL_R, LEVEL, MOST_TILT, describeScales, pivotOf, readScales, weightOf } from '../src/game/scales';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { bare, board, run } from './board';
import { replay } from './replay';
import { zigzag } from './shapes';
import { stopwatch } from './stopwatch';

const post = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 's', shape: { kind: 'box', w: 0.4, h: 6 }, x: 5, y: 3, fixed: true, scale: { arm: 2, drop: 1.2 }, ...more });
/** The top of a pan's plate while the beam is level. */
const PAN = 6 - 1.2;
const hen = (id: string, x: number, y = PAN + 0.45): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
/** A line of so many metres that lands flat in the right-hand pan. */
const inPan = (metres: number): Vec[] => zigzag(7 - 0.5, 7 + 0.5, PAN + 0.2, PAN + 0.9, Math.round(metres)).map(([x, y], _i, all): Vec => [7 + ((x - 7) * metres) / (all.length - 1) / Math.hypot(1, 0.7 / (all.length - 1)), y]);
const DOT: Vec[] = [[0.3, 0.3]];

const tilt = (g: Game, i = 0) => g.scales!.scales[i].beam.getAngle() / DEG;
const loads = (g: Game, i = 0) => g.scales!.scales[i].pans.map((p) => Number(p.load.toFixed(1)) + 0);
const balanced = (g: Game) => g.check({ type: 'balanced', a: 's' });
/** Until nothing moves any more, and at most for so long. */
function settle(g: Game, most = 12): number {
  let calm = 0;
  for (let i = 0; i < most * 60; i++) {
    g.step();
    calm = g.isMoving() ? 0 : calm + 1;
    if (calm > 30) return i / 60;
  }
  return Infinity;
}

afterEach(() => vi.restoreAllMocks());

describe('a pair of scales', () => {
  it('is only made where there is one', () => {
    expect(board([hen('h', 3)]).scales).toBeNull();
    expect(board([post()]).scales!.scales).toHaveLength(1);
  });

  it('hangs level and still while it is empty, and that is not balanced', () => {
    const g = board([post()]);
    g.drawShape(DOT);
    expect(settle(g)).toBeLessThan(2);
    expect(tilt(g)).toBeCloseTo(0, 5);
    expect(loads(g)).toEqual([0, 0]);
    expect(balanced(g)).toBe(false);
  });

  it('knows what stands in its pans before anything has moved', () => {
    const crate: PieceDef = { id: 'c', shape: { kind: 'box', w: 1, h: 0.5 }, x: 7, y: PAN + 0.25, density: 0.8 };
    const g = board([post(), hen('h', 3), crate, hen('k', 7, PAN + 0.5 + 0.45)]);
    // The hen is as heavy as 3.98 m of line, and the crate as 2.5 m.
    expect(loads(g)).toEqual([4, 6.5]);
  });

  it('sinks on the heavier side as far as it goes, and comes to rest there', () => {
    const g = board([post(), hen('h', 3)]);
    g.drawShape(DOT);
    expect(settle(g)).toBeLessThan(4);
    expect(tilt(g)).toBeCloseTo(MOST_TILT, 0);
    expect(loads(g)).toEqual([4, 0]);
    expect(balanced(g)).toBe(false);
    // Where it waits for something to change, without a step of work.
    expect(g.scales!.scales[0].beam.isAwake()).toBe(false);
  });

  it('is balanced by the same weight, give or take a quarter of a metre of line', () => {
    const outcome = (metres: number) => {
      const g = board([post(), hen('h', 3)]);
      expect(g.drawShape(inPan(metres))).toBe(true);
      expect(settle(g)).toBeLessThan(8);
      return { level: balanced(g), tilt: tilt(g), dings: g.scales!.count.dings };
    };
    for (const metres of [3.85, 4, 4.15]) expect(outcome(metres)).toMatchObject({ level: true, dings: 1 });
    for (const metres of [3, 3.5, 4.5, 5]) expect(outcome(metres)).toMatchObject({ level: false, dings: 0 });
    // Half a metre is about five degrees, and the heavier side is the one that is down.
    expect(outcome(3.5).tilt).toBeGreaterThan(LEVEL + 1.5);
    expect(outcome(4.5).tilt).toBeLessThan(-LEVEL - 1.5);
    // Whatever is too much, it stops at the same place.
    const g = board([post(), hen('h', 3)]);
    g.drawShape(zigzag(6.5, 7.5, PAN + 0.2, PAN + 1, 12));
    settle(g);
    expect(tilt(g)).toBeCloseTo(-MOST_TILT, 0);
  });

  it('keeps its pans level and what is in them where it was', () => {
    const g = board([post(), hen('h', 3)]);
    g.drawShape(DOT);
    run(g, 4);
    const [left] = g.scales!.scales[0].pans;
    expect(left.body.getAngle()).toBe(0);
    const at = g.body('h')!.getPosition();
    expect(Math.abs(at.x - left.body.getPosition().x)).toBeLessThan(0.1);
    expect(at.y).toBeCloseTo(left.body.getPosition().y - 1.2 + 0.45, 1);
  });

  it('is not balanced by a prop, nor by a pan that rests on something', () => {
    const g = board([post(), hen('h', 3)]);
    // A post under the hen's pan, and a dot in the other one.
    g.drawShape([[3, 0.1], [3, PAN - 0.25]]);
    g.drawShape([[7.3, PAN + 0.3]]);
    settle(g);
    expect(Math.abs(tilt(g))).toBeLessThan(LEVEL);
    expect(g.scales!.scales[0].pans[0].propped).toBe(true);
    expect(balanced(g)).toBe(false);
    expect(readScales(g.scales!)).toContain('props');
  });

  it('weighs a balloon as less than nothing', () => {
    expect(weightOf([[0, 0], [1, 0]], 'balloon')).toBeCloseTo(-1.5);
    expect(weightOf([[0, 0], [1, 0]], 'normal')).toBeCloseTo(1);
    const g = board([post(), hen('h', 3), hen('k', 7)], { inks: ['balloon'] });
    g.drawShape([[6.5, 3.5], [7.5, 3.5]]);
    settle(g);
    // A metre of it takes a metre and a half off.
    expect(g.scales!.scales[0].pans[1].load).toBeCloseTo(3.98 - 1.5, 0);
    expect(tilt(g)).toBeGreaterThan(10);
  });

  it('weighs the same on the moon, with three rounds to a step, and after vanishing ink has gone', () => {
    for (const extra of [{ moon: true }, { inks: ['normal', 'rope'] as const }]) {
      const g = board([post(), hen('h', 3), hen('k', 7)], extra as Partial<LevelDef>);
      g.drawShape(DOT);
      expect(settle(g)).toBeLessThan(6);
      expect(loads(g)).toEqual([4, 4]);
      expect(balanced(g)).toBe(true);
    }
    const crate = (id: string, x: number): PieceDef => ({ id, shape: { kind: 'box', w: 1, h: 0.5 }, x, y: PAN + 0.25 });
    const g = board([post(), crate('h', 3), crate('k', 7)], { inks: ['vanish'] });
    expect(g.drawShape([[6.5, PAN + 0.8], [7.5, PAN + 0.8]])).toBe(true);
    run(g, 3);
    expect(balanced(g)).toBe(false);
    // Asleep at the stop when the line goes, and woken by that.
    run(g, 6);
    expect(g.drawn[0].gone).toBe(true);
    expect(balanced(g)).toBe(true);
  });

  it('counts what lies on the beam by how far out it lies', () => {
    const g = board([post(), hen('h', 3)]);
    // Eight metres of line, half way out on the other arm.
    g.drawShape(zigzag(5.5, 6.5, 6.3, 6.9, 8));
    settle(g);
    expect(loads(g)).toEqual([4, 0]);
    expect(Math.abs(tilt(g))).toBeLessThan(6);
    // Level or not, an empty pan is not balanced.
    expect(balanced(g)).toBe(false);
  });

  it('is left alone by which way things fall: a board that is tipped, and a zone that is upside down', () => {
    const tipped = board([post()], { tilt: 20 });
    tipped.drawShape(DOT);
    tipped.tip(20);
    run(tipped, 3);
    expect(tilt(tipped)).toBeCloseTo(0, 3);
    const flipped = board([post()], { upside: [{ x: 0, y: 2, w: 10, h: 10 }] });
    flipped.drawShape(DOT);
    run(flipped, 3);
    expect(tilt(flipped)).toBeCloseTo(0, 3);
    expect(flipped.scales!.scales[0].pans[0].body.getPosition().y).toBeCloseTo(6, 3);
  });

  it('keeps a pan level that honey sticks to', () => {
    const g = board([post(), hen('h', 3), hen('k', 7)], { inks: ['honey'] });
    g.drawShape([[6.6, PAN - 0.25], [7.4, PAN - 0.25]]);
    expect(settle(g)).toBeLessThan(8);
    expect(g.honey!.welds.length).toBeGreaterThan(0);
    expect(g.scales!.scales[0].pans[1].body.getAngle()).toBe(0);
    expect(loads(g)).toEqual([4, 4.8]);
  });

  it('makes a gate wait that comes up under a pan', () => {
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 1.2, h: 0.3 }, x: 3, y: 1, fixed: true, gate: { to: [3, 7] } };
    const button: PieceDef = { id: 'btn', shape: { kind: 'box', w: 1, h: 0.3 }, x: 9, y: 0.15, fixed: true, button: { opens: 'gate', load: 0.2 } };
    const g = board([post(), hen('h', 3), gate, button]);
    expect(isHeld(g.scales!.scales[0].pans[0].body)).toBe(true);
    g.drawShape([[9, 1]]);
    run(g, 6);
    expect(g.body('gate')!.getPosition().y).toBeLessThan(PAN);
    expect(tilt(g)).toBeCloseTo(MOST_TILT, 0);
  });

  it('never trembles for ever under a pile, and a step stays cheap', () => {
    const crate = (id: string, x: number, y: number): PieceDef => ({ id, shape: { kind: 'box', w: 0.7, h: 0.5 }, x, y });
    const g = board([post({ scale: { arm: 2.5, drop: 1.4 } }), crate('a', 2.4, 6 - 1.4 + 0.25), crate('b', 2.6, 6 - 1.4 + 0.75), crate('c', 7.5, 6 - 1.4 + 0.25), crate('d', 7.5, 6 - 1.4 + 0.75), crate('e', 7.4, 6 - 1.4 + 1.25)]);
    g.drawShape(zigzag(7, 8, 6.5, 7, 3));
    expect(settle(g, 20)).toBeLessThan(15);
    const watch = stopwatch();
    watch.time(() => run(g, 5));
    expect(watch.best / 300).toBeLessThan(1);
  });
});

describe('the sounds of scales', () => {
  const listen = (): string[] => {
    const heard: string[] = [];
    for (const name of Object.keys(sfx)) vi.spyOn(sfx as unknown as Record<string, () => void>, name).mockImplementation(() => void heard.push(name));
    return heard;
  };

  it('creaks as the beam goes over, and rings once when it comes level', () => {
    const heard = listen();
    const g = board([post(), hen('h', 3)]);
    const sounds = gameSounds(g);
    g.drawShape(DOT);
    run(g, 4, sounds);
    expect(heard).toContain('sway');
    expect(heard).not.toContain('trueUp');
    g.drawShape(inPan(4).map(([x, y]): Vec => [x - 0.12, y + 0.75]));
    run(g, 8, sounds);
    expect(heard.filter((x) => x === 'trueUp')).toHaveLength(1);
  });
});

describe('what is said about scales', () => {
  it('says what there is, and what each pan holds once the board has come to rest', () => {
    const g = board([post(), hen('h', 3)]);
    expect(describeScales(g.scales!)).toMatch(/^A pair of scales stands here/);
    g.drawShape(DOT);
    settle(g);
    expect(readScales(g.scales!)).toBe('The left pan is heavier by 4.0: the left pan holds 4.0 metres of line, the right pan 0.0.');
    const level = board([post(), hen('h', 3), hen('k', 7)]);
    level.drawShape(DOT);
    settle(level);
    expect(readScales(level.scales!)).toBe('The scales hang level.');
  });
});

describe('the scales chapter', () => {
  const mine = LEVELS.filter((l) => l.chapter === 'scales');

  it('has six levels, of which the first two are easy and the last is the boss', () => {
    expect(mine.map((l) => l.difficulty)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard', 'expert']);
    expect(mine.map((l) => Boolean(l.boss))).toEqual([false, false, false, false, false, true]);
    expect(mine[0].intro).toBeTruthy();
  });

  it('plays the same every time', () => {
    for (const level of mine) {
      const script = [{ at: 0, points: zigzag(6.6, 7.4, 9, 9.5, 3) }, { at: 1, points: [[2.5, 9]] as Vec[] }];
      const state = () => {
        const { game } = replay(level, script, 6);
        return game.scales!.scales.map((s) => [s.beam.getAngle(), ...s.pans.map((p) => [p.load, p.body.getPosition().y])]);
      };
      expect(state()).toEqual(state());
    }
  });
});

describe('scales in the editor', () => {
  const made = (): PieceDef => ({ ...CATALOG.scale.make(), id: 'p0', x: 5, y: 1.5 });
  const level = (p: PieceDef): LevelDef => ({ ...bare([p]), win: [{ type: 'balanced', a: p.id }] });

  it('takes up the room of its beam and its pans, and can be picked up by them', () => {
    const p = made();
    const b = boundsOf(p);
    expect(b.x0).toBeCloseTo(5 - 2 - 0.8);
    expect(b.x1).toBeCloseTo(5 + 2 + 0.8);
    expect(pick(level(p), [3, 1.75], 0.1)).toEqual(['p0']);
    expect(pick(level(p), [3.9, 2.4], 0.1)).toEqual([]);
    // All of it stays on the board, dial and all.
    expect(keepOnBoard(p, 0, 20)).toEqual([2.8, 14 - 1.5 - BEAM_H / 2 - DIAL_R]);
  });

  it('has a knob for how tall it is, how long its arms and how long its strings', () => {
    const l = level(made());
    const knobs = handlesFor(l, 'p0', 40);
    expect(knobs.map((k) => k.knob)).toEqual(['tall', 'arm', 'drop']);
    const pull = (knob: string, by: Vec) => {
      const h = knobs.find((k) => k.knob === knob)!;
      return dragHandle(l, 'p0', h, [h.at[0] + by[0], h.at[1] + by[1]]).pieces[0];
    };
    expect(pull('arm', [0.5, 0]).scale).toEqual({ arm: 2.5, drop: 1.2 });
    expect(pull('drop', [0, -0.5]).scale).toEqual({ arm: 2, drop: 1.7 });
    const taller = pull('tall', [0, 1]);
    expect(pivotOf(taller)[1]).toBeCloseTo(4);
    expect(taller.y - (taller.shape as { h: number }).h / 2).toBeCloseTo(0);
    // No further than they go, and strings never reach below the ground.
    expect(pull('arm', [9, 0]).scale!.arm).toBe(4);
    expect(pull('drop', [0, -9]).scale!.drop).toBe(2.8);
    expect(fitScale({ ...made(), x: 0.5 }).x).toBeCloseTo(2.8);
  });

  it('stands upright in whatever comes out of a link, and comes out as it went in', () => {
    const l = level({ ...made(), y: 1.5 });
    const back = decodeLevel(encodeLevel(cleanLevel(l)!));
    expect(back.ok && back.level.pieces[0]).toMatchObject({ scale: { arm: 2, drop: 1.2 }, fixed: true, x: 5, y: 1.5 });
    expect(back.ok && back.level.win).toEqual([{ type: 'balanced', a: back.ok && back.level.pieces[0].id }]);
    expect(cleanLevel(level({ ...made(), angle: 30 }))!.pieces[0].angle).toBeUndefined();
    expect(addPiece(bare(), 'scale')?.level.pieces[0].scale).toEqual({ arm: 2, drop: 1.2 });
  });
});

describe('scales in free play', () => {
  it('go on where they were when the board changes, and grow by their arms', () => {
    const start: LevelDef = { ...blank(1), pieces: [post(), hen('h', 3)] };
    let game = FreeGame.from({ level: start, lines: [] });
    game.go();
    for (let i = 0; i < 120; i++) game.step();
    const before = game.scales!.scales[0];
    const was = { angle: before.beam.getAngle(), load: before.pans[0].load };
    expect(was.angle).toBeGreaterThan(0.2);
    const now = game.board();
    game = game.changed({ now, next: { ...now, pieces: [...now.pieces, hen('k', 9, 0.45)] } });
    const after = game.scales!.scales[0];
    expect(after.beam.getAngle()).toBeCloseTo(was.angle, 6);
    expect(after.pans[0].load).toBeCloseTo(was.load, 6);
    game.step();
    expect(game.body('h')!.getPosition().y).toBeGreaterThan(3.5);
    expect(resized(post(), 1).scale!.arm).toBe(2.5);
  });
});
