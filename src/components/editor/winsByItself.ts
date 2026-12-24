import { Game } from '../../game/engine';
import type { LevelDef, Vec } from '../../game/types';

/** Would the level be won with no more than a dot dropped out of the way? The same test the built-in levels pass. */
export function winsByItself(level: LevelDef): boolean {
  try {
    const game = new Game(level);
    const at = Array.from({ length: 48 }, (_, i): Vec => [0.3 + i * 0.2, 13]).find((p) => game.drawShape([p]));
    if (!at) return false;
    game.start();
    for (let i = 0; i < 12 * 60 && game.status === 'running'; i++) game.step();
    return game.status === 'won';
  } catch {
    return false;
  }
}
