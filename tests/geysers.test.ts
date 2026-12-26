import { describe, expect, it } from 'vitest';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { gameSounds } from '../src/components/gameSounds';
import type { Game } from '../src/game/engine';
import { pathLength } from '../src/game/geometry';
import { describeGeysers, holdsDown } from '../src/game/geyser';
import { zigzag } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { stopwatch } from './stopwatch';

type Jet = NonNullable<PieceDef['geyser']>;
const vent = (geyser: Partial<Jet> = {}, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'vent', shape: { kind: 'box', w: 1.4, h: 0.6 }, x: 5, y: 0.3, fixed: true, geyser: { every: 5, first: 1, lasts: 1.5, high: 5, ...geyser }, ...more,
});
const hen = (x = 5, y = 0.98): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const slab = (id: string, x: number, y: number, w: number, h = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 1, ...more }) as PieceDef;
const LID: Vec[] = [[4, 0.72], [6, 0.72]];

/** Under way, with nothing in the way: what was drawn lies in a corner. */
const start = (pieces: PieceDef[], level?: Partial<LevelDef>): Game => {
  const g = board(pieces, level);
  g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
  return g;
};
/** How far from the vent the lower side of a hen gets. */
function lifts(g: Game, seconds = 4.5): number {
  const v = g.geysers!.vents[0];
  const { x, y } = v.body.getPosition();
  let far = 0;
  run(g, seconds, () => {
    const p = g.body('hen')!.getPosition();
    far = Math.max(far, (p.x - x) * v.dir[0] + (p.y - y) * v.dir[1] - 0.3 - 0.45);
  });
  return far;
}

describe('the jet', () => {
  it.each([1, 2, 5, 9])('lifts a hen by about as much as it says: %s m', (high) => {
    expect(Math.abs(lifts(start([vent({ high }), hen()])) - high)).toBeLessThan(0.05 + 0.05 * high);
  });

  it('does so on the moon, on a tipped board and upside down', () => {
    expect(lifts(start([vent(), hen()], { moon: true }))).toBeCloseTo(5, 0);
    const tipped = start([vent(), hen()], { tilt: 20 });
    tipped.tip(10);
    expect(lifts(tipped)).toBeGreaterThan(4.5);
    const under = [slab('roof', 5, 9.15, 4), vent({}, { y: 8.7, angle: 180 }), hen(5, 8)];
    expect(lifts(start(under, { upside: [{ x: 0, y: 0, w: 10, h: 14 }] }))).toBeCloseTo(5, 0);
  });

  it('keeps time', () => {
    const g = start([vent({ every: 3, first: 1, lasts: 1 })]);
    const on: number[] = [];
    let was = false;
    run(g, 8, () => {
      const is = g.geysers!.isOn(g.geysers!.vents[0]);
      if (is !== was) on.push(Number(g.time.toFixed(1)));
      was = is;
    });
    expect(on).toEqual([1, 2, 4, 5, 7, 8]);
    expect(g.geysers!.count.spouts).toBe(3);
  });

  it('comes after a full round if nothing is said about the first, and always takes a break', () => {
    const g = start([vent({ every: 2, first: undefined, lasts: 9 })]);
    const v = g.geysers!.vents[0];
    run(g, 1.9);
    expect(g.geysers!.isOn(v)).toBe(false);
    expect(g.geysers!.signs(v)).toBeGreaterThan(0.7);
    run(g, 0.2);
    expect(g.geysers!.isOn(v)).toBe(true);
    run(g, 1.5);
    expect(g.geysers!.isOn(v)).toBe(false);
  });

  it('takes a lid up level, and whoever sits on it', () => {
    const g = board([vent({ lasts: 2 }), hen(5.1, 1.4)]);
    expect(g.drawShape(LID)).toBe(true);
    run(g, 2.4);
    const lid = g.drawn[0].body;
    expect(lid.getPosition().y).toBeGreaterThan(4.5);
    expect(Math.abs(lid.getAngle())).toBeLessThan(0.15);
    expect(g.body('hen')!.getPosition().y).toBeGreaterThan(lid.getPosition().y);
  });

  it('is held back by enough of a load, and by what is nailed down', () => {
    const most = holdsDown(vent(), 10);
    const heavy = board([vent()]);
    const load = zigzag(4.2, 5.8, 0.75, 3.4, 18);
    expect(pathLength(load)).toBeGreaterThan(most);
    heavy.drawShape(load);
    const y = () => heavy.drawn[0].body.getWorldCenter().y;
    run(heavy, 0.9);
    const before = y();
    run(heavy, 1.5);
    expect(y()).toBeLessThan(before + 0.1);
    const g = start([vent(), slab('shelf', 5, 3, 3), hen(5, 3.6)]);
    run(g, 2);
    expect(g.body('hen')!.getPosition().y).toBeCloseTo(3.6, 1);
    expect(Math.max(...g.geysers!.vents[0].free)).toBeCloseTo(2.25, 1);
  });

  it('goes through a platform that lets things up', () => {
    const g = start([vent(), { ...slab('hatch', 5, 3, 3), oneway: true }, hen(5, 3.6)]);
    run(g, 2);
    expect(g.body('hen')!.getPosition().y).toBeGreaterThan(5);
  });

  it('shelters what is behind something', () => {
    const g = board([vent({ high: 9 }, { x: 0.3, y: 2, angle: -90 }), slab('floor', 5, 1, 8), slab('stop', 4.4, 1.35, 0.4, 0.4), slab('beam', 4.4, 3.2, 0.4, 0.8), hen(6, 1.6)]);
    expect(g.drawShape([[4, 1.3], [4.05, 3.2]])).toBe(true);
    run(g, 4);
    expect(g.body('hen')!.getPosition().x).toBeCloseTo(6, 1);
    const open = start([vent({ high: 9 }, { x: 0.3, y: 2, angle: -90 }), slab('floor', 5, 1, 8), hen(6, 1.6)]);
    run(open, 4);
    expect(open.body('hen')!.getPosition().x).toBeGreaterThan(6.5);
  });
});

