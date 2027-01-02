import { Vec2 } from 'planck';
import { Game } from '../src/game/engine';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, Vec } from '../src/game/types';
import type { ScriptedShape } from './shapes';

/** Boards with several puzzles in a row get longer for them, however long the caller allows. */
const TALL_SECONDS = 90;

/** Whether it is time for a scripted shape, by the clock or by the flag it waits for. */
export function isDue(game: Game, { at, flag }: ScriptedShape): boolean {
  if (!flag) return game.time >= at;
  const up = game.flags?.flags.flatMap((f) => f.raisedAt ?? []).sort((a, b) => a - b)[flag - 1];
  return up !== undefined && game.time >= up + at;
}

/** Rub out whatever the script says is due, the way a player does: by tapping it where it is by now. False if that didn't work. */
export function rubDue(game: Game, script: ScriptedShape[]): boolean {
  // Only what is drawn is among the shapes, in the order it was drawn in.
  return script.filter((s) => s.points.length).every(({ rub }, i) => {
    const shape = game.shapes[i];
    if (rub === undefined || game.time < rub || !shape || shape.rubbed) return true;
    const spots = bodiesOf(shape).flatMap((body) =>
      (shape.rope ? [[0, 0] as Vec] : shape.points).map(([x, y]): Vec => {
        const w = body.getWorldPoint(new Vec2(x, y));
        return [w.x, w.y];
      }),
    );
    return spots.some((p) => game.aimRub(p, 0.01) === shape) && game.rubOut(shape);
  });
}

/** Do what one line of a script says, as far as shapes, slingshots, tipping, cuts, whistles, placing, hops, swaps, frost, scarecrows, rewinds, gusts, doublings and levers go. 'wait' if the pouch has yet to fill, false if it can't be done. */
export function act(game: Game, { points, ink = game.inkPick, pen = game.penPick, pull, tip, cut, whistle, place, hop, swap, frost, scare, rewind, gust, clone, flip }: ScriptedShape): boolean | 'wait' {
  if (place) return game.place(place);
  if (cut) return game.cut(cut.from, cut.to);
  if (whistle) return game.whistle(whistle);
  if (hop) return game.hop(hop);
  if (swap) return game.swap(swap.a, swap.b);
  if (frost) return game.frost(frost);
  if (scare) return game.scare(scare);
  if (rewind) return game.rewind(rewind);
  if (gust) return game.gust(gust.at, gust.to);
  if (clone) return game.clone(clone);
  if (flip) return game.flip(flip);
  if (tip !== undefined) return game.tip(tip);
  if (pull) {
    const { sling = 0, to } = pull;
    // A player lets it come to rest first. Before anything moves there is nothing to wait for.
    return game.slings?.isCalm(sling) ? game.shoot({ sling, to }) : 'wait';
  }
  game.inkPick = ink;
  game.penPick = pen;
  return game.inkPick === ink && game.penPick === pen && game.drawShape(points);
}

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
  const most = level.tall ? Math.max(seconds, TALL_SECONDS) : seconds;
  for (let i = 0; i < most * 60 && !over(); i++) {
    while (pending.length && isDue(game, pending[0]) && !over()) {
      const done = act(game, pending[0]);
      if (done === 'wait') break;
      const { pins = [] } = pending.shift()!;
      if (!done) drawable = false;
      for (const p of pins) if (game.tapPin(p) !== 'pinned') drawable = false;
    }
    if (!rubDue(game, script)) drawable = false;
    // Pin levels wait for the player to let go. Does nothing on the others, or once it is running.
    game.start();
    game.step();
    onStep?.(game, i);
  }
  return { game, drawable };
}
