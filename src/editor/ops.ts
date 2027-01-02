import { BOARD_H, BOARD_W, ROW, type Cond, type LevelDef, type PieceDef, type Rect, type Vec } from '../game/types';
import { animalHeight } from '../game/animals';
import { HANGER, WHEEL_R, lowestTop } from '../game/lifts';
import { coloursOn } from '../game/paint';
import { canLever } from '../game/levers';
import { canPlace } from '../game/placing';
import { DIAL_R } from '../game/scales';
import type { SketchLine } from '../game/sketch';
import { tractorHeight } from '../game/tractor';
import { canYoke } from '../game/yokes';
import { letGo, pairUp } from './burrowLinks';
import { CATALOG, kindOf, type Kind, type Region } from './catalog';
import { findPartner, letDown, untied } from './liftLinks';
import { dyeId, follow, kindOfGoal, makeGoal, objectOf, subjectOf } from './goals';
import { MOST, NUM } from './limits';
import { boundsOf, localBox, restingY, type Box } from './shapes';
import { addSketch, boxOf, moveLine, newLine, removeSketch, setSketch } from './sketchLines';
import { freeNote } from './tune';
import { cleanLevel, levelId } from './validate';

/**
 * Every change the editor can make to a level, as plain functions from one level to the next.
 *
 * Things on the board are named by a short text: a piece by its id, areas as `zone:0`, `wire:0`,
 * `pond:0`, `mud:0` or `flip:0`, the one to put a piece in as `place:0`, lines that are drawn already as `sketch:0`, and the height line of a goal or a "lose if" rule as `win:0` or `lose:0`.
 */
export type Sel = string;

type AreaKind = 'zone' | 'wire' | 'pond' | 'mud' | 'flip' | 'place';
export type Item =
  | { type: 'piece'; def: PieceDef }
  | { type: AreaKind; i: number; rect: Rect }
  | { type: 'sketch'; i: number; line: SketchLine }
  | { type: 'line'; list: 'win' | 'lose'; i: number; y: number };

const AREA = { wire: 'noDraw', pond: 'water', mud: 'mud', flip: 'upside' } as const;

export function itemAt(level: LevelDef, sel: Sel | null): Item | null {
  if (!sel) return null;
  const def = level.pieces.find((p) => p.id === sel);
  if (def) return { type: 'piece', def };
  const [kind, n] = sel.split(':');
  const i = Number(n);
  if (kind === 'zone') {
    const z = level.zones?.[i];
    return z ? { type: 'zone', i, rect: { x: z.x - z.w / 2, y: z.y - z.h / 2, w: z.w, h: z.h } } : null;
  }
  if (kind === 'sketch') {
    const line = level.sketch?.[i];
    return line ? { type: 'sketch', i, line } : null;
  }
  if (kind === 'place') {
    if (!level.placing || i !== 0) return null;
    const { x, y, w, h } = level.placing;
    return { type: 'place', i, rect: { x, y, w, h } };
  }
  if (kind === 'wire' || kind === 'pond' || kind === 'mud' || kind === 'flip') {
    const rect = level[AREA[kind]]?.[i];
    return rect ? { type: kind, i, rect } : null;
  }
  if (kind === 'win' || kind === 'lose') {
    const c = level[kind]?.[i];
    return c && (c.type === 'above' || c.type === 'below') ? { type: 'line', list: kind, i, y: c.y } : null;
  }
  return null;
}

/** Everything on the board, front to back, in the order Tab goes through it. */
export function allItems(level: LevelDef): Sel[] {
  return [
    ...level.pieces.map((p) => p.id),
    ...(level.sketch ?? []).map((_, i) => `sketch:${i}`),
    ...(['win', 'lose'] as const).flatMap((list) =>
      (level[list] ?? []).flatMap((c, i) => (c.type === 'above' || c.type === 'below' ? [`${list}:${i}`] : [])),
    ),
    ...(level.zones ?? []).map((_, i) => `zone:${i}`),
    ...(level.water ?? []).map((_, i) => `pond:${i}`),
    ...(level.mud ?? []).map((_, i) => `mud:${i}`),
    ...(level.upside ?? []).map((_, i) => `flip:${i}`),
    ...(level.placing ? ['place:0'] : []),
    ...(level.noDraw ?? []).map((_, i) => `wire:${i}`),
  ];
}

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

// -------------------------------------------------------------------- changes

/** Every edit ends here: the generated texts catch up, and the validator has the last word. */
export function finish(before: LevelDef, after: LevelDef): LevelDef {
  return cleanLevel(follow(before, pruneGoals(after)), { draft: true }) ?? before;
}

export function setPiece(level: LevelDef, id: string, change: (p: PieceDef) => PieceDef): LevelDef {
  return { ...level, pieces: level.pieces.map((p) => (p.id === id ? change(p) : p)) };
}

/** A patch where `undefined` takes the field away. */
export function patch(p: PieceDef, change: Partial<PieceDef>): PieceDef {
  const out = { ...p, ...change };
  for (const k of Object.keys(change) as Array<keyof PieceDef>) if (change[k] === undefined) delete out[k];
  return out;
}

