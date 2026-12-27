import { coloursOn, dyeName } from '../game/paint';
import { DRAWN, ROW, type Cond, type LevelDef, type PieceDef } from '../game/types';
import { CATALOG, kindOf, nameOf, type Kind } from './catalog';
import { TEXT } from './limits';
import { winsByTune } from './tune';

/**
 * Goals in plain language. A goal *is* one of the engine's win conditions; this file says which kinds
 * an author can pick from, which pieces each could be about, and how to put any of them into words.
 * Several goals mean all of them at once.
 */

export type GoalKind =
  | 'basket'
  | 'zone'
  | 'meet'
  | 'corn'
  | 'above'
  | 'below'
  | 'ground'
  | 'wall'
  | 'tip'
  | 'offFloor'
  | 'apart'
  | 'smash'
  | 'light'
  | 'burn'
  | 'quench'
  | 'melt'
  | 'lit'
  | 'rout'
  | 'power'
  | 'hatch'
  | 'eat'
  | 'strike'
  | 'grow'
  | 'spin'
  | 'pop'
  | 'ring'
  | 'balance'
  | 'bloom'
  | 'wake'
  | 'dye'
  | 'topple'
  | 'fill'
  | 'unlock'
  /** Anything else a level can contain. It can be read and deleted, but not picked. */
  | 'other';

export interface Option {
  id: string;
  label: string;
}

const INSIDE = '.inside';
/** A basket counts as tipped over at this many degrees. */
const TIPPED = 60;

/** What the second place of a goal about paint goes by: a colour is no piece. No id has a colon in it. */
export const dyeId = (colour: number): string => `dye:${colour}`;
const dyeOf = (id: string): number => Number(id.slice(4));

const isStar = (p: PieceDef) => p.shape.kind === 'star';
const isBird = (p: PieceDef) => ['hen', 'chick', 'egg', 'hatcher', 'walker'].includes(kindOf(p));
/** Baskets, buckets and houses on wheels: what things can be put into. */
const isRoom = (p: PieceDef) => p.shape.kind === 'cup' || p.shape.kind === 'cart';
/** Pieces that can end up somewhere else. */
const moves = (p: PieceDef) => !p.fixed && !isStar(p) && p.shape.kind !== 'fox';

export function kindOfGoal(c: Cond, level: LevelDef): GoalKind {
  const star = (id: string) => level.pieces.some((p) => p.id === id && isStar(p));
  switch (c.type) {
    case 'inZone':
      return c.zone.endsWith(INSIDE) ? 'basket' : 'zone';
    case 'touch':
      if (c.b === 'floor') return 'ground';
      if (c.b === 'leftWall' || c.b === 'rightWall') return 'wall';
      return star(c.a) || star(c.b) ? 'corn' : 'meet';
    case 'above':
    case 'below':
      return c.type;
    case 'tilted':
      return 'tip';
    case 'broken':
      return 'smash';
    case 'burning':
      return 'light';
    case 'burnt':
      return 'burn';
    case 'lit':
      return 'lit';
    case 'fled':
      return 'rout';
    case 'melted':
      return 'melt';
    case 'powered':
      return 'power';
    case 'hatched':
      return 'hatch';
    case 'eaten':
      return 'eat';
    case 'struck':
      return 'strike';
    case 'grown':
      return 'grow';
    case 'spinning':
      return 'spin';
    case 'popped':
      return 'pop';
    case 'rung':
      return 'ring';
    case 'balanced':
      return 'balance';
    case 'bloomed':
      return 'bloom';
    case 'woken':
      return 'wake';
    case 'dyed':
      return 'dye';
    case 'toppled':
      return 'topple';
    case 'filled':
      return 'fill';
    case 'unlocked':
      return 'unlock';
    case 'not':
      if (c.cond.type === 'burning') return 'quench';
      if (c.cond.type !== 'touch') return 'other';
      if (c.cond.b === 'floor') return 'offFloor';
      return c.cond.b === 'leftWall' || c.cond.b === 'rightWall' ? 'other' : 'apart';
  }
}

