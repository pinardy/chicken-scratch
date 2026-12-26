import { simplify } from '../../game/geometry';
import { LEVELS, SECTIONS, sectionOf } from '../../game/levels';
import { SOLUTIONS } from '../../game/solutions';
import { inkCost } from '../../game/stroke';
import type { ChapterId, Difficulty, LevelDef } from '../../game/types';
import { inkLeft, newRun, tenths, type Run } from './run';

/*
 * Which five levels a run is made of, and how much ink there is for them. Nothing here is a matter of chance but the seed:
 * the same seed gives the same run on every device.
 */

/** Rows that mix the tricks of the others. No one line can explain what is on the board there to somebody who hasn't been in those rows. */
const MIXED: readonly ChapterId[] = ['county', 'barnyard', 'night', 'seasons'];
/** A level that takes more ink than this, in tenths of a metre, would make the pot all about that one. */
const MOST = 200;

/** What a known solution of the level draws, in tenths of a metre. Zero if nothing has to be drawn, or nobody knows. */
export const costOf = (level: LevelDef): number =>
  tenths((SOLUTIONS[level.id] ?? []).reduce((sum, { points }) => sum + (points.length ? inkCost(simplify(points, 0.035)) : 0), 0));

/**
 * Whether a level can be in a run. This is the one place that says so, and it goes by what a level is made of rather than by its name, so
 * that new levels and whole new chapters join in by themselves.
 */
export function fits(level: LevelDef): boolean {
  if (level.boss || level.difficulty === 'expert') return false;
  // A run is made of short levels: one screen, and no flags to go back to.
  if (level.tall || level.checkpoints) return false;
  // These have a way of counting what is drawn that is their own, so they can't share a pot.
  if (level.inkLimit !== undefined || level.stamps || level.erasers) return false;
  // It shows where to draw.
  if (level.guide) return false;
  if (level.chapter && MIXED.includes(level.chapter)) return false;
  const cost = costOf(level);
  return cost > 0 && cost <= MOST;
}

// ----------------------------------------------------------------- the draw

/** Where a level comes when lots are drawn: the same on every device, and unlike anything else. FNV-1a, stirred once more. */
function lot(seed: string, id: string): number {
  let h = 0x811c9dc5;
  for (const c of `${seed}/${id}`) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * Five levels in rising difficulty, no two of them from the same row of the barn. Every level draws a lot of its own, and the lowest wins.
 * So a level that is new to the game changes a run only where it wins itself, and today's five mostly stay what they were.
 */
export function drawLevels(seed: string, pool: readonly LevelDef[] = LEVELS.filter(fits)): LevelDef[] {
  const tiers: Difficulty[] = ['easy', 'easy', 'medium', lot(seed, 'fourth') % 2 ? 'hard' : 'medium', 'hard'];
  const lots = pool.map((level) => ({ level, at: lot(seed, level.id) })).sort((a, b) => a.at - b.at);
  const drawn: LevelDef[] = [];
  for (const tier of tiers) {
    const left = lots.filter(({ level }) => level.difficulty === tier && !drawn.includes(level));
    const next = left.find(({ level }) => drawn.every((d) => sectionOf(d) !== sectionOf(level))) ?? left[0];
    if (next) drawn.push(next.level);
  }
  return drawn;
}

/**
 * The ink for these levels: half as much again as the known solutions take, and two metres a level for second thoughts, rounded up to a
 * whole five metres. That is always enough to solve them all, and to have done the dearest one for nothing before.
 */
export function potFor(levels: readonly LevelDef[]): number {
  const ink = levels.reduce((sum, level) => sum + 1.5 * costOf(level) + 20, 0);
  return Math.ceil(ink / 50) * 50;
}

function draw(seed: string, day: number | null): Run {
  const levels = drawLevels(seed);
  return newRun(levels.map((l) => l.id), potFor(levels), day);
}

export const randomRun = (seed: number): Run => draw(`random ${seed}`, null);
/** Everybody has the same five on the same date. Days are counted as for the daily puzzle (game/daily/calendar.ts). */
export const dailyRun = (day: number): Run => draw(`day ${day}`, day);

// ---------------------------------------------------------------- the levels

export const levelAt = (run: Run, at: number): LevelDef => LEVELS.find((l) => l.id === run.levels[at])!;

/** The row of the barn a level comes from, and in words what that is about. */
export const rowOf = (level: LevelDef) => SECTIONS.find((s) => s.id === sectionOf(level))!;

/** What explains the level to somebody who has never been in its row: its own opening line, or else that of the row. */
export const aboutOf = (level: LevelDef): string | undefined => level.intro ?? (level.chapter && rowOf(level).blurb);

/** The level that is up, with what is left in the pot for its ink. `news` takes the place of the opening line. */
export const playable = (run: Run, news?: string): LevelDef => {
  const level = levelAt(run, run.passed);
  // Its extra challenge is for the barn.
  return { ...level, inkLimit: inkLeft(run) / 10, intro: news ?? aboutOf(level), bonus: undefined };
};