/** Move a piece and whatever is tied to its place: its pivot, the far end of a fox's walk, a gate's track, a zip line or a whirlwind's round, and where a crow drops things. */
export function shift(p: PieceDef, x: number, y: number): PieceDef {
  const out = { ...p, x, y };
  if (p.pivot) out.pivot = [p.pivot[0] + x - p.x, p.pivot[1] + y - p.y];
  if (p.patrol) out.patrol = { ...p.patrol, to: clamp(p.patrol.to + x - p.x, 0, BOARD_W) };
  // The wheel stays where it is, unless the platform is pushed up against it.
  if (p.lift) out.lift = { ...p.lift, top: Math.max(p.lift.top, lowestTop(out)) };
  if (p.gate) out.gate = { to: [clamp(p.gate.to[0] + x - p.x, 0, BOARD_W), clamp(p.gate.to[1] + y - p.y, 0, BOARD_H)] };
  if (p.cable) out.cable = { to: [clamp(p.cable.to[0] + x - p.x, RIM, BOARD_W - RIM), clamp(p.cable.to[1] + y - p.y, RIM, BOARD_H - RIM)] };
  if (p.whirl) out.whirl = { ...p.whirl, to: clamp(p.whirl.to + x - p.x, 0, BOARD_W) };
  // Some way in from the edge, where it can be seen and there is room for what falls from it.
  if (p.drops) out.drops = [clamp(p.drops[0] + x - p.x, RIM, BOARD_W - RIM), clamp(p.drops[1] + y - p.y, RIM, BOARD_H - RIM)];
  return out;
}

/** How close to the edge of the board a crow can be told to drop things, and a zip line can end. */
export const RIM = 0.3;

/**
 * Where a piece may go. Things have to be wholly on the board, except that fixed wood may run off the edge, as
 * a ramp in the corner of the board often should, but never so far that it can't be picked up again.
 */
export function keepOnBoard(p: PieceDef, x: number, y: number): Vec {
  const b = boundsOf({ ...p, x: 0, y: 0 });
  if (p.fixed && ['shelf', 'slope', 'plank'].includes(kindOf(p))) return [clamp(x, 0, BOARD_W), clamp(y, 0, BOARD_H)];
  // Its wheel has to be on the board as well, and so has that of a gondola.
  // And so does the dial of a pair of scales.
  const over = p.lift ? HANGER + 2 * WHEEL_R : p.scale ? DIAL_R : (p.hangs ?? 0);
  return [clamp(x, -b.x0, BOARD_W - b.x1), clamp(y, -b.y0, BOARD_H - b.y1 - over)];
}

/** Where the wheel of a lift is: as high as the board allows, and no lower than its platform. */
export const setTop = (p: PieceDef, top: number): PieceDef => ({ ...p, lift: { ...p.lift!, top: Math.max(lowestTop(p), Math.min(BOARD_H - WHEEL_R, top)) } });

export function setRect(level: LevelDef, item: Extract<Item, { rect: Rect }>, r: Rect): LevelDef {
  const w = clamp(r.w, NUM.area.min, BOARD_W);
  const h = clamp(r.h, NUM.area.min, BOARD_H);
  const x = clamp(r.x, 0, BOARD_W - w);
  const y = clamp(r.y, 0, BOARD_H - h);
  if (item.type === 'zone') {
    return { ...level, zones: level.zones!.map((z, i) => (i === item.i ? { ...z, x: x + w / 2, y: y + h / 2, w, h } : z)) };
  }
  if (item.type === 'place') return { ...level, placing: { ...level.placing!, x, y, w, h } };
  const key = AREA[item.type];
  return { ...level, [key]: level[key]!.map((q, i) => (i === item.i ? { x, y, w, h } : q)) };
}

export function setLine(level: LevelDef, list: 'win' | 'lose', i: number, y: number): LevelDef {
  const at = clamp(y, 0.5, BOARD_H - 0.5);
  return { ...level, [list]: level[list]!.map((c, k) => (k === i && 'y' in c ? { ...c, y: at } : c)) };
}

/** Move anything so that its middle (or corner, or line) goes to x, y. */
export function moveTo(level: LevelDef, sel: Sel, x: number, y: number): LevelDef {
  const item = itemAt(level, sel);
  if (!item) return level;
  if (item.type === 'line') return setLine(level, item.list, item.i, y);
  if (item.type === 'sketch') return setSketch(level, item.i, moveLine(item.line, x, y));
  if (item.type !== 'piece') return setRect(level, item, { ...item.rect, x, y });
  const [px, py] = keepOnBoard(item.def, x, y);
  return setPiece(level, sel, (p) => shift(p, px, py));
}

export const placeOf = (item: Item): Vec =>
  item.type === 'piece' ? [item.def.x, item.def.y] : item.type === 'line' ? [0, item.y] : item.type === 'sketch' ? [boxOf(item.line).x0, boxOf(item.line).y0] : [item.rect.x, item.rect.y];

// ------------------------------------------------------------- add and remove

