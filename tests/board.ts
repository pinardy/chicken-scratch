import { Game } from '../src/game/engine';
import type { LevelDef, PieceDef } from '../src/game/types';

/** A level that nothing can win, so a test can watch the board for as long as it likes. */
export const bare = (pieces: PieceDef[] = [], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'test',
  title: '',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces,
  win: [{ type: 'above', a: 'drawn', y: 1000 }],
  hold: 1,
  par: { time: 1, shapes: 1 },
  ...extra,
});

export const board = (pieces?: PieceDef[], extra?: Partial<LevelDef>): Game => new Game(bare(pieces, extra));

/** Let it run for a while. `each` is called after every physics step. */
export function run(g: Game, seconds: number, each?: () => void): Game {
  for (let i = 0; i < seconds * 60; i++) {
    g.step();
    each?.();
  }
  return g;
}
