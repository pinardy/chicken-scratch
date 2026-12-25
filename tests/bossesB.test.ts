import { describe, expect, it } from 'vitest';
import { BOSSES_B } from '../src/game/chapters/bossesB';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { replay } from './replay';
import type { ScriptedShape } from './shapes';
import { SOLUTIONS } from './solutions';

const byId = (id: string) => LEVELS.find((l) => l.id === id)!;
/** The same level with one field gone from every piece. */
const without = (level: LevelDef, field: keyof PieceDef): LevelDef => ({
  ...level,
  pieces: level.pieces.map((p) => ({ ...p, [field]: undefined })),
});
const lacking = (level: LevelDef, id: string): LevelDef => ({ ...level, pieces: level.pieces.filter((p) => p.id !== id) });
const outcome = (level: LevelDef, script: ScriptedShape[]) => replay(level, script).game.status;
const IDS = BOSSES_B.map((l) => l.id);

describe('the bosses from Crates to Barnyard', () => {
  it('close their chapters, one each', () => {
    const chapters = ['crates', 'burrows', 'honey', 'belts', 'mills', 'fire', 'chicks', 'eraser', 'barnyard'];
    expect(BOSSES_B.map((l) => l.chapter).sort()).toEqual([...chapters].sort());
    for (const boss of BOSSES_B) {
      expect(boss.boss).toBe(true);
      expect(LEVELS.filter((l) => l.chapter === boss.chapter).at(-1)!.id).toBe(boss.id);
    }
  });

  const missing: Array<[id: string, gone: string, change: (l: LevelDef) => LevelDef]> = [
    ['crate-fort', 'crates that break', (l) => without(l, 'breaks')],
    ['burrow-warren', 'its burrows', (l) => without(l, 'burrow')],
    ['honey-train', 'honey', (l) => ({ ...l, ink: undefined })],
    ['honey-train', 'the button', (l) => without(l, 'button')],
    ['belt-factory', 'its belts', (l) => without(l, 'belt')],
    ['belt-factory', 'the button', (l) => without(l, 'button')],
    ['mill-big-wheel', 'the mill', (l) => lacking(l, 'mill')],
    ['mill-big-wheel', 'rope', (l) => ({ ...l, inks: ['normal'] })],
    ['fire-round-the-houses', 'the fire', (l) => without(l, 'fire')],
    ['fire-round-the-houses', 'ice', (l) => ({ ...l, inks: ['normal'] })],
    ['chick-brood', 'chicks that follow', (l) => without(l, 'follows')],
    ['chick-brood', 'the button', (l) => without(l, 'button')],
    ['eraser-avalanche', 'the eraser', (l) => ({ ...l, erasers: undefined })],
    ['barnyard-nine-yards', 'the fire', (l) => without(l, 'fire')],
    ['barnyard-nine-yards', 'its belts', (l) => without(l, 'belt')],
    ['barnyard-nine-yards', 'its burrows', (l) => without(l, 'burrow')],
  ];
  it.each(missing)('%s is not solved without %s', (id, _gone, change) => {
    expect(outcome(change(byId(id)), SOLUTIONS[id])).not.toBe('won');
  });

  it.each(IDS)('%s takes every shape of its solution', (id) => {
    const script = SOLUTIONS[id];
    for (const left of script) {
      const rest = script.filter((s) => s !== left);
      // The clock only starts with the first shape.
      rest[0] = { ...rest[0], at: 0 };
      expect(outcome(byId(id), rest), `without the shape at ${left.at} s`).not.toBe('won');
    }
  });

  it.each(IDS)('%s is not won by one plain line', (id) => {
    const lines: Vec[][] = [
      [[0.3, 13.5], [9.7, 13.5]],
      [[0.3, 13.5], [9.7, 9]],
      [[9.7, 13.5], [0.3, 9]],
      [[5, 13.6], [5, 9]],
      [[2, 13.6], [2, 13]],
      [[8, 13.6], [8, 9]],
    ];
    for (const points of lines) expect(outcome(byId(id), [{ at: 0, points }]), JSON.stringify(points)).not.toBe('won');
  });

  it.each(['crate-fort', 'chick-brood', 'barnyard-nine-yards'])('%s is over if the fox shrugs everything off', (id) => {
    const level = byId(id);
    const brave = { ...level, pieces: level.pieces.map((p) => (p.id === 'fox' ? { ...p, nerve: undefined } : p)) };
    expect(outcome(brave, SOLUTIONS[id])).not.toBe('won');
  });
});