function freshId(level: LevelDef, prefix: string, broken: PieceDef[] = []): string {
  // The halves of `p1` are `p1~1` and `p1~2`, and "Again" makes one plank of them again.
  const used = new Set([...level.pieces, ...(level.zones ?? []), ...broken].map((x) => x.id.split('~')[0]));
  for (let i = 0; ; i++) if (!used.has(prefix + i)) return prefix + i;
}

const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Things that belong on the ground, or on top of something. */
const STANDS = new Set<Kind>(['rooster', 'scarecrow', 'lever', 'yoked', 'hen', 'chick', 'egg', 'basket', 'hay', 'plank', 'trampoline', 'fox', 'slope', 'bucket', 'weight', 'cannonball', 'snowball', 'crate', 'button', 'gate', 'cart', 'rocket', 'pane', 'iceblock', 'goat', 'battery', 'rod', 'mushroom', 'hatcher', 'mole', 'pig', 'vine', 'can', 'geyser', 'kernel', 'dog', 'sheep', 'scale', 'bud', 'tractor', 'sleeper', 'wand', 'domino', 'cannon', 'cable', 'airship', 'whirl', 'key', 'door', 'cage', 'bloom', 'jelly', 'walker', 'bellows']);
const COLUMNS = [5, 3, 7, 2, 8, 4, 6, 1.5, 8.5];

/** A free spot for a new piece: on the floor for things that stand, in the open air for the rest. */
function findRoom(level: LevelDef, p: PieceDef): PieceDef {
  const taken = level.pieces.map(boundsOf);
  const rows = STANDS.has(kindOf(p)) ? [-boundsOf({ ...p, y: 0 }).y0, 4, 7, 10] : [5, 7, 3, 9, 11];
  for (const y of rows) {
    for (const x of COLUMNS) {
      const [px, py] = keepOnBoard(p, x, y);
      const here = shift(p, px, py);
      if (!taken.some((b) => hits(boundsOf(here), b))) return here;
    }
  }
  return shift(p, 5, 7);
}

/** Null when the board is full. `broken` are pieces that aren't there right now but may come back, and want their names then. */
export function addPiece(level: LevelDef, kind: Kind, broken?: PieceDef[]): { level: LevelDef; sel: Sel } | null {
  if (full(level, kind)) return null;
  const id = freshId(level, 'p', broken);
  const piece = findRoom(level, { id, x: 0, y: 0, ...CATALOG[kind].make() });
  return { level: hookUp({ ...level, pieces: [...level.pieces, piece] }, piece), sel: id };
}

/**
 * A new button works a gate, belt or silo that has none, if there is one, or else the first. A new gate, belt or silo is worked by the
 * buttons that did nothing. A hub winds up a gate that nothing else works, and the other way round. A new key fits a lock without one,
 * and a new lock takes a key that opens nothing.
 */
function hookUp(level: LevelDef, { id, button, gate, belt, burrow, lift, bell, hub, silo, key, locked, cage, inkDrop, rival, lever, yoke }: PieceDef): LevelDef {
  if (lever) return setPiece(level, id, (p) => ({ ...p, lever: { to: level.pieces.filter(canLever).slice(0, 1).map((q) => q.id) } }));
  if (yoke) return setPiece(level, id, (p) => ({ ...p, yoke: { ...yoke, to: mateFor(level, id) ?? yoke.to } }));
  if (rival) return setPiece(level, id, (p) => ({ ...p, rival: { ...rival, to: goalFor(level, id) ?? rival.to } }));
  // There has to be an end to the ink, or more of it would be no use.
  if (inkDrop) return level.inkLimit === undefined ? { ...level, inkLimit: 10 } : level;
  if (key || locked || cage) {
    const others = level.pieces.filter((q) => q.id !== id);
    const keys = others.flatMap((q) => q.key ?? []);
    const locks = others.flatMap((q) => q.locked ?? q.cage ?? []);
    const sign = key ? locks.find((n) => !keys.includes(n)) : keys.find((n) => !locks.includes(n));
    return sign ? setPiece(level, id, (p) => (key ? { ...p, key: sign } : locked ? { ...p, locked: sign } : { ...p, cage: sign })) : level;
  }
  if (bell) return setPiece(level, id, (p) => ({ ...p, bell: freeNote(level.pieces.filter((q) => q.id !== id)) }));
  if (lift) return findPartner(level, id);
  if (burrow) return pairUp(level, id);
  if (button) {
    const gates = worked(level);
    const opens = gates.find((g) => !level.pieces.some((p) => p.button?.opens === g.id)) ?? gates[0];
    return opens ? setPiece(level, id, (p) => wire(p, opens.id)) : level;
  }
  if (hub) {
    const idle = level.pieces.find((g) => g.gate && !g.wired && !isWorked(level, g.id));
    return idle ? setPiece(level, id, (p) => windUp(p, idle.id)) : level;
  }
  if (!gate && !belt && !silo) return level;
  const next = { ...level, pieces: level.pieces.map((p) => (p.button && !p.button.opens ? wire(p, id) : p)) };
  const winder = gate && !isWorked(next, id) && next.pieces.find((p) => p.hub && !p.hub.opens);
  return winder ? setPiece(next, winder.id, (p) => windUp(p, id)) : next;
}

