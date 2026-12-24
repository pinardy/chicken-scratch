import { mergeResult, type Best } from '../storage';
import type { Result } from '../types';

/*
 * Which day it is, and what the player did with the days before. A day is a whole number counted from the first daily
 * puzzle, by the calendar where the player is: it changes at their own midnight, and one date is one puzzle all over
 * the world. Nothing here reads the clock; the components do (components/useToday.ts).
 */

const MS = 86_400_000;
/** Day 0. A Monday, so that the weeks in rows.ts are real ones. */
const FIRST = Date.UTC(2026, 11, 21) / MS;

/** The day a moment falls on, by the local calendar. Days are counted by date, so summer time makes no difference. */
export const dayOf = (now: Date): number => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS - FIRST;

/** A date for a day, only to be read and written in UTC. */
const dateOf = (day: number) => new Date((day + FIRST) * MS);
const inWords = (day: number, how: Intl.DateTimeFormatOptions) => dateOf(day).toLocaleDateString('en-GB', { ...how, timeZone: 'UTC' });

/** "24 December" */
export const dateText = (day: number) => inWords(day, { day: 'numeric', month: 'long' });
/** "Thu" */
export const weekdayText = (day: number) => inWords(day, { weekday: 'short' });
/** "24" */
export const numberText = (day: number) => String(dateOf(day).getUTCDate());

// ----------------------------------------------------------- what was solved

export interface DayBest extends Best {
  /** Solved after its day was over. It is in the book, but not in the streak. */
  late?: true;
}

export interface DailyLog {
  /** The best run at each day's puzzle, by day. */
  days: Readonly<Record<string, DayBest>>;
  /** The longest streak there has been. */
  longest: number;
}

const KEY = 'chicken-scratch.daily.v1';
/** Days further back than this many are dropped. */
const KEEP = 1000;

const isCount = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

/** Whatever is in the store may be anything. What doesn't look like a day is left out. */
export function cleanLog(data: unknown): DailyLog {
  const { days, longest } = (data && typeof data === 'object' ? data : {}) as Partial<Record<keyof DailyLog, unknown>>;
  const good: Record<string, DayBest> = {};
  for (const [day, best] of Object.entries(days && typeof days === 'object' ? days : {})) {
    if (!/^-?\d{1,6}$/.test(day) || !best || typeof best !== 'object') continue;
    const { stars, time, shapes, late } = best as Partial<Record<keyof DayBest, unknown>>;
    if (!isCount(stars, 3) || stars < 1 || !isCount(shapes) || typeof time !== 'number' || !Number.isFinite(time) || time < 0) continue;
    good[String(Number(day))] = { stars, time, shapes, ...(late === true && { late }) };
  }
  return { days: good, longest: isCount(longest, 1e5) ? longest : 0 };
}

export function loadLog(): DailyLog {
  try {
    return cleanLog(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanLog(null);
  }
}

export function saveLog(log: DailyLog): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    /* play on without saving */
  }
}

/** The book with one more win in it. `late` if the puzzle was opened when its day was already over. */
export function withWin(log: DailyLog, day: number, result: Result, late: boolean): DailyLog {
  const before = log.days[day];
  const best: DayBest = mergeResult(before ? { [day]: before } : {}, String(day), result)[day];
  if (late && (!before || before.late)) best.late = true;
  const kept = Object.entries<DayBest>({ ...log.days, [day]: best })
    .sort(([a], [b]) => Number(b) - Number(a))
    .slice(0, KEEP);
  const days = Object.fromEntries(kept);
  return { days, longest: Math.max(log.longest, runTo(days, day)) };
}

/** How many days in a row, up to and including this one, were solved in time. */
function runTo(days: DailyLog['days'], day: number): number {
  let n = 0;
  while (days[day - n] && !days[day - n].late) n++;
  return n;
}

/**
 * The streak as it stands today. Until today's puzzle is solved it is yesterday's: there is still time. It is worked out
 * from the days themselves, so a clock that is set back, or a flight to another time zone, does it no harm.
 */
export const streakOf = ({ days }: DailyLog, today: number): number => runTo(days, today) || runTo(days, today - 1);

/** The last seven days, today last. */
export const weekTo = ({ days }: DailyLog, today: number): Array<{ day: number; done: boolean }> =>
  Array.from({ length: 7 }, (_, i) => ({ day: today - 6 + i, done: Boolean(days[today - 6 + i]) }));
