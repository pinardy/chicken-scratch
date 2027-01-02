import { PEN_IDS } from '../game/nibs';
import { TALENTS } from '../game/talents';
import { DRAWN, ROW, type Boundary, type Cond, type InkChoice, type InkId, type LevelDef, type PieceDef, type Rect, type Season, type ShapeDef, type Skin, type StampId, type Vec, type ZoneDef } from '../game/types';
import { defaultGoal, defaultLost } from './goals';
import { NUM, type Num } from './limits';
import { cleanLevel, levelId, sceneOf } from './validate';

/**
 * A level as a short piece of text, for links and for storage. The bytes are packed by hand: a typical
 * level comes to about a hundred of them plus its texts, which is less than compressed JSON would be, and
 * with nothing to unpack there is no "zip bomb" to guard against and nothing Safari might lack.
 *
 *   version | checksum (2 bytes) | body         written as base64url, then a closing 'e'
 *
 * In the body every number is a varint in the steps of limits.ts, pieces are named by their place in the
 * list, and each piece and the level itself start with a set of flags for the optional fields that follow.
 *
 * KEEPING OLD LINKS WORKING: only ever append. A new optional field takes the next free flag, and is
 * written after the ones before it. A new shape, skin, ink or condition takes the next number in its list. Then
 * every old link still reads the same, and an older copy of the game that meets a flag it doesn't know
 * says so. Raise VERSION only for a change that can't be made that way, and keep a reader for the old one.
 */
const VERSION = 1;
/** Chat apps leave a trailing "-" or "_" out of a link, so a code always ends in a letter. */
const END = 'e';
/** Longer than any level the validator would accept, and checked before anything is decoded. */
export const MAX_CODE = 8000;

/** Names in the order of the numbers that stand for them in a link. It won't compile with one left out. */
const numbered = <T extends string>(numbers: Record<T, number>): T[] =>
  (Object.keys(numbers) as T[]).sort((a, b) => numbers[a] - numbers[b]);

const SHAPES = numbered<ShapeDef['kind']>({ ball: 0, box: 1, poly: 2, cup: 3, plank: 4, star: 5, fox: 6, mill: 7, cart: 8, goat: 9, crow: 10, pig: 11, dog: 12, sheep: 13, tractor: 14 });
const SKIN_LIST = numbered<Skin>({ hen: 0, chick: 1, egg: 2, basket: 3, hay: 4, plank: 5, timber: 6, snow: 7, glass: 8, kernel: 9, domino: 10 });
const INK_LIST = numbered<InkChoice>({ normal: 0, bouncy: 1, ice: 2, balloon: 3, rope: 4, honey: 5, vanish: 6, copper: 7, elastic: 8, glider: 9, echo: 10, magnet: 11, sprout: 12, portal: 13, clay: 14, motor: 15 });
/** "Not" has no number: it is a flag on the others. */
const CONDS = numbered<Exclude<Cond['type'], 'not'>>({ touch: 0, inZone: 1, above: 2, below: 3, tilted: 4, broken: 5, burning: 6, burnt: 7, lit: 8, fled: 9, melted: 10, powered: 11, hatched: 12, eaten: 13, struck: 14, grown: 15, spinning: 16, popped: 17, rung: 18, balanced: 19, bloomed: 20, woken: 21, dyed: 22, toppled: 23, filled: 24, unlocked: 25 });
const COATS = numbered<NonNullable<PieceDef['coat']>>({ ice: 0, snow: 1 });
const MUSHROOMS = numbered<NonNullable<PieceDef['mushroom']>>({ shrink: 0, grow: 1 });
const BLOOMS = numbered<NonNullable<PieceDef['blooms']>>({ day: 0, night: 1 });
const RATCHETS = numbered<NonNullable<PieceDef['ratchet']>>({ left: 0, right: 1 });
const SIDES = numbered<'left' | 'right'>({ right: 0, left: 1 });
const SEASONS = numbered<Season>({ spring: 0, summer: 1, autumn: 2, winter: 3 });
const STAMPS = numbered<StampId>({ dot: 0, stick: 1, pole: 2, vee: 3, hook: 4, bowl: 5, ring: 6, zigzag: 7 });
/** How a line of the sketch is nailed up, if it is. */
const HELD: Array<undefined | 'middle' | 'ends'> = [undefined, 'middle', 'ends'];
/** Things a condition can mention besides pieces. Pieces are numbered after these. */
const NAMED = ['drawn', 'floor', 'leftWall', 'rightWall'];

export type Decoded =
  | { ok: true; level: LevelDef }
  /** `newer`: made with a version of the game that knows more than this one. */
  | { ok: false; why: 'damaged' | 'newer' };

class Newer extends Error {}

// --------------------------------------------------------------------- bytes

class Writer {
  readonly bytes: number[] = [];

  /** A whole number of zero or more, seven bits at a time. */
  uint(n: number): void {
    let rest = Math.max(0, Math.round(n));
    while (rest >= 128) {
      this.bytes.push((rest % 128) + 128);
      rest = Math.floor(rest / 128);
    }
    this.bytes.push(rest);
  }

  num(v: number, { min, per }: Num): void {
    const n = Math.round(v * per);
    // Ranges that go below zero take turns: 0, -1, 1, -2, 2...
    this.uint(min < 0 ? (n < 0 ? -2 * n - 1 : 2 * n) : n);
  }

  text(s: string): void {
    const b = new TextEncoder().encode(s);
    this.uint(b.length);
    for (const x of b) this.bytes.push(x);
  }