/** Where a rooster goes if nobody says: to the corn, or else to a basket, or else to whatever else is there. */
export function goalFor(level: LevelDef, id: string): string | undefined {
  const others = level.pieces.filter((p) => p.id !== id && !p.rival);
  return (others.find((p) => p.shape.kind === 'star') ?? others.find((p) => p.shape.kind === 'cup') ?? others[0] ?? level.pieces.find((p) => p.id !== id))?.id;
}

/** Who can be tied to this hen: another one with no string on her yet. */
export const matesFor = (level: LevelDef, id: string): PieceDef[] =>
  level.pieces.filter((p) => p.id !== id && canYoke(p) && !p.yoke && !level.pieces.some((q) => q.id !== id && q.yoke?.to === p.id));
const mateFor = (level: LevelDef, id: string): string | undefined => matesFor(level, id)[0]?.id;

/** Is there a button or a hub for this gate? */
const isWorked = (level: LevelDef, id: string): boolean => level.pieces.some((p) => p.button?.opens === id || p.hub?.opens === id);

/** What a button can work, in the order of the signs they carry on the board (see belts.ts). */
export const worked = (level: LevelDef): PieceDef[] => [...level.pieces.filter((p) => p.gate), ...level.pieces.filter((p) => p.belt), ...level.pieces.filter((p) => p.silo)];

/** Have a button open this gate, turn this belt round or let this silo pour, or none. */
export function wire(p: PieceDef, gate?: string): PieceDef {
  const { opens: _, ...button } = p.button ?? {};
  return { ...p, button: gate ? { opens: gate, ...button } : button };
}

/** Have a hub wind this gate up, or none. */
export function windUp(p: PieceDef, gate?: string): PieceDef {
  return { ...p, hub: { turn: p.hub?.turn ?? 0, ...(gate && { opens: gate }) } };
}

/** The kinds that cost the engine enough to have a limit of their own. */
const MOST_OF: Partial<Record<Kind | Region, number>> = {
  fan: MOST.fans,
  fox: MOST.foxes,
  magnet: MOST.magnets,
  burrow: MOST.burrows,
  belt: MOST.belts,
  mill: MOST.mills,
  fire: MOST.fires,
  sling: MOST.slings,
  snips: MOST.snips,
  cart: MOST.carts,
  lantern: MOST.lamps,
  lift: MOST.lifts,
  rocket: MOST.rockets,
  goat: MOST.goats,
  crow: MOST.crows,
  battery: MOST.batteries,
  bulb: MOST.bulbs,
  rod: MOST.rods,
  mushroom: MOST.mushrooms,
  oneway: MOST.oneways,
  turnstile: MOST.turnstiles,
  hatcher: MOST.hatching,
  hive: MOST.hives,
  mole: MOST.moles,
  pig: MOST.pigs,
  vine: MOST.vines,
  can: MOST.cans,
  hub: MOST.hubs,
  geyser: MOST.geysers,
  kernel: MOST.kernels,
  dog: MOST.dogs,
  sheep: MOST.sheep,
  bell: MOST.bells,
  scale: MOST.scales,
  spotlight: MOST.spotlights,
  bud: MOST.buds,
  tractor: MOST.tractors,
  sleeper: MOST.sleepers,
  wand: MOST.wands,
  dyer: MOST.dyers,
  domino: MOST.dominoes,
  cannon: MOST.cannons,
  planet: MOST.planets,
  cable: MOST.cables,
  gondola: MOST.gondolas,
  airship: MOST.airships,
  whirl: MOST.whirls,
  silo: MOST.silos,
  key: MOST.keys,
  door: MOST.doors,
  cage: MOST.cages,
  firefly: MOST.fireflies,
  bloom: MOST.blooms,
  jelly: MOST.jellies,
  walker: MOST.walkers,
  bellows: MOST.bellows,
  inkdrop: MOST.inkDrops,
  rooster: MOST.roosters,

  scarecrow: MOST.scarecrows,

  lever: MOST.levers,

  yoked: MOST.yokes,
};

export function full(level: LevelDef, kind: Kind | Region): boolean {
  if (kind === 'zone') return (level.zones?.length ?? 0) >= MOST.zones;
  if (kind === 'wire') return (level.noDraw?.length ?? 0) >= MOST.wire;
  if (kind === 'pond') return (level.water?.length ?? 0) >= MOST.water;
  if (kind === 'mud') return (level.mud?.length ?? 0) >= MOST.mud;
  if (kind === 'flip') return (level.upside?.length ?? 0) >= MOST.flip;
  // There is only one piece to put somewhere.
  if (kind === 'sketch') return (level.sketch?.length ?? 0) >= MOST.sketch;
  if (kind === 'place') return Boolean(level.placing) || !level.pieces.some(canPlace);
  if (level.pieces.length >= MOST.pieces) return true;
  // Ready-made shapes take no ink.
  if (kind === 'inkdrop' && level.stamps) return true;
  // He has to have somewhere to go.
  if (kind === 'rooster' && !level.pieces.length) return true;
  // And she has to have somebody at the other end.
  if (kind === 'yoked' && !mateFor(level, '')) return true;
  const alike = level.pieces.filter((p) => kindOf(p) === kind).length;
  return alike >= (MOST_OF[kind] ?? Infinity);
}

