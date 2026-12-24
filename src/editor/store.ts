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

interface Saved {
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

function readAll(): Saved[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const list = (data as { levels?: unknown } | null)?.levels;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s): s is Saved => Boolean(s) && typeof s.id === 'string' && typeof s.code === 'string' && typeof s.at === 'number',
    );
  } catch {
    return [];
  }
}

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
