import type { Cond, LevelDef, PieceDef } from '../game/types';
import { MOST } from './limits';

/** Edits to the tune of a level, and to what goes with it. */

/** For a bell that comes without a note of its own: the first one from here up that no other bell has, or else the first at all. */
export function freeNote(pieces: readonly PieceDef[], from = 1): number {
  const order = Array.from({ length: 8 }, (_, i) => ((from - 1 + i) % 8) + 1);
  return order.find((n) => !pieces.some((p) => p.bell === n)) ?? from;
}

/** Whether winning takes the whole tune: as soon as its last note has rung in its turn, all of it has been played. */
export const winsByTune = ({ tune, win }: LevelDef): boolean => win.some((c) => c.type === 'rung' && c.a === tune?.at(-1));

/** One goal for every bell in the tune, or for as many as there is room for. */
function goalsFor(tune: readonly string[], room: number): Cond[] {
  const last = tune.at(-1);
  const all = [...new Set(tune)];
  // Without the last one it wouldn't be the tune that wins it.
  while (all.length > Math.max(1, room)) all.splice(all.findLastIndex((id) => id !== last), 1);
  return all.map((a) => ({ type: 'rung', a }));
}

/** Goals about bells become one for playing the tune. */
export function withTuneGoal(level: LevelDef): LevelDef {
  if (!level.tune?.length) return level;
  const others = level.win.filter((c) => c.type !== 'rung');
  if (others.length >= MOST.goals) return level;
  return { ...level, win: [...others, ...goalsFor(level.tune, MOST.goals - others.length)] };
}

/** `tune` in place of the one there was. Goals about bells go along with it, and where there is no goal at all it becomes one. */
export function setTune(level: LevelDef, tune: string[]): LevelDef {
  const { tune: _, ...rest } = level;
  if (!tune.length) return rest;
  const next = { ...rest, tune: tune.slice(0, MOST.tune) };
  return !level.win.length || level.win.some((c) => c.type === 'rung') ? withTuneGoal(next) : next;
}