  /** Flags for which of these fields are there, then the ones that are. Returns nothing for the rest. */
  optional(fields: Array<[present: unknown, write: () => void]>): void {
    this.uint(fields.reduce((n, [there], i) => n + (there ? 2 ** i : 0), 0));
    for (const [there, write] of fields) if (there) write();
  }
}

class Reader {
  private at = 0;
  constructor(private readonly bytes: Uint8Array) {}

  uint(): number {
    let n = 0;
    // Seven of them are as much as a number can hold exactly.
    for (let i = 0; i < 7; i++) {
      if (this.at >= this.bytes.length) throw new RangeError('ran out');
      const b = this.bytes[this.at++];
      n += (b % 128) * 128 ** i;
      if (b < 128) return n;
    }
    throw new RangeError('number too long');
  }

  num({ min, per }: Num): number {
    const n = this.uint();
    return (min < 0 ? (n % 2 ? -(n + 1) / 2 : n / 2) : n) / per;
  }

  text(): string {
    const n = this.uint();
    if (n > this.bytes.length - this.at) throw new RangeError('ran out');
    this.at += n;
    return new TextDecoder().decode(this.bytes.subarray(this.at - n, this.at));
  }

  many<T>(read: (i: number) => T): T[] {
    const n = this.uint();
    // Every item takes at least a byte, so a silly count can't run away with the memory.
    if (n > this.bytes.length - this.at) throw new RangeError('ran out');
    return Array.from({ length: n }, (_, i) => read(i));
  }

  optional(readers: Array<() => void>): void {
    const flags = this.uint();
    if (flags >= 2 ** readers.length) throw new Newer();
    readers.forEach((read, i) => Math.floor(flags / 2 ** i) % 2 && read());
  }

  pick<T>(from: T[]): T {
    const i = this.uint();
    if (i >= from.length) throw new Newer();
    return from[i];
  }

  get done(): boolean {
    return this.at === this.bytes.length;
  }
}

/** Catches links that were cut short or retyped. It is no protection against someone who means it. */
function checksum(b: ArrayLike<number>): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619);
  h ^= h >>> 16;
  return [h & 255, (h >>> 8) & 255];
}

