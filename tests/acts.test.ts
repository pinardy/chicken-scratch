import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { alike, marksOf } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { pack, unpack } from '../src/game/race/pack';
import { cut, place, whistle } from '../src/game/solutions/shapes';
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
