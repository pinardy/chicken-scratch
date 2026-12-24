import type { LevelDef, PieceDef } from '../game/types';

/** Which burrow leads to which, as changes to a level. Two that lead to each other work both ways. */

const leading = (p: PieceDef, to?: string): PieceDef => ({ ...p, burrow: to ? { to } : {} });

const map = (level: LevelDef, change: (p: PieceDef) => PieceDef): LevelDef => ({ ...level, pieces: level.pieces.map((p) => (p.burrow ? change(p) : p)) });

const find = (level: LevelDef, id?: string) => level.pieces.find((p) => p.burrow && p.id === id);

/** Does the burrow this one leads to lead back here? */
export function goesBothWays(level: LevelDef, id: string): boolean {
  return find(level, find(level, id)?.burrow!.to)?.burrow!.to === id;
}

/**
 * Have a burrow lead to another, or nowhere. The one it was joined to is let go. One that led nowhere yet leads back
 * here from now on, as that is what is wanted most of the time.
 */
export function leadTo(level: LevelDef, id: string, to?: string): LevelDef {
  const was = goesBothWays(level, id) ? find(level, id)!.burrow!.to : undefined;
  return map(level, (p) => {
    if (p.id === id) return leading(p, to);
    if (p.id === to) return p.burrow!.to ? p : leading(p, id);
    return p.id === was ? leading(p) : p;
  });
}

/** Whether what goes in at the far end comes out here. */
export function setBothWays(level: LevelDef, id: string, on: boolean): LevelDef {
  const to = find(level, id)?.burrow!.to;
  return map(level, (p) => (p.id === to ? leading(p, on ? id : undefined) : p));
}

/** A new burrow is joined to one that nothing leads to or from, if there is one. */
export function pairUp(level: LevelDef, id: string): LevelDef {
  const taken = new Set(level.pieces.map((p) => p.burrow?.to));
  const free = level.pieces.find((p) => p.burrow && !p.burrow.to && p.id !== id && !taken.has(p.id));
  return free ? leadTo(level, id, free.id) : level;
}

/** The burrows that led to this one, which is gone, lead nowhere now. */
export function letGo(p: PieceDef, gone: string): PieceDef {
  return p.burrow?.to === gone ? leading(p) : p;
}
