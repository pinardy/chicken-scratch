import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { alike, marksOf } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { pack, unpack } from '../src/game/race/pack';
import { clone, cut, flip, frost, gust, hop, place, rewind, scare, swap, whistle } from '../src/game/solutions/shapes';
import type { LevelDef, Vec } from '../src/game/types';
import { Attempt, Rewinder, lastInput } from '../src/game/undo';
import { act } from './replay';

/*
 * Cuts, whistles and placings, as far as they are recorded, taken back and done again. What they do to the board is up to the engine,
 * so here it only takes note of them.
 */
const done: Array<[game: Game, what: string]> = [];
const note = (what: string) =>
  function (this: Game, ...args: unknown[]) {
    if (this.status === 'won' || this.status === 'lost') return false;
    done.push([this, `${what} ${JSON.stringify(args)}`]);
    return true;
  };
const doneBy = (game: Game) => done.filter(([g]) => g === game).map(([, what]) => what);

beforeEach(() => {
  done.length = 0;
  vi.spyOn(Game.prototype, 'cut').mockImplementation(note('cut'));
  vi.spyOn(Game.prototype, 'whistle').mockImplementation(note('whistle'));
  vi.spyOn(Game.prototype, 'place').mockImplementation(note('place'));
});
afterEach(() => vi.restoreAllMocks());

const yard: LevelDef = {
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: '', hint: '', hold: 0,
  pieces: [{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 12, skin: 'hen' }],
  win: [{ type: 'touch', a: 'hen', b: 'floor' }],
  par: { time: 9, shapes: 1 },
};
const run = (g: Game, steps: number) => {
  for (let i = 0; i < steps; i++) g.step();
};
const undo = (g: Attempt) => new Rewinder().undo(g)!;
const [FROM, TO]: Vec[] = [[1, 2], [3, 2.5]];

/** Everything once: put somewhere, a line, a cut and a whistle. */
function played(): Attempt {
  const g = new Attempt(yard);
  g.place([2, 3]);
  g.drawShape([[1, 1], [2, 1]]);
  run(g, 20);
  g.cut(FROM, TO);
  run(g, 10);
  g.whistle([4, 4]);
  return g;
}