/** A zone means nothing by itself, so it comes with a goal that uses it. */
export function addRegion(level: LevelDef, kind: Region): { level: LevelDef; sel: Sel } | null {
  if (full(level, kind)) return null;
  if (kind === 'zone') {
    const i = level.zones?.length ?? 0;
    const zone = { id: freshId(level, 'z'), x: 8 - (i % 3) * 3, y: 1.5 + Math.floor(i / 3) * 3, w: 2.6, h: 2.6 };
    let next: LevelDef = { ...level, zones: [...(level.zones ?? []), zone] };
    const goal = makeGoal(next, 'zone', undefined, zone.id);
    if (goal && next.win.length < MOST.goals) next = { ...next, win: [...next.win, goal] };
    return { level: next, sel: `zone:${i}` };
  }
  if (kind === 'sketch') return { level: addSketch(level, newLine(level)), sel: `sketch:${level.sketch?.length ?? 0}` };
  if (kind === 'place') {
    const could = level.pieces.filter(canPlace);
    const { id, x, y } = could.find((p) => p.skin === 'hen') ?? could[0];
    return { level: setRect({ ...level, placing: { piece: id, x: 0, y: 0, w: 1, h: 1 } }, { type: 'place', i: 0, rect: { x, y, w: 1, h: 1 } }, { x: x - 1.5, y: y - 1, w: 3, h: 3 }), sel: 'place:0' };
  }
  const key = AREA[kind];
  const list = level[key] ?? [];
  const n = list.length;
  const rect = kind === 'pond' || kind === 'mud' ? { x: 3 + (n % 2), y: 0, w: 4, h: 1.5 } : { x: 6 - (n % 3), y: n % 3, w: 4, h: 5 };
  return { level: { ...level, [key]: [...list, rect] }, sel: `${kind}:${n}` };
}

/** Drop what makes no sense any more: ink drops where there is no end of ink, the area for a piece that is gone or nailed down, and the goals (see `pruneRules`). */
function pruneGoals(level: LevelDef): LevelDef {
  const { placing, ...rest } = level;
  const kept = placing && !level.pieces.some((p) => p.id === placing.piece && canPlace(p)) ? rest : level;
  const dry = kept.inkLimit === undefined || Boolean(kept.stamps?.length);
  return pruneRules(dry && kept.pieces.some((p) => p.inkDrop) ? { ...kept, pieces: kept.pieces.filter((p) => !p.inkDrop) } : kept);
}

/** Drop the goals that mention things no longer there, or that are about burning what no longer can, scaring off a fox who no longer minds, or switching on what no longer needs power. */
function pruneRules(level: LevelDef): LevelDef {
  const known = new Set(['drawn', 'leftWall', 'rightWall', ...(level.zones ?? []).map((z) => z.id)]);
  for (const p of level.pieces) known.add(p.id).add(`${p.id}.inside`);
  for (const colour of coloursOn(level.pieces)) known.add(dyeId(colour));
  if (level.pieces.some((p) => p.skin === 'domino')) known.add(ROW);
  const cold = new Set(level.pieces.filter((p) => !p.burns && !p.fire && !p.rocket).map((p) => p.id));
  const burns = (c: Cond): boolean => (c.type === 'not' ? burns(c.cond) : c.type === 'burning' || c.type === 'burnt');
  const bold = new Set(level.pieces.filter((p) => !p.nerve).map((p) => p.id));
  const routs = (c: Cond): boolean => (c.type === 'not' ? routs(c.cond) : c.type === 'fled');
  const dead = new Set(level.pieces.filter((p) => !p.battery && !p.bulb && !p.wired).map((p) => p.id));
  const runs = (c: Cond): boolean => (c.type === 'not' ? runs(c.cond) : c.type === 'powered');
  const fed = level.pieces.some((p) => p.shape.kind === 'pig');
  const poured = level.pieces.some((p) => p.silo);
  const alive = (c: Cond) => (fed || kindOfGoal(c, level) !== 'eat') && (poured || kindOfGoal(c, level) !== 'fill') && known.has(subjectOf(c)) && known.has(objectOf(c) ?? 'drawn') && !(burns(c) && cold.has(subjectOf(c))) && !(routs(c) && bold.has(subjectOf(c))) && !(runs(c) && dead.has(subjectOf(c)));
  const out = { ...level, win: level.win.filter(alive) };
  const lose = level.lose?.filter(alive);
  if (lose?.length) out.lose = lose;
  else delete out.lose;
  return out;
}

/** A lever without this among what it moves. */
export function unlevered(p: PieceDef, id: string): PieceDef {
  const off = p.lever!.off?.filter((k) => k !== id) ?? [];
  return { ...p, lever: { to: p.lever!.to.filter((k) => k !== id), ...(off.length ? { off } : {}) } };
}

/** Without the string that she had to another. */
export function loosened(p: PieceDef): PieceDef {
  const { yoke: _, ...rest } = p;
  return rest;
}