/** What the picker offers, in order, with the words that go between the two choices. */
export const GOALS: Array<{ kind: GoalKind; label: string; verb: string }> = [
  { kind: 'basket', label: 'Into a basket', verb: 'gets into' },
  { kind: 'zone', label: 'Reach a zone', verb: 'reaches' },
  { kind: 'meet', label: 'Two things touch', verb: 'touches' },
  { kind: 'corn', label: 'Touch the corn', verb: 'touches' },
  { kind: 'above', label: 'Get above a line', verb: 'gets above the line' },
  { kind: 'below', label: 'Get below a line', verb: 'gets below the line' },
  { kind: 'ground', label: 'Reach the floor', verb: 'touches the floor' },
  { kind: 'wall', label: 'Reach a wall', verb: 'touches' },
  { kind: 'tip', label: 'Tip something over', verb: 'tips over' },
  { kind: 'offFloor', label: 'Stay off the floor', verb: 'stays off the floor' },
  { kind: 'apart', label: 'Keep two apart', verb: 'never touches' },
  { kind: 'smash', label: 'Break something', verb: 'gets broken' },
  { kind: 'light', label: 'Light it', verb: 'catches fire' },
  { kind: 'burn', label: 'Burn it down', verb: 'burns down' },
  { kind: 'quench', label: 'Put a fire out', verb: 'goes out' },
  { kind: 'melt', label: 'Melt the ice', verb: 'melts away' },
  { kind: 'lit', label: 'Get into the light', verb: 'is in the light' },
  { kind: 'rout', label: 'Scare off a big fox', verb: 'loses his nerve' },
  { kind: 'power', label: 'Switch it on', verb: 'gets power' },
  { kind: 'hatch', label: 'Hatch an egg', verb: 'hatches' },
  { kind: 'eat', label: 'Feed the pig', verb: 'gets eaten' },
  { kind: 'strike', label: 'Catch the lightning', verb: 'gets struck by lightning' },
  { kind: 'grow', label: 'Grow a vine', verb: 'grows to its full length' },
  { kind: 'spin', label: 'Get it turning', verb: 'goes round' },
  { kind: 'pop', label: 'Make popcorn', verb: 'pops' },
  { kind: 'ring', label: 'Ring a bell', verb: 'rings' },
  { kind: 'balance', label: 'Balance the scales', verb: 'hang level' },
  { kind: 'bloom', label: 'Open a bud', verb: 'opens' },
  { kind: 'wake', label: 'Wake the dog', verb: 'wakes up' },
  { kind: 'dye', label: 'Paint something', verb: 'turns' },
  { kind: 'topple', label: 'Topple the dominoes', verb: 'falls over' },
  { kind: 'fill', label: 'Fill it with grain', verb: 'fills up with grain' },
  { kind: 'unlock', label: 'Open a lock', verb: 'gets unlocked' },
];

/** What ends the attempt. The same conditions, asked the other way round. */
export const LOSES: Array<{ kind: GoalKind; label: string; verb: string }> = [
  { kind: 'ground', label: 'Something hits the floor', verb: 'touches the floor' },
  { kind: 'below', label: 'Something falls too low', verb: 'falls below the line' },
  { kind: 'meet', label: 'Two things touch', verb: 'touches' },
  { kind: 'smash', label: 'Something breaks', verb: 'gets broken' },
  { kind: 'light', label: 'Something catches fire', verb: 'catches fire' },
  { kind: 'burn', label: 'Something burns down', verb: 'burns down' },
  { kind: 'melt', label: 'The ice melts', verb: 'melts away' },
  { kind: 'lit', label: 'Light falls on something', verb: 'gets into the light' },
  { kind: 'power', label: 'Something gets power', verb: 'gets power' },
  { kind: 'eat', label: 'A pig eats the corn', verb: 'gets eaten' },
  { kind: 'strike', label: 'Lightning strikes something', verb: 'gets struck by lightning' },
  { kind: 'pop', label: 'A kernel pops', verb: 'pops' },
  { kind: 'wake', label: 'A sleeping dog wakes up', verb: 'wakes up' },
  { kind: 'topple', label: 'A domino falls', verb: 'falls over' },
  { kind: 'dye', label: 'Something gets painted', verb: 'turns' },
];

