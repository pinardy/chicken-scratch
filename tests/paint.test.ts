import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { defaultGoal, defaultLost, makeGoal, objects } from '../src/editor/goals';
import { addPiece, remove } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { putIn } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { coloursOn, describePaint, lidOf, markName, mix } from '../src/game/paint';
import { Playback } from '../src/game/playback';
import { lookOf } from '../src/game/render/paint';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const [RED, YELLOW, BLUE, GREEN] = [1, 2, 3, 4];
const pot = (dye: number, x = 5, y = 10, more: Partial<PieceDef> = {}): PieceDef => ({ id: `pot${dye}`, shape: { kind: 'box', w: 1.2, h: 0.6 }, x, y, fixed: true, dye, ...more });
const nest = (takes: number, x = 5, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'nest', shape: { kind: 'cup', w: 2.2, h: 1.5, t: 0.2 }, x, y: 0.75, fixed: true, skin: 'basket', takes, ...more });
const hen = (x = 5, y = 5, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const slab = (id: string, x: number, y: number, w: number, h = 0.3, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });

/** Under way, with nothing in the way: what was drawn lies in a corner. */
const start = (pieces: PieceDef[], level?: Partial<LevelDef>): Game => {
  const g = board(pieces, level);
  g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
  return g;
};
const colour = (g: Game, id = 'hen') => g.paint!.colourOf(g.body(id)!);
const isIn = (g: Game, id = 'hen', cup = 'nest') => g.check({ type: 'inZone', a: id, zone: `${cup}.inside` });
const falls = (g: Game, i = 0) => Math.max(...g.paint!.pots[i].far);

describe('the shower', () => {
  it('falls onto the first thing under it, and nothing further down gets any', () => {
    const g = start([pot(RED), slab('roof', 5, 6, 3), hen()]);
    expect(falls(g)).toBeCloseTo(3.55, 2);
    run(g, 2);
    expect(colour(g)).toBeUndefined();
    const open = start([pot(RED), hen()]);
    run(open, 0.1);
    expect(colour(open)).toBe(RED);
  });

  it('is stopped by a line, which gets the paint instead', () => {
    const g = board([pot(RED), slab('l', 3.8, 7, 0.4), slab('r', 6.2, 7, 0.4), hen(5, 0.45)]);
    g.drawShape([[3.7, 7.3], [6.3, 7.3]]);
    run(g, 2);
    expect(g.paint!.colourOf(g.drawn[0].body)).toBe(RED);
    expect(colour(g)).toBeUndefined();
  });

  it('goes the way things fall: up in an upside-down zone and no further, and slanting on a tipped board', () => {
    const up = start([pot(RED, 5, 3), hen(5, 5)], { upside: [{ x: 0, y: 2, w: 10, h: 6 }] });
    expect(up.paint!.pots[0].dir[1]).toBeCloseTo(1);
    run(up, 0.1);
    expect(colour(up)).toBe(RED);
    const into = start([pot(RED)], { upside: [{ x: 0, y: 2, w: 10, h: 4 }] });
    expect(falls(into)).toBeCloseTo(3.7, 2);
    const tipped = start([pot(RED), hen(7.3, 0.45), slab('stop', 7.9, 0.3, 0.2, 0.6), slab('stop2', 6.7, 0.3, 0.2, 0.6)], { tilt: 20 });
    run(tipped, 1);
    expect(colour(tipped)).toBeUndefined();
    tipped.tip(15);
    run(tipped, 2);
    expect(colour(tipped)).toBe(RED);
  });

  it('gets through a platform the way that that lets things, and not into water', () => {
    const through = (angle: number) => run(start([pot(RED), slab('hatch', 5, 6, 3, 0.3, { oneway: true, ...(angle ? { angle } : {}) }), hen(5, 0.45)]), 0.2);
    expect(colour(through(180))).toBe(RED);
    expect(colour(through(0))).toBeUndefined();
    expect(falls(start([pot(RED)], { water: [{ x: 0, y: 0, w: 10, h: 3 }] }))).toBeCloseTo(6.7, 2);
  });
});