/** `goals` is how many goals and rules went with it, so the author can be told. */
export function remove(level: LevelDef, sel: Sel): { level: LevelDef; goals: number } {
  const item = itemAt(level, sel);
  if (!item) return { level, goals: 0 };
  if (item.type === 'line') return { level: removeGoal(level, item.list, item.i), goals: 1 };
  let next: LevelDef;
  if (item.type === 'piece') {
    // The buttons that worked a gate, belt or silo stay behind, and wait for another. So do the burrows that led to this one.
    next = { ...level, pieces: level.pieces.filter((p) => p.id !== sel).map((p) => (p.button?.opens === sel ? wire(p) : p.hub?.opens === sel ? { ...p, hub: { turn: p.hub.turn } } : letDown(letGo(p, sel), sel))) };
    // A rooster whose goal is gone takes another, and goes as well if nothing is left.
    next.pieces = next.pieces.flatMap((p) => {
      if (p.rival?.to !== sel) return [p];
      const to = goalFor(next, p.id);
      return to ? [{ ...p, rival: { ...p.rival, to } }] : [];
    });
    // A lever lets go of what is gone, and a string with one end is none.
    next.pieces = next.pieces.map((p) => (p.lever?.to.includes(sel!) ? unlevered(p, sel!) : p.yoke?.to === sel ? loosened(p) : p));
    // The rest of the tune can still be played.
    const tune = level.tune?.filter((id) => id !== sel);
    if (tune?.length) next.tune = tune;
    else delete next.tune;
  } else if (item.type === 'sketch') {
    next = removeSketch(level, item.i);
  } else if (item.type === 'place') {
    const { placing: _, ...rest } = level;
    next = rest;
  } else {
    const key = item.type === 'zone' ? 'zones' : AREA[item.type];
    next = { ...level, [key]: (level[key] as unknown[]).filter((_, i) => i !== item.i) };
  }
  const pruned = pruneGoals(next);
  const count = (l: LevelDef) => l.win.length + (l.lose?.length ?? 0);
  return { level: pruned, goals: count(level) - count(pruned) };
}

/** "Stay off the floor" means nothing if a hen can touch it and carry on, so the goal brings its own rule. */
function twinOf(c: Cond): Cond | null {
  return c.type === 'not' && c.cond.type === 'touch' && c.cond.b === 'floor' ? c.cond : null;
}

const same = (a: Cond, b: Cond) => JSON.stringify(a) === JSON.stringify(b);

function withoutTwin(level: LevelDef, c: Cond): LevelDef {
  const twin = twinOf(c);
  return twin && level.lose ? { ...level, lose: level.lose.filter((l) => !same(l, twin)) } : level;
}

function withTwin(level: LevelDef, c: Cond): LevelDef {
  const twin = twinOf(c);
  const lose = level.lose ?? [];
  if (!twin || lose.length >= MOST.loses || lose.some((l) => same(l, twin))) return level;
  return { ...level, lose: [...lose, twin] };
}

export function addGoal(level: LevelDef, list: 'win' | 'lose', c: Cond): LevelDef {
  if ((level[list]?.length ?? 0) >= MOST[list === 'win' ? 'goals' : 'loses']) return level;
  const next = { ...level, [list]: [...(level[list] ?? []), c] };
  return list === 'win' ? withTwin(next, c) : next;
}

export function changeGoal(level: LevelDef, list: 'win' | 'lose', i: number, c: Cond): LevelDef {
  const was = level[list]![i];
  const next = { ...level, [list]: level[list]!.map((x, k) => (k === i ? c : x)) };
  return list === 'win' ? withTwin(withoutTwin(next, was), c) : next;
}

/** Taking away the last goal about a zone takes the zone as well: it would be a box that does nothing. */
export function removeGoal(level: LevelDef, list: 'win' | 'lose', i: number): LevelDef {
  const gone = level[list]?.[i];
  if (!gone) return level;
  let next: LevelDef = { ...level, [list]: level[list]!.filter((_, k) => k !== i) };
  if (list === 'win') next = withoutTwin(next, gone);
  // A zone to fill with grain is what its goal is about.
  const zoneOf = (c: Cond) => objectOf(c) ?? subjectOf(c);
  const zone = zoneOf(gone);
  const used = [...next.win, ...(next.lose ?? [])].some((c) => zoneOf(c) === zone);
  return zone && !used && next.zones ? { ...next, zones: next.zones.filter((z) => z.id !== zone) } : next;
}