describe('cuts, whistles and placings', () => {
  it('are recorded with their moment', () => {
    const g = played();
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['place', 0], ['shape', 0], ['cut', 20], ['whistle', 30]]);
    expect(g.inputs[2]).toMatchObject({ from: FROM, to: TO });
    expect(g.inputs[3]).toMatchObject({ at: [4, 4] });
  });

  it('are not recorded if nothing came of them', () => {
    vi.restoreAllMocks();
    const g = new Attempt({ ...yard, knives: 1, whistles: 1, placing: { piece: 'hen', x: 0, y: 0, w: 5, h: 5 } });
    // There is nothing to cut yet, and nothing is under way.
    expect([g.cut(FROM, TO), g.whistle([1, 1])]).toEqual([false, false]);
    expect(g.inputs).toEqual([]);
  });

  it('only keep the last place before it all starts', () => {
    const g = new Attempt(yard);
    g.place([1, 1]);
    g.place([2, 2]);
    g.place([3, 3]);
    expect(g.inputs).toMatchObject([{ type: 'place', at: [3, 3] }]);
    expect(lastInput(g)).toBe('place');
    expect(undo(g).inputs).toEqual([]);
  });

  it('can be taken back one by one, and what came before is done again', () => {
    let g = played();
    for (const [what, left] of [['whistle', 3], ['cut', 2], ['shape', 1], ['place', 0]] as const) {
      expect(lastInput(g)).toBe(what);
      g = undo(g);
      expect(g.inputs).toHaveLength(left);
      expect(doneBy(g)).toHaveLength(g.inputs.filter((i) => i.type !== 'shape').length);
    }
    expect(lastInput(g)).toBeNull();
  });

  it('set a board going again that is held still, but putting something somewhere does not', () => {
    for (const [doIt, held] of [[(g: Attempt) => g.cut(FROM, TO), false], [(g: Attempt) => g.whistle([1, 1]), false], [(g: Attempt) => g.place([1, 1]), true]] as const) {
      const g = played();
      g.waiting = true;
      doIt(g);
      expect(g.waiting).toBe(held);
    }
  });

  it('are done again in a replay, which nobody can meddle with', () => {
    const g = played();
    for (let i = 0; i < 600 && g.status !== 'won'; i++) g.step();
    expect(g.status).toBe('won');
    const told: string[] = [];
    const again = new Playback(g, (what) => told.push(what));
    const swipes: number[] = [];
    for (let i = 0; i < 1200 && again.status !== 'won'; i++) {
      again.step();
      if (again.cutting) swipes.push(again.cutting.done);
    }
    expect([again.cut(), again.whistle(), again.place()]).toEqual([false, false, false]);
    expect(again.steps).toBe(g.steps);
    expect(again.inputs).toEqual(g.inputs);
    expect(told).toEqual(['place', 'shape', 'cut', 'whistle']);
    expect(doneBy(again)).toEqual(doneBy(g));
    expect(swipes.length).toBeGreaterThan(5);
    expect(swipes).toEqual([...swipes].sort((a, b) => a - b));
  });

  it('can be written down and read back', () => {
    const g = played();
    for (const way of ['fine', 'true', 'whole'] as const) {
      const packed = JSON.parse(JSON.stringify(pack(g.inputs, g.inks, way))) as unknown[][];
      expect(packed.map(([kind]) => kind)).toEqual(['l', 's', 'c', 'w']);
      const back = unpack(packed, g.inks)!;
      for (const i of [0, 2, 3]) expect(back[i]).toEqual(g.inputs[i]);
    }
  });

  it('can be scripted, and are left out of the count of shapes', () => {
    const g = new Attempt(yard);
    for (const line of [place(2, 3), cut(1, FROM, TO), whistle(2, 4, 4)]) expect(act(g, line)).toBe(true);
    expect(g.inputs.map((i) => i.type)).toEqual(['place', 'cut', 'whistle']);
    expect(g.shapes).toHaveLength(0);
  });

  it('leave marks that can be told apart', () => {
    const marks = marksOf(played());
    expect(marks).toMatchObject([{ place: [2, 3] }, { ink: 'normal' }, { cut: { from: FROM, to: TO } }, { whistle: [4, 4] }]);
    marks.forEach((a, i) => marks.forEach((b, k) => expect(alike(a, b), `${i} ${k}`).toBe(i === k)));
    expect(alike(marks[2], { ...marks[2], cut: { from: TO, to: FROM } })).toBe(true);
  });

  it('come up in hints, in their order and at their moment', () => {
    const plan = planOf(yard, [place(2, 3), { at: 0, points: [[1, 1], [2, 1]] }, cut(0.5, FROM, TO), whistle(1, 4, 4)]);
    const g = new Attempt(yard);
    expect(todo(plan, g)).toEqual({ type: 'place', at: 0 });
    // Somewhere else won't do, but that can still be put right.
    g.place([8, 8]);
    expect(todo(plan, g)).toEqual({ type: 'place', at: 0 });
    g.place([2, 3]);
    expect(todo(plan, g)).toMatchObject({ type: 'draw', at: 1 });
    g.drawShape([[1, 1], [2, 1]]);
    expect(todo(plan, g)).toEqual({ type: 'cut', at: 2, due: 30 });
    run(g, 30);
    g.cut(FROM, TO);
    expect(todo(plan, g)).toEqual({ type: 'whistle', at: 3, due: 60 });
    // Too late to say where to start.
    const late = new Attempt(yard);
    late.drawShape([[1, 1], [2, 1]]);
    expect(todo(plan, late)).toEqual({ type: 'restart' });
  });
});

/*
 * Hops, swaps, frosts and scarecrows, and the pen a shape is drawn with: the same again, for the ten that came in together.
 * The engine is stood in for here as above, so this stays as it is when the real thing comes.
 */