export const verbOf = (kind: GoalKind, losing = false): string =>
  (losing ? LOSES : GOALS).find((g) => g.kind === kind)?.verb ?? '';

/** The touch, zone or height test at the heart of a goal, without its "not". */
const core = (c: Cond): Exclude<Cond, { type: 'not' }> => (c.type === 'not' ? (core(c.cond) as never) : c);

/** Who or what the goal is about, and who else is involved. Either can be the player's own shapes. */
export function subjectOf(c: Cond): string {
  return core(c).a;
}

export function objectOf(c: Cond): string | undefined {
  const k = core(c);
  if (k.type === 'inZone') return k.zone;
  if (k.type === 'dyed') return dyeId(k.colour);
  return k.type === 'touch' && k.b !== 'floor' ? k.b : undefined;
}

/** "the hen", or "hen 2" where the number already says which. */
const label = (level: LevelDef, p: PieceDef) => {
  const name = nameOf(level, p);
  return /\d$/.test(name) ? name : `the ${name}`;
};
const option = (level: LevelDef) => (p: PieceDef): Option => ({ id: p.id, label: label(level, p) });
const A_SHAPE: Option = { id: DRAWN, label: 'a drawn shape' };
const EVERY_TILE: Option = { id: ROW, label: 'every domino' };
const isTile = (p: PieceDef | undefined) => p?.skin === 'domino';

const zones = (level: LevelDef): Option[] => (level.zones ?? []).map((z, i, all) => ({ id: z.id, label: all.length > 1 ? `zone ${i + 1}` : 'the zone' }));

