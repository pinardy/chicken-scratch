import { decodeLevel, encodeLevel } from '../editor/codec';
import { fit, NUM } from '../editor/limits';
import { cleanLevel } from '../editor/validate';
import { MOST } from '../game/elastic';
import { INK_IDS } from '../game/inks';
import type { InkChoice, Vec } from '../game/types';
import { TOYS } from '../stickers/list';
import { nudgeStickers } from '../stickers/store';
import { MOST_LINES, type Line, type Setup } from './freeGame';

/**
 * The last board, kept on the device. The pieces are packed as a level in a link is, so they come back through the
 * same checks. The lines can't go in there and are kept next to it.
 */
const KEY = 'chicken-scratch.free.v1';
/** More than any line that can be drawn has. */
const MOST_POINTS = 800;

/** A board as it is kept. Null if it is none. */
function pack({ level, lines }: Setup): unknown {
  const clean = cleanLevel(level, { draft: true });
  if (!clean) return null;
  const cm = (v: number) => Math.round(v * 100) / 100;
  return { code: encodeLevel(clean), lines: lines.slice(-MOST_LINES).map((l) => [l.ink, l.points.map(([x, y]) => [cm(x), cm(y)]), ...(l.stretch ? [cm(l.stretch)] : [])]) };
}

function unpack(saved: unknown): Setup | null {
  const data = saved as { code?: unknown; lines?: unknown } | null;
  if (!data || typeof data.code !== 'string') return null;
  const decoded = decodeLevel(data.code, { draft: true });
  if (!decoded.ok) return null;
  return { level: decoded.level, lines: cleanLines(data.lines) };
}

/** A board from elsewhere (a save code), which may be anything, as it would be kept here. Null if it is none. */
export function cleanBoard(saved: unknown): unknown {
  try {
    const setup = unpack(saved);
    return setup && pack(setup);
  } catch {
    return null;
  }
}

export function saveBoard(setup: Setup): void {
  try {
    const data = pack(setup);
    if (!data) return;
    localStorage.setItem(KEY, JSON.stringify(data));
    if (setup.level.pieces.length >= TOYS) nudgeStickers('toy-box');
  } catch {
    /* Storage is full or switched off. Then the board is there for today only. */
  }
}

export function loadBoard(): Setup | null {
  try {
    return unpack(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return null;
  }
}

/** Lines in good order only. One that isn't is left out. */
function cleanLines(v: unknown): Line[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, MOST_LINES).flatMap((l: unknown, i) => {
    if (!Array.isArray(l) || !INK_IDS.includes(l[0] as InkChoice) || !Array.isArray(l[1]) || l[1].length === 0 || l[1].length > MOST_POINTS) return [];
    const points: Vec[] = [];
    for (const p of l[1] as unknown[]) {
      const at = Array.isArray(p) ? [fit(p[0], NUM.x), fit(p[1], NUM.y)] : [];
      if (typeof at[0] !== 'number' || typeof at[1] !== 'number') return [];
      // Two points in one place have no direction between them.
      const last = points.at(-1);
      if (!last || Math.hypot(at[0] - last[0], at[1] - last[1]) > 0.02) points.push([at[0], at[1]]);
    }
    return [{ id: `line:${i + 1}`, ink: l[0] as InkChoice, points, ...(typeof l[2] === 'number' && l[2] >= 1 && l[2] <= MOST && { stretch: l[2] }) }];
  });
}
