import type { LevelDef, Result } from '../game/types';
import { decodeLevel, encodeLevel, rulesOf } from './codec';
import { starter } from './ops';

/**
 * The player's own levels, kept on the device. Each is stored in the same packed form as a link, so there
 * is one format to keep working, and what comes back has been through the same checks as a stranger's.
 */
const KEY = 'chicken-scratch.my-levels.v1';

/** The author's best run at the level as it was then. */
export interface Solve {
  /** `rulesOf` the level they solved. Once that changes, the solve no longer counts. */
  rules: string;
  time: number;
  shapes: number;
}

export interface Saved {
  id: string;
  code: string;
  /** When it was last changed. */
  at: number;
  solved?: Solve;
}

export interface MyLevel {
  id: string;
  level: LevelDef;
  at: number;
  solved?: Solve;
}

/** What is saved, from whatever was read. Null if there is no list in it. */
export const ownSaved = (data: unknown): { levels: Saved[] } | null => (Array.isArray((data as { levels?: unknown } | null)?.levels) ? { levels: listOf(data) } : null);

function listOf(data: unknown): Saved[] {
  const list = (data as { levels?: unknown } | null)?.levels;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (s): s is Saved => Boolean(s) && typeof s.id === 'string' && typeof s.code === 'string' && typeof s.at === 'number',
  );
}

function readAll(): Saved[] {
  try {
    return listOf(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return [];
  }
}

/** More levels than anyone makes. A save code carries no more than this, the newest first. */
const MOST_CARRIED = 300;

/**
 * Levels from elsewhere (a save code), which may be anything: each is opened as a stranger's link is, so it has been
 * through `cleanLevel`, and packed again. What can't be opened is left out. Null if there is no list at all.
 */
export function cleanSaved(data: unknown): { levels: Saved[] } | null {
  if (!Array.isArray((data as { levels?: unknown } | null)?.levels)) return null;
  const levels: Saved[] = [];
  const ids = new Set<string>();
  for (const s of listOf(data).sort((a, b) => b.at - a.at)) {
    const m = /^[\w:.-]{1,40}$/.test(s.id) && !ids.has(s.id) && s.at >= 0 && s.at < 1e14 && levels.length < MOST_CARRIED ? open(s) : null;
    if (!m) continue;
    ids.add(m.id);
    const { rules, time, shapes } = m.solved ?? { rules: '', time: 0, shapes: 0 };
    const solved = m.solved && isSolved(m.level, m.solved) && time >= 0 && time <= 1e6 && Number.isInteger(shapes) && shapes >= 0 && shapes <= 9999;
    levels.push({ id: m.id, code: encodeLevel(m.level), at: Math.floor(m.at), ...(solved ? { solved: { rules, time, shapes } } : {}) });
  }
  return { levels };
}

/** Two lists in one. Of a level that is in both, the one changed last stays, with the best run at it. */
export function mergeSaved(here: { levels: Saved[] }, other: { levels: Saved[] }): { levels: Saved[] } {
  const all = new Map(here.levels.map((s) => [s.id, s]));
  for (const s of other.levels) {
    const mine = all.get(s.id);
    const [keep, drop] = !mine || s.at > mine.at ? [s, mine] : [mine, s];
    // The run counts for as long as the rules are the same, whichever copy it was made on.
    const run = drop?.solved && drop.solved.rules === rulesOf(decoded(keep)) && betterThan(drop.solved, keep.solved?.rules === drop.solved.rules ? keep.solved : undefined) ? drop.solved : null;
    all.set(s.id, run ? { ...keep, solved: run } : keep);
  }
  return { levels: [...all.values()] };
}

const decoded = (s: Saved): LevelDef => {
  const d = decodeLevel(s.code, { draft: true });
  return d.ok ? d.level : starter(0);
};

/** False if the browser wouldn't have it: storage full, or switched off. */
function writeAll(levels: Saved[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ levels }));
    return true;
  } catch {
    return false;
  }
}

function open(s: Saved): MyLevel | null {
  const d = decodeLevel(s.code, { draft: true });
  if (!d.ok) return null;
  const { solved } = s;
  const valid = solved && typeof solved.rules === 'string' && Number.isFinite(solved.time) && Number.isFinite(solved.shapes);
  return { id: s.id, level: d.level, at: s.at, ...(valid ? { solved } : {}) };
}

/** Newest first. Any this version can't read are left alone in storage and just not listed. */
export function myLevels(): MyLevel[] {
  return readAll()
    .map(open)
    .filter((m) => m !== null)
    .sort((a, b) => b.at - a.at);
}

export function myLevel(id: string): MyLevel | null {
  const s = readAll().find((x) => x.id === id);
  return s ? open(s) : null;
}

/** Storage is read again for every write, so that two open tabs don't undo each other's work. */
export function saveLevel(m: Omit<MyLevel, 'at'>, at = Date.now()): boolean {
  const all = readAll();
  const next: Saved = { id: m.id, code: encodeLevel(m.level), at, ...(m.solved ? { solved: m.solved } : {}) };
  const i = all.findIndex((s) => s.id === m.id);
  if (i < 0) all.push(next);
  else all[i] = next;
  return writeAll(all);
}

/** Note a new best run, and nothing else: the level may have been edited in another tab meanwhile. */
export function saveSolve(id: string, solved: Solve): boolean {
  return writeAll(readAll().map((s) => (s.id === id ? { ...s, solved } : s)));
}

export function deleteLevel(id: string): boolean {
  return writeAll(readAll().filter((s) => s.id !== id));
}

export const isSolved = (level: LevelDef, solved?: Solve): solved is Solve => solved !== undefined && solved.rules === rulesOf(level);

/** Fewer shapes beats less time. */
export const betterThan = (a: Pick<Result, 'time' | 'shapes'>, b?: Solve): boolean => !b || a.shapes < b.shapes || (a.shapes === b.shapes && a.time < b.time);
export const solveOf = (level: LevelDef, { time, shapes }: Pick<Result, 'time' | 'shapes'>): Solve => ({ rules: rulesOf(level), time: Math.round(time * 10) / 10, shapes });

const random = (n: number) => Math.floor(Math.random() * n);
export const newId = (): string => `${Date.now().toString(36)}${random(36 ** 4).toString(36)}`;
export const freshLevel = (): LevelDef => starter(random(65536));