/** Everything that could stand in the first place of a goal of this kind, likeliest first. */
export function subjects(level: LevelDef, kind: GoalKind): Option[] {
  const birds = level.pieces.filter(isBird);
  const rest = level.pieces.filter((p) => !isBird(p) && moves(p)).sort((a, b) => Number(b.shape.kind === 'sheep') - Number(a.shape.kind === 'sheep'));
  if (kind === 'smash') return level.pieces.filter((p) => p.breaks || p.snaps).map(option(level));
  if (kind === 'melt') return level.pieces.filter((p) => p.melts).map(option(level));
  if (kind === 'power') return level.pieces.filter((p) => p.bulb || p.wired).map(option(level));
  if (kind === 'hatch') return level.pieces.filter((p) => p.hatches).map(option(level));
  if (kind === 'eat') return level.pieces.some((p) => p.shape.kind === 'pig') ? level.pieces.filter((p) => isStar(p) || p.skin === 'kernel').map(option(level)) : [];
  if (kind === 'strike') return level.storm ? level.pieces.filter((p) => !isStar(p)).sort((a, b) => Number(b.rod ?? false) - Number(a.rod ?? false)).map(option(level)) : [];
  if (kind === 'grow') return level.pieces.filter((p) => p.vine).map(option(level));
  if (kind === 'spin') return level.pieces.filter((p) => p.hub).sort((a, b) => Number(b.hub!.turn === 0) - Number(a.hub!.turn === 0)).map(option(level));
  if (kind === 'pop') return level.pieces.filter((p) => p.pops).map(option(level));
  if (kind === 'ring') return level.pieces.filter((p) => p.bell).map(option(level));
  if (kind === 'balance') return level.pieces.filter((p) => p.scale).map(option(level));
  if (kind === 'bloom') return level.pieces.some((p) => p.beam) ? level.pieces.filter((p) => p.bud).map(option(level)) : [];
  if (kind === 'wake') return level.pieces.filter((p) => p.naps).map(option(level));
  if (kind === 'dye') return level.pieces.some((p) => p.dye) ? [...birds, ...rest].map(option(level)) : [];
  if (kind === 'topple') {
    const tiles = level.pieces.filter(isTile).map(option(level));
    return tiles.length > 1 ? [EVERY_TILE, ...tiles] : tiles;
  }
  if (kind === 'fill') return level.pieces.some((p) => p.silo) ? [...level.pieces.filter(isRoom).map(option(level)), ...zones(level)] : [];
  if (kind === 'unlock') return level.pieces.filter((p) => p.locked || p.cage).map(option(level));
  if (kind === 'light' || kind === 'burn') return level.pieces.filter((p) => p.burns || (p.rocket && kind === 'light')).map(option(level));
  if (kind === 'rout') return level.pieces.filter((p) => p.nerve).map(option(level));
  if (kind === 'quench') return level.pieces.filter((p) => p.fire).map(option(level));
  if (kind === 'tip') {
    const tippable = level.pieces.filter(moves).filter((p) => !isBird(p));
    return tippable.sort((a, b) => Number(b.shape.kind === 'cup') - Number(a.shape.kind === 'cup')).map(option(level));
  }
  if (kind === 'lit') {
    const light = (p: PieceDef) => p.lamp || p.bulb || p.fire || p.burns;
    if (!level.pieces.some(light)) return [];
    const foxes = level.pieces.filter((p) => p.shape.kind === 'fox');
    return [...birds, ...rest.filter((p) => !p.lamp && !p.bulb && !p.fire), ...foxes].map(option(level));
  }
  const things = [...birds, ...rest].map(option(level));
  // Corn is mostly for drawing at; everything else is mostly about the birds.
  return kind === 'corn' ? [A_SHAPE, ...things] : [...things, A_SHAPE];
}

/** The same for the second place. Empty for goals that only have one. */
export function objects(level: LevelDef, kind: GoalKind, subject?: string): Option[] {
  switch (kind) {
    case 'basket':
      return level.pieces.filter((p) => isRoom(p) && p.id !== subject).map((p) => ({ id: p.id + INSIDE, label: label(level, p) }));
    case 'zone':
      return zones(level);
    case 'corn':
      return level.pieces.filter(isStar).map(option(level));
    case 'dye':
      return coloursOn(level.pieces).map((colour) => ({ id: dyeId(colour), label: dyeName(colour) }));
    case 'wall':
      return [
        { id: 'rightWall', label: 'the right wall' },
        { id: 'leftWall', label: 'the left wall' },
      ];
    case 'meet':
    case 'apart': {
      const others = level.pieces.filter((p) => p.id !== subject && !isStar(p));
      const rank = (p: PieceDef) => (isBird(p) ? 0 : p.shape.kind === 'fox' ? 1 : 2);
      const found = others.sort((a, b) => rank(a) - rank(b)).map(option(level));
      return subject === DRAWN ? found : [...found, A_SHAPE];
    }
    default:
      return [];
  }
}

const TWO_SIDED = new Set<GoalKind>(['basket', 'zone', 'meet', 'corn', 'wall', 'apart', 'dye']);

/** As many grains as a new goal asks for, if there are that many. */
const GRAINS = 10;

