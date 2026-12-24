import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, PieceDef } from '../src/game/types';
import { replay } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

const byId = (id: string) => LEVELS.find((l) => l.id === id)!;
/** The same level with one field gone from every piece: no wind, no spring, nothing fragile. */
const without = (level: LevelDef, field: keyof PieceDef): LevelDef => ({
  ...level,
  pieces: level.pieces.map((p) => ({ ...p, [field]: undefined })),
});
const outcome = (level: LevelDef, script: ScriptedShape[] = SOLUTIONS[level.id]) => replay(level, script).game.status;

/** A barnyard level is a mix: take either mechanic away and what solves it no longer does. */
describe('barnyard levels need everything they mix', () => {
  const missing: Array<[id: string, gone: string, change: (l: LevelDef) => LevelDef]> = [
    ['barnyard-soft-boiled', 'the pond', (l) => ({ ...l, water: undefined })],
    ['barnyard-hat-trick', 'the fan', (l) => without(l, 'wind')],
    ['barnyard-bubble-wrap', 'the fan', (l) => without(l, 'wind')],
    ['barnyard-bubble-wrap', 'balloon ink', (l) => ({ ...l, ink: undefined })],
    ['barnyard-ferry-tale', 'the fan', (l) => without(l, 'wind')],
    ['barnyard-ferry-tale', 'the trampoline', (l) => without(l, 'spring')],
    ['barnyard-ferry-tale', 'the pond', (l) => ({ ...l, water: undefined })],
    ['barnyard-frying-pan', 'the pin', (l) => ({ ...l, pins: undefined })],
    ['barnyard-frying-pan', 'balloon ink', (l) => ({ ...l, ink: undefined })],
    ['barnyard-weathercock', 'the fan', (l) => without(l, 'wind')],
    ['barnyard-weathercock', 'the pin', (l) => ({ ...l, pins: undefined })],
  ];
  it.each(missing)('%s is not solved without %s', (id, _gone, change) => {
    expect(outcome(change(byId(id)))).not.toBe('won');
  });

  it('Soft-boiled: a boat on the surface would do for a hen, but breaks the egg', () => {
    const level = byId('barnyard-soft-boiled');
    const afloat = [{ at: 0, points: [[3.4, 6.5], [3.4, 5.7], [6.6, 5.7], [6.6, 6.5]] }] as ScriptedShape[];
    expect(outcome(level, afloat)).toBe('lost');
    expect(outcome(without(level, 'fragile'), afloat)).toBe('won');
  });

  it('Sledge ahoy: a plain tray stays on the slope', () => {
    const level = byId('barnyard-sledge-ahoy');
    const [tray] = SOLUTIONS[level.id];
    expect(outcome(level, [{ ...tray, ink: 'normal' }])).toBe('running');
  });

  it('Hat trick: a light hat leaves the egg up there, a heavy one breaks it', () => {
    const level = byId('barnyard-hat-trick');
    const hat = (rows: number) => ({ at: 0, points: Array.from({ length: rows + 1 }, (_, i) => [i % 2 ? 5.6 : 4.4, 7.5 + i * 0.12] as [number, number]) });
    expect(outcome(level, [hat(1)])).toBe('running');
    expect(outcome(level, [hat(3)])).toBe('won');
    expect(outcome(level, [hat(9)])).toBe('lost');
  });
});
