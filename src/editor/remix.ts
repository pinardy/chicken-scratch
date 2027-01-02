import type { Cond, LevelDef } from '../game/types';
import { decodeLevel, encodeLevel } from './codec';
import { TEXT } from './limits';
import { newId, saveLevel } from './store';
import { cleanLevel, cleanText, levelId } from './validate';

/**
 * A built-in level as a level of the player's own, to change and to share.
 *
 * The copy has to be the same puzzle. So it is made the way a level of the player's own is kept, checked and
 * packed and unpacked again, and then held against the original: whatever the editor has no place for, or would
 * round or trim, shows up there, and such a level is not offered at all. Tall boards are the ones today.
 */

/**
 * What the two may differ in. The wording is no part of how a level plays, a dashed line that shows where to draw
 * is a help the editor doesn't have, and the challenge and the place in the barn stay with the original. So does
 * the solution, which was never part of the level.
 */
const APART: ReadonlySet<string> = new Set(['id', 'title', 'difficulty', 'chapter', 'boss', 'bonus', 'guide', 'pinGuide', 'goal', 'hint', 'intro', 'lost']);

/** Names that mean something else in a goal. A piece that is called one of them could be mistaken for it. */
const WALLS: ReadonlySet<string> = new Set(['drawn', 'dominoes', 'floor', 'leftWall', 'rightWall']);

const nothing = (v: unknown): boolean => v === undefined || (Array.isArray(v) && v.length === 0);

/** Whether two things say the same, number for number. Leaving a list out is the same as leaving it empty. */
function same(a: unknown, b: unknown, skip?: ReadonlySet<string>): boolean {
  if (a === b || (nothing(a) && nothing(b))) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => skip?.has(k) || same(x[k], y[k]));
}

/** A link doesn't keep names, so pieces and zones get the ones it will hand out. Null if a name could be read two ways. */
function renamed(level: LevelDef): LevelDef | null {
  const names = new Map<string, string>();
  level.pieces.forEach((p, i) => names.set(p.id, `p${i}`).set(`${p.id}.inside`, `p${i}.inside`));
  level.zones?.forEach((z, i) => names.set(z.id, `z${i}`));
  if (names.size !== 2 * level.pieces.length + (level.zones?.length ?? 0)) return null;
  const name = (id: string): string => names.get(id) ?? id;
  let unsure = false;
  const cond = (c: Cond): Cond => {
    if (c.type === 'not') return { ...c, cond: cond(c.cond) };
    for (const id of [c.a, 'b' in c ? c.b : '']) unsure ||= WALLS.has(id) && names.has(id);
    return { ...c, a: name(c.a), ...('b' in c ? { b: name(c.b) } : {}), ...('zone' in c ? { zone: name(c.zone) } : {}) } as Cond;
  };
  const out: LevelDef = {
    ...level,
    pieces: level.pieces.map((p, i) => ({
      ...p,
      id: `p${i}`,
      ...(p.button?.opens !== undefined ? { button: { ...p.button, opens: name(p.button.opens) } } : {}),
      ...(p.hub?.opens !== undefined ? { hub: { ...p.hub, opens: name(p.hub.opens) } } : {}),
      ...(p.burrow?.to !== undefined ? { burrow: { ...p.burrow, to: name(p.burrow.to) } } : {}),
      ...(p.lift?.to !== undefined ? { lift: { ...p.lift, to: name(p.lift.to) } } : {}),
      ...(p.rival ? { rival: { ...p.rival, to: name(p.rival.to) } } : {}),
      ...(p.lever ? { lever: { to: p.lever.to.map(name), ...(p.lever.off ? { off: p.lever.off.map(name) } : {}) } } : {}),
      ...(p.yoke ? { yoke: { ...p.yoke, to: name(p.yoke.to) } } : {}),
    })),
    win: level.win.map(cond),
  };
  if (level.zones) out.zones = level.zones.map((z, i) => ({ ...z, id: `z${i}` }));
  if (level.lose) out.lose = level.lose.map(cond);
  if (level.tune) out.tune = level.tune.map(name);
  if (level.placing) out.placing = { ...level.placing, piece: name(level.placing.piece) };
  return unsure ? null : out;
}

/** Which scenery the copy gets: always the same one for the same level. */
function sceneFor(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.codePointAt(0)!) % 65536;
  return h;
}

const titleFor = (title: string): string => {
  const whole = `Remix of ${title}`;
  return whole.length <= TEXT.title ? whole : `${cleanText(whole, TEXT.title - 1)}\u2026`;
};

/** The level as the editor will open it, or null if it can't be kept there as the same puzzle. */
export function remixOf(level: LevelDef): LevelDef | null {
  const from = renamed(level);
  if (!from) return null;
  const clean = cleanLevel({ ...from, id: levelId(sceneFor(level.id)), title: titleFor(level.title) });
  const made = clean && decodeLevel(encodeLevel(clean), { draft: true });
  return made && made.ok && same(from, made.level, APART) ? made.level : null;
}

/** Put the copy among the player's own levels. Its id there, 'no' for a level that can't be copied, 'full' if the browser wouldn't keep it. */
export function remix(level: LevelDef): string | 'no' | 'full' {
  const copy = remixOf(level);
  if (!copy) return 'no';
  const id = newId();
  return saveLevel({ id, level: copy }) ? id : 'full';
}