describe('hops, swaps, frosts and scarecrows', () => {
  beforeEach(() => {
    vi.spyOn(Game.prototype, 'hop').mockImplementation(note('hop'));
    vi.spyOn(Game.prototype, 'swap').mockImplementation(note('swap'));
    vi.spyOn(Game.prototype, 'frost').mockImplementation(note('frost'));
    vi.spyOn(Game.prototype, 'scare').mockImplementation(note('scare'));
  });
  const [A, B]: Vec[] = [[5, 6], [2, 1]];

  /** Everything once: a scarecrow before the start, a line, a hop, a swap and a frost. */
  function moved(): Attempt {
    const g = new Attempt(yard);
    g.scare([7, 1]);
    g.drawShape([[1, 1], [2, 1]]);
    run(g, 10);
    g.hop(A);
    run(g, 10);
    g.swap(A, B);
    run(g, 10);
    g.frost([4, 0.5]);
    return g;
  }

  it('are recorded with their moment, and not if nothing came of them', () => {
    const g = moved();
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['scare', 0], ['shape', 0], ['hop', 10], ['swap', 20], ['frost', 30]]);
    expect(g.inputs[0]).toMatchObject({ at: [7, 1] });
    expect(g.inputs[2]).toMatchObject({ at: A });
    expect(g.inputs[3]).toMatchObject({ a: A, b: B });
    expect(g.inputs[4]).toMatchObject({ at: [4, 0.5] });
    vi.restoreAllMocks();
    const none = new Attempt(yard);
    expect([none.hop(A), none.swap(A, B), none.frost(A), none.scare(A)]).toEqual([false, false, false, false]);
    expect(none.inputs).toEqual([]);
  });

  it('can be taken back one by one, and what came before is done again', () => {
    let g = moved();
    for (const [what, left] of [['frost', 4], ['swap', 3], ['hop', 2], ['shape', 1], ['scare', 0]] as const) {
      expect(lastInput(g)).toBe(what);
      g = undo(g);
      expect(g.inputs).toHaveLength(left);
      expect(doneBy(g)).toHaveLength(g.inputs.filter((i) => i.type !== 'shape').length);
    }
    expect(lastInput(g)).toBeNull();
  });

  it('set a board going again that is held still', () => {
    for (const doIt of [(g: Attempt) => g.hop(A), (g: Attempt) => g.swap(A, B), (g: Attempt) => g.frost(A), (g: Attempt) => g.scare(A)]) {
      const g = moved();
      g.waiting = true;
      doIt(g);
      expect(g.waiting).toBe(false);
    }
  });

  it('are done again in a replay, which nobody can meddle with', () => {
    const g = moved();
    for (let i = 0; i < 600 && g.status !== 'won'; i++) g.step();
    expect(g.status).toBe('won');
    const told: string[] = [];
    const again = new Playback(g, (what) => told.push(what));
    for (let i = 0; i < 1200 && again.status !== 'won'; i++) again.step();
    expect([again.hop(), again.swap(), again.frost(), again.scare()]).toEqual([false, false, false, false]);
    expect(again.steps).toBe(g.steps);
    expect(again.inputs).toEqual(g.inputs);
    expect(told).toEqual(['scare', 'shape', 'hop', 'swap', 'frost']);
    expect(doneBy(again)).toEqual(doneBy(g));
  });

  it('can be written down and read back', () => {
    const g = moved();
    for (const way of ['fine', 'true', 'whole'] as const) {
      const packed = JSON.parse(JSON.stringify(pack(g.inputs, g.inks, way))) as unknown[][];
      expect(packed.map(([kind]) => kind)).toEqual(['k', 's', 'h', 'v', 'f']);
      const back = unpack(packed, g.inks)!;
      for (const i of [0, 2, 3, 4]) expect(back[i]).toEqual(g.inputs[i]);
    }
    // What makes no sense is not read.
    for (const bad of [['h', 1, 0, 1], ['v', 1, 0, 1, 2, 3], ['f', 1, 0, 'x', 2], ['k', 1, 0]]) expect(unpack([bad], g.inks), String(bad)).toBeNull();
  });

  it('can be scripted, and are left out of the count of shapes', () => {
    const g = new Attempt(yard);
    for (const line of [scare(0, 7, 1), { at: 0, points: [[1, 1], [2, 1]] as Vec[] }, hop(0.1, ...A), swap(0.2, A, B), frost(0.3, 4, 0.5)]) {
      run(g, Math.round(line.at * 60) - g.steps);
      expect(act(g, line)).toBe(true);
    }
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['scare', 0], ['shape', 0], ['hop', 6], ['swap', 12], ['frost', 18]]);
    expect(g.shapes).toHaveLength(1);
  });

  it('leave marks that can be told apart', () => {
    const marks = marksOf(moved());
    expect(marks).toMatchObject([{ scare: [7, 1] }, { ink: 'normal' }, { hop: A }, { swap: { a: A, b: B } }, { frost: [4, 0.5] }]);
    marks.forEach((a, i) => marks.forEach((b, k) => expect(alike(a, b), `${i} ${k}`).toBe(i === k)));
    // Which of the two was tapped first makes no difference.
    expect(alike(marks[3], { ...marks[3], swap: { a: B, b: A } })).toBe(true);
    expect(alike(marks[2], { ...marks[2], hop: [A[0] + 3, A[1]] })).toBe(false);
  });

  it('come up in hints, in their order and at their moment', () => {
    const plan = planOf(yard, [scare(0, 7, 1), { at: 0, points: [[1, 1], [2, 1]] }, hop(0.5, ...A), swap(1, A, B), frost(1.5, 4, 0.5)]);
    const g = new Attempt(yard);
    expect(todo(plan, g)).toMatchObject({ type: 'scare', at: 0 });
    g.scare([7, 1]);
    expect(todo(plan, g)).toMatchObject({ type: 'draw', at: 1 });
    g.drawShape([[1, 1], [2, 1]]);
    expect(todo(plan, g)).toEqual({ type: 'hop', at: 2, due: 30 });
    run(g, 30);
    g.hop(A);
    expect(todo(plan, g)).toEqual({ type: 'swap', at: 3, due: 60 });
    run(g, 30);
    g.swap(B, A);
    expect(todo(plan, g)).toEqual({ type: 'frost', at: 4, due: 90 });
  });
});

