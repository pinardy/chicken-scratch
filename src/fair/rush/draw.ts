import { LEVELS, SECTIONS, sectionOf } from '../../game/levels';
import type { Progress } from '../../game/storage';
import type { LevelDef } from '../../game/types';
import { lot } from '../lot';
import { OPENS_AT, SHORT, beaten, newRun, tenths, type Kind, type Run } from './run';

/*
 * Which bosses a rush is made of. Only ones that the player has beaten in the barn, so that it gives nothing away and nobody
 * meets a trick here for the first time. Free of the engine and of the solutions, as the hub loads it.
 */

/** Every boss in the game, in the order of the barn. A new chapter's boss joins in by itself. */
export const BOSSES: readonly LevelDef[] = LEVELS.filter((l) => l.boss);
export const bossOf = (id: string): LevelDef | undefined => BOSSES.find((b) => b.id === id);

/** The bosses that are beaten, by what the barn says is solved. */
export const beatenIn = (progress: Progress): LevelDef[] => BOSSES.filter((b) => progress[b.id]);

/** Whether there are enough of them for that kind of rush. With five or fewer, the full rush would be today's all over again. */
export const opens = (kind: Kind, mine: readonly LevelDef[]): boolean => mine.length >= (kind === 'full' ? SHORT + 1 : OPENS_AT);

/** The order of the day, the same for everybody: every boss draws a lot, and the lowest comes first. */
export const orderOn = (day: number, pool: readonly LevelDef[] = BOSSES): LevelDef[] =>
  pool
    .map((boss) => ({ boss, at: lot(`rush ${day}`, boss.id) }))
    .sort((a, b) => a.at - b.at || (a.boss.id < b.boss.id ? -1 : 1))
    .map(({ boss }) => boss);

/**
 * Today's rush: the first five in the order of the day that this player has beaten. So whoever has beaten the same bosses has the same
 * rush, and whoever has beaten them all has the one of the day.
 */
export const shortRun = (day: number, mine: readonly LevelDef[]): Run =>
  newRun(
    orderOn(day)
      .filter((boss) => mine.includes(boss))
      .slice(0, SHORT)
      .map((b) => b.id),
    day,
  );

/** The full rush: every boss that is beaten, in the order of the barn. */
export const fullRun = (mine: readonly LevelDef[]): Run => newRun(mine.map((b) => b.id));

export const levelAt = (run: Run, at: number): LevelDef => bossOf(run.bosses[at])!;

/** The row of the barn that a boss is the last level of. */
export const rowOf = (boss: LevelDef): string => SECTIONS.find((s) => s.id === sectionOf(boss))!.label;

/** What gold takes for these bosses, in tenths of a second: their own time targets, added up. Ones that are gone count for nothing. */
export const parOf = (bosses: readonly string[]): number => bosses.reduce((sum, id) => sum + tenths(bossOf(id)?.par.time ?? 0), 0);

/** The boss that is up, as the game plays it. `news` takes the place of its opening line. */
export const playable = (run: Run, news?: string): LevelDef => {
  const boss = levelAt(run, beaten(run));
  // Its extra challenge is for the barn.
  return { ...boss, intro: news ?? boss.intro, bonus: undefined };
};