describe('hot water', () => {
  it('puts out fires, on the farm and on a drawn line', () => {
    const g = start([vent(), { ...slab('fire', 5, 3, 1, 0.4), fire: true }]);
    run(g, 0.9);
    const burning = () => g.fires!.kindling.some((k) => k.litAt !== null);
    expect(burning()).toBe(true);
    run(g, 0.6);
    expect(burning()).toBe(false);
    const post = (id: string, x: number) => slab(id, x, 1.5, 0.4, 3);
    const line = board([vent({ every: 20, lasts: 10, high: 2.6 }), post('a', 2), post('b', 8), { ...slab('fire', 2, 3.2, 0.4, 0.4), fire: true }]);
    line.drawShape([[1.9, 3.6], [8, 3.12]]);
    const dry = board([post('a', 2), post('b', 8), { ...slab('fire', 2, 3.2, 0.4, 0.4), fire: true }]);
    dry.drawShape([[1.9, 3.6], [8, 3.12]]);
    run(line, 12);
    run(dry, 12);
    expect(dry.drawn.every((d) => d.gone)).toBe(true);
    expect(line.drawn.some((d) => !d.gone)).toBe(true);
  });

  it('melts ice, warms eggs without breaking them, and scares a fox off', () => {
    const ice = start([vent({ lasts: 3, high: 3 }), make('iceblock', { y: 1.2 })]);
    run(ice, 1);
    const size = () => ice.body('iceblock')!.getMass();
    const before = size();
    run(ice, 2.5);
    expect(size()).toBeLessThan(before);
    const egg = start([vent({ lasts: 3, high: 1.5 }), { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 0.88, skin: 'egg', fragile: 5, hatches: 2 }]);
    run(egg, 3.6);
    expect(egg.hatching!.count.hatched).toBe(1);
    const fox = start([slab('l', 2, 0.3, 4.4, 0.6), slab('r', 7.5, 0.3, 3.4, 0.6), vent(), { id: 'fox', shape: { kind: 'fox', w: 1.5 }, x: 5, y: 1.1 }]);
    run(fox, 1.5);
    expect(fox.geysers!.runaways).toHaveLength(1);
    expect(fox.body('fox')!.isActive()).toBe(false);
  });
});