/** Put a goal together. Null if the pieces it needs aren't on the board. `n` is the height of the line, or how many grains. */
export function makeGoal(level: LevelDef, kind: GoalKind, a?: string, b?: string, n?: number): Cond | null {
  const as = subjects(level, kind);
  const first = as.find((o) => o.id === a) ?? as.find((o) => objects(level, kind, o.id).length > 0) ?? as[0];
  if (!first) return null;
  const bs = objects(level, kind, first.id);
  const second = bs.find((o) => o.id === b) ?? bs[0];
  if (TWO_SIDED.has(kind) && !second) return null;
  switch (kind) {
    case 'basket':
    case 'zone':
      return { type: 'inZone', a: first.id, zone: second.id };
    case 'meet':
    case 'corn':
    case 'wall':
      return { type: 'touch', a: first.id, b: second.id };
    case 'above':
      return { type: 'above', a: first.id, y: n ?? 7 };
    case 'below':
      return { type: 'below', a: first.id, y: n ?? 2 };
    case 'ground':
      return { type: 'touch', a: first.id, b: 'floor' };
    case 'tip':
      return isTile(level.pieces.find((p) => p.id === first.id)) ? { type: 'toppled', a: first.id } : { type: 'tilted', a: first.id, min: TIPPED };
    case 'topple':
      return { type: 'toppled', a: first.id };
    case 'fill':
      return { type: 'filled', a: first.id, grains: n ?? Math.min(GRAINS, level.pieces.reduce((sum, p) => sum + (p.silo?.grains ?? 0), 0)) };
    case 'unlock':
      return { type: 'unlocked', a: first.id };
    case 'smash':
      return { type: 'broken', a: first.id };
    case 'light':
      return { type: 'burning', a: first.id };
    case 'burn':
      return { type: 'burnt', a: first.id };
    case 'melt':
      return { type: 'melted', a: first.id };
    case 'power':
      return { type: 'powered', a: first.id };
    case 'hatch':
      return { type: 'hatched', a: first.id };
    case 'eat':
      return { type: 'eaten', a: first.id };
    case 'strike':
      return { type: 'struck', a: first.id };
    case 'grow':
      return { type: 'grown', a: first.id };
    case 'spin':
      return { type: 'spinning', a: first.id };
    case 'pop':
      return { type: 'popped', a: first.id };
    case 'ring':
      return { type: 'rung', a: first.id };
    case 'balance':
      return { type: 'balanced', a: first.id };
    case 'bloom':
      return { type: 'bloomed', a: first.id };
    case 'wake':
      return { type: 'woken', a: first.id };
    case 'dye':
      return { type: 'dyed', a: first.id, colour: dyeOf(second.id) };
    case 'lit':
      return { type: 'lit', a: first.id };
    case 'quench':
      return { type: 'not', cond: { type: 'burning', a: first.id } };
    case 'rout':
      return { type: 'fled', a: first.id };
    case 'offFloor':
      return { type: 'not', cond: { type: 'touch', a: first.id, b: 'floor' } };
    case 'apart':
      return { type: 'not', cond: { type: 'touch', a: first.id, b: second.id } };
    case 'other':
      return null;
  }
}

/** What to add before a goal of this kind can be picked. */
export function missingFor(kind: GoalKind): string {
  switch (kind) {
    case 'basket':
      return 'Needs a basket, bucket or house on wheels';
    case 'corn':
      return 'Needs corn';
    case 'zone':
      return 'Needs a goal zone';
    case 'smash':
      return 'Needs a crate, a glass pane or a thin plank';
    case 'melt':
      return 'Needs a block of ice';
    case 'power':
      return 'Needs a light bulb, or something set to need power';
    case 'hatch':
      return 'Needs a hatching egg';
    case 'eat':
      return 'Needs a pig and some corn';
    case 'strike':
      return 'Needs a thunderstorm';
    case 'grow':
      return 'Needs a vine';
    case 'spin':
      return 'Needs a hub';
    case 'pop':
      return 'Needs a kernel of popcorn';
    case 'ring':
      return 'Needs a bell';
    case 'balance':
      return 'Needs a pair of scales';
    case 'bloom':
      return 'Needs a spotlight and a bud';
    case 'wake':
      return 'Needs a sleeping dog';
    case 'dye':
      return 'Needs a paint pot';
    case 'topple':
      return 'Needs a domino';
    case 'fill':
      return 'Needs a silo, and a basket or a zone';
    case 'unlock':
      return 'Needs a locked door or a cage';
    case 'light':
    case 'burn':
      return 'Needs something that can burn';
    case 'quench':
      return 'Needs a fire';
    case 'lit':
      return 'Needs a lantern, a light bulb or a fire';
    case 'rout':
      return 'Needs a fox with nerve';
    case 'tip':
      return 'Needs something that can move';
    default:
      return 'Needs another piece';
  }
}