describe('what it does', () => {
  it('colours all that is loose and nothing that is nailed down, and changes nothing else about it', () => {
    const loose = (['hen', 'chick', 'egg', 'crate', 'cannonball', 'cart', 'snowball'] as const).map((kind): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 2 }));
    for (const p of loose) {
      const [dry, wet] = [start([p]), start([pot(RED), p])];
      run(dry, 1);
      run(wet, 1);
      expect(colour(wet, p.id), p.id).toBe(RED);
      expect(wet.body(p.id)!.getPosition(), p.id).toEqual(dry.body(p.id)!.getPosition());
      expect(wet.body(p.id)!.getMass()).toBe(dry.body(p.id)!.getMass());
    }
    const g = run(start([pot(RED), slab('shelf', 5, 3, 2)]), 1);
    expect(g.paint!.stains.size).toBe(0);
  });

  it('mixes yellow and blue to green, and else the last colour counts', () => {
    expect([mix(YELLOW, BLUE), mix(BLUE, YELLOW), mix(GREEN, YELLOW), mix(GREEN, BLUE)]).toEqual([GREEN, GREEN, GREEN, GREEN]);
    expect([mix(undefined, BLUE), mix(YELLOW, YELLOW), mix(RED, BLUE), mix(YELLOW, RED), mix(GREEN, RED), mix(BLUE, GREEN), mix(RED, YELLOW)]).toEqual([BLUE, YELLOW, BLUE, RED, RED, GREEN, YELLOW]);
    expect(coloursOn([pot(BLUE), pot(YELLOW)])).toEqual([YELLOW, BLUE, GREEN]);
    expect(coloursOn([pot(BLUE), pot(RED)])).toEqual([RED, BLUE]);
  });

  it('makes up its mind about what stands in two showers at once', () => {
    const g = board([pot(RED, 3), pot(YELLOW, 7)]);
    g.drawShape([[3, 2], [7, 2]]);
    run(g, 3);
    expect(g.paint!.count.painted).toBe(2);
    expect(g.paint!.colourOf(g.drawn[0].body)).toBe(YELLOW);
    const both = board([pot(YELLOW, 3), pot(BLUE, 7)]);
    both.drawShape([[3, 2], [7, 2]]);
    run(both, 1);
    expect(both.check({ type: 'dyed', a: 'drawn', colour: GREEN })).toBe(true);
  });

  it('gives each link of a rope its own', () => {
    const g = board([pot(RED)], { inks: ['rope'] });
    g.drawShape([[2, 0.2], [8, 0.2]]);
    run(g, 1);
    const links = g.drawn[0].links!.map((b) => g.paint!.colourOf(b));
    expect(links[0]).toBeUndefined();
    expect(links[Math.floor(links.length / 2)]).toBe(RED);
  });

  it('stays on through a burrow and on both halves of a plank', () => {
    const hole = (id: string, x: number, to: string): PieceDef => ({ id, shape: { kind: 'box', w: 1.6, h: 0.7 }, x, y: 0.35, fixed: true, burrow: { to } });
    const g = start([pot(RED, 3), hole('a', 3, 'b'), hole('b', 7, 'a'), hen(3, 6)]);
    run(g, 3);
    expect(g.burrows!.count).toBeGreaterThan(0);
    expect(g.body('hen')!.getPosition().x).toBeGreaterThan(5);
    expect(colour(g)).toBe(RED);
    const plank: PieceDef = { id: 'thin', shape: { kind: 'box', w: 4, h: 0.15 }, x: 5, y: 3.4, snaps: 3, skin: 'plank' };
    const h = start([pot(BLUE, 3.6), slab('l', 3.2, 3, 0.4), slab('r', 6.8, 3, 0.4), plank, { ...CATALOG.cannonball.make(), id: 'ball', x: 5, y: 9 }]);
    run(h, 3);
    const halves = h.pieces.filter((p) => p.def.id.startsWith('thin') && p.body.isActive());
    expect(halves.length).toBeGreaterThan(1);
    expect(halves.map((p) => h.paint!.colourOf(p.body))).toEqual(halves.map(() => BLUE));
  });
});

