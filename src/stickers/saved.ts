import { loadChain } from '../fair/chain/store';
import { medalsFor } from '../fair/chain/medals';
import { loadClimb } from '../fair/climb/best';
import { loadDuo } from '../fair/duo/best';
import { LIVES, STAGES, endOf } from '../fair/gauntlet/run';
import { loadBook as loadGauntlet } from '../fair/gauntlet/store';
import { loadBook as loadGolf } from '../fair/golf/book';
import { loadBook as loadRush } from '../fair/rush/store';
import { parTo, sum, type CourseId } from '../fair/golf/score';
import { loadLog } from '../game/daily/calendar';
import { LEGS, STOPS } from '../game/journey';
import { LEVELS, sectionOf } from '../game/levels';
import { loadProgress, type Progress } from '../game/storage';
import type { LevelDef } from '../game/types';

/**
 * What the rest of the game has saved, boiled down to what stickers go by. Everything in here follows from the other
 * stores, each read through its own module, so a sticker that rests on it can be given to a player who earned it before
 * there were stickers.
 */
export interface Saved {
  /** Levels solved, and bosses with all three stars. */
  solved: number;
  bossStars: number;
  /** Rows of the barn with a level solved, out of how many, and rows with three stars on every level. */
  rows: number;
  rowsInAll: number;
  sweeps: number;
  /** Whether the first leg of the journey is done, and all of it. */
  firstLeg: boolean;
  journey: boolean;
  /** Daily puzzles solved, and the longest run of days. */
  dailies: number;
  streak: number;
  /** A level in "My levels" has been won. */
  ownLevel: boolean;
  /** The booths of the fairground that have been played at. */
  booths: number;
  boothsInAll: number;
  golfRound: boolean;
  golfUnderPar: boolean;
  /** A gauntlet got through with every life left. */
  gauntletClean: boolean;
  chainGold: boolean;
  /** The furthest up the endless climb, in metres. */
  climb: number;
  duo: boolean;
}

type Levels = Array<Pick<LevelDef, 'id' | 'difficulty' | 'chapter' | 'boss'>>;

const starsOf = (p: Progress, id: string): number => (Object.hasOwn(p, id) ? Math.max(0, Math.min(3, Math.floor(Number(p[id]?.stars) || 0))) : 0);
/** Anything saved for a level means that it was solved, as it does in the barn. */
const isSolved = (p: Progress, id: string): boolean => Object.hasOwn(p, id) && Boolean(p[id]);

/** What the saved progress proves. */
export function ofProgress(p: Progress, levels: Levels = LEVELS, legs = LEGS.map((l) => l.stops), stops = STOPS): Pick<Saved, 'solved' | 'bossStars' | 'rows' | 'rowsInAll' | 'sweeps' | 'firstLeg' | 'journey'> {
  const rows = new Map<string, { solved: number; perfect: number; of: number }>();
  for (const l of levels) {
    const row = rows.get(sectionOf(l)) ?? { solved: 0, perfect: 0, of: 0 };
    rows.set(sectionOf(l), row);
    row.of++;
    if (isSolved(p, l.id)) row.solved++;
    if (starsOf(p, l.id) === 3) row.perfect++;
  }
  const all = [...rows.values()];
  return {
    solved: levels.filter((l) => isSolved(p, l.id)).length,
    bossStars: levels.filter((l) => l.boss && starsOf(p, l.id) === 3).length,
    rows: all.filter((r) => r.solved > 0).length,
    rowsInAll: all.length,
    sweeps: all.filter((r) => r.perfect === r.of).length,
    firstLeg: legs.length > 0 && legs[0].every((id) => isSolved(p, id)),
    journey: stops.length > 0 && stops.every((id) => isSolved(p, id)),
  };
}

/** The player's own levels are packed as links are. Whether one has been won can be told without unpacking them, which takes the editor. */
function ownLevelWon(): boolean {
  try {
    const data = JSON.parse(localStorage.getItem('chicken-scratch.my-levels.v1') ?? 'null') as { levels?: unknown } | null;
    const list = Array.isArray(data?.levels) ? (data.levels as unknown[]) : [];
    return list.some((s) => {
      const solved = (s as { solved?: { rules?: unknown; time?: unknown } } | null)?.solved;
      return typeof solved?.rules === 'string' && Number.isFinite(solved.time);
    });
  } catch {
    return false;
  }
}

/** Everything, from what is on the device right now. */
export function loadSaved(): Saved {
  const daily = loadLog();
  const golf = loadGolf();
  const gauntlet = loadGauntlet();
  const chain = loadChain();
  const climb = loadClimb();
  const duo = loadDuo();
  const courses = Object.keys(golf.best) as CourseId[];
  const cleanRun = Object.values(gauntlet.runs).some((run) => run && endOf(run) === 'passed' && run.lives >= LIVES);
  const played = [
    Object.keys(chain.best).length > 0,
    climb.height > 0,
    courses.length > 0 || Object.values(golf.holes).some((holes) => holes.some((ink) => ink !== null)),
    Object.keys(duo.stars).length > 0 || duo.matches > 0,
    gauntlet.best !== null,
    Object.keys(loadRush().best).length > 0,
  ];
  return {
    ...ofProgress(loadProgress()),
    dailies: Object.keys(daily.days).length,
    streak: daily.longest,
    ownLevel: ownLevelWon(),
    booths: played.filter(Boolean).length,
    boothsInAll: played.length,
    golfRound: courses.length > 0,
    golfUnderPar: courses.some((course) => sum(golf.best[course]!) < parTo(course)),
    gauntletClean: cleanRun || (gauntlet.best !== null && gauntlet.best.passed >= STAGES && gauntlet.best.lives >= LIVES),
    chainGold: Object.entries(chain.best).some(([id, best]) => medalsFor(id, best.score) === 3),
    climb: climb.height,
    duo: Object.keys(duo.stars).length > 0 || duo.matches > 0,
  };
}
