import { loadLog, type DailyLog } from '../game/daily/calendar';
import { countEggs, eggLevels, loadBasket, type Basket } from '../game/eggBasket';
import { countFeathers, loadFeathers, type Feathers } from '../game/feathers';
import { INK_CHOICES } from '../game/inks';
import { LEVELS, SECTIONS, sectionOf, type SectionId } from '../game/levels';
import { loadProgress, type Progress } from '../game/storage';
import type { InkChoice, LevelDef } from '../game/types';
import { STICKERS_IN_ALL, stickerLog, type StickerLog } from '../stickers/store';
import { CAUSES, loadStats, type Cause, type Stats } from './store';

/*
 * The figures on the tally board. What the game has saved all along speaks for itself: progress, feathers, the daily
 * puzzle, and the sticker book, which keeps the metres of ink. Only what nobody else knows comes from the board's own count
 * (store.ts), and that goes back no further than the day it began.
 */

/** Everything they are worked out from. */
export interface Sources {
  progress: Progress;
  feathers: Feathers;
  eggs?: Basket;
  daily: DailyLog;
  stickers: StickerLog;
  stats: Stats;
}

export const loadSources = (): Sources => ({ progress: loadProgress(), feathers: loadFeathers(), eggs: loadBasket(), daily: loadLog(), stickers: stickerLog(), stats: loadStats() });

/** So many of so many. */
export interface Share {
  now: number;
  of: number;
}

export interface ChapterShare extends Share {
  id: SectionId;
  label: string;
}

export interface DayPlayed {
  day: number;
  /** Null for a day before counting began. */
  seconds: number | null;
  wins: number;
}

type Named = Pick<LevelDef, 'title'> & { number: number };

export interface Figures {
  /** Nothing has been done yet that any of the figures could show. */
  blank: boolean;
  stars: Share;
  solved: Share;
  feathers: Share;
  /** Golden ones. */
  eggs: Share;
  stickers: Share;
  bosses: Share;
  /** The floors of the barn from top to bottom, by their stars. */
  chapters: ChapterShare[];
  daily: { longest: number; solved: number };
  quickest: (Named & { time: number }) | null;
  /** Metres of ink, and what else the sticker book has counted. */
  ink: number;
  kernels: number;
  splashes: number;
  burrows: number;

  since: number | null;
  /** Whether anything has been counted since then. */
  counted: boolean;
  time: number;
  tries: number;
  wins: number;
  undos: number;
  shapes: number;
  favourite: (Share & { ink: InkChoice }) | null;
  /** The level that took the most tries, and the one that has taken the most and still stands. */
  toughest: (Named & { tries: number }) | null;
  standing: (Named & { tries: number }) | null;
  /** How lost tries ended, most often first. */
  ends: Array<{ cause: Cause; times: number }>;
  /** The last two weeks, today last. */
  days: DayPlayed[];
}

/** How many days the board shows. */
export const DAYS = 14;

const starsOf = (p: Progress, id: string): number => (Object.hasOwn(p, id) ? Math.max(0, Math.min(3, Math.floor(Number(p[id]?.stars) || 0))) : 0);
const most = <T>(list: readonly T[], of: (x: T) => number): T | null => list.reduce<T | null>((top, x) => (of(x) > (top ? of(top) : 0) ? x : top), null);

export function figuresOf({ progress, feathers, eggs = new Set(), daily, stickers, stats }: Sources, today: number, levels: LevelDef[] = LEVELS): Figures {
  const { counts, since } = stats;
  const count = (name: string) => counts[name] ?? 0;
  // Anything saved for a level means that it was solved, as it does in the barn.
  const done = levels.filter((l) => Object.hasOwn(progress, l.id) && progress[l.id]);
  const named = (id: string): Named | null => {
    const at = levels.findIndex((l) => l.id === id);
    return at < 0 ? null : { title: levels[at].title, number: at + 1 };
  };
  const chapters = SECTIONS.flatMap(({ id, label }) => {
    const row = levels.filter((l) => sectionOf(l) === id);
    return row.length ? [{ id, label, now: row.reduce((n, l) => n + starsOf(progress, l.id), 0), of: row.length * 3 }] : [];
  });
  const bosses = levels.filter((l) => l.boss);
  const quick = done.filter((l) => Number.isFinite(progress[l.id].time) && progress[l.id].time > 0).sort((a, b) => progress[a.id].time - progress[b.id].time)[0];
  const inks = (Object.keys(INK_CHOICES) as InkChoice[]).map((ink) => ({ ink, now: count(`ink.${ink}`) }));
  const top = most(inks, (i) => i.now);
  // One that has been won since, on another device say, no longer stands.
  const open = most(Object.entries(stats.open).filter(([id]) => named(id) && !Object.hasOwn(progress, id)), ([, tries]) => tries);
  const toughest = stats.toughest && named(stats.toughest.id);
  const counted = Object.values(counts).some((n) => n > 0);
  const { ink, kernels, splashes, burrows } = stickers.tallies;
  const solvedDays = Object.keys(daily.days).length;
  return {
    blank: done.length === 0 && !counted && ink < 1 && solvedDays === 0,
    stars: { now: chapters.reduce((n, c) => n + c.now, 0), of: levels.length * 3 },
    solved: { now: done.length, of: levels.length },
    feathers: { now: countFeathers(feathers, levels), of: levels.filter((l) => l.bonus).length },
    eggs: { now: countEggs(eggs, levels), of: eggLevels(levels).length },
    stickers: { now: Math.min(stickers.earned.length, STICKERS_IN_ALL), of: STICKERS_IN_ALL },
    bosses: { now: bosses.filter((l) => done.includes(l)).length, of: bosses.length },
    chapters,
    daily: { longest: daily.longest, solved: solvedDays },
    quickest: quick ? { ...named(quick.id)!, time: progress[quick.id].time } : null,
    ink,
    kernels: Math.floor(kernels),
    splashes: Math.floor(splashes),
    burrows: Math.floor(burrows),
    since,
    counted,
    time: count('time'),
    tries: count('tries'),
    wins: count('wins'),
    undos: count('undos'),
    shapes: count('shapes'),
    favourite: top && { ...top, of: inks.reduce((n, i) => n + i.now, 0) },
    toughest: toughest && { ...toughest, tries: stats.toughest!.tries },
    standing: open && { ...named(open[0])!, tries: open[1] },
    ends: CAUSES.map((cause) => ({ cause, times: count(`end.${cause}`) }))
      .filter((e) => e.times > 0)
      .sort((a, b) => b.times - a.times),
    days: Array.from({ length: DAYS }, (_, i) => {
      const day = today - DAYS + 1 + i;
      // A day may have been played before the first, on a trip west or by a clock that was set back.
      const [seconds, wins] = stats.days[day] ?? [since === null || day < since ? null : 0, 0];
      return { day, seconds, wins };
    }),
  };
}

/** The chapter that is worth a look: the one closest to full that isn't, or else the first. */
export function nextToFill(chapters: readonly ChapterShare[]): number {
  const begun = chapters.filter((c) => c.now > 0 && c.now < c.of);
  const next = most(begun, (c) => c.now / c.of);
  return next ? chapters.indexOf(next) : Math.max(0, chapters.findIndex((c) => c.now < c.of));
}