describe('getting on with the rest', () => {
  it('leaves the board to settle when there is nothing over it, and in the end even if there is', () => {
    const idle = start([vent({ every: 2 }), hen(1, 0.45)]);
    run(idle, 5);
    expect(idle.settledFor).toBeGreaterThan(1.5);
    const g = start([slab('l', 4.1, 5, 0.2, 9), slab('r', 5.9, 5, 0.2, 9), vent({ every: 2, lasts: 1 }), hen()]);
    let longest = 0;
    run(g, 15, () => (longest = Math.max(longest, g.settledFor)));
    expect(longest).toBeLessThan(0.2);
    run(g, 20);
    expect(g.settledFor).toBeGreaterThan(5);
    g.drawShape([[8, 0.2], [8.5, 0.2]]);
    run(g, 0.5);
    expect(g.settledFor).toBe(0);
  });

  it('finishes its jet once the attempt is over, and starts no other', () => {
    const g = board([vent({ every: 2, lasts: 1 })], { win: [{ type: 'touch', a: 'drawn', b: 'floor' }], hold: 1.2 });
    g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    run(g, 1.6);
    expect(g.status).toBe('won');
    expect(g.isMoving()).toBe(true);
    run(g, 5);
    expect(g.geysers!.count.spouts).toBe(1);
    expect(g.isMoving()).toBe(false);
    expect(g.geysers!.showing).toBe(false);
  });

  it('is where it was after an undo', () => {
    const level = bare([vent({ every: 3 }), hen()]);
    const played = new Attempt(level);
    played.drawShape([[9, 0.1], [9.2, 0.1]]);
    run(played, 4.5);
    const { age } = played.geysers!.vents[0];
    const { x, y } = played.body('hen')!.getPosition();
    played.drawShape([[1, 0.1], [1.2, 0.1]]);
    run(played, 3);
    const back = new Rewinder().undo(played)!;
    expect(back.geysers!.vents[0].age).toBe(age);
    const p = back.body('hen')!.getPosition();
    expect([p.x, p.y]).toEqual([x, y]);
  });

  it('can be heard, once each', () => {
    const g = start([vent({ every: 3, first: 2 })]);
    const sounds = gameSounds(g);
    expect(() => run(g, 4, sounds)).not.toThrow();
    expect(g.geysers!.count).toEqual({ rumbles: 1, spouts: 1, scalded: 0 });
  });

  it('is put into words', () => {
    const one = board([vent({ every: 5, first: 2.5, lasts: 1.5, high: 6 })]).geysers!;
    expect(describeGeysers(one)).toBe('There is a geyser: hot water shoots out after 2.5 seconds, and then every 5 seconds for 1.5 seconds, 6 metres up. It carries along whatever is in its way.');
    const side = board([vent({ every: 1, first: undefined, lasts: 0.5 }, { angle: -90 })]).geysers!;
    expect(describeGeysers(side)).toContain('every 1 second for 0.5 seconds, 5 metres to the right');
  });

  it('stays cheap', () => {
    const vents = [2, 4, 6, 8].map((x, i): PieceDef => vent({ every: 1, first: 1, lasts: 0.5, high: 13 }, { id: `v${i}`, x }));
    const g = board([...vents, ...[2, 4, 6, 8].map((x, i): PieceDef => ({ ...hen(x), id: `hen${i}` }))]);
    for (const y of [2, 4, 6]) g.drawShape(zigzag(1, 9, y, y + 1, 7));
    const watch = stopwatch();
    watch.time(() => run(g, 10));
    expect(watch.best / 600).toBeLessThan(3);
  });
});