// ------------------------------------------------------------------- in words

const COUNT = ['no', 'one', 'both', 'all three', 'all four', 'all five'];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const join = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** "the hen", "both hens", "the hen and the chick", "a shape". Numbers would mean nothing to the player. */
function phrase(level: LevelDef, ids: string[]): string {
  const said = new Map<Kind | 'shape', number>();
  for (const id of new Set(ids)) {
    const p = level.pieces.find((x) => x.id === id);
    const key = p ? kindOf(p) : 'shape';
    said.set(key, (said.get(key) ?? 0) + 1);
  }
  return join(
    [...said].map(([kind, n]) => {
      if (kind === 'shape') return 'a shape';
      const { noun, plural } = CATALOG[kind];
      const total = level.pieces.filter((p) => kindOf(p) === kind).length;
      if (n < total) return n === 1 ? `one of the ${plural}` : `${n} of the ${plural}`;
      return n === 1 ? `the ${noun}` : `${COUNT[n] ?? `all ${n}`} ${kind === 'corn' && n > 2 ? 'kernels of corn' : plural}`;
    }),
  );
}

/** Crates, panes and thin planks each break in their own way. */
const BREAK: Partial<Record<Kind, string>> = { crate: 'Smash', pane: 'Shatter', thin: 'Snap' };
const BROKE: Partial<Record<Kind, string>> = { crate: 'got smashed', pane: 'shattered', thin: 'snapped' };

/** The word for what is to be done to all of these. */
function breaking(level: LevelDef, ids: string[]): string {
  const kinds = new Set(level.pieces.filter((p) => ids.includes(p.id)).map(kindOf));
  return (kinds.size === 1 && BREAK[[...kinds][0]]) || 'Break';
}

/** The dominoes that a lose rule wants to stay up have a star on them. */
function butForThese({ lose = [] }: LevelDef): string {
  const n = new Set(lose.flatMap((c) => (c.type === 'toppled' && c.a !== ROW ? c.a : []))).size;
  return n > 1 ? ' but those with a star' : n ? ' but the one with a star' : '';
}

// Putting a fire out is done once, not kept up.
const isKeepUp = (win: Cond[]) => win.length > 0 && win.every((c) => c.type === 'not' && c.cond.type !== 'burning');

/** How long a goal has to hold unless the author says otherwise. */
function defaultHold(level: LevelDef): number {
  const kinds = level.win.map((c) => kindOfGoal(c, level));
  if (isKeepUp(level.win)) return 5;
  if (kinds.includes('corn')) return 2;
  return kinds.some((k) => k === 'basket' || k === 'zone' || k === 'fill') ? 1 : 0;
}

/** The shortest hold that makes sense: "stay off the floor" for no time at all is won at once. */
export const leastHold = (level: LevelDef): number => (isKeepUp(level.win) ? 1 : 0);

