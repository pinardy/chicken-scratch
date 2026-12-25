import { describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { cleanLevel } from '../src/editor/validate';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { FreeGame, MOST_LINES } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { pathLength } from '../src/game/geometry';
import { marksOf } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { CRUMB, LEAST, describeSnips } from '../src/game/snips';
import { sfx } from '../src/game/sound';
import { HALF, STROKE_W, bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { board, run } from './board';
import { loop } from './shapes';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const fixed = { fixed: true };
/** Handles to the left, blades to the right: they cut at height y, from just right of x to x + 0.9. */
const snips = (x: number, y: number, every = 1, more: Partial<PieceDef> = {}): PieceDef => box('snips', x, y, 1.8, 0.8, { fixed: true, snips: { every }, ...more });
/** A shelf at either side, for a plank to lie on, and scissors that stand up between them and reach through it. */
const bridge = (every = 1, more: Partial<PieceDef> = {}) => [box('a', 1.5, 2, 2, 4, fixed), box('b', 8.5, 2, 2, 4, fixed), snips(5, 4, every, { angle: 90, ...more })];
const PLANK: Vec[] = [[1, 4.1], [9, 4.1]];
const weight = (g: Game) => g.drawn.filter((d) => !d.gone).reduce((sum, d) => sum + bodiesOf(d).reduce((n, b) => n + b.getMass(), 0), 0) / STROKE_W;

describe('scissors', () => {
  it('snap on the beat, counted from the first shape', () => {
    const g = board([snips(5, 6, 2, { snips: { every: 2, first: 0.5 } })]);
    run(g, 3);
    expect(g.snips!.count.snaps).toBe(0);
    g.drawShape([[1, 1]]);
    const at: number[] = [];
    run(g, 5, () => {
      if (g.snips!.count.snaps > at.length) at.push(Number(g.time.toFixed(2)));
    });
    expect(at).toEqual([0.5, 2.5, 4.5]);
    expect(g.snips!.count.snipped).toBe(0);
  });

  it('cut a line in two where it lies across the dashes, and each half falls with its own weight', () => {
    const g = board(bridge());
    g.drawShape(PLANK);
    run(g, 0.98);
    expect(g.drawn).toHaveLength(1);
    run(g, 0.04);
    expect(g.drawn).toHaveLength(2);
    expect(g.snips!.count.snipped).toBe(1);
    expect(weight(g)).toBeCloseTo(8 - STROKE_W, 1);
    for (const d of g.drawn) expect(pathLength(d.points)).toBeCloseTo(4 - HALF, 1);
    run(g, 3);
    // Each half has tipped off its shelf into the gap, or lies on it.
    expect(g.drawn[0].body).not.toBe(g.drawn[1].body);
    expect(g.isMoving()).toBe(false);
  });

  it('count both halves as the one shape that was drawn', () => {
    const g = board(bridge(), { par: { time: 9, shapes: 1 } });
    g.drawShape(PLANK);
    run(g, 2);
    expect(g.shapes).toHaveLength(1);
    expect(g.result()).toMatchObject({ shapes: 1, underShapes: true });
    g.drawShape([[1, 8], [2, 8]]);
    expect(g.shapes).toHaveLength(2);
  });

  it('carry the motion on: cut in the air, both halves fly as they were', () => {
    const g = board([snips(5, 6, 0.5)]);
    const same = board([]);
    for (const x of [g, same]) {
      x.drawShape([[5.5, 4.5], [5.5, 7.5]]);
      x.drawn[0].body.setLinearVelocity({ x: 0, y: 3 });
      x.drawn[0].body.setAngularVelocity(0.4);
      run(x, 0.6);
    }
    expect(g.drawn).toHaveLength(2);
    const { body } = same.drawn[0];
    for (const d of g.drawn) {
      const c = d.body.getWorldCenter();
      const v = body.getLinearVelocityFromWorldPoint(c);
      expect(d.body.getLinearVelocity().y).toBeCloseTo(v.y, 1);
      expect(d.body.getLinearVelocity().x).toBeCloseTo(v.x, 1);
      expect(d.body.getAngularVelocity()).toBeCloseTo(body.getAngularVelocity(), 2);
    }
  });

  it('leave alone what is not across the dashes, dots and short bits', () => {
    const g = board([snips(5, 6, 0.1)]);
    g.drawShape([[5.6, 6]]);
    g.drawShape([[4.4, 7], [6.4, 7]]);
    g.drawShape([[8, 5], [8, 7]]);
    g.drawShape([[5.4, 6.4], [5.4, 6.4 - (LEAST - 0.05)]]);
    run(g, 0.15);
    expect(g.snips!.count.snaps).toBe(1);
    expect(g.drawn).toHaveLength(4);
    expect(g.drawn.some((d) => d.gone)).toBe(false);
  });

  it('sweep up what is too small', () => {
    const g = board([snips(5, 6, 0.1)]);
    g.drawShape([[5.5, 5.9], [5.5, 8]]);
    run(g, 0.1);
    expect(g.drawn).toHaveLength(1);
    expect(pathLength(g.drawn[0].points)).toBeLessThan(2);
    // A zig-zag cut so often that only crumbs are left of it.
    const h = board([snips(5, 6, 0.1)]);
    h.drawShape(Array.from({ length: 9 }, (_, i): Vec => [5.2 + i * 0.05, i % 2 ? 6.07 : 5.93]));
    h.drawShape(Array.from({ length: 9 }, (_, i): Vec => [5.2 + i * 0.08, i % 2 ? 6.12 : 5.88]));
    run(h, 0.1);
    expect(h.drawn.every((d) => d.gone || pathLength(d.points) >= CRUMB)).toBe(true);
    run(h, 2);
    expect(h.isMoving()).toBe(false);
  });

  it('open a ring with one cut and halve it with two', () => {
    const once = board([snips(5, 6, 0.1)]);
    once.drawShape(loop(6, 6, 0.6));
    run(once, 0.1);
    expect(once.drawn).toHaveLength(1);
    expect(pathLength(once.drawn[0].points)).toBeCloseTo(2 * Math.PI * 0.6 - STROKE_W, 0);
    const twice = board([box('snips', 5, 6, 3, 0.8, { fixed: true, snips: { every: 0.1 } })]);
    twice.drawShape(loop(5.6, 6, 0.5));
    run(twice, 0.1);
    expect(twice.drawn).toHaveLength(2);
  });

  it('are solid only at the handles', () => {
    const g = board([snips(5, 6, 1), { id: 'hen', shape: { kind: 'ball', r: 0.3 }, x: 5.6, y: 8 }, { id: 'other', shape: { kind: 'ball', r: 0.3 }, x: 4.4, y: 8 }]);
    g.drawShape([[1, 1]]);
    run(g, 1);
    expect(g.body('hen')!.getPosition().y).toBeLessThan(5);
    expect(g.body('other')!.getPosition().y).toBeGreaterThan(5);
    expect(g.drawShape([[5.6, 6.5], [5.6, 5.5]])).toBe(true);
    expect(g.beginStroke([4.4, 6])).toBe(false);
  });

  it('let the board settle, but not while there is still something to cut', () => {
    const g = board(bridge(6));
    g.drawShape([[2, 7], [2.5, 7]]);
    run(g, 3);
    expect(g.settledFor).toBeGreaterThan(1);
    expect(g.restless).toBe(true);
    const h = board(bridge(6));
    h.drawShape(PLANK);
    run(h, 5.9);
    expect(h.settledFor).toBe(0);
    run(h, 6);
    expect(h.settledFor).toBeGreaterThan(1);
  });

  it('sound: a snip on nothing, another for a cut', () => {
    const heard: string[] = [];
    for (const name of ['tick', 'snip', 'cut'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board(bridge(1));
    const sounds = gameSounds(g);
    g.drawShape(PLANK);
    run(g, 2.1, sounds);
    vi.restoreAllMocks();
    expect(heard).toEqual(['tick', 'cut', 'tick', 'snip']);
  });

  it('stop when the attempt is over', () => {
    const g = board(bridge(1), { win: [{ type: 'above', a: 'a', y: 0 }], hold: 0.5 });
    g.drawShape(PLANK);
    run(g, 3);
    expect(g.status).toBe('won');
    expect(g.drawn).toHaveLength(1);
  });

  it('come in any size', () => {
    for (const [w, h] of [[0.05, 0.05], [14, 0.05], [0.05, 14], [0.3, 3]]) {
      const g = board([box('snips', 5, 6, w, h, { fixed: true, snips: { every: 0.5 } })]);
      g.drawShape([[5, 13], [5.5, 13]]);
      run(g, 1);
      expect(g.snips!.count.snaps).toBe(2);
    }
  });
});

describe('scissors and rope', () => {
  const beam = box('beam', 5, 12, 6, 0.3, fixed);
  const bale = box('bale', 6, 7, 1, 1);

  it('cut it without losing any, and let go of what hung on it', () => {
    const g = board([beam, bale, snips(5.4, 9, 2)], { ink: 'rope' });
    g.drawShape([[6, 11.85], [6, 7.5]]);
    const all = weight(g);
    run(g, 1.95);
    expect(g.body('bale')!.getPosition().y).toBeGreaterThan(6.5);
    run(g, 1);
    expect(g.ropes!.ropes).toHaveLength(2);
    expect(g.ropes!.ropes.map((r) => r.ties.map(Boolean)).sort()).toEqual([[false, true], [true, false]]);
    expect(weight(g)).toBeCloseTo(all, 3);
    expect(g.body('bale')!.getPosition().y).toBeLessThan(6);
    expect(g.shapes).toHaveLength(1);
    expect(g.drawn).toHaveLength(2);
  });

  it('cut a loop of it twice, and take even the shortest off its knots', () => {
    const g = board([beam, box('snips', 5, 9, 3, 0.8, { fixed: true, snips: { every: 1 } })], { ink: 'rope' });
    g.drawShape([[4.8, 11.85], [4.8, 8], [6.2, 8], [6.2, 11.85]]);
    run(g, 1.1);
    expect(g.ropes!.ropes).toHaveLength(3);
    const h = board([box('post', 6, 9.6, 0.4, 0.8, fixed), box('bale', 6, 8.3, 0.8, 1.2), snips(5.6, 9.05, 1)], { ink: 'rope' });
    h.drawShape([[6, 9.19], [6, 8.91]]);
    expect(h.drawn[0].rope!.links).toHaveLength(1);
    run(h, 2.5);
    expect(h.body('bale')!.getPosition().y).toBeLessThan(1);
  });

  it('keep a rope tied to the half of a line that it was tied to', () => {
    const g = board([beam, snips(5, 9, 1, { x: 5, y: 9, angle: 90 })], { inks: ['normal', 'rope'] });
    g.drawShape([[2.5, 9.4], [7.5, 9.4]]);
    g.inkPick = 'rope';
    for (const x of [3, 7]) g.drawShape([[x, 11.85], [x, 9.5]]);
    run(g, 0.9);
    expect(g.drawn).toHaveLength(3);
    run(g, 1);
    expect(g.drawn).toHaveLength(4);
    const lines = g.drawn.filter((d) => !d.rope).map((d) => d.body);
    const ends = g.ropes!.ropes.map((r) => r.ties[1]!.body);
    expect(new Set(ends)).toEqual(new Set(lines));
    run(g, 8);
    // Both dangle, and neither has come down.
    for (const b of lines) expect(b.getPosition().y).toBeGreaterThan(5);
  });
});

describe('scissors and the rest', () => {
  it('honey holds on to what each half was stuck to, and the halves stay apart', () => {
    const g = board([box('a', 1.5, 3, 0.6, 6, fixed), box('b', 8.5, 3, 0.6, 6, fixed), box('bale', 7.4, 3.45, 0.8, 0.8), snips(5, 4, 1, { angle: 90 })], { ink: 'honey' });
    g.drawShape([[1.9, 4], [8.1, 4]]);
    const { count } = g.honey!;
    run(g, 3);
    expect(g.drawn).toHaveLength(2);
    expect(g.honey!.count).toBe(count);
    const heldBy = (id: string) => g.honey!.welds.filter((w) => w.other === g.body(id)).map((w) => w.honey);
    expect(heldBy('a')).not.toEqual(heldBy('b'));
    expect(heldBy('bale')).toEqual(heldBy('b'));
    expect(g.body('bale')!.getPosition().y).toBeCloseTo(3.45, 1);
  });

  it('a pin stays with its half and can still be taken out', () => {
    const g = board([snips(5, 6, 0.5, { angle: 90 })], { pins: 2 });
    g.drawShape([[3, 6.4], [7, 6.4]]);
    g.tapPin([3.4, 6.4]);
    g.tapPin([6.6, 6.4]);
    g.start();
    run(g, 0.4);
    expect(g.drawn).toHaveLength(1);
    run(g, 3);
    expect(g.drawn).toHaveLength(2);
    expect(g.pins.map((p) => p.shape)).toEqual(expect.arrayContaining([...g.drawn]));
    for (const { at, shape } of g.pins) expect(shape.body.getWorldCenter().y).toBeLessThan(at[1]);
    expect(g.tapPin([3.4, 6.4])).toBe('unpinned');
    run(g, 2);
    const ys = g.drawn.map((d) => d.body.getWorldCenter().y).sort((a, b) => a - b);
    expect(ys[0]).toBeLessThan(2);
    expect(ys[1]).toBeGreaterThan(3);
  });

  it('the eraser takes the half that is tapped', () => {
    const g = board(bridge(0.5), { erasers: 2 });
    g.drawShape(PLANK);
    run(g, 0.55);
    const [left, right] = [g.aimRub([2, 4.1])!, g.aimRub([8, 4.1])!];
    expect(left).not.toBe(right);
    g.rubOut(right);
    expect(left.gone).toBeFalsy();
    expect(g.shapes).toHaveLength(1);
  });

  it('a burning line is cut, and each half of a cut one burns by itself', () => {
    const fire = box('fire', 1.2, 4.2, 0.5, 0.4, { fixed: true, fire: true });
    const g = board([...bridge(3), fire]);
    g.drawShape([[1.6, 4.15], [9, 4.15]]);
    run(g, 3.1);
    // Fire has got half way: the cut breaks what is left of the fuse.
    expect(g.snips!.count.snipped).toBe(1);
    expect(g.shapes).toHaveLength(1);
    run(g, 9);
    expect(g.isMoving()).toBe(false);
    // Cut first, one half falls into the fire, burns away and takes the other with it.
    const h = board([...bridge(0.2, { y: 4.9, angle: -90 }), box('fire', 3, 0.2, 0.9, 0.4, { fixed: true, fire: true })]);
    h.drawShape(PLANK);
    run(h, 14);
    expect(h.drawn.map((d) => Boolean(d.gone))).toEqual([true, true]);
    expect(h.fires!.fuses).toHaveLength(2);
  });

  it('halves float by themselves, and `drawn` means either of them', () => {
    const g = board([snips(5, 4, 1, { angle: 90 }), { id: 'corn', shape: { kind: 'star', r: 0.4 }, x: 8.6, y: 4.1 }], { ink: 'ice', water: [{ x: 0, y: 0, w: 10, h: 4 }] });
    g.drawShape(PLANK);
    run(g, 1.1);
    expect(g.drawn).toHaveLength(2);
    expect(g.pond!.isWet(g.drawn[1].body)).toBe(true);
    expect(g.check({ type: 'touch', a: 'drawn', b: 'corn' })).toBe(true);
  });
});

describe('scissors in free play', () => {
  const yard = (pieces: PieceDef[]) => {
    const g = FreeGame.from({ level: { ...blank(1), pieces }, lines: [] });
    g.go();
    return g;
  };
  const at = (g: Game) => g.drawn.map((d) => [d.body.getWorldCenter().x, d.body.getWorldCenter().y].map((n) => Number(n.toFixed(6))));

  it('keep the beat and the halves when the board changes', () => {
    let g = yard(bridge(1));
    g.drawShape(PLANK);
    run(g, 0.5);
    g = g.copy();
    run(g, 0.45);
    expect(g.drawn).toHaveLength(1);
    run(g, 0.2);
    expect(g.drawn).toHaveLength(2);
    const next = g.copy();
    expect(at(next)).toEqual(at(g));
    expect(next.shapes).toHaveLength(1);
    // Both can be picked up, each by a name of its own.
    const ids = next.drawn.map((d) => next.lineOf.get(d)!.id);
    expect(new Set(ids).size).toBe(2);
    // One goes in the bin, the other stays.
    const now = next.board();
    const less = next.changed({ now, next: now, without: [next.drawn[1]] });
    expect(less.drawn).toHaveLength(1);
    // "Again" has the whole of it.
    const again = FreeGame.from(next.setup);
    expect(again.drawn).toHaveLength(1);
    expect(pathLength(again.drawn[0].points)).toBeCloseTo(8, 1);
  });

  it('do not take up the room for lines, but there is an end to it', () => {
    const g = yard([box('snips', 5, 6, 4, 0.8, { fixed: true, snips: { every: 0.5 } })]);
    const comb = Array.from({ length: 14 }, (_, i): Vec => [5 + Math.floor(i / 2) * 0.3, [1, 2].includes(i % 4) ? 7.5 : 4.5]);
    g.drawShape(comb);
    run(g, 0.55);
    expect(g.drawn.length).toBeGreaterThan(4);
    expect(g.crowded).toBe(false);
    while (g.drawn.length < 2 * MOST_LINES) g.drawn.push({ ...g.drawn[0], half: true });
    expect(g.crowded).toBe(true);
  });
});

describe('undo, replay and links', () => {
  const level: LevelDef = {
    id: 'x', title: 'x', difficulty: 'easy', goal: '', hint: '', inks: ['normal', 'rope', 'honey'], hold: 0.5, par: { time: 9, shapes: 3 },
    pieces: [box('beam', 5, 12, 6, 0.3, fixed), { id: 'hen', shape: { kind: 'ball', r: 0.4 }, x: 6, y: 6 }, snips(5, 9, 1.3), snips(2, 4, 0.9, { id: 'low', angle: 90 })],
    win: [{ type: 'above', a: 'hen', y: 20 }],
  };
  const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  const steps = (a: Attempt, s: number) => {
    for (let i = 0; i < Math.round(s * 60); i++) a.step();
  };
  function play(): Attempt {
    const a = new Attempt(level);
    a.inkPick = 'rope';
    a.drawShape([[6, 11.85], [6, 6.4]]);
    steps(a, 0.7);
    a.inkPick = 'normal';
    a.drawShape([[0.5, 4.6], [4, 4.6]]);
    steps(a, 1.5);
    return a;
  }

  it('goes back to before and after a cut, exactly', () => {
    const a = play();
    expect(a.drawn.length).toBeGreaterThan(2);
    const then = look(a);
    a.inkPick = 'honey';
    a.drawShape([[8, 9], [9, 9]]);
    steps(a, 1);
    const back = new Rewinder().undo(a)!;
    expect(look(back)).toEqual(then);
    expect(back.shapes).toHaveLength(2);
    expect(back.waiting).toBe(true);
    const first = new Rewinder().undo(back)!;
    expect(first.drawn).toHaveLength(1);
    // The ghost and hints go by what was drawn, not by what it was cut into.
    expect(marksOf(a).map((m) => m.ink)).toEqual(['rope', 'normal', 'honey']);
  });

  it('plays again just as it was', () => {
    const a = play();
    const again = new Playback(a);
    for (let i = 0; i < 4000 && again.steps < a.steps; i++) again.step();
    expect(look(again)).toEqual(look(a));
  });

  it('is put into words', () => {
    const words = (...pieces: PieceDef[]) => describeSnips(board(pieces).snips!);
    expect(words(snips(5, 6, 2))).toBe('A pair of scissors snaps shut every 2 seconds and cuts any drawn line that is between its blades.');
    expect(words(snips(5, 6, 1), snips(5, 6, 5, { id: 'b', snips: { every: 5, first: 10 } }))).toBe(
      '2 pairs of scissors cut any drawn line that is between their blades. One snaps shut every 1 second. One snaps shut every 5 seconds, for the first time after 10 seconds.',
    );
  });

  it('fits in a link', () => {
    const clean = cleanLevel(level)!;
    expect(clean.pieces.find((p) => p.id === 'snips')!.snips).toEqual({ every: 1.3 });
    const back = decodeLevel(encodeLevel(clean));
    if (!back.ok) throw new Error(back.why);
    expect(back.level.pieces.filter((p) => p.snips).map((p) => p.snips)).toEqual([{ every: 1.3 }, { every: 0.9 }]);
  });
});