function toText(bytes: number[]): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromText(code: string): Uint8Array {
  const s = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** For tests: the text for a body that may be nonsense, with a checksum that says it is fine. */
export function seal(body: number[], version = VERSION): string {
  return toText([version, ...checksum(body), ...body]) + END;
}

// --------------------------------------------------------------------- write

function writeShape(w: Writer, s: ShapeDef): void {
  switch (s.kind) {
    case 'ball':
    case 'star':
      return w.num(s.r, NUM.radius);
    case 'box':
      w.num(s.w, NUM.side);
      return w.num(s.h, NUM.side);
    case 'poly':
      w.uint(s.points.length);
      for (const [x, y] of s.points) {
        w.num(x, NUM.corner);
        w.num(y, NUM.corner);
      }
      return;
    case 'cup':
      w.num(s.w, NUM.cupW);
      w.num(s.h, NUM.cupH);
      return w.num(s.t, NUM.cupT);
    case 'plank':
      w.num(s.w, NUM.side);
      w.num(s.h, NUM.side);
      return w.num(s.lip ?? 0, NUM.lip);
    case 'fox':
      return w.num(s.w, NUM.foxW);
    case 'mill':
      w.num(s.r, NUM.millR);
      return w.num(s.sails, NUM.sails);
    case 'cart':
      w.num(s.w, NUM.cartW);
      return w.num(s.h, NUM.cartH);
    case 'goat':
      return w.num(s.w, NUM.goatW);
    case 'crow':
      return w.num(s.w, NUM.crowW);
    case 'pig':
      return w.num(s.w, NUM.pigW);
    case 'dog':
      return w.num(s.w, NUM.dogW);
    case 'sheep':
      return w.num(s.w, NUM.sheepW);
    case 'tractor':
      return w.num(s.w, NUM.tractorW);
  }
}

function writePiece(w: Writer, p: PieceDef, all: PieceDef[]): void {
  w.uint(SHAPES.indexOf(p.shape.kind));
  writeShape(w, p.shape);
  w.num(p.x, NUM.x);
  w.num(p.y, NUM.y);
  const centred = p.pivot && p.pivot[0] === p.x && p.pivot[1] === p.y;
  const has = (v: unknown) => v !== undefined;
  w.optional([
    [p.angle, () => w.num(p.angle!, NUM.angle)],
    [p.fixed, () => {}],
    [p.skin, () => w.uint(SKIN_LIST.indexOf(p.skin!))],
    [has(p.density), () => w.num(p.density!, NUM.density)],
    [has(p.friction), () => w.num(p.friction!, NUM.friction)],
    [has(p.bounce), () => w.num(p.bounce!, NUM.bounce)],
    [centred, () => {}],
    [p.pivot && !centred, () => writeVec(w, p.pivot!)],
    [has(p.pivotLimit), () => w.num(p.pivotLimit!, NUM.pivotLimit)],
    [has(p.pivotFriction), () => w.num(p.pivotFriction!, NUM.pivotFriction)],
    [
      p.wind,
      () => {
        w.num(p.wind!.reach, NUM.reach);
        w.num(p.wind!.push, NUM.push);
      },
    ],
    [p.spring, () => w.num(p.spring!, NUM.spring)],
    [p.fragile, () => w.num(p.fragile!, NUM.fragile)],
    [p.patrol, () => w.num(p.patrol!.to, NUM.x)],
    [p.patrol?.speed, () => w.num(p.patrol!.speed!, NUM.speed)],
    [p.faces === 'left', () => {}],
    [p.metal, () => {}],
    [
      p.magnet,
      () => {
        w.num(p.magnet!.reach, NUM.magnetReach);
        w.num(p.magnet!.pull, NUM.pull);
      },
    ],
    // A button is there whether or not it opens anything yet, so the first number is one more than the gate's place.
    [p.button, () => w.uint(all.findIndex((g) => g.id === p.button!.opens) + 1)],
    [has(p.button?.load), () => w.num(p.button!.load!, NUM.load)],
    [p.button?.stays, () => {}],
    [p.gate, () => writeVec(w, p.gate!.to)],
    [p.breaks, () => w.num(p.breaks!, NUM.breaks)],
    // As with buttons: one more than the place of the other end.
    [p.burrow, () => w.uint(all.findIndex((g) => g.id === p.burrow!.to) + 1)],
    [p.belt, () => w.num(p.belt!, NUM.belt)],
    [p.turn, () => w.num(p.turn!, NUM.turn)],
    [p.fire, () => {}],
    [p.burns, () => w.num(p.burns!, NUM.burns)],
    [p.follows, () => w.num(p.follows!, NUM.follows)],
    [p.cunning, () => {}],
    [p.nerve, () => w.num(p.nerve!, NUM.nerve)],
    [p.sling, () => w.num(p.sling!, NUM.sling)],
    [
      p.snips,
      () => {
        w.num(p.snips!.every, NUM.snips);
        w.num(p.snips!.first ?? p.snips!.every, NUM.snips);
      },
    ],
    [p.coat, () => w.uint(COATS.indexOf(p.coat!))],
    [p.lamp, () => w.num(p.lamp!, NUM.lamp)],
    // As with burrows: one more than the place of the other end.
    [
      p.lift,
      () => {
        w.num(p.lift!.top, NUM.y);
        w.uint(all.findIndex((g) => g.id === p.lift!.to) + 1);
      },
    ],
    [
      p.rocket,
      () => {
        w.num(p.rocket!.push, NUM.rocketPush);
        w.num(p.rocket!.lasts, NUM.rocketLasts);
      },
    ],
    [p.snaps, () => w.num(p.snaps!, NUM.snaps)],
    [p.melts, () => w.num(p.melts!, NUM.melts)],
    [p.butts, () => w.num(p.butts!, NUM.butts)],
    [p.drops, () => writeVec(w, p.drops!)],
    // A number can't hold many more flags than this, so the rest have a set of their own.
    [more(w, p, all).some(([there]) => there), () => w.optional(more(w, p, all))],
  ]);
}

/**
 * The second set of flags of a piece. The reader takes numbers of up to 49 bits, so there is room for 49 of them. The third set is
 * the 47th: new fields go at the end of that one, and the two places left here stay free.
 */
const more = (w: Writer, p: PieceDef, all: PieceDef[]): Array<[present: unknown, write: () => void]> => [
  [p.battery, () => {}],
  [p.bulb, () => w.num(p.bulb!, NUM.bulb)],
  [p.wired, () => {}],
  [p.rod, () => {}],
  [p.mushroom, () => w.uint(MUSHROOMS.indexOf(p.mushroom!))],
  [p.oneway, () => {}],
  [p.ratchet, () => w.uint(RATCHETS.indexOf(p.ratchet!))],
  [p.hatches, () => w.num(p.hatches!, NUM.hatches)],
  [p.bees, () => w.num(p.bees!, NUM.bees)],
  [
    p.mole,
    () => {
      w.num(p.mole!.every, NUM.moleEvery);
      w.num(p.mole!.first ?? p.mole!.every, NUM.moleEvery);
      w.num(p.mole!.kick, NUM.moleKick);
    },
  ],
  [p.trots, () => w.num(p.trots!, NUM.trots)],
  [p.vine, () => w.num(p.vine!, NUM.vine)],
  [p.pours, () => w.num(p.pours!, NUM.pours)],
  // As with buttons: one more than the place of the gate.
  [
    p.hub,
    () => {
      w.num(p.hub!.turn, NUM.turn);
      w.uint(all.findIndex((g) => g.id === p.hub!.opens) + 1);
    },
  ],
  [
    p.geyser,
    () => {
      w.num(p.geyser!.every, NUM.geyserEvery);
      w.num(p.geyser!.first ?? p.geyser!.every, NUM.geyserEvery);
      w.num(p.geyser!.lasts, NUM.geyserLasts);
      w.num(p.geyser!.high, NUM.geyserHigh);
    },
  ],
  [p.pops, () => w.num(p.pops!, NUM.pops)],
  [p.herds, () => w.num(p.herds!, NUM.herds)],
  [p.shies, () => w.num(p.shies!, NUM.shies)],
  [p.bell, () => w.num(p.bell!, NUM.bell)],
  [
    p.scale,
    () => {
      w.num(p.scale!.arm, NUM.scaleArm);
      w.num(p.scale!.drop, NUM.scaleDrop);
    },
  ],
  [p.beam, () => w.num(p.beam!, NUM.beam)],
  [p.bud, () => w.num(p.bud!, NUM.bud)],
  [p.drives, () => w.num(p.drives!, NUM.turn)],
  [p.naps, () => w.num(p.naps!, NUM.naps)],
  [
    p.wand,
    () => {
      w.num(p.wand!.every, NUM.wandEvery);
      w.num(p.wand!.first ?? p.wand!.every, NUM.wandEvery);
      w.num(p.wand!.size, NUM.wandSize);
    },
  ],
  [p.dye, () => w.num(p.dye!, NUM.colour)],
  [p.takes, () => w.num(p.takes!, NUM.colour)],
  [
    p.cannon,
    () => {
      w.num(p.cannon!.power, NUM.cannonPower);
      w.num(p.cannon!.fuse, NUM.cannonFuse);
    },
  ],
  [
    p.planet,
    () => {
      w.num(p.planet!.reach, NUM.planetReach);
      w.num(p.planet!.pull, NUM.planetPull);
    },
  ],
  [p.cable, () => writeVec(w, p.cable!.to)],
  [p.hangs, () => w.num(p.hangs!, NUM.hangs)],
  [
    p.soars,
    () => {
      w.num(p.soars!.lift, NUM.lift);
      w.num(p.soars!.cools, NUM.cools);
    },
  ],
  [
    p.whirl,
    () => {
      w.num(p.whirl!.to, NUM.x);
      w.num(p.whirl!.speed, NUM.whirlSpeed);
      w.num(p.whirl!.lifts, NUM.whirlLifts);
    },
  ],
  [
    p.silo,
    () => {
      w.num(p.silo!.grains, NUM.grains);
      w.num(p.silo!.every, NUM.grainEvery);
      w.num(p.silo!.first ?? 0, NUM.grainFirst);
    },
  ],
  [p.key, () => w.num(p.key!, NUM.sign)],
  [p.locked, () => w.num(p.locked!, NUM.sign)],
  [p.cage, () => w.num(p.cage!, NUM.sign)],
  [p.firefly, () => {}],
  [p.blooms, () => w.uint(BLOOMS.indexOf(p.blooms!))],
  [p.jelly, () => w.num(p.jelly!, NUM.jelly)],
  [p.walks, () => w.num(p.walks!, NUM.walks)],
  [
    p.bellows,
    () => {
      w.num(p.bellows!.reach, NUM.bellowsReach);
      w.num(p.bellows!.force, NUM.bellowsForce);
      w.uint(SIDES.indexOf(p.bellows!.left ? 'left' : 'right'));
    },
  ],
  [p.inkDrop, () => w.num(p.inkDrop!, NUM.inkDrop)],
  [
    p.rival,
    () => {
      w.num(p.rival!.speed, NUM.rivalSpeed);
      w.uint(all.findIndex((g) => g.id === p.rival!.to));
    },
  ],
  [p.chute, () => {}],
  [p.scarecrow, () => w.num(p.scarecrow!, NUM.scarecrowReach)],
  [third(w, p, all).some(([there]) => there), () => w.optional(third(w, p, all))],
];

/** The third set. New fields go at the end of this one. 3 of its 49 places are taken: keep the last for a fourth set, to be begun the way this one is. */
const third = (w: Writer, p: PieceDef, all: PieceDef[]): Array<[present: unknown, write: () => void]> => [
  [
    p.lever,
    () => {
      w.uint(p.lever!.to.length);
      // Odd for what stands still until the lever is flipped.
      for (const id of p.lever!.to) w.uint(2 * all.findIndex((g) => g.id === id) + Number(Boolean(p.lever!.off?.includes(id))));
    },
  ],
  [
    p.yoke,
    () => {
      w.uint(all.findIndex((g) => g.id === p.yoke!.to));
      w.num(p.yoke!.length, NUM.yokeLength);
      w.uint(p.yoke!.over ? 1 : 0);
    },
  ],
  [p.talent, () => w.uint(TALENTS.indexOf(p.talent!))],
];

function writeVec(w: Writer, [x, y]: Vec): void {
  w.num(x, NUM.x);
  w.num(y, NUM.y);
}

function writeArea(w: Writer, r: Rect): void {
  writeVec(w, [r.x, r.y]);
  w.num(r.w, NUM.area);
  w.num(r.h, NUM.area);
}

function writeCond(w: Writer, c: Cond, level: LevelDef): void {
  const inner = c.type === 'not' ? c.cond : c;
  if (inner.type === 'not') throw new Error('nested not');
  w.uint(CONDS.indexOf(inner.type) * 2 + (c.type === 'not' ? 1 : 0));
  const ref = (id: string) => {
    const i = level.pieces.findIndex((p) => p.id === id);
    w.uint(i >= 0 ? NAMED.length + i : NAMED.indexOf(id));
  };
  // A cup or a zone, told apart as in `inZone`.
  if (inner.type === 'filled') {
    const z = (level.zones ?? []).findIndex((x) => x.id === inner.a);
    w.uint(z >= 0 ? z * 2 : level.pieces.findIndex((p) => p.id === inner.a) * 2 + 1);
    return w.num(inner.grains, NUM.grains);
  }
  // Nothing that is drawn is a domino, so there its number stands for all of them.
  ref(inner.type === 'toppled' && inner.a === ROW ? DRAWN : inner.a);
  switch (inner.type) {
    case 'touch':
      return ref(inner.b);
    case 'inZone': {
      const z = (level.zones ?? []).findIndex((x) => x.id === inner.zone);
      const cup = level.pieces.findIndex((p) => `${p.id}.inside` === inner.zone);
      return w.uint(z >= 0 ? z * 2 : cup * 2 + 1);
    }
    case 'above':
    case 'below':
      return w.num(inner.y, NUM.y);
    case 'tilted':
      return w.num(inner.min, NUM.tilt);
    case 'broken':
    case 'burning':
    case 'burnt':
    case 'lit':
    case 'fled':
    case 'melted':
    case 'powered':
    case 'hatched':
    case 'eaten':
    case 'struck':
    case 'grown':
    case 'spinning':
    case 'popped':
    case 'rung':
    case 'balanced':
    case 'bloomed':
    case 'woken':
    case 'unlocked':
      return;
    case 'dyed':
      return w.num(inner.colour, NUM.colour);
  }
}

/** Pack a level that has been through `cleanLevel`. Ids are not kept: they only matter inside the level. */
export function encodeLevel(level: LevelDef): string {
  const w = new Writer();
  const each = <T>(items: T[], write: (item: T) => void) => {
    w.uint(items.length);
    items.forEach(write);
  };
  w.uint(sceneOf(level.id));
  w.text(level.title);
  w.num(level.hold, NUM.hold);
  w.num(level.par.time, NUM.parTime);
  w.num(level.par.shapes, NUM.parShapes);
  each(level.pieces, (p) => writePiece(w, p, level.pieces));
  const conds = (list: Cond[]) => each(list, (c) => writeCond(w, c, level));
  conds(level.win);
  w.optional([
    // Texts the editor wrote itself can be written again at the other end.
    [level.goal !== defaultGoal(level), () => w.text(level.goal)],
    [level.hint, () => w.text(level.hint)],
    [level.ink, () => w.uint(INK_LIST.indexOf(level.ink!))],
    [level.inks, () => each(level.inks!, (i) => w.uint(INK_LIST.indexOf(i)))],
    [level.inkLimit !== undefined, () => w.num(level.inkLimit!, NUM.inkLimit)],
    [level.pins !== undefined, () => w.num(level.pins!, NUM.pins)],
    [level.zones?.length, () => each(level.zones!, (z) => writeArea(w, z))],
    [level.noDraw?.length, () => each(level.noDraw!, (r) => writeArea(w, r))],
    [level.water?.length, () => each(level.water!, (r) => writeArea(w, r))],
    [level.lose?.length, () => conds(level.lose!)],
    [(level.lost ?? '') !== defaultLost(level), () => w.text(level.lost ?? '')],
    [level.intro, () => w.text(level.intro!)],
    [level.erasers !== undefined, () => w.num(level.erasers!, NUM.erasers)],
    [level.mud?.length, () => each(level.mud!, (r) => writeArea(w, r))],
    [level.dark, () => {}],
    [level.season, () => w.uint(SEASONS.indexOf(level.season!))],
    [level.moon, () => {}],
    [level.mirror, () => {}],
    [
      level.flood,
      () => {
        w.num(level.flood!.to, NUM.floodTo);
        w.num(level.flood!.speed, NUM.floodSpeed);
        w.num(level.flood!.after ?? 0, NUM.floodAfter);
      },
    ],
    [level.stamps?.length, () => each(level.stamps!, (s) => w.uint(STAMPS.indexOf(s)))],
    [
      level.storm,
      () => {
        w.num(level.storm!.every, NUM.storm);
        w.num(level.storm!.first ?? level.storm!.every, NUM.storm);
      },
    ],
    [level.upside?.length, () => each(level.upside!, (r) => writeArea(w, r))],
    [level.tilt, () => w.num(level.tilt!, NUM.tip)],
    [level.tune?.length, () => each(level.tune!, (id) => w.uint(level.pieces.findIndex((p) => p.id === id)))],
    [
      level.daynight,
      () => {
        w.num(level.daynight!.day, NUM.dayLasts);
        w.num(level.daynight!.night, NUM.dayLasts);
        w.uint(BLOOMS.indexOf(level.daynight!.from ?? 'day'));
      },
    ],
    [level.knives, () => w.num(level.knives!, NUM.knives)],
    [level.whistles, () => w.num(level.whistles!, NUM.whistles)],
    [level.fog, () => w.num(level.fog!, NUM.fog)],
    [
      level.sketch?.length,
      () =>
        each(level.sketch!, ({ points, ink = 'normal', held }) => {
          w.uint(INK_LIST.indexOf(ink));
          w.uint(HELD.indexOf(held));
          each(points, (p) => writeVec(w, p));
        }),
    ],
    [
      level.placing,
      () => {
        w.uint(level.pieces.findIndex((p) => p.id === level.placing!.piece));
        writeArea(w, level.placing!);
        each(level.placing!.star ? [level.placing!.star] : [], (p) => writeVec(w, p));
      },
    ],
    [level.hops, () => w.num(level.hops!, NUM.hops)],
    [level.swaps, () => w.num(level.swaps!, NUM.swaps)],
    [level.frosts, () => w.num(level.frosts!, NUM.frosts)],
    [level.scarecrows, () => w.num(level.scarecrows!, NUM.scarecrows)],
    [level.pens?.length, () => each(level.pens!, (pen) => w.uint(PEN_IDS.indexOf(pen)))],
    // Two boards or three, and two more for one above the other.
    [level.panels, () => w.uint(level.panels!.n - 2 + (level.panels!.stacked ? 2 : 0))],
    // 40 of the 49 places are taken. The last is for a second set, as pieces have one.
    [level.rewinds, () => w.num(level.rewinds!, NUM.rewinds)],
    [level.gusts, () => w.num(level.gusts!, NUM.gusts)],
    [level.clones, () => w.num(level.clones!, NUM.clones)],
    [level.flips, () => w.num(level.flips!, NUM.flips)],
  ]);
  return seal(w.bytes);
}

// ---------------------------------------------------------------------- read

const pieceId = (i: number) => `p${i}`;
const zoneId = (i: number) => `z${i}`;

function readShape(r: Reader): ShapeDef {
  const kind = r.pick(SHAPES);
  switch (kind) {
    case 'ball':
    case 'star':
      return { kind, r: r.num(NUM.radius) };
    case 'box':
      return { kind, w: r.num(NUM.side), h: r.num(NUM.side) };
    case 'poly':
      return { kind, points: r.many((): Vec => [r.num(NUM.corner), r.num(NUM.corner)]) };
    case 'cup':
      return { kind, w: r.num(NUM.cupW), h: r.num(NUM.cupH), t: r.num(NUM.cupT) };
    case 'plank':
      return { kind, w: r.num(NUM.side), h: r.num(NUM.side), lip: r.num(NUM.lip) };
    case 'fox':
      return { kind, w: r.num(NUM.foxW) };
    case 'mill':
      return { kind, r: r.num(NUM.millR), sails: r.num(NUM.sails) };
    case 'cart':
      return { kind, w: r.num(NUM.cartW), h: r.num(NUM.cartH) };
    case 'goat':
      return { kind, w: r.num(NUM.goatW) };
    case 'crow':
      return { kind, w: r.num(NUM.crowW) };
    case 'pig':
      return { kind, w: r.num(NUM.pigW) };
    case 'dog':
      return { kind, w: r.num(NUM.dogW) };
    case 'sheep':
      return { kind, w: r.num(NUM.sheepW) };
    case 'tractor':
      return { kind, w: r.num(NUM.tractorW) };
  }
}

const readVec = (r: Reader): Vec => [r.num(NUM.x), r.num(NUM.y)];

function readPiece(r: Reader, i: number): PieceDef {
  const p: PieceDef = { id: pieceId(i), shape: readShape(r), x: r.num(NUM.x), y: r.num(NUM.y) };
  // In the order of writePiece.
  r.optional([
    () => (p.angle = r.num(NUM.angle)),
    () => (p.fixed = true),
    () => (p.skin = r.pick(SKIN_LIST)),
    () => (p.density = r.num(NUM.density)),
    () => (p.friction = r.num(NUM.friction)),
    () => (p.bounce = r.num(NUM.bounce)),
    () => (p.pivot = [p.x, p.y]),
    () => (p.pivot = readVec(r)),
    () => (p.pivotLimit = r.num(NUM.pivotLimit)),
    () => (p.pivotFriction = r.num(NUM.pivotFriction)),
    () => (p.wind = { reach: r.num(NUM.reach), push: r.num(NUM.push) }),
    () => (p.spring = r.num(NUM.spring)),
    () => (p.fragile = r.num(NUM.fragile)),
    () => (p.patrol = { to: r.num(NUM.x) }),
    () => (p.patrol = { to: p.x, ...p.patrol, speed: r.num(NUM.speed) }),
    () => (p.faces = 'left'),
    () => (p.metal = true),
    () => (p.magnet = { reach: r.num(NUM.magnetReach), pull: r.num(NUM.pull) }),
    () => {
      const n = r.uint();
      p.button = n ? { opens: pieceId(n - 1) } : {};
    },
    () => (p.button = { ...p.button, load: r.num(NUM.load) }),
    () => (p.button = { ...p.button, stays: true }),
    () => (p.gate = { to: readVec(r) }),
    () => (p.breaks = r.num(NUM.breaks)),
    () => {
      const n = r.uint();
      p.burrow = n ? { to: pieceId(n - 1) } : {};
    },
    () => (p.belt = r.num(NUM.belt)),
    () => (p.turn = r.num(NUM.turn)),
    () => (p.fire = true),
    () => (p.burns = r.num(NUM.burns)),
    () => (p.follows = r.num(NUM.follows)),
    () => (p.cunning = true),
    () => (p.nerve = r.num(NUM.nerve)),
    () => (p.sling = r.num(NUM.sling)),
    () => (p.snips = { every: r.num(NUM.snips), first: r.num(NUM.snips) }),
    () => (p.coat = r.pick(COATS)),
    () => (p.lamp = r.num(NUM.lamp)),
    () => {
      const top = r.num(NUM.y);
      const n = r.uint();
      p.lift = n ? { top, to: pieceId(n - 1) } : { top };
    },
    () => (p.rocket = { push: r.num(NUM.rocketPush), lasts: r.num(NUM.rocketLasts) }),
    () => (p.snaps = r.num(NUM.snaps)),
    () => (p.melts = r.num(NUM.melts)),
    () => (p.butts = r.num(NUM.butts)),
    () => (p.drops = readVec(r)),
    () =>
      // In the order of `more`.
      r.optional([
        () => (p.battery = true),
        () => (p.bulb = r.num(NUM.bulb)),
        () => (p.wired = true),
        () => (p.rod = true),
        () => (p.mushroom = r.pick(MUSHROOMS)),
        () => (p.oneway = true),
        () => (p.ratchet = r.pick(RATCHETS)),
        () => (p.hatches = r.num(NUM.hatches)),
        () => (p.bees = r.num(NUM.bees)),
        () => (p.mole = { every: r.num(NUM.moleEvery), first: r.num(NUM.moleEvery), kick: r.num(NUM.moleKick) }),
        () => (p.trots = r.num(NUM.trots)),
        () => (p.vine = r.num(NUM.vine)),
        () => (p.pours = r.num(NUM.pours)),
        () => {
          const turn = r.num(NUM.turn);
          const n = r.uint();
          p.hub = n ? { turn, opens: pieceId(n - 1) } : { turn };
        },
        () => (p.geyser = { every: r.num(NUM.geyserEvery), first: r.num(NUM.geyserEvery), lasts: r.num(NUM.geyserLasts), high: r.num(NUM.geyserHigh) }),
        () => (p.pops = r.num(NUM.pops)),
        () => (p.herds = r.num(NUM.herds)),
        () => (p.shies = r.num(NUM.shies)),
        () => (p.bell = r.num(NUM.bell)),
        () => (p.scale = { arm: r.num(NUM.scaleArm), drop: r.num(NUM.scaleDrop) }),
        () => (p.beam = r.num(NUM.beam)),
        () => (p.bud = r.num(NUM.bud)),
        () => (p.drives = r.num(NUM.turn)),
        () => (p.naps = r.num(NUM.naps)),
        () => (p.wand = { every: r.num(NUM.wandEvery), first: r.num(NUM.wandEvery), size: r.num(NUM.wandSize) }),
        () => (p.dye = r.num(NUM.colour)),
        () => (p.takes = r.num(NUM.colour)),
        () => (p.cannon = { power: r.num(NUM.cannonPower), fuse: r.num(NUM.cannonFuse) }),
        () => (p.planet = { reach: r.num(NUM.planetReach), pull: r.num(NUM.planetPull) }),
        () => (p.cable = { to: readVec(r) }),
        () => (p.hangs = r.num(NUM.hangs)),
        () => (p.soars = { lift: r.num(NUM.lift), cools: r.num(NUM.cools) }),
        () => (p.whirl = { to: r.num(NUM.x), speed: r.num(NUM.whirlSpeed), lifts: r.num(NUM.whirlLifts) }),
        () => (p.silo = { grains: r.num(NUM.grains), every: r.num(NUM.grainEvery), first: r.num(NUM.grainFirst) }),
        () => (p.key = r.num(NUM.sign)),
        () => (p.locked = r.num(NUM.sign)),
        () => (p.cage = r.num(NUM.sign)),
        () => (p.firefly = true),
        () => (p.blooms = r.pick(BLOOMS)),
        () => (p.jelly = r.num(NUM.jelly)),
        () => (p.walks = r.num(NUM.walks)),
        () => (p.bellows = { reach: r.num(NUM.bellowsReach), force: r.num(NUM.bellowsForce), left: r.pick(SIDES) === 'left' }),
        () => (p.inkDrop = r.num(NUM.inkDrop)),
        () => (p.rival = { speed: r.num(NUM.rivalSpeed), to: pieceId(r.uint()) }),
        () => (p.chute = true),
        () => (p.scarecrow = r.num(NUM.scarecrowReach)),
        () =>
          r.optional([
            () => {
              const ends = r.many(() => r.uint());
              const off = ends.filter((n) => n % 2).map((n) => pieceId((n - 1) / 2));
              p.lever = { to: ends.map((n) => pieceId(Math.floor(n / 2))), ...(off.length ? { off } : {}) };
            },
            () => (p.yoke = { to: pieceId(r.uint()), length: r.num(NUM.yokeLength), ...(r.uint() && { over: true }) }),
            () => (p.talent = r.pick([...TALENTS])),
          ]),
      ]),
  ]);
  return p;
}

function readArea(r: Reader): Rect {
  const [x, y] = readVec(r);
  return { x, y, w: r.num(NUM.area), h: r.num(NUM.area) };
}

function readCond(r: Reader): Cond {
  const tag = r.uint();
  const type = CONDS[Math.floor(tag / 2)];
  if (!type) throw new Newer();
  // A number past the last piece makes an id the validator won't find.
  const ref = () => {
    const i = r.uint();
    return NAMED[i] ?? pieceId(i - NAMED.length);
  };
  if (type === 'filled') {
    const n = r.uint();
    const c: Cond = { type, a: n % 2 ? pieceId((n - 1) / 2) : zoneId(n / 2), grains: r.num(NUM.grains) };
    return tag % 2 ? { type: 'not', cond: c } : c;
  }
  const a = ref();
  let c: Cond;
  switch (type) {
    case 'inZone': {
      const z = r.uint();
      c = { type, a, zone: z % 2 ? `${pieceId((z - 1) / 2)}.inside` : zoneId(z / 2) };
      break;
    }
    case 'above':
    case 'below':
      c = { type, a, y: r.num(NUM.y) };
      break;
    case 'tilted':
      c = { type, a, min: r.num(NUM.tilt) };
      break;
    case 'broken':
    case 'burning':
    case 'burnt':
    case 'lit':
    case 'fled':
    case 'melted':
    case 'powered':
    case 'hatched':
    case 'eaten':
    case 'struck':
    case 'grown':
    case 'spinning':
    case 'popped':
    case 'rung':
    case 'balanced':
    case 'bloomed':
    case 'woken':
    case 'unlocked':
      c = { type, a };
      break;
    case 'toppled':
      c = { type, a: a === DRAWN ? ROW : a };
      break;
    case 'dyed':
      c = { type, a, colour: r.num(NUM.colour) };
      break;
    default:
      c = { type: 'touch', a, b: ref() as Boundary };
  }
  return tag % 2 ? { type: 'not', cond: c } : c;
}

function readLevel(r: Reader): { level: LevelDef; ownGoal: boolean; ownLost: boolean } {
  const level: LevelDef = {
    id: levelId(r.uint()),
    title: r.text(),
    difficulty: 'easy',
    goal: '',
    hint: '',
    hold: r.num(NUM.hold),
    par: { time: r.num(NUM.parTime), shapes: r.num(NUM.parShapes) },
    pieces: r.many((i) => readPiece(r, i)),
    win: r.many(() => readCond(r)),
  };
  let ownGoal = false;
  let ownLost = false;
  // In the order of encodeLevel.
  r.optional([
    () => {
      ownGoal = true;
      level.goal = r.text();
    },
    () => (level.hint = r.text()),
    () => (level.ink = r.pick(INK_LIST) as InkId),
    () => (level.inks = r.many(() => r.pick(INK_LIST))),
    () => (level.inkLimit = r.num(NUM.inkLimit)),
    () => (level.pins = r.num(NUM.pins)),
    () => (level.zones = r.many((i): ZoneDef => ({ id: zoneId(i), ...readArea(r) }))),
    () => (level.noDraw = r.many(() => readArea(r))),
    () => (level.water = r.many(() => readArea(r))),
    () => (level.lose = r.many(() => readCond(r))),
    () => {
      ownLost = true;
      level.lost = r.text();
    },
    () => (level.intro = r.text()),
    () => (level.erasers = r.num(NUM.erasers)),
    () => (level.mud = r.many(() => readArea(r))),
    () => (level.dark = true),
    () => (level.season = r.pick(SEASONS)),
    () => (level.moon = true),
    () => (level.mirror = true),
    () => (level.flood = { to: r.num(NUM.floodTo), speed: r.num(NUM.floodSpeed), after: r.num(NUM.floodAfter) }),
    () => (level.stamps = r.many(() => r.pick(STAMPS))),
    () => (level.storm = { every: r.num(NUM.storm), first: r.num(NUM.storm) }),
    () => (level.upside = r.many(() => readArea(r))),
    () => (level.tilt = r.num(NUM.tip)),
    () => (level.tune = r.many(() => pieceId(r.uint()))),
    () => (level.daynight = { day: r.num(NUM.dayLasts), night: r.num(NUM.dayLasts), from: r.pick(BLOOMS) }),
    () => (level.knives = r.num(NUM.knives)),
    () => (level.whistles = r.num(NUM.whistles)),
    () => (level.fog = r.num(NUM.fog)),
    () => (level.sketch = r.many(() => ({ ink: r.pick(INK_LIST), held: r.pick(HELD), points: r.many(() => readVec(r)) }))),
    () => (level.placing = { piece: pieceId(r.uint()), ...readArea(r), star: r.many(() => readVec(r))[0] }),
    () => (level.hops = r.num(NUM.hops)),
    () => (level.swaps = r.num(NUM.swaps)),
    () => (level.frosts = r.num(NUM.frosts)),
    () => (level.scarecrows = r.num(NUM.scarecrows)),
    () => (level.pens = r.many(() => r.pick([...PEN_IDS]))),
    () => {
      const [n, stacked] = r.pick<[2 | 3, boolean]>([[2, false], [3, false], [2, true], [3, true]]);
      level.panels = { n, ...(stacked && { stacked }) };
    },
    () => (level.rewinds = r.num(NUM.rewinds)),
    () => (level.gusts = r.num(NUM.gusts)),
    () => (level.clones = r.num(NUM.clones)),
    () => (level.flips = r.num(NUM.flips)),
  ]);
  if (!r.done) throw new RangeError('left over');
  return { level, ownGoal, ownLost };
}

/** Unpack a code from anywhere at all. What comes back has been through `cleanLevel`. */
export function decodeLevel(code: string, opts: { draft?: boolean } = {}): Decoded {
  const damaged: Decoded = { ok: false, why: 'damaged' };
  // Punctuation from the sentence the link was in sometimes comes along.
  const m = /^([\w-]+)e[^\w-]*$/.exec(code.length <= MAX_CODE ? code.trim() : '');
  if (!m) return damaged;
  try {
    const bytes = fromText(m[1]);
    const body = bytes.subarray(3);
    const sum = checksum(body);
    if (bytes.length < 4 || bytes[1] !== sum[0] || bytes[2] !== sum[1]) return damaged;
    if (bytes[0] !== VERSION) return { ok: false, why: bytes[0] > VERSION ? 'newer' : 'damaged' };
    const { level: raw, ownGoal, ownLost } = readLevel(new Reader(body));
    const level = cleanLevel(raw, opts);
    if (!level) return damaged;
    if (!ownGoal) level.goal = defaultGoal(level);
    const lost = ownLost ? '' : defaultLost(level);
    if (lost) level.lost = lost;
    return { ok: true, level };
  } catch (e) {
    return e instanceof Newer ? { ok: false, why: 'newer' } : damaged;
  }
}

/**
 * Identifies the playable part of a level: everything but its wording, scenery and star targets. A level
 * stays solved for as long as this stays the same.
 */
export function rulesOf(level: LevelDef): string {
  const { intro: _intro, lost: _lost, ...rest } = level;
  return encodeLevel({ ...rest, id: levelId(0), title: '', goal: '', hint: '', par: { time: 1, shapes: 1 } });
}