/** The instruction a player sees, unless the author writes a better one. */
export function defaultGoal(level: LevelDef): string {
  // Goals that differ only in who they are about are said in one breath.
  const groups = new Map<string, { kind: GoalKind; as: string[]; bs: string[]; c: Cond }>();
  for (const c of level.win) {
    const kind = kindOfGoal(c, level);
    let a = subjectOf(c);
    let b = objectOf(c) ?? '';
    // The corn is always the one being touched.
    if (kind === 'corn' && level.pieces.some((p) => p.id === a && isStar(p))) [a, b] = [b, a];
    const key = kind === 'corn' ? `corn ${a}` : `${kind} ${b} ${c.type === 'above' || c.type === 'below' ? c.y : c.type === 'filled' ? c.grains : ''}`;
    const g = groups.get(key) ?? { kind, as: [], bs: [], c };
    g.as.push(a);
    if (b) g.bs.push(b);
    groups.set(key, g);
  }
  const secs = (n: number) => `${n} ${n === 1 ? 'second' : 'seconds'}`;
  const parts = [...groups.values()].map(({ kind, as, bs, c }) => {
    const who = phrase(level, as);
    const takes = kind === 'basket' && level.pieces.find((p) => p.id + INSIDE === bs[0])?.takes;
    const what = takes ? `the ${dyeName(takes)} basket` : phrase(level, bs.map((b) => b.replace(INSIDE, '')));
    const shapes = as[0] === DRAWN && as.every((a) => a === DRAWN);
    switch (kind) {
      case 'basket':
        return shapes ? `Get a shape into ${what}` : `Put ${who} in ${what}`;
      case 'zone':
        return `Get ${who} into the marked zone`;
      case 'meet':
        return shapes ? `Touch ${what} with a shape` : `Bring ${who} and ${what} together`;
      case 'corn':
        return shapes ? `Touch ${what} with a shape` : `Bring ${who} to ${what}`;
      case 'above':
        return `Get ${who} above the line`;
      case 'below':
        return `Get ${who} below the line`;
      case 'ground':
        return `Get ${who} down to the floor`;
      case 'wall':
        return `Make ${who} touch the ${bs[0] === 'leftWall' ? 'left' : 'right'} wall`;
      case 'tip':
        return `Tip ${who} over`;
      case 'topple':
        if (as.includes(ROW)) return `Topple all the dominoes${butForThese(level)}`;
        return as.length > 2 ? 'Topple the dominoes' : `Topple ${who}`;
      case 'fill': {
        const marked = as.filter((a) => level.zones?.some((z) => z.id === a));
        const rooms = as.filter((a) => !marked.includes(a));
        const into = join([...(rooms.length ? [phrase(level, rooms)] : []), ...(marked.length ? [`the marked ${marked.length > 1 ? 'zones' : 'zone'}`] : [])]);
        const n = c.type === 'filled' ? c.grains : 0;
        return `Get ${n} ${n === 1 ? 'grain' : 'grains'} into ${into}`;
      }
      case 'unlock':
        return `Open ${who}`;
      case 'smash':
        return `${breaking(level, as)} ${who}`;
      case 'light':
        return `Light ${who}`;
      case 'burn':
        return `Burn down ${who}`;
      case 'quench':
        return `Put out ${who}`;
      case 'melt':
        return `Melt ${who}`;
      case 'power':
        return `Switch on ${who}`;
      case 'hatch':
        // That it hatches is said already.
        return `Hatch ${who.replace('hatching ', '')}`;
      case 'eat':
        return `Let a pig eat ${who}`;
      case 'strike':
        return `Have lightning strike ${who}`;
      case 'grow':
        return `Grow ${who} to full length`;
      case 'spin':
        return `Get ${who} turning`;
      case 'pop':
        return `Pop ${who}`;
      case 'ring':
        if (!level.tune) return `Ring ${who}`;
        if (!winsByTune(level)) return `Ring ${who} in the right order`;
        return as.every((a) => level.tune!.includes(a)) ? 'Play the tune on the bells' : 'Play the tune and ring the other bells';
      case 'balance':
        return `Balance ${who}`;
      case 'bloom':
        return `Shine on ${who} until ${as.length > 1 ? 'they open' : 'it opens'}`;
      case 'wake':
        return `Wake ${who}`;
      case 'dye':
        return `Paint ${who} ${dyeName(dyeOf(bs[0]))}`;
      case 'lit':
        return `Bring some light to ${who}`;
      case 'rout':
        return `Scare off ${who}`;
      case 'offFloor':
        return `Keep ${who} off the floor`;
      case 'apart':
        return `Keep ${what} away from ${who}`;
      case 'other':
        return c.type === 'not' ? 'Keep things as they are' : '';
    }
  });
  if (parts.length === 0) return '';
  const said = parts.map((p) => `${p}.`);
  if (isKeepUp(level.win)) said[said.length - 1] = `${parts.at(-1)} for ${secs(level.hold)}.`;
  else if (level.hold >= 2) said.push(`Hold for ${secs(level.hold)}.`);
  if (level.noDraw?.length) said.push('No drawing behind the chicken wire.');
  // Six goals about different things could run on too long for the sign. The first ones matter most.
  while (said.length > 1 && said.join(' ').length > TEXT.goal) said.pop();
  return said.join(' ');
}