describe('rewinds, gusts, doubles and levers', () => {
  beforeEach(() => {
    vi.spyOn(Game.prototype, 'rewind').mockImplementation(note('rewind'));
    vi.spyOn(Game.prototype, 'gust').mockImplementation(note('gust'));
    vi.spyOn(Game.prototype, 'clone').mockImplementation(note('clone'));
    vi.spyOn(Game.prototype, 'flip').mockImplementation(note('flip'));
  });
  const [A, B]: Vec[] = [[5, 6], [2, 1]];

  /** Everything once: a lever before the start, a line, a rewind, a gust and a double. */
  function moved(): Attempt {
    const g = new Attempt(yard);
    g.flip([7, 1]);
    g.drawShape([[1, 1], [2, 1]]);
    run(g, 10);
    g.rewind(A);
    run(g, 10);
    g.gust(A, B);
    run(g, 10);
    g.clone([4, 0.5]);
    return g;
  }

  it('are recorded with their moment, and not if nothing came of them', () => {
    const g = moved();
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['flip', 0], ['shape', 0], ['rewind', 10], ['gust', 20], ['clone', 30]]);
    expect(g.inputs[0]).toMatchObject({ at: [7, 1] });
    expect(g.inputs[2]).toMatchObject({ at: A });
    expect(g.inputs[3]).toMatchObject({ at: A, to: B });
    expect(g.inputs[4]).toMatchObject({ at: [4, 0.5] });
    vi.restoreAllMocks();
    const none = new Attempt(yard);
    expect([none.rewind(A), none.gust(A, B), none.clone(A), none.flip(A)]).toEqual([false, false, false, false]);
    expect(none.inputs).toEqual([]);
  });

  it('can be taken back one by one, and what came before is done again', () => {
    let g = moved();
    for (const [what, left] of [['clone', 4], ['gust', 3], ['rewind', 2], ['shape', 1], ['flip', 0]] as const) {
      expect(lastInput(g)).toBe(what);
      g = undo(g);
      expect(g.inputs).toHaveLength(left);
      expect(doneBy(g)).toHaveLength(g.inputs.filter((i) => i.type !== 'shape').length);
    }
    expect(lastInput(g)).toBeNull();
  });

  it('set a board going again that is held still', () => {
    for (const doIt of [(g: Attempt) => g.rewind(A), (g: Attempt) => g.gust(A, B), (g: Attempt) => g.clone(A), (g: Attempt) => g.flip(A)]) {
      const g = moved();
      g.waiting = true;
      doIt(g);
      expect(g.waiting).toBe(false);
    }
  });

  it('are done again in a replay, which nobody can meddle with', () => {
    const g = moved();
    for (let i = 0; i < 600 && g.status !== 'won'; i++) g.step();
    expect(g.status).toBe('won');
    const told: string[] = [];
    const again = new Playback(g, (what) => told.push(what));
    for (let i = 0; i < 1200 && again.status !== 'won'; i++) again.step();
    expect([again.rewind(), again.gust(), again.clone(), again.flip()]).toEqual([false, false, false, false]);
    expect(again.steps).toBe(g.steps);
    expect(again.inputs).toEqual(g.inputs);
    expect(told).toEqual(['flip', 'shape', 'rewind', 'gust', 'clone']);
    expect(doneBy(again)).toEqual(doneBy(g));
  });

  it('can be written down and read back', () => {
    const g = moved();
    for (const way of ['fine', 'true', 'whole'] as const) {
      const packed = JSON.parse(JSON.stringify(pack(g.inputs, g.inks, way))) as unknown[][];
      expect(packed.map(([kind]) => kind)).toEqual(['y', 's', 'b', 'u', 'd']);
      const back = unpack(packed, g.inks)!;
      for (const i of [0, 2, 3, 4]) expect(back[i]).toEqual(g.inputs[i]);
    }
    // What makes no sense is not read.
    for (const bad of [['b', 1, 0, 1], ['u', 1, 0, 1, 2, 3], ['d', 1, 0, 'x', 2], ['y', 1, 0]]) expect(unpack([bad], g.inks), String(bad)).toBeNull();
  });

  it('can be scripted, and are left out of the count of shapes', () => {
    const g = new Attempt(yard);
    for (const line of [flip(0, 7, 1), { at: 0, points: [[1, 1], [2, 1]] as Vec[] }, rewind(0.1, ...A), gust(0.2, A, B), clone(0.3, 4, 0.5)]) {
      run(g, Math.round(line.at * 60) - g.steps);
      expect(act(g, line)).toBe(true);
    }
    expect(g.inputs.map((i) => [i.type, i.step])).toEqual([['flip', 0], ['shape', 0], ['rewind', 6], ['gust', 12], ['clone', 18]]);
    expect(g.shapes).toHaveLength(1);
  });

  it('leave marks that can be told apart', () => {
    const marks = marksOf(moved());
    expect(marks).toMatchObject([{ flip: [7, 1] }, { ink: 'normal' }, { rewind: A }, { gust: { at: A, to: B } }, { clone: [4, 0.5] }]);
    marks.forEach((a, i) => marks.forEach((b, k) => expect(alike(a, b), `${i} ${k}`).toBe(i === k)));
    expect(alike(marks[2], { ...marks[2], rewind: [A[0] + 3, A[1]] })).toBe(false);
    // How long a swipe is makes no difference, and which way it goes does.
    expect(alike(marks[3], { ...marks[3], gust: { at: A, to: [A[0] + 2 * (B[0] - A[0]), A[1] + 2 * (B[1] - A[1])] } })).toBe(true);
    expect(alike(marks[3], { ...marks[3], gust: { at: A, to: [A[0] - (B[0] - A[0]), A[1] - (B[1] - A[1])] } })).toBe(false);
  });

  it('come up in hints, in their order and at their moment', () => {
    const plan = planOf(yard, [flip(0, 7, 1), { at: 0, points: [[1, 1], [2, 1]] }, rewind(0.5, ...A), gust(1, A, B), clone(1.5, 4, 0.5)]);
    const g = new Attempt(yard);
    expect(todo(plan, g)).toMatchObject({ type: 'flip', at: 0 });
    g.flip([7, 1]);
    expect(todo(plan, g)).toMatchObject({ type: 'draw', at: 1 });
    g.drawShape([[1, 1], [2, 1]]);
    expect(todo(plan, g)).toEqual({ type: 'rewind', at: 2, due: 30 });
    run(g, 30);
    g.rewind(A);
    expect(todo(plan, g)).toEqual({ type: 'gust', at: 3, due: 60 });
    run(g, 30);
    g.gust(A, B);
    expect(todo(plan, g)).toEqual({ type: 'clone', at: 4, due: 90 });
  });
});