export function duplicate(level: LevelDef, sel: Sel): { level: LevelDef; sel: Sel } | null {
  const item = itemAt(level, sel);
  if (!item || item.type === 'line') return null;
  if (item.type === 'sketch') {
    if (full(level, 'sketch')) return null;
    const { x0, y0, x1 } = boxOf(item.line);
    return { level: addSketch(level, moveLine(item.line, x1 + 0.5 > BOARD_W ? x0 - 0.5 : x0 + 0.5, y0 + 0.5)), sel: `sketch:${level.sketch!.length}` };
  }
  if (item.type !== 'piece') {
    const made = addRegion(level, item.type);
    if (!made) return null;
    const copy = itemAt(made.level, made.sel) as Extract<Item, { rect: Rect }>;
    const { x, y, w, h } = item.rect;
    return { level: setRect(made.level, copy, { x: x + 0.5 + w > BOARD_W ? x - 0.5 : x + 0.5, y: y + 0.5, w, h }), sel: made.sel };
  }
  if (full(level, kindOf(loosened(item.def)))) return null;
  const id = freshId(level, 'p');
  const b = boundsOf(item.def);
  // A domino goes where the first one knocks it over.
  const w = kindOf(item.def) === 'domino' ? tileStep(item.def) : b.x1 - b.x0;
  // Beside the original where there is room, so that the copy can be seen.
  const dx = b.x1 + w <= BOARD_W ? w : b.x0 - w >= 0 ? -w : 0.5;
  const at = keepOnBoard(item.def, item.def.x + dx, item.def.y + (Math.abs(dx) === w ? 0 : 0.5));
  // The string has only two ends, so a copy is on none.
  const next = { ...level, pieces: [...level.pieces, { ...loosened(untied(shift(item.def, ...at))), id }] };
  if (item.def.lift) return { level: findPartner(next, id), sel: id };
  // Another with the same note would add nothing.
  if (item.def.bell) return { level: setPiece(next, id, (p) => ({ ...p, bell: freeNote(level.pieces, p.bell) })), sel: id };
  // A second burrow is what a burrow without another end was waiting for.
  return { level: item.def.burrow && !item.def.burrow.to ? pairUp(next, id) : next, sel: id };
}

// -------------------------------------------------------------- rows of dominoes

/** From the middle of one domino to the next in a row: far enough apart to gather speed, and near enough to pass it on whatever the row stands on. */
export function tileStep(p: PieceDef): number {
  const { x1, y1 } = localBox(p.shape);
  return grid(Math.max(0.6 * 2 * Math.max(x1, y1), 2.4 * 2 * Math.min(x1, y1)));
}

/** Carry on a row of dominoes from this one, to the right (1) or the left (-1), by up to `n`. It stops at whatever is in the way. */
export function rowFrom(level: LevelDef, id: string, way: 1 | -1, n: number): { level: LevelDef; added: number } {
  const from = level.pieces.find((p) => p.id === id)!;
  const step = tileStep(from) * way;
  let next = level;
  let at = from;
  let added = 0;
  // On from the last one that stands there already.
  const beside = () => next.pieces.find((p) => kindOf(p) === 'domino' && Math.abs(p.x - at.x - step) < Math.abs(step) / 2 && Math.abs(p.y - at.y) < 0.3);
  for (let there = beside(); there && there !== at; there = beside()) at = there;
  while (added < n && !full(next, 'domino')) {
    const here = { ...untied(shift(from, at.x + step, at.y)), id: freshId(next, 'p') };
    const b = boundsOf(here);
    if (b.x0 < 0 || b.x1 > BOARD_W || next.pieces.some((p) => hits(boundsOf(p), { ...b, y0: b.y0 + 0.02 }))) break;
    next = { ...next, pieces: [...next.pieces, here] };
    at = here;
    added++;
  }
  return { level: next, added };
}

// ------------------------------------------------------------------- snapping

const GRID = 0.05;
/** How close counts as "nearly" (metres; about 6 px on a phone). */
const NEAR = 0.16;
const grid = (v: number) => Math.round(v / GRID) * GRID;

/** Lines to show while something is being lined up. */
export interface Guides {
  x?: number;
  y?: number;
}

/**
 * Gentle help while dragging: things settle onto the floor or onto whatever is under them, and line up
 * with the middle of their neighbours. Everything else falls on a fine grid.
 */
export function snap(level: LevelDef, sel: Sel, x: number, y: number): { x: number; y: number; guides: Guides } {
  const item = itemAt(level, sel);
  const guides: Guides = {};
  let sx = grid(x);
  let sy = grid(y);
  if (item?.type !== 'piece') return { x: sx, y: sy, guides };
  const others = level.pieces.filter((p) => p.id !== sel);
  let nearest = NEAR;
  for (const v of [BOARD_W / 2, ...others.map((p) => p.x)]) {
    if (Math.abs(v - x) >= nearest) continue;
    nearest = Math.abs(v - x);
    guides.x = sx = v;
  }
  if (item.def.shape.kind !== 'star' && item.def.shape.kind !== 'mill' && !item.def.pivot) {
    const rest = restingY({ ...item.def, x: sx, y }, others, NEAR);
    if (rest !== null) {
      sy = rest;
      guides.y = rest + boundsOf({ ...item.def, y: 0 }).y0;
    }
  }
  return { x: sx, y: sy, guides };
}

// --------------------------------------------------------------------- resize

/** How wide a hive can be made (m). */
export const HIVE_W = { min: 0.6, max: 1.8 };
/** The same for a hub, a bell and a watering can. */
export const HUB_W = { min: 0.4, max: 1.4 };
export const BELL_W = { min: 0.5, max: 1.8 };
const CAN_W = { min: 0.7, max: 2 };