/** What the player is told when one of the author's "lose if" rules fires. */
export function defaultLost(level: LevelDef): string {
  const c = level.lose?.[0];
  if (!c) return '';
  const rules = level.lose!;
  const kind = kindOfGoal(c, level);
  if (rules.some((x) => kindOfGoal(x, level) !== kind)) return 'So close. Have another go.';
  const one = rules.length === 1;
  const who = one ? cap(phrase(level, [subjectOf(c)])) : 'Something';
  if (kind === 'ground') return `${who} hit the floor.`;
  if (kind === 'below') return `${who} fell too low.`;
  if (kind === 'smash') return `${who} ${one ? BROKE[kindOf(level.pieces.find((p) => p.id === subjectOf(c))!)] ?? 'broke' : 'broke'}.`;
  if (kind === 'light') return `${who} caught fire.`;
  if (kind === 'burn') return `${who} burnt down.`;
  if (kind === 'melt') return `${who} melted away.`;
  if (kind === 'power') return `${who} got power.`;
  if (kind === 'eat') return `The pig ate ${one ? phrase(level, [subjectOf(c)]) : 'some corn'}.`;
  if (kind === 'strike') return `Lightning struck ${one ? phrase(level, [subjectOf(c)]) : 'something'}.`;
  if (kind === 'pop') return `${who} popped.`;
  if (kind === 'wake') return `${who} woke up.`;
  if (kind === 'topple') return `${one ? 'The' : 'A'} domino with a star fell over.`;
  if (kind === 'dye' && one) return `${who} turned ${dyeName(dyeOf(objectOf(c)!))}.`;
  if (kind === 'lit') return `The light fell on ${one ? phrase(level, [subjectOf(c)]) : 'something'}.`;
  if (kind === 'meet' && one) return `${who} touched ${phrase(level, [objectOf(c)!])}.`;
  return 'That attempt is over.';
}

/**
 * Keep the generated parts of a level (hold time, instruction, "lost" line) in step with an edit, for as
 * long as the author hasn't put something of their own in their place. Clearing a text brings it back.
 */
export function follow(before: LevelDef, after: LevelDef): LevelDef {
  const next = { ...after };
  if (next.hold === before.hold && before.hold === defaultHold(before)) next.hold = defaultHold(next);
  next.hold = Math.max(next.hold, leastHold(next));
  if (!next.goal || (next.goal === before.goal && before.goal === defaultGoal(before))) next.goal = defaultGoal(next);
  if (!next.lost || (next.lost === before.lost && before.lost === defaultLost(before))) {
    const lost = defaultLost(next);
    if (lost) next.lost = lost;
    else delete next.lost;
  }
  return next;
}

/** Why a level can't be played yet, in words. Null if it can. */
export function unfinished(level: LevelDef): string | null {
  if (level.win.length === 0) return 'Pick a goal first, so there is a way to win.';
  return null;
}