describe('water', () => {
  it('washes it off in a pond, and lets none on while a thing is in it', () => {
    const g = start([pot(RED), hen(5, 7)], { water: [{ x: 0, y: 0, w: 10, h: 3 }] });
    run(g, 0.2);
    expect(colour(g)).toBe(RED);
    run(g, 1.5);
    expect(colour(g)).toBeUndefined();
    run(g, 5);
    expect(g.paint!.count).toEqual({ painted: 1, washed: 1, refused: 0 });
  });

  it('does so out of a geyser and out of a can', () => {
    const vent: PieceDef = { id: 'vent', shape: { kind: 'box', w: 1.4, h: 0.6 }, x: 5, y: 0.3, fixed: true, geyser: { every: 9, first: 1, lasts: 1, high: 3 } };
    const g = start([pot(RED), hen(5, 0.98), vent]);
    run(g, 0.5);
    expect(colour(g)).toBe(RED);
    run(g, 0.7);
    expect(g.paint!.count.washed).toBe(1);
    // A can that hangs on two rails and pours at once, onto a slope. She rolls under the pot, and then under the can.
    const rails = [slab('rail', 6, 5, 1.5, 0.3, { angle: -42 }), slab('rail2', 6.63, 4.8, 0.15, 0.25, { angle: -42 })];
    const can: PieceDef = { id: 'can', shape: { kind: 'box', w: 1.1, h: 0.8 }, x: 6.57, y: 5.23, angle: -42, density: 0.6, pours: 6 };
    const h = start([pot(RED, 3), slab('slope', 5, 2, 9, 0.3, { angle: -6 }), hen(1.5, 2.98), ...rails, can]);
    let was: number | undefined;
    run(h, 6, () => (was = colour(h) ?? was));
    expect(was).toBe(RED);
    expect(colour(h)).toBeUndefined();
  });
});

describe('a nest with a colour', () => {
  it('lets in what has it, and lets the rest roll off', () => {
    const right = run(start([pot(RED), nest(RED), hen()]), 3);
    expect(isIn(right)).toBe(true);
    expect(right.paint!.count.refused).toBe(0);
    for (const pieces of [[pot(BLUE), nest(RED), hen()], [nest(RED), hen()]]) {
      const g = run(start(pieces), 4);
      expect(isIn(g)).toBe(false);
      expect(g.paint!.count.refused).toBe(1);
      expect(g.body('hen')!.getPosition().y).toBeLessThan(0.6);
      expect(Math.abs(g.body('hen')!.getPosition().x - 5)).toBeGreaterThan(1.4);
    }
  });

  it('never leaves anyone balancing on its lid, wherever they come down', () => {
    for (let x = 3.9; x <= 6.1; x += 0.1) {
      const g = run(start([nest(RED), hen(x, 3)]), 5);
      expect(g.body('hen')!.getPosition().y, `${x}`).toBeLessThan(0.6);
    }
  });

  it('doesn’t count who was in there without the colour, but lets them out', () => {
    const g = start([nest(RED), hen(5, 0.65)]);
    run(g, 1);
    expect(g.body('hen')!.getPosition().y).toBeCloseTo(0.65, 1);
    expect(isIn(g)).toBe(false);
    g.body('hen')!.setLinearVelocity({ x: 0, y: 9 });
    let top = 0;
    run(g, 1, () => (top = Math.max(top, g.body('hen')!.getPosition().y)));
    expect(top).toBeGreaterThan(3);
  });

  it('opens under whoever is waiting on it as soon as they are painted', () => {
    // She rests against a post, in the shower of a pot whose paint is held back by a line that is rubbed out.
    const pieces = [pot(RED), nest(RED), slab('post', 6.25, 2.4, 0.3, 1.6), hen(5.6, 2.3)];
    const g = board([...pieces, slab('l', 4, 7, 0.4), slab('r', 6, 7, 0.4)], { erasers: 1 });
    g.drawShape([[3.8, 7.3], [6.2, 7.3]]);
    run(g, 2);
    const y = g.body('hen')!.getPosition().y;
    expect(y).toBeGreaterThan(1.8);
    g.rubOut(g.drawn[0]);
    run(g, 2);
    expect(g.body('hen')!.getPosition().y).toBeLessThan(y - 0.8);
    expect(isIn(g)).toBe(true);
  });

  it('is shut to the shower and to lines, and takes them in once they match', () => {
    const shut = run(start([pot(BLUE), nest(RED), hen(5, 0.65)]), 1);
    expect(colour(shut)).toBeUndefined();
    const V: Vec[] = [[4.4, 3.6], [5, 2.5], [5.6, 3.6]];
    const drawn = (dye: number) => {
      const g = board([pot(dye), nest(RED, 5, { shape: { kind: 'cup', w: 2.6, h: 1.8, t: 0.2 }, y: 0.9 })]);
      expect(g.drawShape(V)).toBe(true);
      run(g, 3);
      return [isIn(g, 'drawn'), g.check({ type: 'touch', a: 'drawn', b: 'nest' })];
    };
    expect(drawn(RED)).toEqual([true, true]);
    expect(drawn(YELLOW)[0]).toBe(false);
  });

  it('comes along with a nest that moves, and with one that a mushroom has made bigger', () => {
    const s = { kind: 'cup' as const, w: 2.2, h: 1.5, t: 0.2 };
    const [l, r, top] = lidOf(s);
    expect([l[1], r[1]]).toEqual([0.75, 0.75]);
    expect(top[1]).toBeGreaterThan(0.75);
    const loose = run(start([nest(RED, 5, { fixed: undefined }), hen(5.3, 3)]), 4);
    expect(isIn(loose)).toBe(false);
    const cap: PieceDef = { id: 'cap', shape: { kind: 'box', w: 3, h: 0.8 }, x: 5, y: 4, fixed: true, mushroom: 'grow' };
    const g = run(start([cap, nest(RED, 5, { fixed: undefined, y: 7 }), hen(5, 12)]), 6);
    expect(isIn(g)).toBe(false);
  });
});

