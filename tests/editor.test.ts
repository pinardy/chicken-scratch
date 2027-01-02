import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG, KINDS, kindOf } from '../src/editor/catalog';
import { MAX_CODE, decodeLevel, encodeLevel, rulesOf, seal } from '../src/editor/codec';
import { GOALS, LOSES, defaultGoal, follow, kindOfGoal, makeGoal, objects, subjects } from '../src/editor/goals';
import { dragHandle, handlesFor, pick, snapAngle } from '../src/editor/handles';
import { amend, begin, commit, redo, undo, type History } from '../src/editor/history';
import { MOST, TEXT } from '../src/editor/limits';
import { addGoal, addPiece, addRegion, allItems, changeGoal, duplicate, finish, itemAt, moveTo, patch, remove, removeGoal, resize, setPiece, snap, starter, suggestPar, wire } from '../src/editor/ops';
import { boundsOf, restingY } from '../src/editor/shapes';
import { betterThan, deleteLevel, isSolved, myLevel, myLevels, saveLevel, saveSolve } from '../src/editor/store';
import { cleanLevel, cleanText } from '../src/editor/validate';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { Cond, LevelDef, PieceDef } from '../src/game/types';
import { OLD_LINKS, OLD_LINKS_2 } from './oldFormats';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

/** Made on the day the format was settled. */
const FIRST_LINK =
  'Ae-G0gkLRG93biB5b3UgZ28KZAEDAbgXrALQD_AuBgYAwgOoFMgzBAAD4BKkDcgB8C7SBgYDAQIFBYYBDU1pbmQgdGhlIGZveC4BAfAuAKAfiCce';

/** Boards taller than the screen are for built-in levels only. */
const LINKABLE = LEVELS.filter((l) => !l.tall);

/** Small seeded generator, so a failure can be repeated. */
function dice(seed: number) {
  let a = seed;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { rnd, int: (n: number) => Math.floor(rnd() * n), of: <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] };
}

/** The level as a link would name things: pieces and zones by their place, custom levels' id and tier. */
function canonical(l: LevelDef): LevelDef {
  const names = new Map<string, string>();
  l.pieces.forEach((p, i) => names.set(p.id, `p${i}`).set(`${p.id}.inside`, `p${i}.inside`));
  l.zones?.forEach((z, i) => names.set(z.id, `z${i}`));
  const name = (id: string) => names.get(id) ?? id;
  const cond = (c: Cond): Cond => {
    if (c.type === 'not') return { type: 'not', cond: cond(c.cond) };
    if (c.type === 'touch') return { ...c, a: name(c.a), b: name(c.b) };
    if (c.type === 'inZone') return { ...c, a: name(c.a), zone: name(c.zone) };
    return { ...c, a: name(c.a) };
  };
  // Left out of the format on purpose: `chapter` and `difficulty` file a built-in level in the barn, and
  // `guide` and `pinGuide` are the drawn-on lessons of the two tutorial levels. The editor has none of them.
  // `bonus` challenges and `boss` are for built-in levels only.
  const { chapter: _c, guide: _g, pinGuide: _p, bonus: _b, boss: _d, ...rest } = l;
  return {
    ...rest,
    id: 'my:0',
    difficulty: 'easy',
    ...(l.placing && { placing: { ...l.placing, piece: name(l.placing.piece) } }),
    pieces: l.pieces.map((p) => ({
      ...p,
      id: name(p.id),
      ...(p.button?.opens ? { button: { ...p.button, opens: name(p.button.opens) } } : {}),
      ...(p.hub?.opens ? { hub: { ...p.hub, opens: name(p.hub.opens) } } : {}),
      ...(p.burrow?.to ? { burrow: { to: name(p.burrow.to) } } : {}),
      ...(p.lift?.to ? { lift: { ...p.lift, to: name(p.lift.to) } } : {}),
      ...(p.rival ? { rival: { ...p.rival, to: name(p.rival.to) } } : {}),
      ...(p.lever ? { lever: { to: p.lever.to.map(name), ...(p.lever.off && { off: p.lever.off.map(name) }) } } : {}),
      ...(p.yoke ? { yoke: { ...p.yoke, to: name(p.yoke.to) } } : {}),
    })),
    ...(l.tune ? { tune: l.tune.map(name) } : {}),
    ...(l.zones ? { zones: l.zones.map((z) => ({ ...z, id: name(z.id) })) } : {}),
    win: l.win.map(cond),
    ...(l.lose ? { lose: l.lose.map(cond) } : {}),
  };
}

const opened = (code: string, draft = false): LevelDef => {
  const d = decodeLevel(code, { draft });
  if (!d.ok) throw new Error(`did not open: ${d.why}`);
  return d.level;
};

/** Play a level for a while with some lines thrown in, checking that nothing goes off the rails. */
function survive(level: LevelDef, seconds: number): void {
  const g = new Game(level);
  g.drawShape([[1, 13], [4, 12.5]]);
  g.drawShape([[8, 13]]);
  g.start();
  for (let i = 0; i < seconds * 60; i++) g.step();
  for (const p of g.pieces) {
    const at = p.body.getPosition();
    expect(Number.isFinite(at.x) && Number.isFinite(at.y) && Number.isFinite(p.body.getAngle())).toBe(true);
  }
}