describe('the pen a shape is drawn with', () => {
  const nibs: LevelDef = { ...yard, pens: ['thin', 'normal', 'thick'] };
  const line: Vec[] = [[1, 1], [2, 1]];

  it('is the first of the level until another is picked, and only one the level has', () => {
    const g = new Attempt(nibs);
    expect(g.penPick).toBe('thin');
    g.penPick = 'thick';
    expect(g.penPick).toBe('thick');
    const plain = new Attempt({ ...yard, pens: ['thin'] });
    plain.penPick = 'thick';
    expect(plain.penPick).toBe('thin');
    const none = new Attempt(yard);
    none.penPick = 'thick';
    expect(none.penPick).toBe('normal');
  });

  it('is recorded with the shape on levels that have pens, and nowhere else', () => {
    const g = new Attempt(nibs);
    g.drawShape(line);
    g.penPick = 'thick';
    g.drawShape([[4, 1], [5, 1]]);
    expect(g.inputs.map((i) => i.type === 'shape' && i.pen)).toEqual(['thin', 'thick']);
    expect(g.drawn.map((d) => d.pen)).toEqual(['thin', 'thick']);
    const old = new Attempt(yard);
    old.drawShape(line);
    expect(old.inputs[0]).not.toHaveProperty('pen');
    expect(old.drawn[0]).not.toHaveProperty('pen');
  });

  it('comes back with an undo, and is the same in a replay', () => {
    const g = new Attempt(nibs);
    g.drawShape(line);
    g.penPick = 'thick';
    g.drawShape([[4, 1], [5, 1]]);
    g.penPick = 'normal';
    const back = undo(g);
    expect(back.drawn.map((d) => d.pen)).toEqual(['thin']);
    expect(back.penPick).toBe('normal');
    for (let i = 0; i < 600 && g.status !== 'won'; i++) g.step();
    const again = new Playback(g, () => {});
    for (let i = 0; i < 1200 && again.status !== 'won'; i++) again.step();
    expect(again.drawn.map((d) => d.pen)).toEqual(['thin', 'thick']);
  });

  it('is written down after everything else about a shape, and only where there are pens', () => {
    const g = new Attempt(nibs);
    g.drawShape(line);
    g.penPick = 'thick';
    g.drawShape([[4, 1], [5, 1]]);
    const old = new Attempt(yard);
    old.drawShape(line);
    for (const way of ['fine', 'true', 'whole'] as const) {
      const packed = JSON.parse(JSON.stringify(pack(g.inputs, g.inks, way))) as unknown[][];
      expect(packed.map((p) => p.slice(7))).toEqual([[-1, 1], [-1, 2]]);
      expect(unpack(packed, g.inks)!.map((i) => i.type === 'shape' && i.pen)).toEqual(['thin', 'thick']);
      expect((JSON.parse(JSON.stringify(pack(old.inputs, old.inks, way))) as unknown[][])[0]).toHaveLength(7);
      expect(unpack([[...packed[0].slice(0, 8), 9]], g.inks)).toBeNull();
    }
  });

  it('can be scripted, and is part of what a hint asks for', () => {
    const g = new Attempt(nibs);
    expect(act(g, { at: 0, points: line, pen: 'thick' })).toBe(true);
    expect(g.drawn[0].pen).toBe('thick');
    const [thick, thin] = [marksOf(g)[0], { ...marksOf(g)[0], pen: 'thin' as const }];
    expect([alike(thick, thick), alike(thick, thin)]).toEqual([true, false]);
    const plan = planOf(nibs, [{ at: 0, points: line }, { at: 1, points: [[4, 1], [5, 1]], pen: 'thick' }, { at: 2, points: [[7, 1], [8, 1]] }]);
    expect(plan.map((m) => m.pen)).toEqual(['thin', 'thick', 'thick']);
  });
});
