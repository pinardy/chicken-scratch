import type { DrawnShape } from '../game/engine';
import { bodiesOf } from '../game/stroke';
import type { Result } from '../game/types';
import type { Attempt } from '../game/undo';
import { BUTTS, CRAMP, HOARD, MANY_SHAPES, MANY_UNDOS, QUICK, SHORT } from './list';
import type { Tallies } from './store';

/*
 * What an attempt shows of the things that stickers are for. All of it is read off the attempt as it stands, from what
 * the engine keeps anyway: nothing here watches a board step by step, and nothing changes one.
 */

/** Where a level is being played. Levels that players build earn nothing here: they could be built for it. */
export type Mode = 'barn' | 'daily' | 'golf' | 'gauntlet' | 'custom';

/** The same from what the game screen is told. The boss rush goes by the rules of the gauntlet. */
export const modeOf = (custom?: { daily?: unknown; golf?: unknown; gauntlet?: unknown }): Mode =>
  !custom ? 'barn' : custom.daily ? 'daily' : custom.golf ? 'golf' : custom.gauntlet ? 'gauntlet' : 'custom';

/** The player's own lines, with how long each was as it left the pen. */
const lines = (game: Attempt) => game.inputs.flatMap((input) => (input.type === 'shape' ? input : []));

/** What this attempt has added to the running totals so far. An attempt that carries on from an undo brings its past along. */
export function talliesOf(game: Attempt): Tallies {
  return {
    kernels: game.popcorn?.count.corns ?? 0,
    burrows: game.burrows?.count ?? 0,
    splashes: game.pond?.splashCount ?? 0,
    ink: lines(game).reduce((sum, line) => sum + line.length, 0),
  };
}

const isDot = (shape: DrawnShape) => shape.points.length === 1;

/** The notes of the tune the other way round, somewhere among all that has rung. A tune of two notes is too easily turned round by a slip. */
function playedBackwards({ tune, log }: NonNullable<Attempt['bells']>): boolean {
  const back = [...tune].reverse();
  if (tune.length < 3 || back.every((note, i) => note === tune[i])) return false;
  const rung = log.map((ring) => ring.note);
  return rung.some((_, at) => back.every((note, i) => rung[at + i] === note));
}

/** Things that have happened in this attempt, whether or not it is won, and stay true of it from then on. */
export function mischiefOf(game: Attempt): string[] {
  const { bells, crows, goats, drawn, height } = game;
  const done: string[] = [];
  if (bells && playedBackwards(bells)) done.push('encore');
  if (lines(game).some((line) => line.length >= CRAMP)) done.push('cramp');
  // A balloon that left the board is switched off where it went out of sight.
  if (drawn.some((d) => d.gone && !d.rubbed && d.ink === 'balloon' && d.body.getPosition().y >= height)) done.push('balloon');
  if (crows && drawn.filter((d) => bodiesOf(d).some((body) => crows.had.has(body))).length >= HOARD) done.push('art-thief');
  if (goats && goats.count.butts >= BUTTS) done.push('goat');
  return done;
}

/** What a win is good for, going by how it was won. `undos` is how often the player went back on this visit to the level. */
export function winFeats(game: Attempt, result: Result, mode: Mode, undos: number): string[] {
  const { level, shapes } = game;
  const drawn = lines(game);
  const starry = mode === 'barn' || mode === 'daily';
  const done: string[] = [];
  // Ready-made shapes are not drawn, and a slingshot or an eraser does more than a dot.
  const plain = !game.stamps && !game.slings?.count && !game.eraser?.rubbed.length;
  if (plain && shapes.length === 1 && isDot(shapes[0])) done.push('one-dot');
  if (!game.stamps && drawn.length > 0 && drawn.every((line) => line.length <= SHORT) && (level.difficulty === 'hard' || level.difficulty === 'expert')) done.push('short-lines');
  if (result.time < QUICK) done.push('blink');
  // In the gauntlet the pot is what the levels before have left of it.
  if (starry && level.inkLimit !== undefined && game.inkOut) done.push('last-drop');
  if (result.shapes >= MANY_SHAPES) done.push('kitchen-sink');
  if (starry && result.stars === 3 && undos >= MANY_UNDOS) done.push('undo-stars');
  return done;
}