/** Give a piece a new width or height (in its own frame), keeping the opposite side where it is. */
export function resize(p: PieceDef, size: { w?: number; h?: number }, from: { x: -1 | 1; y: -1 | 1 } = { x: 1, y: 1 }): PieceDef {
  const s = p.shape;
  const b = localBox(s);
  const lim = (v: number, n: { min: number; max: number }) => clamp(v, n.min, n.max);
  let shape: PieceDef['shape'];
  switch (s.kind) {
    case 'ball':
    case 'star': {
      const r = lim((size.w ?? size.h ?? 0) / 2, p.planet ? NUM.planetR : NUM.radius);
      // A bird on a shelf should still be standing on it when she has grown. A planet stands on nothing, and neither does a firefly or a drop of ink.
      return { ...p, shape: { ...s, r }, y: s.kind === 'ball' && !p.planet && !p.firefly && !p.inkDrop ? p.y + r - s.r : p.y };
    }
    case 'mill':
      return { ...p, shape: { ...s, r: lim((size.w ?? size.h ?? 0) / 2, NUM.millR) } };
    case 'fox': {
      const w = lim(size.w ?? s.w, NUM.foxW);
      return { ...p, shape: { ...s, w }, y: p.y + 0.33 * (w - s.w) };
    }
    case 'goat':
    case 'crow':
    case 'pig':
    case 'dog':
    case 'sheep': {
      const next = { ...s, w: lim(size.w ?? s.w, NUM[`${s.kind}W`]) };
      return { ...p, shape: next, y: p.y + (animalHeight(next) - animalHeight(s)) / 2 };
    }
    case 'tractor': {
      const next = { ...s, w: lim(size.w ?? s.w, NUM.tractorW) };
      return { ...p, shape: next, y: p.y + (tractorHeight(next) - tractorHeight(s)) / 2 };
    }
    case 'poly': {
      const w = clamp(size.w ?? b.x1 - b.x0, 0.4, 9);
      const h = clamp(size.h ?? b.y1 - b.y0, 0.3, 9);
      const kx = w / (b.x1 - b.x0);
      const ky = h / (b.y1 - b.y0);
      const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      shape = { ...s, points: s.points.map(([x, y]): Vec => [cx + (x - cx) * kx, cy + (y - cy) * ky]) };
      break;
    }
    case 'cart':
      shape = { ...s, w: lim(size.w ?? s.w, NUM.cartW), h: lim(size.h ?? s.h, NUM.cartH) };
      break;
    case 'cup':
      shape = { ...s, w: lim(size.w ?? s.w, NUM.cupW), h: lim(size.h ?? s.h, NUM.cupH) };
      break;
    case 'box':
      if (p.bees || p.hub || p.bell || p.pours) {
        // It keeps its looks, and stands where it stood.
        const { min, max } = p.bees ? HIVE_W : p.hub ? HUB_W : p.bell ? BELL_W : CAN_W;
        const w = clamp(size.w ?? s.w, min, max);
        const h = (w * s.h) / s.w;
        return { ...p, shape: { ...s, w, h }, y: p.y + (h - s.h) / 2 };
      }
      shape = { ...s, w: lim(size.w ?? s.w, NUM.side), h: lim(size.h ?? s.h, p.wind ? NUM.fanH : NUM.side) };
      break;
    case 'plank':
      shape = { ...s, w: lim(size.w ?? s.w, NUM.side), h: lim(size.h ?? s.h, NUM.side) };
  }
  // Beams on a pivot grow from the middle, or they would no longer balance.
  if (p.pivot) return { ...p, shape };
  const n = localBox(shape);
  const dx = ((n.x1 - n.x0 - (b.x1 - b.x0)) / 2) * from.x;
  const dy = ((n.y1 - n.y0 - (b.y1 - b.y0)) / 2) * from.y;
  const a = ((p.angle ?? 0) * Math.PI) / 180;
  const out = { ...p, shape, x: p.x + dx * Math.cos(a) - dy * Math.sin(a), y: p.y + dx * Math.sin(a) + dy * Math.cos(a) };
  // A gate slides as far as before.
  return p.gate ? { ...out, gate: shift(p, out.x, out.y).gate } : out;
}

// ------------------------------------------------------------------- new level

/** A hen, a basket and a goal: something to change rather than an empty yard. */
export function starter(scene: number): LevelDef {
  const blank: LevelDef = {
    id: levelId(scene),
    title: '',
    difficulty: 'easy',
    goal: '',
    hint: '',
    pieces: [
      { id: 'p0', ...CATALOG.shelf.make(), x: 2, y: 6 },
      { id: 'p1', ...CATALOG.hen.make(), x: 2.6, y: 6.6 },
      { id: 'p2', ...CATALOG.basket.make(), x: 6, y: 0.85 },
    ],
    win: [{ type: 'inZone', a: 'p1', zone: 'p2.inside' }],
    hold: 1,
    par: DEFAULT_PAR,
  };
  return finish(blank, blank);
}

export const DEFAULT_PAR = { time: 10, shapes: 1 };

/** Star targets from the author's own run: their shapes, and their time with room to spare. */
export function suggestPar({ time, shapes }: { time: number; shapes: number }): LevelDef['par'] {
  return { time: Math.max(3, Math.ceil(time * 1.35 + 0.5)), shapes: Math.min(Math.max(shapes, NUM.parShapes.min), NUM.parShapes.max) };
}