describe('getting on with the rest', () => {
  it('settles with the paint still falling', () => {
    const g = run(start([pot(RED), pot(BLUE, 2), hen(5, 0.45), nest(RED, 8)]), 5);
    expect(g.isMoving()).toBe(false);
    expect(g.settledFor).toBeGreaterThan(2);
    expect(g.paint!.stirring).toBe(false);
  });

  it('is where it was after an undo, and does the same in a replay', () => {
    const level = bare([pot(YELLOW, 3, 12), pot(BLUE, 6, 12), slab('slope', 4, 6, 7, 0.3, { angle: -10 }), nest(GREEN, 8.4), hen(1.2, 7.3)]);
    const played = new Attempt(level);
    played.drawShape([[0.3, 0.1], [0.5, 0.1]]);
    const all = () => [...played.paint!.stains.values()].map((s) => [s.colour, s.at]);
    run(played, 2);
    const then = all();
    expect(then).toHaveLength(1);
    played.drawShape([[0.3, 1.1], [0.5, 1.1]]);
    run(played, 6);
    expect(colour(played)).toBe(GREEN);
    const again = new Playback(played);
    for (let i = 0; i < 1500 && again.steps < played.steps - 5; i++) again.advance(0.031);
    while (again.steps < played.steps) again.step();
    expect(again.body('hen')!.getPosition()).toEqual(played.body('hen')!.getPosition());
    expect(again.paint!.count).toEqual(played.paint!.count);
    const back = new Rewinder().undo(played)!;
    expect([...back.paint!.stains.values()].map((s) => [s.colour, s.at])).toEqual(then);
  });

  it('can be heard', () => {
    const g = start([pot(RED), nest(BLUE), hen()], { water: [{ x: 0, y: 0, w: 3, h: 0.5 }] });
    const sounds = gameSounds(g);
    expect(() => run(g, 4, sounds)).not.toThrow();
    expect(g.paint!.count).toMatchObject({ painted: 1, refused: 1 });
  });

  it('is put into words', () => {
    expect(describePaint(board([pot(RED), nest(RED)]).paint!)).toBe('There is a pot of red paint, marked with a star. Paint falls straight down and colours the first thing in its way, unless that is nailed down. There is a nest with a lid that only opens for red.');
    expect(describePaint(board([pot(YELLOW, 2), pot(BLUE, 8)]).paint!)).toContain('Yellow and blue make green.');
  });

  it('leaves boards without any alone', () => {
    expect(board([hen(), nest(RED, 5, { takes: undefined })]).paint).toBeNull();
  });

  it('stays cheap', () => {
    const pots = [1, 3.6, 6.2, 8.8].map((x, i) => pot(i + 1, x, 13, { shape: { kind: 'box', w: 2.4, h: 0.6 } }));
    const g = board([...pots, ...[1.3, 3.8, 6.3, 8.7].flatMap((x, i): PieceDef[] => [nest(i + 1, x, { id: `n${i}` }), { ...hen(x, 4), id: `h${i}` }])]);
    for (const y of [5, 7, 9]) g.drawShape([[1, y], [3, y + 1], [5, y], [7, y + 1], [9, y]]);
    let best = Infinity;
    for (let i = 0; i < 6; i++) {
      const t = performance.now();
      run(g, 1);
      best = Math.min(best, (performance.now() - t) / 60);
    }
    expect(best).toBeLessThan(1.5);
  });
});

