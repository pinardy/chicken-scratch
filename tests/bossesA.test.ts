import { describe, expect, it } from 'vitest';
import { BOSSES_A } from '../src/game/chapters/bossesA';
import { LEVELS } from '../src/game/levels';
import { BOSS_A_SOLUTIONS } from '../src/game/solutions/bossesA';
import type { LevelDef } from '../src/game/types';
import { replay } from './replay';

const boss = (id: string): LevelDef => BOSSES_A.find((l) => l.id === id)!;
const wins = (level: LevelDef, script = BOSS_A_SOLUTIONS[level.id]) => replay(level, script, 16).game.status === 'won';

describe('the bosses of the older chapters', () => {
  it('has one, the last and hardest level, for each', () => {
    expect(BOSSES_A.map((l) => l.chapter)).toEqual(['inks', 'yard', 'pins', 'thrift', 'mix', 'eggs', 'pond', 'rope', 'magnets', 'gates']);
    for (const level of BOSSES_A) {
      expect(level).toMatchObject({ boss: true, difficulty: 'expert' });
      expect(LEVELS.filter((l) => l.chapter === level.chapter).at(-1)!.id).toBe(level.id);
    }
  });

  // The fox trot is left out: a scribble that keeps bouncing can hit him twice.
  it.each(BOSSES_A.map((l) => l.id).filter((id) => id !== 'yard-foxtrot'))('%s takes every shape of its solution', (id) => {
    const script = BOSS_A_SOLUTIONS[id];
    script.forEach((_, i) => {
      // The clock starts with the first shape, so something harmless takes its place.
      const rest = script.map((s, n) => (n === i ? { ...s, points: [[5, 13.4]] as [number, number][], pins: undefined } : s));
      expect(wins(boss(id), rest), `without shape ${i + 1}`).toBe(false);
    });
  });

  it('needs what the chapter is about', () => {
    const without = (id: string, change: (l: LevelDef) => LevelDef) => wins(change(structuredClone(boss(id))));
    expect(wins(boss('pin-barnstorming'), BOSS_A_SOLUTIONS['pin-barnstorming'].map((s) => ({ ...s, pins: [] })))).toBe(false);
    expect(without('rope-swing', (l) => ({ ...l, ink: undefined }))).toBe(false);
    expect(without('magnet-heavy-metal', (l) => ({ ...l, pieces: l.pieces.map((p) => ({ ...p, magnet: undefined })) }))).toBe(false);
    expect(without('gates-castle', (l) => ({ ...l, pieces: l.pieces.map((p) => ({ ...p, button: undefined })) }))).toBe(false);
    for (const ink of ['normal', 'balloon', 'bouncy'] as const) {
      expect(wins(boss('mix-obstacle-course'), BOSS_A_SOLUTIONS['mix-obstacle-course'].map((s) => ({ ...s, ink }))), ink).toBe(false);
    }
  });

  it('sinks an ark that is too small', () => {
    expect(wins(boss('pond-ark'), [{ at: 0, points: [[2.5, 5], [2.5, 3.6], [7.5, 3.6], [7.5, 5]] }])).toBe(false);
  });
});
