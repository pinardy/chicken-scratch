import { Game } from '../src/game/engine';
import type { LevelDef } from '../src/game/types';
import type { ScriptedShape } from './shapes';

/**
 * Play a script against a level through the same drawing calls the UI uses. Shared by the tests
 * and by scripts/, so all of them agree on what "replaying a solution" means.
 * On pin levels it lets go as soon as the shapes scripted for t = 0 are in place.
 * `onStep` runs after every physics step (scripts/lab.ts uses it to trace positions).
 */
export function replay(level: LevelDef, script: ScriptedShape[], seconds = 20, onStep?: (g: Game, step: number) => void) {
  const game = new Game(level);
  const pending = [...script];
  const over = () => game.status === 'won' || game.status === 'lost';
  let drawable = true;
  for (let i = 0; i < seconds * 60 && !over(); i++) {
    while (pending.length && game.time >= pending[0].at && !over()) {
      const { points, pins = [], ink = game.inkPick } = pending.shift()!;
      game.inkPick = ink;
      if (game.inkPick !== ink) drawable = false;
      if (!game.drawShape(points)) drawable = false;
      for (const p of pins) if (game.tapPin(p) !== 'pinned') drawable = false;
    }
    // Pin levels wait for the player to let go. Does nothing on the others, or once it is running.
    game.start();
    game.step();
    onStep?.(game, i);
  }
  return { game, drawable };
}
