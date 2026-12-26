import { countFeathers } from '../game/feathers';
import { totalStars } from '../game/flock';
import { LEVELS } from '../game/levels';
import type { Progress } from '../game/storage';
import { CARRIED, checked, type Carried } from './carried';
import { BEFORE_KEY } from './door';
import { packCode, packText, unpackCode, unpackText } from './format';

/*
 * Making a save code from what is on this device, and putting one into it. The layout of a code is in format.ts and
 * what it carries in carried.ts; this is what happens with them.
 *
 * A code is read in two steps, so that the player sees what is in it before anything changes: `openCode` checks it
 * and says what it holds, `load` puts it in. A load writes all of it or none of it, and first keeps what was there.
 */

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The storage of this device. Some browsers won't even hand it over, so it is only asked for when it is used. */
export const DEVICE: Store = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k),
};

/** What is saved, checked, by key. A key with nothing to carry is not in it. */
export type Values = ReadonlyMap<string, unknown>;

/** A code as long as this still goes through every chat and mail program. Longer ones are better kept as a file. */
export const EASY_TO_COPY = 60_000;

// ------------------------------------------------------------------ reading what is here

function read(store: Store, { key, legacy, text }: Carried): unknown {
  try {
    const raw = store.getItem(key) ?? (legacy ? store.getItem(legacy) : null);
    return raw === null || text ? raw : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/** What is on this device. `own`: as the game itself reads it, for adding to; otherwise as strictly as a code is read. */
export function valuesIn(store: Store, carried: readonly Carried[] = CARRIED, own = false): Values {
  const values = new Map<string, unknown>();
  for (const entry of carried) {
    const value = checked(entry, read(store, entry), own);
    if (value !== null) values.set(entry.key, value);
  }
  return values;
}

// ------------------------------------------------------------------ making a code

export interface Made {
  code: string;
  /** Keys that were left out to keep it short enough to copy. */
  left: string[];
}

/**
 * The code for what is on this device. With `most`, what is `heavy` only goes in for as long as the code stays
 * under so many letters.
 */
export async function makeCode(store: Store, now: number, { carried = CARRIED, most = Infinity, plain = false }: { carried?: readonly Carried[]; most?: number; plain?: boolean } = {}): Promise<Made> {
  const values = valuesIn(store, carried);
  const pack = (keys: Values) => packCode(Object.fromEntries(keys), now, plain);
  let code = await pack(values);
  const left: string[] = [];
  // The biggest goes first.
  const heavy = carried.filter((c) => c.heavy && values.has(c.key)).sort((a, b) => JSON.stringify(values.get(b.key)).length - JSON.stringify(values.get(a.key)).length);
  for (const { key } of heavy) {
    if (code.length <= most) break;
    left.push(key);
    code = await pack(new Map([...values].filter(([k]) => !left.includes(k))));
  }
  return { code, left };
}

// ------------------------------------------------------------------ reading a code

export type Opened =
  | {
      ok: true;
      /** When it was made, if it says so believably. */
      made: number | null;
      values: Values;
      /** It also holds things this version of the game doesn't know. They are left out. */
      newer: boolean;
    }
  | { ok: false; why: 'none' | 'cut' | 'damaged' | 'newer' | 'big' };

/** Check a text from anywhere. Nothing is changed by this, and what comes back holds only what the game would keep itself. */
export function openCode(text: unknown, now: number, carried: readonly Carried[] = CARRIED): Opened {
  const unpacked = unpackCode(text);
  if (!unpacked.ok) return unpacked;
  const { made, keys, more } = unpacked.body;
  const values = new Map<string, unknown>();
  for (const entry of carried) {
    // Only by the names in the list: whatever else is in there is never looked at.
    const value = Object.hasOwn(keys, entry.key) ? checked(entry, entry.text && typeof keys[entry.key] !== 'string' ? null : keys[entry.key]) : null;
    if (value !== null) values.set(entry.key, value);
  }
  const known = new Set(carried.map((c) => c.key));
  return {
    ok: true,
    // No game was saved before there was one, nor the day after tomorrow.
    made: typeof made === 'number' && made > Date.UTC(2024, 0, 1) && made < now + 2 * 86_400_000 ? made : null,
    values,
    newer: more || Object.keys(keys).some((k) => !known.has(k)),
  };
}

// ------------------------------------------------------------------ what is in it, for people

export interface Summary {
  stars: number;
  solved: number;
  feathers: number;
  made: number;
  days: number;
}

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const recordOf = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Counted over the levels this game has, as the barn counts them. */
export function summaryOf(values: Values): Summary {
  const progress = recordOf(values.get('chicken-scratch.progress.v1')) as Progress;
  return {
    stars: totalStars(progress),
    solved: LEVELS.filter((l) => Object.hasOwn(progress, l.id)).length,
    feathers: countFeathers(new Set(listOf(values.get('chicken-scratch.feathers.v1')) as string[])),
    made: listOf(recordOf(values.get('chicken-scratch.my-levels.v1')).levels).length,
    days: Object.keys(recordOf(recordOf(values.get('chicken-scratch.daily.v1')).days)).length,
  };
}

// ------------------------------------------------------------------ putting it in

export type How = 'add' | 'replace';

/** What there would be after a load: with `add` the best of both, with `replace` what the code holds and no more. */
export function after(store: Store, code: Values, how: How, carried: readonly Carried[] = CARRIED): Values {
  if (how === 'replace') return code;
  const here = valuesIn(store, carried, true);
  const values = new Map(here);
  for (const entry of carried) {
    if (!code.has(entry.key)) continue;
    const mine = here.get(entry.key);
    let both: unknown = code.get(entry.key);
    if (mine !== undefined) {
      try {
        both = entry.merge(mine, both) ?? mine;
      } catch {
        // Whatever goes wrong, nothing that is here is lost.
        both = mine;
      }
    }
    values.set(entry.key, both);
  }
  return values;
}

/** Every key a load may touch, as it is now. */
function snapshot(store: Store, carried: readonly Carried[]): Record<string, string | null> {
  return Object.fromEntries(carried.flatMap((c) => (c.legacy ? [c.key, c.legacy] : [c.key])).map((k) => [k, store.getItem(k)]));
}

/** All of it or none of it. */
function write(store: Store, changes: ReadonlyMap<string, string | null>): boolean {
  const was = new Map([...changes.keys()].map((k) => [k, store.getItem(k)]));
  const put = (all: ReadonlyMap<string, string | null>) => {
    // What goes away first, to make room.
    for (const [k, v] of all) if (v === null && store.getItem(k) !== null) store.removeItem(k);
    for (const [k, v] of all) if (v !== null && store.getItem(k) !== v) store.setItem(k, v);
  };
  try {
    put(changes);
    // Some browsers drop a write without a word.
    for (const [k, v] of changes) if (store.getItem(k) !== v) throw new Error('not kept');
    return true;
  } catch {
    try {
      put(was);
    } catch {
      /* as much as would go back */
    }
    return false;
  }
}

/** What Undo has to go by, if there is anything. */
export interface Before {
  at: number;
  how: How;
}

/**
 * The note of the last load: when it was, and packed in `was` every key as it was before. It is written twice,
 * `pending` before the game is changed and for good after it, so that other tabs can tell when it is all in (door.ts).
 */
export function before(store: Store): Before | null {
  try {
    const { at, how, was } = recordOf(JSON.parse(store.getItem(BEFORE_KEY) ?? 'null'));
    return typeof at === 'number' && (how === 'add' || how === 'replace') && typeof was === 'string' ? { at, how } : null;
  } catch {
    return null;
  }
}

/**
 * Put a checked code into the game. `done`: it is in, and what was there is kept for Undo. `no room`: the device
 * has no room to keep what was there, and nothing was changed; with `keep` false it goes in without. `failed`: the
 * device wouldn't take it, and nothing was changed.
 */
export async function load(store: Store, code: Values, how: How, now: number, { carried = CARRIED, keep = true }: { carried?: readonly Carried[]; keep?: boolean } = {}): Promise<'done' | 'no room' | 'failed'> {
  try {
    const earlier = store.getItem(BEFORE_KEY);
    const note = { at: now, how, ...(keep && { was: await packText(JSON.stringify(snapshot(store, carried))) }) };
    const values = after(store, code, how, carried);
    const changes = new Map<string, string | null>();
    for (const { key, legacy, text } of carried) {
      const value = values.get(key);
      // What the code has nothing to say about stays untouched when adding.
      if (value !== undefined && code.has(key)) changes.set(key, text ? String(value) : JSON.stringify(value));
      else if (how === 'replace') {
        changes.set(key, null);
        // Or the game would fall back on it.
        if (legacy) changes.set(legacy, null);
      }
    }
    // Without what Undo needs there is no note to make room for, and an older load can't be undone any more.
    const noted = write(store, new Map([[BEFORE_KEY, JSON.stringify({ ...note, pending: true })]]));
    if (!noted && keep) return 'no room';
    if (!write(store, changes)) {
      write(store, new Map([[BEFORE_KEY, earlier]]));
      return 'failed';
    }
    write(store, new Map([[BEFORE_KEY, noted ? JSON.stringify(note) : null]]));
    return 'done';
  } catch {
    return 'failed';
  }
}

/** Every key as the note has it. Only the keys a load touches, whatever else the note may say. Null without a note. */
function noted(store: Store, carried: readonly Carried[]): Map<string, string | null> | null {
  try {
    const { was } = recordOf(JSON.parse(store.getItem(BEFORE_KEY) ?? 'null'));
    if (!before(store) || typeof was !== 'string') return null;
    const then = recordOf(JSON.parse(unpackText(was)));
    return new Map(Object.keys(snapshot(store, carried)).map((k) => [k, Object.hasOwn(then, k) && typeof then[k] === 'string' ? (then[k] as string) : null]));
  } catch {
    return null;
  }
}

/** What Undo would bring back, to show before it does. Null if there is nothing to undo. */
export function beforeValues(store: Store, carried: readonly Carried[] = CARRIED): Values | null {
  const then = noted(store, carried);
  return then && valuesIn({ getItem: (k) => then.get(k) ?? null, setItem: () => {}, removeItem: () => {} }, carried);
}

/** Put back what was there before the last load, exactly. False if there is nothing to put back, or it wouldn't go. */
export function undo(store: Store, carried: readonly Carried[] = CARRIED): boolean {
  try {
    const changes = noted(store, carried);
    if (!changes || !write(store, changes)) return false;
    store.removeItem(BEFORE_KEY);
    return true;
  } catch {
    return false;
  }
}
