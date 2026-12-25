import type { LevelDef, PieceDef } from '../game/types';

/** Which two lifts share a rope, as changes to a level. Both name each other, or neither does: nothing else is a valid level. */

const tied = (p: PieceDef, to?: string): PieceDef => ({ ...p, lift: { top: p.lift!.top, ...(to ? { to } : {}) } });

/** Hang a lift on one rope with another, or by itself. The two they were on a rope with before, if any, get each other. */
export function shareRope(level: LevelDef, id: string, to?: string): LevelDef {
  const partner = (of?: string) => level.pieces.find((p) => p.lift && p.id === of)?.lift!.to;
  const [mine, theirs] = [partner(id), partner(to)];
  if (mine === to) return level;
  const now = new Map<string, string | undefined>([[id, to]]);
  if (mine) now.set(mine, theirs);
  if (to) now.set(to, id);
  if (theirs) now.set(theirs, mine);
  return { ...level, pieces: level.pieces.map((p) => (p.lift && now.has(p.id) ? tied(p, now.get(p.id)) : p)) };
}

/** A new lift gets on a rope with one that hangs by itself, if there is one. */
export function findPartner(level: LevelDef, id: string): LevelDef {
  const alone = level.pieces.find((p) => p.lift && !p.lift.to && p.id !== id);
  return alone ? shareRope(level, id, alone.id) : level;
}

/** A copy is on nobody's rope yet: the original's has only two ends. */
export const untied = (p: PieceDef): PieceDef => (p.lift ? tied(p) : p);

/** The one that shared its rope with this lift, which is gone, hangs by itself now. */
export const letDown = (p: PieceDef, gone: string): PieceDef => (p.lift?.to === gone ? tied(p) : p);

/** The pairs in the order that the board counts them in, for their marks (see lifts.ts). */
export function pairNumber(level: LevelDef, id: string): number | null {
  const firsts = level.pieces.filter((p, i) => p.lift?.to && level.pieces.findIndex((q) => q.id === p.lift!.to) > i);
  const n = firsts.findIndex((p) => p.id === id || p.lift!.to === id);
  return n < 0 ? null : n;
}
