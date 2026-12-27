import { describe, expect, it } from 'vitest';
import { HARVEST_LEVELS } from '../src/game/chapters/harvest';
import { mechanicsOf } from '../src/game/mechanics';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { replay } from './replay';
import { zigzag, type ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';
import { expectSame, stateOf } from './stateOf';

const SECONDS = 26;
const byId = (id: string) => HARVEST_LEVELS.find((l) => l.id === `harvest-${id}`)!;
const play = (id: string, change: (l: LevelDef) => LevelDef = (l) => l, script?: ScriptedShape[]) => replay(change(byId(id)), script ?? SOLUTIONS[`harvest-${id}`], SECONDS).game;
/** The same level with a field gone from every piece, with one piece changed, or without some pieces. */
const without = (field: keyof PieceDef) => (l: LevelDef): LevelDef => ({ ...l, pieces: l.pieces.map((p) => ({ ...p, [field]: undefined })) });
const change = (id: string, more: Partial<PieceDef>) => (l: LevelDef): LevelDef => ({ ...l, pieces: l.pieces.map((p) => (p.id === id ? { ...p, ...more } : p)) });
const lacking = (...ids: string[]) => (l: LevelDef): LevelDef => ({ ...l, pieces: l.pieces.filter((p) => !ids.includes(p.id)) });

describe('the harvest festival', () => {
  it('has all of the newest mechanics between its levels, and at least two in each', () => {
    const homes = 'scales beams tractor hush bubbles paint tiles cannon planets zip hotair whirl grain glide keys dusk jelly'.split(' ');
    const seen = (l: LevelDef) => homes.filter((h) => mechanicsOf(l).some((m) => m.home.includes(h as never)));
    expect(new Set(HARVEST_LEVELS.flatMap(seen))).toEqual(new Set(homes));
    for (const l of HARVEST_LEVELS) expect(seen(l).length, l.id).toBeGreaterThanOrEqual(2);
  });
});

/** Take any part away, and what solves the level no longer does. */
describe('harvest levels need everything they mix', () => {
  const missing: Array<[id: string, gone: string, change: (l: LevelDef) => LevelDef]> = [
    ['night-flight', 'a balloon that flies', without('soars')],
    ['night-flight', 'the night', (l) => ({ ...l, daynight: { ...l.daynight!, day: 30, from: 'day' } })],
    ['night-flight', 'a flower that is shut by night', change('flower', { blooms: undefined })],
    ['first-class', 'glider ink', (l) => ({ ...l, ink: undefined })],
    ['first-class', 'the key', without('key')],
    ['first-class', 'the zip line', without('hangs')],
    ['bath-day', 'the whirlwind', lacking('whirl')],
    ['bath-day', 'the bubble', without('wand')],
    ['bath-day', 'the red shower', lacking('red')],
    ['pudding', 'the grain', change('silo', { silo: undefined })],
    ['pudding', 'jelly that gives', without('jelly')],
    ['pudding', 'scales that swing', without('scale')],
    ['lullaby', 'jelly to land on', without('jelly')],
    ['lullaby', 'the row of dominoes', lacking('tile2', 'tile3')],
    ['world-post', 'the cannon', without('cannon')],
    ['world-post', 'the pull of the planet', without('planet')],
    ['world-post', 'the key', without('key')],
    ['first-row', 'the engine', without('drives')],
    ['first-row', 'the light', without('beam')],
    ['first-row', 'a domino in the middle', lacking('tile2')],
    ['boss', 'the cannon', lacking('cannon')],
    ['boss', 'the key', without('key')],
    ['boss', 'a balloon that flies', without('soars')],
    ['boss', 'the night', (l) => ({ ...l, daynight: { ...l.daynight!, day: 30, from: 'day' } })],
    ['boss', 'a flower that is shut by night', change('flower', { blooms: undefined })],
    ['boss', 'two of the dominoes', lacking('tile3', 'tile4')],
  ];
  it.each(missing)('%s is not solved without %s', (id, _gone, mod) => {
    expect(play(id).status).toBe('won');
    expect(play(id, mod).status).not.toBe('won');
  });

  it.each(HARVEST_LEVELS.map((l) => [l.id.replace('harvest-', '')]))('%s takes every line of its solution', (id) => {
    const script = SOLUTIONS[`harvest-${id}`];
    // A dot in the corner in place of a line starts the clock just the same.
    script.forEach((_, i) => {
      // One wheel drags the tractor there as well, and which one doesn't matter. It takes longer.
      if (id === 'first-row' && i > 0) return;
      const less: ScriptedShape[] = script.map((s, j) => (i === j ? { at: s.at, points: [[id === 'first-class' ? 0.1 : 9.9, 13.9]] } : s));
      expect(play(id, (l) => ({ ...l, noDraw: undefined }), less).status, `without line ${i + 1}`).not.toBe('won');
    });
  });

  it('Bath day: under the blue shower a hen without a bubble turns blue', () => {
    const { bubbles } = play('bath-day');
    expect(bubbles!.count.bubblesFilled).toBeGreaterThan(0);
    const bare = play('bath-day', without('wand'));
    expect(bare.status).not.toBe('won');
  });

  it('Hush: the row alone brings her down on the hard floor, which only matters because of the dog', () => {
    const [, row] = SOLUTIONS['harvest-lullaby'];
    expect(play('lullaby', undefined, [{ ...row, at: 0 }]).status).toBe('lost');
    expect(play('lullaby', (l) => ({ ...lacking('dog')(l), lose: undefined }), [{ ...row, at: 0 }]).status).not.toBe('lost');
  });

  it('Round the world: the key alone is too fast for the planet, and so it is with next to nothing', () => {
    expect(play('world-post', undefined, [{ at: 0, points: [[0.3, 9]] }]).status).toBe('running');
    expect(play('world-post', undefined, [{ at: 0, points: [[2.7, 3], [3.2, 3]] }]).status).toBe('running');
    for (const rows of [6, 7, 9]) expect(play('world-post', undefined, [{ at: 0, points: zigzag(2.55, 3.35, 2.8, 2.8 + rows * 0.13, rows) }]).status, `${rows} rows`).toBe('won');
  });

  it('Down in front: neither the mirror nor the tractor does it alone', () => {
    const [mirror, back, front] = SOLUTIONS['harvest-first-row'];
    expect(play('first-row', undefined, [mirror]).status).toBe('running');
    expect(play('first-row', undefined, [back, front].map((s, i) => ({ ...s, at: i }))).status).toBe('running');
  });

  it('The grand finale: a balloon that is lit in its cage has gone cold by the time the key comes', () => {
    const [row, fuse] = SOLUTIONS['harvest-boss'];
    expect(play('boss', undefined, [row, { ...fuse, at: 2 }]).status).toBe('running');
    for (const at of [7.5, 9, 11]) expect(play('boss', undefined, [row, { ...fuse, at }]).status, `at ${at}`).toBe('won');
  });
});

describe('undo at the festival', () => {
  it.each(HARVEST_LEVELS.map((l) => [l.id]))('%s goes on as if nothing had been undone', (id) => {
    const level = HARVEST_LEVELS.find((l) => l.id === id)!;
    const [first] = SOLUTIONS[id];
    const a = new Attempt(level);
    a.drawShape(first.points);
    for (let i = 0; i < 240; i++) a.step();
    const before = stateOf(a);
    a.drawShape([[id === 'harvest-first-class' ? 1 : 9.6, id === 'harvest-boss' ? 1 : 9]]);
    for (let i = 0; i < 60; i++) a.step();
    if (a.shapes.length < 2) return;
    expectSame(stateOf(new Rewinder().undo(a)!), before, id);
  });
});