describe('link format', () => {
  it.each(LINKABLE.map((l) => [l.id, l] as const))('carries %s, and it still plays the same', (id, level) => {
    const plain = canonical(level);
    const back = opened(encodeLevel(plain));
    expect(back).toEqual(plain);
    // Bit for bit: the same script ends at the same moment with everything in the same place.
    const a = replay(level, SOLUTIONS[id]).game;
    const b = replay(back, SOLUTIONS[id]).game;
    expect(b.status).toBe('won');
    expect(b.time).toBe(a.time);
    expect(b.pieces.map((p) => [p.body.getPosition().x, p.body.getPosition().y, p.body.getAngle()])).toEqual(
      a.pieces.map((p) => [p.body.getPosition().x, p.body.getPosition().y, p.body.getAngle()]),
    );
  });

  it('carries the fields no built-in level uses yet', () => {
    const level = cleanLevel({
      ...starter(77),
      title: 'Ünïcode 🐔 “quotes”',
      hint: 'Try it.',
      intro: 'Hello.',
      inks: ['normal', 'ice', 'balloon'],
      inkLimit: 12.5,
      pins: 2,
      water: [{ x: 2, y: 0, w: 5, h: 1.5 }],
      pieces: [
        ...starter(77).pieces,
        { id: 'e', shape: { kind: 'ball', r: 0.35 }, x: 1, y: 8, skin: 'egg', fragile: 4.5, bounce: 0.3 },
        { id: 'f', shape: { kind: 'fox', w: 1.5 }, x: 7, y: 0.5, faces: 'left', fixed: true },
        { id: 's', shape: { kind: 'plank', w: 4, h: 0.2 }, x: 5, y: 3, pivot: [4, 3], pivotLimit: 12.5 },
        { id: 'm', shape: { kind: 'box', w: 1, h: 0.6 }, x: 9, y: 9, magnet: { reach: 4, pull: -12.5 } },
        { id: 'i', shape: { kind: 'cup', w: 1.4, h: 1.2, t: 0.1 }, x: 8, y: 6, metal: true },
        { id: 'b1', shape: { kind: 'box', w: 1, h: 0.2 }, x: 2, y: 0.1, button: { opens: 'g', load: 2.5, stays: true } },
        { id: 'b2', shape: { kind: 'box', w: 1, h: 0.2 }, x: 3.5, y: 0.1, button: {} },
        { id: 'g', shape: { kind: 'box', w: 0.3, h: 3 }, x: 6, y: 1.5, gate: { to: [6, 4.5] } },
        { id: 'c', shape: { kind: 'box', w: 1, h: 1 }, x: 8, y: 0.5, breaks: 4 },
      ],
      lose: [{ type: 'below', a: 'e', y: 1 }],
      lost: 'Oh no.',
    })!;
    expect(level.inks).toEqual(['normal', 'ice', 'balloon']);
    expect(opened(encodeLevel(level))).toEqual({ ...canonical(level), id: 'my:77' });
  });

  it('keeps typical links short enough for any chat app', () => {
    const sizes = LINKABLE.map((l) => encodeLevel(canonical(l)).length).sort((a, b) => a - b);
    expect(sizes[Math.floor(sizes.length / 2)]).toBeLessThan(420);
    expect(sizes.at(-1)!).toBeLessThan(700);
    expect(encodeLevel(starter(1)).length).toBeLessThan(90);
    // A trailing "-" or "_" would be left out of the link by some of them.
    for (const l of LINKABLE) expect(encodeLevel(canonical(l))).toMatch(/^[\w-]*[a-z]$/);
  });

  it('fits the biggest level there can be', () => {
    const corners = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * 2.123, Math.sin((i * Math.PI) / 4) * 2.123]);
    const level = cleanLevel({
      title: '🐔'.repeat(99), goal: '🐔'.repeat(999), hint: '🐔'.repeat(999), intro: '🐔'.repeat(999), lost: '🐔'.repeat(999),
      pieces: Array.from({ length: MOST.pieces }, (_, i) => ({
        id: `x${i}`, shape: { kind: 'poly', points: corners }, x: 9.999, y: 13.999, angle: 179.9, skin: 'hay', density: 9.99, friction: 1.999,
        bounce: 0.89, pivot: [9.998, 13.998], pivotLimit: 179.9, pivotFriction: 49.99, fragile: 19.9,
      })),
      zones: Array.from({ length: MOST.zones }, (_, i) => ({ id: `z${i}`, x: 9.999, y: 9.999, w: 9.999, h: 9.999 })),
      noDraw: Array.from({ length: MOST.wire }, () => ({ x: 1, y: 1, w: 9, h: 9 })),
      win: Array.from({ length: MOST.goals }, () => ({ type: 'touch', a: 'x39', b: 'x38' })),
      hold: 29.9, par: { time: 299.9, shapes: 50 },
    })!;
    const code = encodeLevel(level);
    expect(code.length).toBeLessThan(MAX_CODE);
    expect(opened(code).pieces).toHaveLength(MOST.pieces);
  });

  it('reads the very first links ever made', () => {
    // Frozen. If this fails, links people have already sent have stopped working: see the note in codec.ts.
    expect(opened(FIRST_LINK)).toEqual({
      ...starter(1234),
      title: 'Down you go',
      hint: 'Mind the fox.',
      ink: 'bouncy',
      noDraw: [{ x: 6, y: 0, w: 4, h: 5 }],
      goal: 'Put the hen in the basket. No drawing behind the chicken wire.',
    });
  });

  it('turns down damaged links, and says when a link is from a newer game', () => {
    const code = encodeLevel(starter(5));
    expect(decodeLevel(code).ok).toBe(true);
    // Pasted with the punctuation around it.
    expect(decodeLevel(` ${code}).`).ok).toBe(true);
    for (let i = 0; i < code.length; i++) expect(decodeLevel(code.slice(0, i)).ok, `cut at ${i}`).toBe(false);
    for (let i = 0; i < code.length - 1; i++) {
      const other = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
      // The last letter has bits to spare, so changing it may change nothing.
      const d = decodeLevel(other);
      if (d.ok) expect(d.level, `letter ${i}`).toEqual(starter(5));
    }
    for (const junk of ['', 'e', '%%%', 'x'.repeat(1e6), 'null', '<script>', '[]', '-e']) {
      expect(decodeLevel(junk)).toEqual({ ok: false, why: 'damaged' });
    }
    expect(decodeLevel(seal([1, 2, 3], 2))).toEqual({ ok: false, why: 'newer' });
    // No title, no hold..., no pieces, no goals, and then a flag from the future.
    expect(decodeLevel(seal([0, 0, 0, 10, 1, 0, 0, 0x80, 0x80, 0x80, 0x80, 0x80, 0x20]))).toEqual({ ok: false, why: 'newer' });
    // The same without it is readable, but there is no way to win.
    expect(decodeLevel(seal([0, 0, 0, 10, 1, 0, 0, 0]))).toEqual({ ok: false, why: 'damaged' });
    expect(decodeLevel(seal([0, 0, 0, 10, 1, 0, 0, 0]), { draft: true }).ok).toBe(true);
  });

  it('carries slingshots, scissors, snow, carts, lamps and the night', () => {
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      pieces: [
        { id: 'p0', shape: { kind: 'box', w: 1.4, h: 1.6 }, x: 1.5, y: 0.8, fixed: true, sling: 12.5 },
        { id: 'p1', shape: { kind: 'box', w: 1.8, h: 0.8 }, x: 4, y: 6, angle: 90, fixed: true, snips: { every: 2, first: 0.5 } },
        { id: 'p2', shape: { kind: 'ball', r: 0.3 }, x: 5, y: 9, density: 0.5, skin: 'snow' },
        { id: 'p3', shape: { kind: 'cart', w: 2.4, h: 1.5 }, x: 7, y: 0.75, density: 0.5 },
        { id: 'p4', shape: { kind: 'box', w: 0.5, h: 0.7 }, x: 8, y: 0.35, density: 0.6, lamp: 3 },
        { id: 'p5', shape: { kind: 'box', w: 3, h: 0.3 }, x: 5, y: 8, fixed: true, coat: 'snow' },
        { id: 'p6', shape: { kind: 'fox', w: 2.4 }, x: 3, y: 0.8, fixed: true, patrol: { to: 5, speed: 1 }, cunning: true, nerve: 3 },
        { id: 'p7', shape: { kind: 'ball', r: 0.45 }, x: 7, y: 2, skin: 'hen' },
      ],
      mud: [{ x: 2, y: 0, w: 3, h: 0.5 }],
      dark: true,
      season: 'winter',
      win: [{ type: 'fled', a: 'p6' }, { type: 'lit', a: 'p7' }, { type: 'inZone', a: 'p7', zone: 'p3.inside' }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
  });

  it('carries lifts, rockets, things that break, animals, floods, stamps, mirrors and the moon', () => {
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      pieces: [
        { id: 'p0', shape: { kind: 'box', w: 2, h: 0.25 }, x: 2, y: 4, density: 0.5, lift: { top: 11, to: 'p1' } },
        { id: 'p1', shape: { kind: 'box', w: 2, h: 0.25 }, x: 7, y: 6, lift: { top: 12, to: 'p0' } },
        { id: 'p2', shape: { kind: 'box', w: 0.4, h: 1.1 }, x: 5, y: 0.55, density: 0.6, rocket: { push: 25, lasts: 1.5 } },
        { id: 'p3', shape: { kind: 'box', w: 0.2, h: 2 }, x: 8, y: 1, fixed: true, skin: 'glass', breaks: 4 },
        { id: 'p4', shape: { kind: 'box', w: 3, h: 0.15 }, x: 5, y: 8, fixed: true, skin: 'plank', snaps: 5 },
        { id: 'p5', shape: { kind: 'box', w: 1, h: 1 }, x: 9, y: 9, density: 0.9, melts: 3 },
        { id: 'p6', shape: { kind: 'goat', w: 1.6 }, x: 3, y: 0.68, fixed: true, butts: 8, faces: 'left' },
        { id: 'p7', shape: { kind: 'crow', w: 1 }, x: 8, y: 11, fixed: true, drops: [2, 9] },
      ],
      ink: 'vanish',
      moon: true,
      mirror: true,
      flood: { to: 9, speed: 0.25, after: 4 },
      stamps: ['stick', 'bowl', 'stick'],
      win: [{ type: 'broken', a: 'p3' }, { type: 'broken', a: 'p4' }, { type: 'melted', a: 'p5' }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    // A rope with nothing on its other end is no use to anyone.
    expect(cleanLevel({ ...level, pieces: level.pieces.map((p) => (p.id === 'p1' ? { ...p, lift: { top: 12 } } : p)) })).toBeNull();
  });

  it('carries circuits, storms, upside-down zones, mushrooms, one-way things, hatching eggs, bees, moles, pigs and tilting', () => {
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      pieces: [
        { id: 'p0', shape: { kind: 'box', w: 1.2, h: 0.7 }, x: 1, y: 0.35, fixed: true, battery: true },
        { id: 'p1', shape: { kind: 'box', w: 0.6, h: 0.8 }, x: 5, y: 8, bulb: 3 },
        { id: 'p2', shape: { kind: 'mill', r: 1.5, sails: 4 }, x: 8, y: 9, fixed: true, turn: 60, wired: true },
        { id: 'p3', shape: { kind: 'box', w: 0.2, h: 3 }, x: 9, y: 1.5, fixed: true, rod: true },
        { id: 'p4', shape: { kind: 'box', w: 1.6, h: 1 }, x: 3, y: 0.5, fixed: true, mushroom: 'grow' },
        { id: 'p5', shape: { kind: 'box', w: 3, h: 0.2 }, x: 5, y: 5, angle: 90, fixed: true, oneway: true },
        { id: 'p6', shape: { kind: 'mill', r: 1.2, sails: 4 }, x: 2, y: 10, fixed: true, ratchet: 'right' },
        { id: 'p7', shape: { kind: 'ball', r: 0.35 }, x: 7, y: 0.35, skin: 'egg', fragile: 5, hatches: 3 },
        { id: 'p8', shape: { kind: 'box', w: 0.9, h: 1.1 }, x: 4, y: 11, fixed: true, bees: 5 },
        { id: 'p9', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 6, y: 0.25, fixed: true, mole: { every: 3, first: 1.5, kick: 8 } },
        { id: 'p10', shape: { kind: 'pig', w: 1.6 }, x: 8, y: 0.48, density: 1, trots: 1.2, faces: 'left' },
        { id: 'p11', shape: { kind: 'star', r: 0.45 }, x: 9, y: 4 },
      ],
      ink: 'copper',
      storm: { every: 5, first: 8 },
      upside: [{ x: 1, y: 2, w: 3, h: 4 }],
      tilt: 20,
      win: [{ type: 'powered', a: 'p1' }, { type: 'hatched', a: 'p7' }, { type: 'struck', a: 'p3' }],
      lose: [{ type: 'eaten', a: 'p11' }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
  });

  it('carries vines, watering cans, hubs, geysers, popcorn, sheepdogs, sheep, bells and tunes', () => {
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      pieces: [
        { id: 'p0', shape: { kind: 'box', w: 0.9, h: 0.7 }, x: 1, y: 0.35, fixed: true, vine: 5.5 },
        { id: 'p1', shape: { kind: 'box', w: 1.1, h: 0.8 }, x: 5, y: 8, density: 0.6, pours: 3 },
        { id: 'p2', shape: { kind: 'box', w: 0.6, h: 0.6 }, x: 8, y: 9, fixed: true, hub: { turn: -60, opens: 'p4' } },
        { id: 'p3', shape: { kind: 'box', w: 0.6, h: 0.6 }, x: 6, y: 9, fixed: true, hub: { turn: 0 } },
        { id: 'p4', shape: { kind: 'box', w: 0.4, h: 2 }, x: 3, y: 1, fixed: true, gate: { to: [3, 3.1] } },
        { id: 'p5', shape: { kind: 'box', w: 1.2, h: 0.4 }, x: 5, y: 0.2, fixed: true, geyser: { every: 4, first: 1.5, lasts: 1.5, high: 5 } },
        { id: 'p6', shape: { kind: 'ball', r: 0.25 }, x: 2, y: 5, skin: 'kernel', density: 0.8, pops: 2 },
        { id: 'p7', shape: { kind: 'dog', w: 1.3 }, x: 7, y: 0.455, density: 1, herds: 2.5, faces: 'left' },
        { id: 'p8', shape: { kind: 'sheep', w: 1.3 }, x: 9, y: 0.455, density: 0.8, shies: 2 },
        { id: 'p9', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 4, y: 11, fixed: true, bell: 1 },
        { id: 'p10', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 6, y: 11, fixed: true, bell: 8 },
      ],
      ink: 'elastic',
      tune: ['p10', 'p9', 'p10'],
      win: [{ type: 'grown', a: 'p0' }, { type: 'spinning', a: 'p3' }, { type: 'popped', a: 'p6' }, { type: 'rung', a: 'p9' }, { type: 'rung', a: 'p10' }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    // The tune goes on without a bell that is taken away.
    expect(remove(level, 'p9').level.tune).toEqual(['p10', 'p10']);
    expect(cleanLevel({ ...level, tune: ['p1'] })).toBeNull();
  });

  it('carries scales, spotlights, buds and tractors', () => {
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      pieces: [
        { id: 'p0', shape: { kind: 'box', w: 0.4, h: 1.6 }, x: 3, y: 0.8, fixed: true, scale: { arm: 2.5, drop: 1.2 } },
        { id: 'p1', shape: { kind: 'box', w: 0.7, h: 0.7 }, x: 1, y: 6, angle: -90, fixed: true, beam: 24 },
        { id: 'p2', shape: { kind: 'box', w: 0.7, h: 0.7 }, x: 8, y: 9, fixed: true, bud: 0.5 },
        { id: 'p3', shape: { kind: 'tractor', w: 2.4 }, x: 7, y: 0.36, density: 1, drives: -120 },
        { id: 'p4', shape: { kind: 'tractor', w: 1.6 }, x: 7, y: 3 },
      ],
      win: [{ type: 'balanced', a: 'p0' }, { type: 'bloomed', a: 'p2' }, { type: 'not', cond: { type: 'balanced', a: 'p0' } }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    // Each of them is one thing only, and nailed down. A tractor never is.
    const one = (more: object) => cleanLevel({ ...level, pieces: [{ ...level.pieces[0], ...more }], win: [{ type: 'above', a: 'p0', y: 1 }] })!.pieces[0];
    expect(one({ fixed: false, beam: 20, bud: 2, drives: 90 })).toEqual(level.pieces[0]);
    expect(one({ scale: undefined, beam: 20, bud: 2 })).toMatchObject({ fixed: true, beam: 20 });
    expect(one({ bell: 3 }).scale).toBeUndefined();
    expect(one({ shape: { kind: 'tractor', w: 9 }, fixed: true, drives: 500 })).toEqual({ id: 'p0', shape: { kind: 'tractor', w: 4 }, x: 3, y: 0.8, drives: 360 });
    // A goal has to be about the right kind of thing.
    expect(cleanLevel({ ...level, win: [{ type: 'balanced', a: 'p2' }] })).toBeNull();
    expect(cleanLevel({ ...level, win: [{ type: 'bloomed', a: 'p1' }] })).toBeNull();
    expect(cleanLevel({ ...level, pieces: [...level.pieces, { ...level.pieces[3], id: 'p5' }] })).toBeNull();
  });

  it('carries sleeping dogs, bubble wands, paint, dominoes, cannons and planets', () => {
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      pieces: [
        { id: 'p0', shape: { kind: 'dog', w: 1.3 }, x: 7, y: 0.455, density: 1, naps: 4.5, faces: 'left' },
        { id: 'p1', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 1, y: 0.4, angle: 15, fixed: true, wand: { every: 3, first: 1.5, size: 0.65 } },
        { id: 'p2', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 2, y: 0.4, fixed: true, wand: { every: 0.5, size: 1.2 } },
        { id: 'p3', shape: { kind: 'box', w: 1.2, h: 0.6 }, x: 5, y: 9, fixed: true, dye: 4 },
        { id: 'p4', shape: { kind: 'cup', w: 2.4, h: 1.7, t: 0.2 }, x: 4, y: 0.85, fixed: true, skin: 'basket', takes: 4 },
        { id: 'p5', shape: { kind: 'box', w: 0.25, h: 1.2 }, x: 6, y: 0.6, skin: 'domino', density: 1 },
        { id: 'p6', shape: { kind: 'box', w: 1.6, h: 0.9 }, x: 1, y: 5, angle: 45, fixed: true, cannon: { power: 12.5, fuse: 0.3 } },
        { id: 'p7', shape: { kind: 'ball', r: 0.8 }, x: 8, y: 9, fixed: true, planet: { reach: 4.5, pull: 20 } },
      ],
      win: [{ type: 'woken', a: 'p0' }, { type: 'dyed', a: 'p5', colour: 4 }, { type: 'tilted', a: 'p5', min: 60 }],
      lose: [{ type: 'not', cond: { type: 'dyed', a: 'p5', colour: 1 } }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    survive(level, 4);
    const one = (i: number, more: object) => cleanLevel({ ...level, pieces: [{ ...level.pieces[i], ...more }], win: [{ type: 'above', a: `p${i}`, y: 1 }], lose: [] })!.pieces[0];
    // A dog with work to do is awake. Each of the others is one thing only, and nailed down.
    expect(one(0, { herds: 2 })).not.toHaveProperty('naps');
    expect(one(0, { naps: undefined })).toMatchObject({ herds: 2.5 });
    expect(one(1, { fixed: false, dye: 2, cannon: { power: 5, fuse: 1 } })).toEqual(level.pieces[1]);
    expect(one(1, { bud: 2 })).not.toHaveProperty('wand');
    expect(one(3, { fixed: false, cannon: { power: 5, fuse: 1 }, skin: 'domino' })).toEqual(level.pieces[3]);
    expect(one(7, { fixed: false, skin: 'hen', metal: true, fire: true, pivot: [1, 1] })).toEqual(level.pieces[7]);
    expect(one(6, { cannon: { power: 99, fuse: 0 } })).toMatchObject({ cannon: { power: 30, fuse: 0.3 } });
    // Only what can move is a domino, and iron takes no paint.
    expect(one(5, { fixed: true })).not.toHaveProperty('skin');
    expect(one(5, { breaks: 5 })).not.toHaveProperty('skin');
    expect(one(4, { fixed: false, metal: true })).not.toHaveProperty('takes');
    // A goal has to be about the right kind of thing.
    expect(cleanLevel({ ...level, win: [{ type: 'woken', a: 'p5' }] })).toBeNull();
    expect(cleanLevel({ ...level, win: [{ type: 'dyed', a: 'p3', colour: 1 }] })).toBeNull();
    expect(cleanLevel({ ...level, win: [{ type: 'dyed', a: 'p5' }] })).toBeNull();
    const dominoes = (n: number) => cleanLevel({ ...level, win: [level.win[2]], lose: [], pieces: Array.from({ length: n }, (_, i) => ({ ...level.pieces[5], id: `p${i}` })) });
    expect(dominoes(MOST.dominoes)).not.toBeNull();
    expect(dominoes(MOST.dominoes + 1)).toBeNull();
  });

  it('puts goals about paint, dominoes and a sleeping dog into words', () => {
    let l: LevelDef = { ...starter(4), win: [], goal: '' };
    for (const k of ['sleeper', 'dyer', 'domino', 'domino', 'domino'] as const) l = finish(l, addPiece(l, k)!.level);
    const [dog, pot, ...tiles] = l.pieces.slice(-5).map((p) => p.id);
    const paint = finish(l, { ...l, win: [makeGoal(l, 'dye', 'p1')!], lose: [makeGoal(l, 'wake')!] });
    expect(paint).toMatchObject({ win: [{ type: 'dyed', a: 'p1', colour: 1 }], goal: 'Paint the hen red.', lose: [{ type: 'woken', a: dog }], lost: 'The sleeping dog woke up.' });
    // Without a pot of that colour nobody could win.
    expect(remove(paint, pot).level.win).toEqual([]);
    const tip = (ids: string[]) => finish(l, { ...l, win: ids.map((id) => makeGoal(l, 'tip', id)!) }).goal;
    expect([tip(tiles), tip([tiles[2]])]).toEqual(['Topple the dominoes.', 'Topple one of the dominoes.']);
  });

  it('carries zip lines, balloons, whirlwinds, grain, keys, day and night, jelly and glider ink', () => {
    const box = (w: number, h: number) => ({ kind: 'box' as const, w, h });
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      ink: 'glider',
      daynight: { day: 6.5, night: 1, from: 'night' },
      zones: [{ id: 'z0', x: 8, y: 1, w: 2, h: 2 }],
      pieces: [
        { id: 'p0', shape: box(0.3, 3), x: 1, y: 1.5, fixed: true, cable: { to: [9.123, 0.5] } },
        { id: 'p1', shape: { kind: 'cup', w: 1.6, h: 1, t: 0.12 }, x: 3, y: 6, hangs: 0.7 },
        { id: 'p2', shape: { kind: 'cup', w: 1.6, h: 1, t: 0.12 }, x: 6, y: 0.5, density: 0.4, soars: { lift: 3.5, cools: 0 } },
        { id: 'p3', shape: box(1.6, 4), x: 4, y: 2, fixed: true, whirl: { to: 7.25, speed: 0.35, lifts: 4.5 } },
        { id: 'p4', shape: box(1.4, 2), x: 5, y: 12, angle: 30, fixed: true, silo: { grains: 60, every: 0.05, first: 2.5 } },
        { id: 'p5', shape: box(1.4, 2), x: 8, y: 12, fixed: true, silo: { grains: 1, every: 5 } },
        { id: 'p6', shape: box(1.4, 0.5), x: 2, y: 0.25, fixed: true, button: { opens: 'p5', load: 1.5 } },
        { id: 'p7', shape: { kind: 'ball', r: 0.3 }, x: 2, y: 9, key: 4 },
        { id: 'p8', shape: box(1, 0.5), x: 3, y: 9, metal: undefined, key: 1 },
        { id: 'p9', shape: box(0.4, 2), x: 9, y: 5, fixed: true, locked: 4 },
        { id: 'p10', shape: box(1.8, 1.8), x: 7, y: 5, fixed: true, cage: 1 },
        { id: 'p11', shape: { kind: 'ball', r: 0.25 }, x: 5, y: 8, fixed: true, firefly: true },
        { id: 'p12', shape: box(1.6, 0.4), x: 1, y: 8, fixed: true, blooms: 'day' },
        { id: 'p13', shape: box(1.6, 0.4), x: 1, y: 11, fixed: true, blooms: 'night' },
        { id: 'p14', shape: box(1.6, 1), x: 5, y: 4.5, density: 1, jelly: 7.5 },
      ],
      win: [{ type: 'filled', a: 'p1', grains: 12 }, { type: 'filled', a: 'z0', grains: 1 }, { type: 'unlocked', a: 'p9' }],
      lose: [{ type: 'not', cond: { type: 'filled', a: 'z0', grains: 60 } }, { type: 'not', cond: { type: 'unlocked', a: 'p10' } }],
    };
    delete level.pieces[8].metal;
    expect(opened(encodeLevel(level))).toEqual(level);
    survive(level, 4);
    const day: LevelDef = { ...level, daynight: { day: 30, night: 2 } };
    expect(opened(encodeLevel(day))).toEqual(day);
    const one = (i: number, more: object) => cleanLevel({ ...level, pieces: [{ ...level.pieces[i], ...more }], win: [{ type: 'above', a: `p${i}`, y: 1 }], lose: [] })!.pieces[0];
    // Each of these is one thing only, and nailed down.
    expect(one(0, { fixed: false, angle: 20, whirl: { to: 1, speed: 1, lifts: 1 }, cage: 2 })).toEqual(level.pieces[0]);
    expect(one(3, { fixed: false, angle: 20, silo: { grains: 1, every: 1 } })).toEqual(level.pieces[3]);
    expect(one(5, { fixed: false, locked: 1, silo: { grains: 1, every: 5, first: 0 } })).toEqual(level.pieces[5]);
    expect(one(9, { fixed: false, cage: 1, blooms: 'day', key: 2 })).toEqual(level.pieces[9]);
    expect(one(10, { cannon: { power: 5, fuse: 1 } })).not.toHaveProperty('cage');
    expect(one(11, { fixed: false, skin: 'hen', metal: true, fire: true, key: 1, pivot: [1, 1] })).toEqual(level.pieces[11]);
    expect(one(12, { blooms: 'noon' })).not.toHaveProperty('blooms');
    // And these can move.
    for (const [i, key] of [[1, 'hangs'], [2, 'soars'], [7, 'key'], [8, 'key'], [14, 'jelly']] as const) {
      expect(one(i, {}), key).toHaveProperty(key);
      expect(one(i, { fixed: true }), key).not.toHaveProperty(key);
      expect(one(i, { pivot: [1, 1] }), key).not.toHaveProperty(key);
    }
    expect(one(1, { soars: { lift: 1, cools: 1 } })).toEqual(level.pieces[1]);
    expect(one(1, { takes: 2 })).not.toHaveProperty('hangs');
    expect(one(7, { skin: 'chick', follows: 1 })).toEqual(level.pieces[7]);
    expect(one(7, { fire: true })).not.toHaveProperty('key');
    expect(one(14, { skin: 'domino' })).toEqual(level.pieces[14]);
    expect(one(14, { key: 9 })).toMatchObject({ key: 4 });
    // A goal has to be about the right kind of thing.
    const wins = (c: object) => cleanLevel({ ...level, win: [c] });
    expect(wins({ type: 'filled', a: 'p9', grains: 3 })).toBeNull();
    expect(wins({ type: 'filled', a: 'p1' })).toBeNull();
    expect(wins({ type: 'unlocked', a: 'p7' })).toBeNull();
    expect(wins({ type: 'filled', a: 'p1', grains: 99 })!.win).toEqual([{ type: 'filled', a: 'p1', grains: 60 }]);
    // Buttons can work a silo, but not a cage.
    expect(cleanLevel({ ...level, pieces: level.pieces.map((p) => (p.button ? { ...p, button: { opens: 'p10' } } : p)) })).toBeNull();
    const many = (i: number, n: number) => cleanLevel({ ...level, win: [{ type: 'above', a: 'p0', y: 1 }], lose: [], pieces: Array.from({ length: n }, (_, k) => ({ ...level.pieces[i], id: `p${k}` })) });
    const most = [[0, MOST.cables], [1, MOST.gondolas], [2, MOST.airships], [3, MOST.whirls], [4, MOST.silos], [7, MOST.keys], [9, MOST.doors], [10, MOST.cages], [11, MOST.fireflies], [12, MOST.blooms], [14, MOST.jellies]];
    for (const [i, n] of most) expect([many(i, n) !== null, many(i, n + 1)], `p${i}`).toEqual([true, null]);
  });

  it('carries sleepwalkers, bellows, ink drops, echo ink, the knife, the whistle, fog, and where to start', () => {
    const box = (w: number, h: number) => ({ kind: 'box' as const, w, h });
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      inks: ['normal', 'echo'],
      inkLimit: 4.5,
      knives: 9,
      whistles: 1,
      sketch: [{ points: [[1, 2], [3.125, 2], [4, 13.5]], ink: 'echo' }, { points: [[5, 5]] }],
      placing: { piece: 'p1', x: 0.5, y: 6, w: 3.25, h: 0.3 },
      pieces: [
        { id: 'p0', shape: { kind: 'ball', r: 0.45 }, x: 1, y: 1, walks: -2 },
        { id: 'p1', shape: { kind: 'ball', r: 0.45 }, x: 3, y: 6, skin: 'hen', density: 0.4, walks: 0.7 },
        { id: 'p2', shape: box(1.6, 0.7), x: 5, y: 2, fixed: true, bellows: { reach: 7.5, force: 39.9 } },
        { id: 'p3', shape: box(1.6, 0.7), x: 8, y: 2, angle: -30, fixed: true, bellows: { reach: 1, force: 1, left: true } },
        { id: 'p4', shape: { kind: 'ball', r: 0.25 }, x: 5, y: 8, fixed: true, inkDrop: 0.5 },
        { id: 'p5', shape: { kind: 'ball', r: 0.3 }, x: 7, y: 8, fixed: true, inkDrop: 10 },
      ],
      win: [{ type: 'above', a: 'p0', y: 1 }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    survive(level, 4);
    const { inks: _, ...plain } = level;
    expect(opened(encodeLevel({ ...plain, ink: 'echo' }))).toEqual({ ...plain, ink: 'echo' });
    // Each by itself, so that none leans on another.
    const { knives, whistles, sketch, placing, ...bare } = level;
    for (const one of [{ knives }, { whistles }, { fog: 12.5 }, { sketch }, { placing }]) expect(opened(encodeLevel({ ...bare, ...one }))).toEqual({ ...bare, ...one });
    // Whoever is to be put somewhere has to be seen.
    expect(cleanLevel({ ...level, fog: 12.5 })).toEqual(level);

    const one = (i: number, more: object) => cleanLevel({ ...bare, pieces: [{ ...level.pieces[i], ...more, id: 'p0' }] })!.pieces[0];
    const own = (i: number) => ({ ...level.pieces[i], id: 'p0' });
    // Only a hen who is free to go walks in her sleep, and never on the spot.
    for (const no of [{ walks: 0 }, { walks: 0.04 }, { fixed: true }, { skin: 'chick' }, { skin: 'egg' }, { skin: 'kernel' }, { fragile: 5 }, { metal: true }, { fire: true }, { key: 1 }, { pivot: [1, 1] }]) expect(one(0, no), JSON.stringify(no)).not.toHaveProperty('walks');
    expect(one(0, { walks: 9 })).toMatchObject({ walks: 2 });
    // The others are one thing only, and nailed down.
    expect(one(2, { fixed: false, burns: 3, coat: 'ice', metal: true })).toEqual(own(2));
    expect(one(2, { cage: 1 })).not.toHaveProperty('bellows');
    expect(one(3, { bellows: { reach: 99, force: 99, left: 'yes' } }).bellows).toEqual({ reach: 8, force: 40 });
    expect(one(4, { fixed: false, skin: 'hen', metal: true, fire: true, key: 1, walks: 1, pivot: [1, 1] })).toEqual(own(4));
    expect(one(4, { firefly: true })).not.toHaveProperty('inkDrop');
    // Drops of ink are for where it can run out.
    const { inkLimit: __, ...endless } = level;
    expect(cleanLevel(endless)).toBeNull();
    expect(cleanLevel({ ...level, stamps: ['dot'] })).toBeNull();
    // Only what can move can be put somewhere, and a line has points.
    for (const piece of ['p2', 'p4', 'p9']) expect(cleanLevel({ ...level, placing: { ...placing, piece } }), piece).toBeNull();
    expect(cleanLevel({ ...level, sketch: [{ points: [] }] })).toBeNull();
    expect(cleanLevel({ ...level, sketch: [{ points: [[1, 1]], ink: 'soot' }] })).toBeNull();
    expect(cleanLevel({ ...level, sketch: Array(MOST.sketch + 1).fill({ points: [[1, 1]] }) })).toBeNull();
    expect(cleanLevel({ ...level, sketch: [{ points: Array(MOST.sketchPoints + 1).fill([1, 1]) }] })).toBeNull();
    expect(cleanLevel({ ...bare, knives: 99, whistles: 0, fog: 99 })).toMatchObject({ knives: 9, whistles: 1, fog: 20 });
    const many = (i: number, n: number) => cleanLevel({ ...bare, pieces: Array.from({ length: n }, (_, k) => ({ ...level.pieces[i], id: `p${k}` })) });
    for (const [i, n] of [[0, MOST.walkers], [2, MOST.bellows], [4, MOST.inkDrops]]) expect([many(i, n) !== null, many(i, n + 1)], `p${i}`).toEqual([true, null]);
  });

  it('opens links from before the ten came exactly as it did then, and writes them the same', () => {
    for (const [code, level] of [...OLD_LINKS, ...OLD_LINKS_2]) {
      expect(opened(code), level.title).toEqual(level);
      expect(encodeLevel(opened(code)), level.title).toBe(code);
    }
  });

  it('carries hops, swaps, frosts, scarecrows, pens, boards side by side, magnet and growing ink, roosters and parachutes', () => {
    const box = (w: number, h: number) => ({ kind: 'box' as const, w, h });
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      inks: ['normal', 'magnet', 'sprout'],
      hops: 9,
      swaps: 1,
      frosts: 2,
      scarecrows: 4,
      pens: ['thin', 'normal', 'thick'],
      panels: { n: 3, stacked: true },
      pieces: [
        { id: 'p0', shape: { kind: 'ball', r: 0.45 }, x: 1, y: 1, skin: 'hen', chute: true },
        { id: 'p1', shape: { kind: 'ball', r: 0.45 }, x: 3, y: 1, skin: 'hen', rival: { speed: 0.8, to: 'p3' } },
        { id: 'p2', shape: { kind: 'ball', r: 0.5 }, x: 5, y: 1, density: 2, rival: { speed: 3, to: 'p0' } },
        { id: 'p3', shape: { kind: 'star', r: 0.4 }, x: 8, y: 1 },
        { id: 'p4', shape: box(0.5, 1.6), x: 6, y: 0.8, fixed: true, scarecrow: 2.5 },
        { id: 'p5', shape: box(0.5, 1.6), x: 9, y: 4, angle: 15, fixed: true, scarecrow: 6 },
        { id: 'p6', shape: box(1, 1), x: 2, y: 6, chute: true },
        { id: 'p7', shape: { kind: 'ball', r: 0.3 }, x: 4, y: 6, skin: 'egg', chute: true },
      ],
      win: [{ type: 'above', a: 'p0', y: 1 }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    expect(cleanLevel(level)).toEqual(level);
    survive(level, 4);
    const { inks: _, ...plain } = level;
    for (const ink of ['magnet', 'sprout'] as const) expect(opened(encodeLevel({ ...plain, ink }))).toEqual({ ...plain, ink });
    // Each by itself, so that none leans on another.
    const { hops, swaps, frosts, scarecrows, pens, panels, ...bare } = level;
    for (const one of [{ hops }, { swaps }, { frosts }, { scarecrows }, { pens }, { pens: ['thick' as const] }, { panels }, { panels: { n: 2 as const } }, { panels: { n: 3 as const } }, { panels: { n: 2 as const, stacked: true } }]) {
      expect(opened(encodeLevel({ ...bare, ...one })), JSON.stringify(one)).toEqual({ ...bare, ...one });
    }
    expect(cleanLevel({ ...bare, hops: 99, swaps: 0, frosts: 99, scarecrows: 99 })).toMatchObject({ hops: 9, swaps: 1, frosts: 9, scarecrows: 4 });
    for (const no of [{ pens: ['fat'] }, { pens: ['thin', 'thin'] }, { pens: ['thin', 'normal', 'thick', 'thin'] }, { pens: 'thin' }, { panels: { n: 4 } }, { panels: {} }, { panels: 2 }]) expect(cleanLevel({ ...bare, ...no }), JSON.stringify(no)).toBeNull();
    expect(cleanLevel({ ...bare, pens: [] })).toEqual(bare);
    expect(cleanLevel({ ...bare, panels: { n: 2, stacked: 'yes' } })).toEqual({ ...bare, panels: { n: 2 } });

    const one = (i: number, more: object) => cleanLevel({ ...bare, pieces: bare.pieces.map((p, k) => (k === i ? { ...p, ...more } : p)) })?.pieces[i];
    // A rooster is a loose bird and nothing else, and he has somewhere to go.
    for (const no of [{ fixed: true }, { skin: 'chick' }, { skin: 'egg' }, { metal: true }, { fire: true }, { fragile: 5 }, { key: 1 }, { pivot: [3, 1] }, { walks: 1 }]) expect(one(1, no), JSON.stringify(no)).not.toHaveProperty('rival');
    expect(one(1, { rival: { speed: 99, to: 'p3' } })).toMatchObject({ rival: { speed: 3, to: 'p3' } });
    for (const to of ['p1', 'p9', 7, undefined]) expect(one(1, { rival: { speed: 1, to } }), String(to)).toBeUndefined();
    expect(one(1, { chute: true })).not.toHaveProperty('chute');
    // A parachute is for what is loose.
    for (const no of [{ fixed: true }, { pivot: [2, 6] }, { chute: 'yes' }]) expect(one(6, no), JSON.stringify(no)).not.toHaveProperty('chute');
    expect(one(3, { chute: true })).not.toHaveProperty('chute');
    // A scarecrow is one thing only, nailed down or standing loose.
    expect(one(4, { burns: 3, coat: 'ice', metal: true, chute: true })).toEqual(level.pieces[4]);
    expect(one(4, { fixed: false, burns: 3, metal: true, chute: true, pivot: [6, 1], fragile: 5 })).toEqual({ ...level.pieces[4], fixed: undefined });
    expect(one(4, { cage: 1 })).not.toHaveProperty('scarecrow');
    expect(one(4, { scarecrow: 99 })).toMatchObject({ scarecrow: 6 });
    expect(one(0, { scarecrow: 2 })).not.toHaveProperty('scarecrow');
    const many = (i: number, n: number) => cleanLevel({ ...bare, pieces: [level.pieces[0], level.pieces[3], ...Array.from({ length: n }, (_, k) => ({ ...level.pieces[i], id: `q${k}`, ...(level.pieces[i].rival && { rival: { speed: 1, to: 'p3' } }) }))] });
    for (const [i, n] of [[1, MOST.roosters], [4, MOST.scarecrows]]) expect([many(i, n) !== null, many(i, n + 1)], `p${i}`).toEqual([true, null]);
  });

  it('carries rewinds, gusts, doubles, flips, portal, clay and motor ink, levers, yoked hens and talents', () => {
    const box = (w: number, h: number) => ({ kind: 'box' as const, w, h });
    const hen = { shape: { kind: 'ball' as const, r: 0.45 }, skin: 'hen' as const };
    const level: LevelDef = {
      ...canonical(LEVELS[0]),
      inks: ['normal', 'portal', 'clay', 'motor'],
      rewinds: 9,
      gusts: 1,
      clones: 2,
      flips: 20,
      pieces: [
        { id: 'p0', ...hen, x: 1, y: 1, yoke: { to: 'p1', length: 1.5 }, talent: 'heavy' },
        { id: 'p1', ...hen, x: 3, y: 1, talent: 'feather', chute: true },
        { id: 'p2', ...hen, x: 5, y: 1, talent: 'sticky', walks: 0.8 },
        { id: 'p3', shape: box(0.3, 2), x: 8, y: 1, fixed: true, gate: { to: [8, 3] } },
        { id: 'p4', shape: box(2, 0.4), x: 6, y: 5, fixed: true, belt: -2 },
        { id: 'p5', shape: box(0.5, 1), x: 9, y: 4, angle: 90, fixed: true, lever: { to: ['p4', 'p7', 'p3'], off: ['p7'] } },
        { id: 'p6', shape: box(0.5, 1), x: 9, y: 7, fixed: true, lever: { to: [] } },
        { id: 'p7', shape: box(0.7, 1.6), x: 1, y: 8, fixed: true, wind: { reach: 5, push: 8 } },
      ],
      win: [{ type: 'above', a: 'p0', y: 1 }],
    };
    expect(opened(encodeLevel(level))).toEqual(level);
    expect(cleanLevel(level)).toEqual(level);
    survive(level, 4);
    const { inks: _, ...plain } = level;
    for (const ink of ['portal', 'clay', 'motor'] as const) expect(opened(encodeLevel({ ...plain, ink }))).toEqual({ ...plain, ink });
    // Each by itself, so that none leans on another.
    const { rewinds, gusts, clones, flips, ...bare } = level;
    for (const one of [{ rewinds }, { gusts }, { clones }, { flips }]) expect(opened(encodeLevel({ ...bare, ...one })), JSON.stringify(one)).toEqual({ ...bare, ...one });
    expect(cleanLevel({ ...bare, rewinds: 99, gusts: 0, clones: 99, flips: 99 })).toMatchObject({ rewinds: 9, gusts: 1, clones: 9, flips: 20 });

    const one = (i: number, more: object) => cleanLevel({ ...bare, pieces: bare.pieces.map((p, k) => (k === i ? { ...p, ...more } : p)) })?.pieces[i];
    // A lever moves what can be moved, each once, and it is nothing but a lever.
    expect(one(5, { lever: { to: ['p4', 'p4', 'p0', 'p7', 'p3'], off: ['p7', 'p7'] } })).toEqual(level.pieces[5]);
    // Only what runs can stand still to begin with, and only if the lever moves it.
    expect(one(5, { lever: { to: ['p4', 'p3'], off: ['p4', 'p7'] } })!.lever).toEqual({ to: ['p4', 'p3'] });
    for (const off of [['p9'], [7], 'p7']) expect(one(5, { lever: { to: ['p7'], off } }), String(off)).toBeUndefined();
    for (const to of [['p9'], [7], 'p3', ['p3', 'p4', 'p3', 'p4', 'p3', 'p4', 'p3']]) expect(one(5, { lever: { to } }), String(to)).toBeUndefined();
    expect(one(5, { fixed: false, burns: 3, metal: true, chute: true, fragile: 5 })).toEqual(level.pieces[5]);
    expect(one(5, { scarecrow: 2 })).not.toHaveProperty('lever');
    // Both ends of a string are hens who can move, and each has one at most.
    for (const no of [{ fixed: true }, { skin: 'chick' }, { skin: 'egg' }, { metal: true }, { fire: true }, { fragile: 5 }, { key: 1 }, { pivot: [1, 1] }, { rival: { speed: 1, to: 'p2' } }]) {
      expect(one(0, no), JSON.stringify(no)).not.toHaveProperty('yoke');
      expect(one(0, no), JSON.stringify(no)).not.toHaveProperty('talent');
    }
    for (const to of ['p0', 'p9', 7, undefined]) expect(one(0, { yoke: { to, length: 1 } }), String(to)).toBeUndefined();
    expect(one(0, { yoke: { to: 'p3', length: 1 } })).not.toHaveProperty('yoke');
    expect(one(0, { yoke: { to: 'p1', length: 99 } })).toMatchObject({ yoke: { to: 'p1', length: 12 } });
    expect(cleanLevel({ ...bare, pieces: bare.pieces.map((p, k) => (k < 2 ? { ...p, yoke: { to: `p${1 - k}`, length: 2 } } : p)) })!.pieces.filter((p) => p.yoke)).toHaveLength(1);
    expect(one(0, { talent: 'loud' })).toBeUndefined();
    expect(one(3, { talent: 'heavy' })).not.toHaveProperty('talent');
    const levers = (n: number) => cleanLevel({ ...bare, pieces: Array.from({ length: n }, (_, k) => ({ ...level.pieces[6], id: `q${k}` })), win: [] }, { draft: true });
    expect([levers(MOST.levers) !== null, levers(MOST.levers + 1)]).toEqual([true, null]);
    const pairs = (n: number) => cleanLevel({ ...bare, pieces: Array.from({ length: 2 * n }, (_, k) => ({ id: `q${k}`, ...hen, x: 1, y: 1 + k, ...(k % 2 && { yoke: { to: `q${k - 1}`, length: 1 } }) })), win: [] }, { draft: true });
    expect([pairs(MOST.yokes) !== null, pairs(MOST.yokes + 1)]).toEqual([true, null]);
  });

  it('ties a new lever to something and a new yoked hen to somebody, and lets go when that is gone', () => {
    const itemOf = (level: LevelDef, sel: string) => level.pieces.find((p) => p.id === sel)!;
    let l: LevelDef = { ...starter(4), pieces: [] };
    expect(addPiece(l, 'yoked')).toBeNull();
    const idle = addPiece(l, 'lever')!;
    expect(itemOf(idle.level, idle.sel).lever).toEqual({ to: [] });
    const gate = addPiece(l, 'gate')!;
    const mate = addPiece(gate.level, 'hen')!;
    const lever = addPiece(mate.level, 'lever')!;
    const she = addPiece(lever.level, 'yoked')!;
    l = she.level;
    expect([kindOf(itemOf(l, lever.sel)), kindOf(itemOf(l, she.sel))]).toEqual(['lever', 'yoked']);
    expect(itemOf(l, lever.sel).lever).toEqual({ to: [gate.sel] });
    expect(itemOf(l, she.sel).yoke!.to).toBe(mate.sel);
    // Nobody is left to tie a third one to, and a copy is on no string.
    expect(addPiece(l, 'hen') && addPiece(l, 'yoked')).toBeNull();
    const copy = duplicate(l, she.sel)!;
    expect(itemOf(copy.level, copy.sel)).not.toHaveProperty('yoke');
    l = remove(remove(l, gate.sel).level, mate.sel).level;
    expect(itemOf(l, lever.sel).lever).toEqual({ to: [] });
    expect(itemOf(l, she.sel)).not.toHaveProperty('yoke');
  });

  it('gives a rooster somewhere to go, and takes him off the board with the last place he could go to', () => {
    const itemOf = (level: LevelDef, sel: string) => level.pieces.find((p) => p.id === sel)!;
    expect(addPiece({ ...starter(4), pieces: [] }, 'rooster')).toBeNull();
    let l = starter(4);
    const corn = addPiece(l, 'corn')!;
    l = finish(l, corn.level);
    const he = addPiece(l, 'rooster')!;
    l = finish(l, he.level);
    expect(kindOf(itemOf(l, he.sel))).toBe('rooster');
    expect(itemOf(l, he.sel).rival).toMatchObject({ to: corn.sel });
    expect(opened(encodeLevel(l)).pieces.filter((p) => p.rival)).toHaveLength(1);
    // Without the corn he goes for something else that is there.
    l = finish(l, remove(l, corn.sel).level);
    const to = itemOf(l, he.sel).rival!.to;
    expect(l.pieces.some((p) => p.id === to && p.id !== he.sel)).toBe(true);
    expect(cleanLevel(l, { draft: true })).not.toBeNull();
    const put = addPiece(l, 'scarecrow')!;
    expect(kindOf(itemOf(put.level, put.sel))).toBe('scarecrow');
    // And with nothing at all he goes as well.
    let alone: LevelDef = { ...l, pieces: l.pieces.filter((p) => p.id === he.sel || p.id === to), win: [] };
    alone = remove(alone, to).level;
    expect(alone.pieces).toEqual([]);
  });

  it('keeps ink drops and the place to start from only for as long as they make sense', () => {
    let l = finish(starter(4), addPiece(starter(4), 'inkdrop')!.level);
    expect(l.inkLimit).toBe(10);
    const { inkLimit: _, ...endless } = l;
    expect(finish(l, endless).pieces.some((p) => p.inkDrop)).toBe(false);
    const made = addRegion(l, 'place')!;
    l = finish(l, made.level);
    expect(itemAt(l, made.sel)).toMatchObject({ type: 'place' });
    expect(l.placing).toMatchObject({ piece: 'p1' });
    expect(addRegion(l, 'place')).toBeNull();
    expect(moveTo(l, made.sel, 4, 5).placing).toMatchObject({ piece: 'p1', x: 4, y: 5, w: l.placing!.w });
    expect(remove(l, 'p1').level.placing).toBeUndefined();
    expect(remove(l, made.sel).level.placing).toBeUndefined();
    expect(finish(l, { ...l, pieces: l.pieces.map((p) => (p.id === 'p1' ? { ...p, fixed: true } : p)) }).placing).toBeUndefined();
  });

  it('puts goals about grain and locks into words', () => {
    let l: LevelDef = { ...starter(4), win: [], goal: '' };
    for (const k of ['key', 'door', 'cage', 'button', 'silo'] as const) l = finish(l, addPiece(l, k)!.level);
    const [, door, cage, button, silo] = l.pieces.slice(-5).map((p) => p.id);
    expect(itemAt(l, button)).toMatchObject({ def: { button: { opens: silo } } });
    const open = finish(l, { ...l, win: [makeGoal(l, 'unlock', door)!, makeGoal(l, 'unlock', cage)!] });
    expect(open.goal).toBe('Open the locked door and the cage.');
    const fill = finish(l, { ...l, win: [makeGoal(l, 'fill')!] });
    expect(fill).toMatchObject({ win: [{ type: 'filled', a: 'p2', grains: 10 }], goal: 'Get 10 grains into the basket.' });
    // Without a silo there is no grain.
    expect(remove(fill, silo).level.win).toEqual([]);
    // A zone that was only there to be filled goes with its goal.
    const spot = addRegion(l, 'zone')!.level;
    const zoned = finish(l, { ...spot, win: [makeGoal(spot, 'fill', spot.zones![0].id, undefined, 1)!] });
    expect(zoned.goal).toBe('Get 1 grain into the marked zone.');
    expect(removeGoal(zoned, 'win', 0).zones).toEqual([]);
  });

  it('shrugs off random and mangled bytes, and whatever does open is safe to play', () => {
    const { int, of } = dice(20260);
    const bodies = LINKABLE.map((l) => [...Buffer.from(encodeLevel(canonical(l)).slice(0, -1), 'base64url')].slice(3));
    let good = 0;
    for (let i = 0; i < 12000; i++) {
      let body: number[];
      if (i % 4 === 0) body = Array.from({ length: int(120) }, () => int(256));
      else {
        body = [...of(bodies)];
        for (let k = 1 + int(3); k > 0; k--) {
          const at = int(body.length);
          if (int(3)) body[at] = int(256);
          else if (int(2)) body.splice(at, 1 + int(4));
          else body.splice(at, 0, int(256), int(256));
        }
      }
      const d = decodeLevel(seal(body));
      if (!d.ok) continue;
      good++;
      // Whatever it is, it is something the editor itself could have made.
      expect(cleanLevel(d.level)).toEqual(d.level);
      expect(opened(encodeLevel(d.level))).toEqual(d.level);
      if (good % 12 === 0) survive(d.level, 4);
    }
    // Enough of them have to get through for this to be a test of the validator at all.
    expect(good).toBeGreaterThan(1500);
  }, 60_000);
});

describe('validator', () => {
  const base = starter(9);
  const withPiece = (p: object) => cleanLevel({ ...base, pieces: [...base.pieces, { id: 'x', x: 5, y: 9, ...p }] });
  const ball = { kind: 'ball', r: 0.4 };

  it('turns down what the engine would choke on', () => {
    const bads: unknown[] = [
      null, 1, 'x', [], {},
      { ...base, win: [] },
      { ...base, pieces: 'none' },
      { ...base, hold: NaN },
      { ...base, par: { time: Infinity, shapes: 1 } },
      { ...base, win: [{ type: 'inZone', a: 'p1', zone: 'nowhere' }] },
      { ...base, win: [{ type: 'inZone', a: 'p1', zone: 'p1.inside' }] },
      { ...base, win: [{ type: 'touch', a: 'ghost', b: 'floor' }] },
      { ...base, win: [{ type: 'touch', a: 'floor', b: 'p1' }] },
      { ...base, win: [{ type: 'tilted', a: 'drawn', min: 50 }] },
      { ...base, win: [{ type: 'explode', a: 'p1' }] },
      { ...base, win: [{ type: 'not', cond: { type: 'not', cond: { type: 'touch', a: 'p1', b: 'floor' } } }] },
      { ...base, zones: [{ id: 'p1', x: 1, y: 1, w: 1, h: 1 }] },
      { ...base, zones: [{ id: 'z', x: 1, y: 1, w: 1, h: 1, on: 'gone' }] },
      { ...base, ink: 'lava' },
      { ...base, inks: ['ice'] },
      { ...base, inks: ['ice', 'ice'] },
      { ...base, noDraw: [{ x: 10, y: 0, w: 1, h: 1 }] },
      { ...base, pieces: [base.pieces[1], base.pieces[1]] },
    ];
    for (const b of bads) expect(cleanLevel(b), JSON.stringify(b)).toBeNull();
    const shapes: unknown[] = [
      { shape: undefined }, { shape: { kind: 'cube' } }, { shape: { kind: 'ball', r: NaN } }, { shape: { kind: 'ball' } },
      { shape: ball, x: '5' }, { shape: ball, y: -Infinity }, { shape: ball, angle: NaN }, { shape: ball, id: 'floor' },
      { shape: ball, id: 'drawn' }, { shape: ball, id: 'p1' }, { shape: ball, id: 'a.inside' }, { shape: ball, id: 7 },
      // Too few corners, a straight line, a dent, a star that crosses itself, and doubled corners.
      { shape: { kind: 'poly', points: [[0, 0], [1, 0]] } },
      { shape: { kind: 'poly', points: [[0, 0], [1, 0], [2, 0]] } },
      { shape: { kind: 'poly', points: [[0, 0], [2, 0], [0.5, 0.5], [0, 2]] } },
      { shape: { kind: 'poly', points: [0, 144, 288, 72, 216].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]) } },
      { shape: { kind: 'poly', points: [[0, 0], [1, 0], [1, 0], [0, 1]] } },
      { shape: { kind: 'poly', points: [[0, 0], [1, 0], [0, NaN]] } },
    ];
    for (const p of shapes) expect(withPiece(p as object), JSON.stringify(p)).toBeNull();
  });

  it('caps how much of everything there can be', () => {
    const many = (n: number, make: (i: number) => object) => Array.from({ length: n }, (_, i) => make(i));
    const hens = (n: number) => many(n, (i) => ({ id: `h${i}`, shape: ball, x: 5, y: 5 }));
    const win = [{ type: 'touch', a: 'drawn', b: 'floor' }];
    expect(cleanLevel({ ...base, win, pieces: hens(MOST.pieces) })).not.toBeNull();
    expect(cleanLevel({ ...base, win, pieces: hens(MOST.pieces + 1) })).toBeNull();
    const fans = (n: number) => many(n, (i) => ({ id: `f${i}`, shape: { kind: 'box', w: 0.7, h: 2 }, x: 5, y: 5, wind: { reach: 5, push: 9 } }));
    expect(cleanLevel({ ...base, win, pieces: fans(MOST.fans + 1) })).toBeNull();
    expect(cleanLevel({ ...base, noDraw: many(MOST.wire + 1, () => ({ x: 1, y: 1, w: 1, h: 1 })) })).toBeNull();
    expect(cleanLevel({ ...base, win: many(MOST.goals + 1, () => win[0]) })).toBeNull();
  });

  it('clamps numbers and keeps only fields it knows', () => {
    const p = withPiece({
      shape: { ...ball, r: 99, evil: 1 }, x: -50, y: 1e9, angle: 720, density: -4, bounce: 5, onclick: 'x', wind: { reach: 1e9, push: 1e9 }, pivot: [-9, 99],
    })!.pieces.at(-1)!;
    expect(p).toEqual({ id: 'x', shape: { kind: 'ball', r: 1.5 }, x: 0, y: 14, angle: 180, density: 0.05, bounce: 0.9, pivot: [0, 14] });
    const fan = withPiece({ shape: { kind: 'box', w: 0.7, h: 9 }, wind: { reach: 1e9, push: 1e9 }, spring: 4, pivot: [1, 1] })!.pieces.at(-1)!;
    expect(fan).toEqual({ id: 'x', shape: { kind: 'box', w: 0.7, h: 3 }, x: 5, y: 9, fixed: true, wind: { reach: 14, push: 40 } });
    const level = cleanLevel(JSON.parse(`{"__proto__":{"pins":3},"id":"first-drop","constructor":1,${JSON.stringify(base).slice(1)}`))!;
    expect(Object.keys(level)).not.toContain('constructor');
    expect(cleanLevel({ ...base, id: 'first-drop' })!.id).toBe('my:0');
    expect(LEVELS.some((l) => l.id.includes(':'))).toBe(false);
  });

  it('keeps text to plain, short, visible text', () => {
    expect(cleanText('  a\n\tb \u202Eevil\u202C \u0000 c  ', 40)).toBe('a b evil c');
    expect(cleanText('x'.repeat(1e6), TEXT.title)).toHaveLength(TEXT.title);
    expect(Array.from(cleanText('🐔'.repeat(100), 10))).toHaveLength(10);
    expect(cleanText(`e${'\u0301'.repeat(500)}`, 40).length).toBeLessThan(6);
    expect(cleanText('👩‍🌾 <b>&amp;', 40)).toBe('👩‍🌾 <b>&amp;');
    expect(cleanText({ toString: () => 'x' }, 40)).toBe('');
  });
});

describe('goals', () => {
  const board = () => {
    let level: LevelDef = { ...starter(3), win: [], storm: { every: 5 } };
    // All but some that no goal is ever about: there are more kinds than fit on one board.
    const dull = ['rooster', 'scarecrow', 'lever', 'yoked', 'shelf', 'slope', 'trampoline', 'magnet', 'button', 'burrow', 'sling', 'snips', 'oneway', 'turnstile', 'geyser', 'can', 'dog', 'sheep', 'goat', 'crow', 'mole', 'plank', 'cannonball', 'tractor', 'fan', 'belt', 'mushroom', 'wand', 'gate', 'cannon', 'planet', 'bucket', 'weight', 'rod', 'cable', 'gondola', 'airship', 'whirl', 'key', 'firefly', 'bloom', 'jelly', 'walker', 'bellows', 'inkdrop'];
    for (const k of KINDS.filter((x) => !dull.includes(x))) level = addPiece(level, k)!.level;
    return addRegion(level, 'zone')!.level;
  };

  it('makes every kind of goal, tells them apart, and puts them into words', () => {
    const full = board();
    const level = { ...full, pieces: full.pieces.map((p) => (p.skin === 'hay' ? { ...p, burns: 3 } : p.shape.kind === 'fox' ? { ...p, nerve: 3 } : p)), win: [], goal: '' };
    const seen = new Set<string>();
    for (const { kind } of [...GOALS, ...LOSES]) {
      const c = makeGoal(level, kind)!;
      expect(c, kind).not.toBeNull();
      expect(kindOfGoal(c, level)).toBe(kind);
      const next = finish(level, { ...level, win: [c] });
      expect(next.win).toEqual([c]);
      expect(next.goal).toMatch(/^[A-Z].*\.$/);
      expect(next.goal).not.toMatch(/undefined|null|\bp\d|\d (hen|basket)/);
      seen.add(next.goal);
      new Game(next).check(c);
    }
    expect(seen.size).toBe(new Set([...GOALS, ...LOSES].map((g) => g.kind)).size);
  });

  it('only offers a goal once the board has what it needs', () => {
    const empty: LevelDef = { ...starter(3), pieces: [], win: [] };
    const possible = GOALS.filter((g) => makeGoal(empty, g.kind)).map((g) => g.kind);
    expect(possible).toEqual(['above', 'below', 'ground', 'wall', 'offFloor']);
    expect(objects({ ...empty, pieces: [{ id: 'b', ...CATALOG.bucket.make(), x: 5, y: 5 }] }, 'basket').map((o) => o.label)).toEqual(['the bucket']);
    expect(subjects(empty, 'basket').map((o) => o.id)).toEqual(['drawn']);
    expect(objects(empty, 'corn')).toEqual([]);
  });

  it('writes sentences a player can follow', () => {
    let l = starter(1);
    expect(l.goal).toBe('Put the hen in the basket.');
    l = finish(l, addPiece(l, 'hen')!.level);
    expect(l.goal).toBe('Put one of the hens in the basket.');
    l = finish(l, { ...l, win: [...l.win, { ...l.win[0], a: 'p3' } as Cond] });
    expect(l.goal).toBe('Put both hens in the basket.');
    l = finish(l, { ...l, win: [{ type: 'not', cond: { type: 'touch', a: 'p1', b: 'floor' } }, { type: 'not', cond: { type: 'touch', a: 'p3', b: 'floor' } }] });
    expect(l.goal).toBe('Keep both hens off the floor for 5 seconds.');
    expect(l.hold).toBe(5);
    l = finish(l, addRegion(l, 'wire')!.level);
    expect(l.goal).toBe('Keep both hens off the floor for 5 seconds. No drawing behind the chicken wire.');
  });

  it('leaves the author’s own words and hold time alone', () => {
    const a = starter(1);
    const b = finish(a, { ...a, goal: 'Tuck her in.', hold: 3 });
    const c = finish(b, { ...b, win: [{ type: 'touch', a: 'p1', b: 'floor' }] });
    expect(c).toMatchObject({ goal: 'Tuck her in.', hold: 3 });
    // Clearing the text brings the generated one back.
    expect(finish(c, { ...c, goal: '' }).goal).toBe(defaultGoal(c));
    expect(follow(a, { ...a, win: [{ type: 'not', cond: { type: 'touch', a: 'p1', b: 'floor' } }], hold: 0 }).hold).toBe(1);
  });
});

describe('fire', () => {
  const level = () => {
    const fire = addPiece(starter(1), 'fire')!;
    const hay = addPiece(fire.level, 'hay')!;
    return { level: hay.level, fire: fire.sel, hay: hay.sel };
  };
  const burning = (l: LevelDef, id: string, burns?: number) => finish(l, setPiece(l, id, (p) => patch(p, { burns })));

  it('lights and burns down only what can burn, and puts out only fires', () => {
    const { level: l, fire, hay } = level();
    expect(makeGoal(l, 'light')).toBeNull();
    expect(makeGoal(l, 'quench')).toEqual({ type: 'not', cond: { type: 'burning', a: fire } });
    const dry = burning(l, hay, 3);
    expect(subjects(dry, 'burn').map((o) => o.id)).toEqual([hay]);
    const words = (kind: 'light' | 'burn' | 'quench') => finish(dry, { ...dry, win: [makeGoal(dry, kind)!] }).goal;
    expect([words('light'), words('burn'), words('quench')]).toEqual(['Light the hay bale.', 'Burn down the hay bale.', 'Put out the fire.']);
  });

  it('drops goals about burning what no longer can', () => {
    const { level: l, hay } = level();
    const dry = burning(l, hay, 3);
    const lit = finish(dry, { ...dry, win: [makeGoal(dry, 'burn')!], lose: [makeGoal(dry, 'light')!] });
    expect(lit.lose).toHaveLength(1);
    const wet = burning(lit, hay);
    expect([wet.win, wet.lose ?? []]).toEqual([[], []]);
  });

  it('keeps a coal, its size and what burns in a link', () => {
    const { level: l, fire, hay } = level();
    const coal = burning(finish(l, setPiece(l, fire, (p) => patch(p, { shape: { kind: 'ball', r: 0.35 }, fixed: undefined }))), hay, 4.5);
    const open = finish(coal, { ...coal, win: [{ type: 'burnt', a: hay }], lose: [{ type: 'not', cond: { type: 'burning', a: fire } }] });
    const read = decodeLevel(encodeLevel(open));
    if (!read.ok) throw new Error('unreadable');
    const back = read.level;
    expect(back.pieces.find((p) => p.fire)).toMatchObject({ shape: { kind: 'ball', r: 0.35 }, fire: true });
    expect(back.pieces.find((p) => p.burns)!.burns).toBe(4.5);
    expect([back.win, back.lose]).toEqual([open.win, open.lose]);
    expect(handlesFor(open, fire, 37).map((h) => h.knob)).toEqual(['size']);
  });
});

describe('editing', () => {
  it('gives "stay off the floor" a way to lose, and keeps the two together', () => {
    const base = addPiece(starter(1), 'chick')!;
    const lose = (id: string) => ({ type: 'touch', a: id, b: 'floor' });
    const hen = base.level.pieces.find((p) => kindOf(p) === 'hen')!.id;
    const off = makeGoal(base.level, 'offFloor', hen)!;
    let level = addGoal(base.level, 'win', off);
    expect(level.lose).toEqual([lose(hen)]);
    // Asking for the same thing twice does not make two rules.
    expect(addGoal(level, 'win', off).lose).toHaveLength(1);
    level = changeGoal(level, 'win', level.win.length - 1, makeGoal(level, 'offFloor', base.sel)!);
    expect(level.lose).toEqual([lose(base.sel)]);
    expect(removeGoal(level, 'win', level.win.length - 1).lose ?? []).toEqual([]);
    // Deleting the piece takes its goal and the rule with it.
    expect(remove(level, base.sel).level.lose ?? []).toEqual([]);
  });

  it('never has more goals than fit in a link', () => {
    let level = starter(1);
    for (let i = 0; i < 20; i++) level = addGoal(level, 'win', level.win[0]);
    expect(level.win).toHaveLength(MOST.goals);
  });

  it('lets fixed wood run off the edge, and nothing else', () => {
    const { level, sel } = addPiece(starter(1), 'shelf')!;
    expect(itemAt(moveTo(level, sel, 99, 3), sel)).toMatchObject({ def: { x: 10 } });
    const basket = level.pieces.find((p) => kindOf(p) === 'basket')!;
    const moved = moveTo(level, basket.id, 99, 3).pieces.find((p) => p.id === basket.id)!;
    expect(boundsOf(moved).x1).toBeCloseTo(10);
  });

  // More than fit on one board.
  const THIRDS = [0, 1, 2].map((i) => KINDS.slice((i * KINDS.length) / 3, ((i + 1) * KINDS.length) / 3));

  it.each(THIRDS)('has every kind of piece, each recognised for what it is: %s and on', (...kinds) => {
    let level = starter(2);
    for (const k of kinds) {
      const made = addPiece(level, k)!;
      level = finish(level, made.level);
      const p = level.pieces.at(-1)!;
      expect(kindOf(p), k).toBe(k);
      // Pivots, the far end of a gate's track, a zip line or a whirlwind's round, and a crow's ring move along to where the piece is put.
      expect(p, k).toMatchObject(JSON.parse(JSON.stringify({ ...CATALOG[k].make(), pivot: undefined, gate: undefined, drops: undefined, cable: undefined, whirl: undefined, rival: undefined, lever: undefined, yoke: undefined })));
      const b = boundsOf(p);
      expect(b.x0 >= -0.001 && b.x1 <= 10.001 && b.y0 >= -0.001 && b.y1 <= 14.001, k).toBe(true);
    }
    survive(level, 6);
  });

  it('stops at the limits', () => {
    let level = starter(2);
    for (let i = 0; i < 100; i++) level = addPiece(level, 'hen')?.level ?? level;
    expect(level.pieces).toHaveLength(MOST.pieces);
    expect(duplicate(level, 'p1')).toBeNull();
    level = starter(2);
    for (let i = 0; i < 100; i++) level = addPiece(level, 'fan')?.level ?? level;
    expect(level.pieces.filter((p) => p.wind)).toHaveLength(MOST.fans);
    for (let i = 0; i < 10; i++) level = addPiece(level, 'magnet')?.level ?? level;
    expect(level.pieces.filter((p) => p.magnet)).toHaveLength(MOST.magnets);
    for (let i = 0; i < 20; i++) level = addRegion(level, 'wire')?.level ?? level;
    expect(level.noDraw).toHaveLength(MOST.wire);
    expect(cleanLevel(level)).not.toBeNull();
  });

  it('takes the goals about a piece away with it', () => {
    const l = starter(2);
    const gone = remove(l, 'p2');
    expect(gone.goals).toBe(1);
    expect(gone.level.win).toEqual([]);
    expect(remove(l, 'p0').goals).toBe(0);
    // An unfinished level can be saved and opened, but not shared.
    const code = encodeLevel(finish(l, gone.level));
    expect(decodeLevel(code).ok).toBe(false);
    expect(opened(code, true).win).toEqual([]);
  });

  it('joins up buttons and gates, and unhooks them when the gate goes', () => {
    const opens = (l: LevelDef, id: string) => l.pieces.find((p) => p.id === id)!.button!.opens;
    let level = starter(2);
    const add = (kind: 'button' | 'gate') => {
      const made = addPiece(level, kind)!;
      level = finish(level, made.level);
      return made.sel;
    };
    const b1 = add('button');
    expect(opens(level, b1)).toBeUndefined();
    const g1 = add('gate');
    expect(opens(level, b1)).toBe(g1);
    const g2 = add('gate');
    expect(opens(level, b1)).toBe(g1);
    // The next button goes to the gate that has none.
    const b2 = add('button');
    expect(opens(level, b2)).toBe(g2);
    level = finish(level, setPiece(level, b2, (p) => wire(p, g1)));
    expect(encodeLevel(level)).toBe(encodeLevel(opened(encodeLevel(level))));
    const gone = finish(level, remove(level, g1).level);
    expect(gone.pieces.some((p) => p.id === g1)).toBe(false);
    expect([opens(gone, b1), opens(gone, b2)]).toEqual([undefined, undefined]);
    expect(finish(level, setPiece(level, b1, (p) => wire(p))).pieces.find((p) => p.id === b1)!.button).toEqual({ load: 1.5 });
  });

  it('moves the track along with its gate', () => {
    const { level, sel } = addPiece(starter(2), 'gate')!;
    const track = (l: LevelDef) => {
      const { x, y, gate } = l.pieces.find((p) => p.id === sel)!;
      return [gate!.to[0] - x, gate!.to[1] - y].map((v) => Number(v.toFixed(3)));
    };
    expect(track(level)).toEqual([0, 2.1]);
    expect(track(moveTo(level, sel, 7, 4))).toEqual([0, 2.1]);
    expect(track(setPiece(level, sel, (p) => resize(p, { w: 2, h: 3 })))).toEqual([0, 2.1]);
    // Dragged nearly straight sideways, it goes straight sideways.
    const { x, y } = level.pieces.find((p) => p.id === sel)!;
    const knob = handlesFor(level, sel, 37).find((h) => h.knob === 'to')!;
    expect(track(dragHandle(level, sel, knob, [x + 2, y + 0.1]))).toEqual([2, 0]);
  });

  it('keeps a zone and its goal together', () => {
    const l = starter(2);
    const { level, sel } = addRegion(l, 'zone')!;
    expect(level.win).toHaveLength(2);
    expect(remove(level, sel)).toMatchObject({ goals: 1, level: { zones: [] } });
    expect(removeGoal(level, 'win', 1).zones).toEqual([]);
    expect(removeGoal(level, 'win', 0).zones).toHaveLength(1);
  });

  it('sets things down on what is under them', () => {
    const l = starter(2);
    const hen = l.pieces[1];
    expect(snap(l, 'p1', 3, 6.68).y).toBeCloseTo(6.6, 6);
    expect(snap(l, 'p1', 8.5, 0.52).y).toBeCloseTo(0.45, 6);
    expect(snap(l, 'p1', 8.5, 3.02).y).toBeCloseTo(3);
    // On a slope a ball touches uphill of its middle: exactly one radius from the surface.
    const slope: PieceDef = { id: 's', shape: { kind: 'box', w: 6, h: 0.3 }, x: 5, y: 3, angle: 30, fixed: true };
    const y = restingY({ ...hen, x: 5, y: 3.7 }, [slope], 0.3)!;
    expect(y).toBeCloseTo(3 + (0.45 + 0.15) / Math.cos(Math.PI / 6), 3);
    // Inside a basket, on its floor.
    expect(restingY({ ...hen, x: 6, y: 0.7 }, [l.pieces[2]], 0.3)).toBeCloseTo(0.65, 3);
  });

  it.each(THIRDS)('puts every knob on the board, and dragging any of them anywhere keeps the level sound: %s and on', (...kinds) => {
    const { rnd } = dice(5);
    let level = starter(2);
    for (const k of kinds) level = finish(level, addPiece(level, k)!.level);
    for (const fox of level.pieces.filter((p) => kindOf(p) === 'fox')) level = finish(level, setPiece(level, fox.id, (p) => ({ ...p, patrol: { to: 2 } })));
    for (const r of ['zone', 'wire', 'pond', 'flip'] as const) level = finish(level, addRegion(level, r)!.level);
    for (let round = 0; round < 40; round++) {
      for (const sel of allItems(level)) {
        for (const h of handlesFor(level, sel, 37)) {
          expect(h.at[0] > 0 && h.at[0] < 10 && h.at[1] > -0.4 && h.at[1] < 14, `${sel} ${h.knob}`).toBe(true);
          const next = finish(level, dragHandle(level, sel, h, [rnd() * 14 - 2, rnd() * 18 - 2]));
          expect(cleanLevel(next)).toEqual(next);
          // Dragging nowhere changes nothing much.
          if (h.knob === 'turn') expect(dragHandle(level, sel, h, h.at).pieces).toEqual(level.pieces);
          if (rnd() < 0.3) level = next;
        }
        level = finish(level, moveTo(level, sel, rnd() * 14 - 2, rnd() * 18 - 2));
      }
    }
    new Game(level);
    expect(snapAngle(44)).toBe(45);
    expect(snapAngle(-181)).toBe(180);
    expect(snapAngle(37.4)).toBe(37);
  });

  it('picks the piece in front of the areas behind it', () => {
    let l = starter(2);
    l = addRegion(l, 'wire')!.level;
    l = { ...l, noDraw: [{ x: 0, y: 0, w: 10, h: 14 }] };
    expect(pick(l, [2.6, 6.6], 0.3)[0]).toBe('p1');
    expect(pick(l, [6, 0.9], 0.3)).toEqual(['p2', 'wire:0']);
    expect(pick(l, [9, 12], 0.3)).toEqual(['wire:0']);
    expect(itemAt(l, 'wire:3')).toBeNull();
    expect(itemAt(l, 'nonsense')).toBeNull();
  });

  it('undoes and redoes, however it is thrown about', () => {
    const { rnd, of } = dice(8);
    let h: History<LevelDef> = begin(starter(4));
    const first = h.now;
    for (let i = 0; i < 150; i++) {
      const sel = of(allItems(h.now));
      const next = rnd() < 0.5 ? addPiece(h.now, of(KINDS))?.level : rnd() < 0.5 ? remove(h.now, sel).level : moveTo(h.now, sel, rnd() * 10, rnd() * 14);
      if (next) h = commit(h, finish(h.now, next));
      if (rnd() < 0.3) h = redo(undo(undo(h)));
    }
    const last = h;
    while (h.past.length) h = undo(h);
    expect(h.now).toEqual(first);
    expect(undo(h)).toBe(h);
    while (h.future.length) h = redo(h);
    expect(h.now).toBe(undo(last).future[0]);
    expect(redo(h)).toBe(h);
  });

  it('makes one step of a run of the same edit', () => {
    let h = begin(0);
    h = commit(h, 1, 'title', 100);
    h = commit(h, 2, 'title', 500);
    h = commit(h, 3, 'title', 5000);
    h = commit(h, 4, 'hint', 5100);
    expect(h.past).toEqual([0, 2, 3]);
    h = amend(h, 9);
    expect(undo(h).now).toBe(3);
  });
});

describe('my levels', () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    });
  });

  it('saves, lists and deletes them under one key of its own', () => {
    const level = finish(starter(1), { ...starter(1), title: 'One' });
    expect(saveLevel({ id: 'a', level }, 1)).toBe(true);
    expect(saveLevel({ id: 'b', level: { ...level, title: 'Two', win: [] } }, 2)).toBe(true);
    expect([...data.keys()]).toEqual(['chicken-scratch.my-levels.v1']);
    expect(myLevels().map((m) => m.level.title)).toEqual(['Two', 'One']);
    expect(myLevel('a')!.level).toEqual(level);
    deleteLevel('a');
    expect(myLevels().map((m) => m.id)).toEqual(['b']);
  });

  it('says so when the browser will not save, and copes with rubbish in storage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => '{"levels":[1,null,{"id":"x","code":"??","at":1},{"id":3}]}',
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(myLevels()).toEqual([]);
    expect(saveLevel({ id: 'a', level: starter(1) })).toBe(false);
    vi.stubGlobal('localStorage', { getItem: () => 'not json' });
    expect(myLevels()).toEqual([]);
  });

  it('notes a better run without touching the level', () => {
    saveLevel({ id: 'a', level: starter(4) }, 5);
    const run = { rules: rulesOf(starter(4)), time: 3, shapes: 1 };
    expect(saveSolve('a', run)).toBe(true);
    expect(myLevel('a')).toMatchObject({ at: 5, solved: run });
    expect(betterThan({ time: 9, shapes: 2 }, run)).toBe(false);
    expect(betterThan({ time: 2, shapes: 1 }, run)).toBe(true);
  });

  it('counts a level as solved until its rules change', () => {
    const level = starter(1);
    const solved = { rules: rulesOf(level), time: 3.2, shapes: 1 };
    expect(isSolved(level, solved)).toBe(true);
    expect(isSolved({ ...level, title: 'New name', hint: 'x', par: { time: 4, shapes: 2 }, id: 'my:9' }, solved)).toBe(true);
    const moved = moveTo(level, 'p1', 2, 9);
    expect(isSolved(moved, solved)).toBe(false);
    // Put back, it is the level they solved again.
    expect(isSolved(finish(level, moveTo(moved, 'p1', 2.6, 6.6)), solved)).toBe(true);
    expect(isSolved({ ...level, pins: 1 }, solved)).toBe(false);
    expect(suggestPar({ time: 3.2, shapes: 2 })).toEqual({ time: 5, shapes: 2 });
  });
});