describe('looks', () => {
  /** How light a colour is to the eye, 0 to 100 (CIE L*). */
  const lightness = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 116 * Math.cbrt(0.2126 * r + 0.7152 * g + 0.0722 * b) - 16;
  };

  it('can be told apart without the colours: by how light they are, and by their marks', () => {
    const all = [RED, YELLOW, BLUE, GREEN].map((c) => lightness(lookOf(c).fill)).sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++) expect(all[i] - all[i - 1]).toBeGreaterThan(15);
    for (const c of [RED, YELLOW, BLUE, GREEN]) expect(Math.abs(lightness(lookOf(c).fill) - lightness(lookOf(c).mark))).toBeGreaterThan(45);
    expect(new Set([1, 2, 3, 4].map(markName)).size).toBe(4);
  });
});

describe('in the editor', () => {
  const level = (pieces: PieceDef[], more: Partial<LevelDef> = {}): LevelDef => ({ ...bare(pieces), id: 'my:1', title: 'Mine', goal: 'x', win: [{ type: 'inZone', a: 'hen', zone: 'nest.inside' }], ...more });

  it('goes into a link and back', () => {
    const made = cleanLevel(level([pot(GREEN), nest(GREEN), hen()], { lose: [{ type: 'dyed', a: 'hen', colour: RED }] }))!;
    expect(made.pieces.map((p) => p.dye ?? p.takes)).toEqual([GREEN, GREEN, undefined]);
    const link = decodeLevel(encodeLevel(made));
    if (!link.ok) throw new Error(link.why);
    const back = link.level;
    // Names don't go into a link.
    expect(back.pieces.map((p) => ({ ...p, id: '' }))).toEqual(made.pieces.map((p) => ({ ...p, id: '' })));
    expect(back.lose).toEqual([{ type: 'dyed', a: back.pieces[2].id, colour: RED }]);
  });

  it('offers the colours there can be, green too if it can be mixed, and drops a goal nobody can reach', () => {
    const two = level([pot(YELLOW, 2), pot(BLUE, 8), hen()], { win: [] });
    expect(objects(two, 'dye').map((o) => o.label)).toEqual(['yellow', 'blue', 'green']);
    const goal = makeGoal(two, 'dye', 'hen', 'dye:4')!;
    expect(goal).toEqual({ type: 'dyed', a: 'hen', colour: GREEN });
    expect(defaultGoal({ ...two, win: [goal] })).toBe('Paint the hen green.');
    expect(remove({ ...two, win: [goal] }, 'pot2').level.win).toEqual([]);
    expect(defaultLost({ ...two, lose: [goal] })).toBe('The hen turned green.');
  });

  it('says which nest, and takes one as it comes for anything', () => {
    expect(defaultGoal(level([nest(BLUE), hen()]))).toBe('Put the hen in the blue basket.');
    expect(defaultGoal(level([nest(BLUE, 5, { takes: undefined }), hen()]))).toBe('Put the hen in the basket.');
    expect(addPiece(level([hen()]), 'dyer')!.level.pieces.at(-1)!.dye).toBe(RED);
  });

  it('has the next colour each time in free play', () => {
    let now = level([], { win: [] });
    for (let i = 0; i < 4; i++) now = putIn(now, 'dyer', [2 * i + 1, 12])!.level;
    expect(now.pieces.map((p) => p.dye)).toEqual([RED, YELLOW, BLUE, GREEN]);
  });
});
