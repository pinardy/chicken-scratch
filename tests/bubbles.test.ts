import { describe, expect, it } from 'vitest';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { gameSounds } from '../src/components/gameSounds';
import { LIFE, LIFTS, RISE, describeBubbles, roomIn } from '../src/game/bubbles';
import type { Game } from '../src/game/engine';
import { zigzag } from '../src/game/solutions/shapes';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

type Blow = NonNullable<PieceDef['wand']>;
const wand = (x = 5, y = 0.4, blow: Partial<Blow> = {}, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'wand', shape: { kind: 'box', w: 0.8, h: 0.8 }, x, y, fixed: true, wand: { every: 20, first: 1, size: 0.6, ...blow }, ...more,
});
const ball = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const hen = (x = 5, y = 1.26) => ball('hen', x, y);
const egg = (x: number, y: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x, y, skin: 'egg', fragile: 5 });
const slab = (id: string, x: number, y: number, w: number, h = 0.3, angle = 0): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...(angle && { angle }) });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 5, ...more }) as PieceDef;
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();

/** Under way, with nothing in the way: what was drawn lies in a corner. */
function start(pieces: PieceDef[], level?: Partial<LevelDef>): Game {
  const g = board(pieces, level);
  g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
  return g;
}
/** Where the first bubble has got to when it bursts, or null if it doesn't within that time. */
function burst(g: Game, seconds = 13): Vec | null {
  for (let i = 0; i < seconds * 60; i++) {
    g.step();
    if (g.bubbles!.count.bubblesBurst) return g.bubbles!.pops[0].at;
  }
  return null;
}

describe('a bubble', () => {
  it('comes on the beat, and rises at the same speed whoever is inside, wherever it is', () => {
    const speeds = [start([wand()]), start([wand(), hen()]), start([wand(), hen()], { moon: true }), start([wand(), hen()], { water: [{ x: 0, y: 0, w: 10, h: 9 }] })].map((g) => {
      run(g, 0.95);
      expect(g.bubbles!.bubbles).toHaveLength(0);
      run(g, 3);
      const y = g.bubbles!.bubbles[0].at[1];
      run(g, 1);
      return g.bubbles!.bubbles[0].at[1] - y;
    });
    for (const s of speeds) expect(s).toBeCloseTo(RISE, 1);
  });

  it('takes a hen along, and bursts with her at the end of its days', () => {
    const g = start([wand(), hen(), slab('roof', 5, 8, 3)]);
    run(g, 5);
    expect(g.bubbles!.holds(g.body('hen')!)).toBe(true);
    const [x, y] = g.bubbles!.bubbles[0].at;
    expect(at(g).x).toBeCloseTo(x, 2);
    expect(at(g).y).toBeCloseTo(y, 1);
    expect(y).toBeGreaterThan(5.5);
    run(g, LIFE / 60 - 3.9);
    expect(g.bubbles!.bubbles).toHaveLength(0);
    expect(g.bubbles!.count).toEqual({ bubblesBlown: 1, bubblesFilled: 1, bubblesBurst: 1 });
    run(g, 3);
    expect(at(g).y).toBeLessThan(1.3);
  });

  it('is gone over the top of the board', () => {
    const g = start([wand(5, 6)]);
    run(g, 8.5);
    expect(g.bubbles!.count).toEqual({ bubblesBlown: 1, bubblesFilled: 0, bubblesBurst: 0 });
    expect(g.bubbles!.bubbles).toHaveLength(0);
    const full = start([wand(5, 6), hen(5, 6.86)]);
    run(full, 14);
    expect(full.bubbles!.count.bubblesBurst).toBe(1);
    expect(at(full).y).toBeCloseTo(6.86, 1);
  });

  it('reaches sideways when it is blown that way', () => {
    const g = start([wand(3, 0.5, {}, { angle: -90 }), hen(4.4, 0.45)]);
    run(g, 5);
    expect(at(g).y).toBeGreaterThan(3);
    expect(at(g).x).toBeGreaterThan(4.3);
  });

  it('holds eggs, chicks and small things, but nothing big, heavy or tied, and one at a time', () => {
    for (const p of [egg(5, 1.16), make('chick', { y: 1.16 }), make('kernel', { y: 1.06 })]) {
      const g = start([wand(5, 0.4, { first: 0.5 }), p]);
      run(g, 4);
      expect(g.bubbles!.count.bubblesFilled, p.id).toBe(1);
      expect(at(g, p.id).y, p.id).toBeGreaterThan(4);
    }
    for (const p of [make('cannonball', {}), make('basket', { fixed: false }), ball('big', 5, 1.6, { shape: { kind: 'ball', r: 0.7 } })]) {
      const g = start([wand(), { ...p, y: 1.6 }]);
      run(g, 2);
      expect(g.bubbles!.count).toMatchObject({ bubblesFilled: 0, bubblesBurst: 1 });
    }
    expect(roomIn(0.6)).toBeGreaterThan(0.45);
    expect(LIFTS).toBeGreaterThan(4);
    const two = start([wand(), hen(), slab('l', 4.45, 5, 0.2, 2), slab('r', 5.55, 5, 0.2, 2), slab('sill', 5, 3.9, 0.7), ball('hen2', 5, 4.6)]);
    run(two, 6);
    expect(two.bubbles!.holds(two.body('hen2')!)).toBe(false);
  });

  it('doesn\u2019t mind who sat next to the one it takes', () => {
    const g = start([wand(5, 0.4, {}, { shape: { kind: 'box', w: 3, h: 0.8 } }), hen(), ball('hen2', 5.92, 1.26)]);
    run(g, 5);
    expect(at(g).y).toBeGreaterThan(5);
    expect(at(g, 'hen2').y).toBeLessThan(1.4);
  });
});

describe('what it meets', () => {
  it('bursts on a drawn line, and the hen goes on from there', () => {
    const g = board([wand(), hen(), slab('l', 2, 6, 2), slab('r', 8, 6, 2)]);
    expect(g.drawShape([[1.5, 6.25], [8.5, 6.25]])).toBe(true);
    const spot = burst(g)!;
    expect(spot[1]).toBeCloseTo(6.17 - 0.6, 1);
    expect(at(g).y).toBeCloseTo(spot[1], 1);
    run(g, 2);
    expect(at(g).y).toBeLessThan(1.4);
  });

  it.each(['ice', 'honey', 'rope', 'vanish', 'copper', 'elastic'] as InkChoice[])('bursts on %s, too', (ink) => {
    const g = board([wand(5, 0.4, { first: 0.5 }), slab('l', 3, 3, 1), slab('r', 7, 3, 1)], { inks: [ink] });
    g.drawShape([[3.2, 3.25], [6.8, 3.25]]);
    const spot = burst(g, 4);
    expect(spot).not.toBeNull();
    expect(spot![1]).toBeLessThan(3);
  });

  it('glides along bouncy ink', () => {
    const g = board([wand(), hen(), slab('l', 0.5, 4, 1), slab('r', 7.5, 6, 1)], { inks: ['bouncy'] });
    expect(g.drawShape([[0.15, 4.3], [7.6, 6.5]])).toBe(true);
    run(g, 9);
    expect(g.bubbles!.count.bubblesBurst).toBe(0);
    expect(at(g).x).toBeGreaterThan(5.6);
    expect(at(g).y).toBeGreaterThan(4);
  });

  it('is stuck under a level shelf, and slips off a sloping one', () => {
    const level = start([wand(), hen(), slab('roof', 5, 5, 3)]);
    run(level, 7);
    expect(level.bubbles!.count.bubblesBurst).toBe(0);
    expect(at(level).y).toBeCloseTo(4.25, 1);
    const slope = start([wand(), hen(), slab('roof', 5, 5, 3, 0.3, 20)]);
    run(slope, 9);
    expect(slope.bubbles!.count.bubblesBurst).toBe(0);
    expect(at(slope).x).toBeGreaterThan(6.4);
    expect(at(slope).y).toBeGreaterThan(5.5);
  });

  it('never gets into anything that is nailed down', () => {
    const g = start([wand(5, 0.4, { every: 1 }), slab('a', 4.4, 3, 1.6, 0.3, 40), slab('b', 6, 4.6, 2, 0.3, -30), slab('c', 3.2, 6, 2.4), make('gate', { x: 5, y: 7, gate: { to: [5, 8] } })]);
    run(g, 12, () => {
      for (const b of g.bubbles!.bubbles) {
        const p = g.body('c')!.getLocalPoint({ x: b.at[0], y: b.at[1] });
        const far = Math.hypot(Math.max(0, Math.abs(p.x) - 1.2), Math.max(0, Math.abs(p.y) - 0.15));
        expect(far).toBeGreaterThan(b.r - 0.08);
      }
    });
  });

  it('bursts on animals, scissors, sails and loose things, in fire and in a jet', () => {
    const post = slab('post', 5, 4.2, 0.8);
    const things: PieceDef[] = [
      make('fox', { y: 4 }), make('goat', { y: 4, fixed: true }), make('crow', { y: 4 }), make('snips', { y: 4 }), make('mill', { y: 5 }), { ...slab('fire', 5, 4, 1, 0.4), fire: true },
      { ...slab('geyser', 8, 3.6, 1.4, 0.6, 90), geyser: { every: 9, first: 1, lasts: 8, high: 5 } },
    ];
    for (const p of things) {
      const spot = burst(start([wand(), p]), 6);
      expect(spot, p.id).not.toBeNull();
      expect(spot![1], p.id).toBeLessThan(4.2);
    }
    const spot = burst(start([wand(), post, make('hay', { x: 4.7, y: 4.8 })]), 8);
    expect(spot).toBeNull();
  });

  it('goes through a platform the way that lets things through', () => {
    const up = start([wand(), hen(), { ...slab('hatch', 5, 4, 3), oneway: true }]);
    run(up, 6);
    expect(at(up).y).toBeGreaterThan(6);
    const down = start([wand(), hen(), { ...slab('hatch', 5, 4, 3, 0.3, 180), oneway: true }]);
    run(down, 6);
    expect(at(down).y).toBeLessThan(3.5);
  });

  it('is pushed along by a fan', () => {
    const g = start([wand(), hen(), make('fan', { x: 0.5, y: 5, wind: { reach: 8, push: 12 } })]);
    run(g, 8);
    expect(at(g).x).toBeGreaterThan(6.5);
    expect(g.bubbles!.count.bubblesFilled).toBe(1);
  });

  it('rises against the way things fall, tipped or upside down', () => {
    const tipped = start([wand()], { tilt: 30 });
    tipped.tip(30);
    run(tipped, 5);
    expect(tipped.bubbles!.bubbles[0].at[0]).toBeLessThan(4);
    const zone = start([wand(5, 0.4)], { upside: [{ x: 0, y: 5, w: 10, h: 4 }] });
    run(zone, 10);
    expect(zone.bubbles!.bubbles[0].at[1]).toBeCloseTo(5, 1);
    const from = start([wand(5, 8, {}, { angle: 180 })], { upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    run(from, 4);
    expect(from.bubbles!.bubbles[0].at[1]).toBeLessThan(4.5);
  });

  it('keeps whoever is inside dry, and away from the crow and the bees', () => {
    const wet = start([wand(), hen(), slab('roof', 5, 2.6, 4)], { flood: { to: 6, speed: 2, after: 0 } });
    run(wet, 11);
    expect(wet.status).toBe('running');
    const crow = start([wand(5, 0.4, { first: 0.2 }), egg(5, 1.2), slab('roof', 5, 4, 3), make('crow', { x: 1, y: 4, drops: [1, 1] })]);
    run(crow, 11);
    // He took the line in the corner instead.
    expect(crow.crows!.had.has(crow.body('egg')!)).toBe(false);
    expect(crow.bubbles!.holds(crow.body('egg')!)).toBe(true);
    const bees = start([wand(), hen(), slab('roof', 5, 4, 3), make('hive', { x: 1.5, y: 4 }), make('cannonball', { x: 1.5, y: 7 })]);
    run(bees, 9);
    expect(bees.bees!.count.swarmed).toBe(0);
    expect(at(bees).x).toBeCloseTo(5, 1);
  });

  it('is dropped on by a dot', () => {
    const g = start([wand(), hen()]);
    run(g, 4);
    expect(g.drawShape([[at(g).x, at(g).y + 1]])).toBe(true);
    expect(burst(g, 1)).not.toBeNull();
  });

  it('sets an egg down unharmed from low down, and not from high up', () => {
    const low = board([wand(), egg(5, 1.15), slab('l', 3, 3, 1), slab('r', 7, 3, 1), slab('sill', 5, 0.65, 1.4)].slice(0, 4));
    low.drawShape([[2.6, 3.25], [7.4, 3.25]]);
    burst(low);
    run(low, 2);
    expect(low.eggs!.spill).not.toBeNull();
    const soft = board([wand(), egg(5, 1.15), slab('l', 3, 2.4, 1), slab('r', 7, 2.4, 1)]);
    soft.drawShape([[2.6, 2.65], [7.4, 2.65]]);
    burst(soft);
    run(soft, 2);
    expect(soft.eggs!.spill).toBeNull();
  });
});

describe('getting on with the rest', () => {
  it('leaves the board to settle when its bubbles meet nobody, and in the end even if they do', () => {
    const idle = start([wand(5, 0.4, { every: 2 }), hen(1, 0.45)]);
    run(idle, 4);
    expect(idle.settledFor).toBeGreaterThan(1.5);
    expect(idle.pacing).toBe(true);
    // She lands on the wand again, over and over.
    const g = start([slab('l', 4.3, 3, 0.2, 6), slab('r', 5.7, 3, 0.2, 6), slab('roof', 5, 6.1, 1.6), wand(5, 0.4, { every: 2 }, { shape: { kind: 'box', w: 1, h: 0.8 } }), hen()]);
    let longest = 0;
    run(g, 18, () => (longest = Math.max(longest, g.settledFor)));
    expect(longest).toBeLessThan(0.2);
    run(g, 60);
    expect(g.settledFor).toBeGreaterThan(5);
    expect(g.isMoving()).toBe(false);
    g.drawShape([[8, 0.2], [8.5, 0.2]]);
    run(g, 0.5);
    expect(g.settledFor).toBe(0);
  });

  it('takes notice when a line that was in the way is rubbed out', () => {
    const g = board([wand(5, 0.4, { every: 2 }), slab('l', 3, 3, 1), slab('r', 7, 3, 1), slab('sill', 3.6, 6, 2), ball('hen', 4.52, 6.6)], { erasers: 1 });
    g.drawShape([[2.6, 3.25], [7.4, 3.25]]);
    run(g, 8);
    expect(g.settledFor).toBeGreaterThan(1);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.2);
    expect(g.settledFor).toBe(0);
  });

  it('blows no more once the attempt is over, and comes to an end', () => {
    const g = board([wand(5, 0.4, { every: 2 })], { win: [{ type: 'touch', a: 'drawn', b: 'floor' }], hold: 1.5 });
    g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    run(g, 2);
    expect(g.status).toBe('won');
    expect(g.isMoving()).toBe(true);
    run(g, 13);
    expect(g.bubbles!.count.bubblesBlown).toBe(1);
    expect(g.isMoving()).toBe(false);
    expect(g.bubbles!.showing).toBe(false);
  });

  it('waits its turn while the last one is in the way, and never fills the board', () => {
    const g = start([wand(5, 0.4, { every: 0.5 }), slab('roof', 5, 2.2, 3)]);
    let most = 0;
    run(g, 20, () => (most = Math.max(most, g.bubbles!.bubbles.length)));
    expect(most).toBeLessThan(4);
  });

  it('is where it was after an undo', () => {
    const played = new Attempt(bare([wand(5, 0.4, { every: 2 }), hen(), make('fan', { x: 0.5, y: 5 })]));
    played.drawShape([[9, 0.1], [9.2, 0.1]]);
    run(played, 5.5);
    const all = () => JSON.stringify([played.bubbles!.bubbles.map((b) => [b.at, b.v, b.age, b.off]), at(played)]);
    const before = all();
    played.drawShape([[1, 0.1], [1.2, 0.1]]);
    run(played, 3);
    const back = new Rewinder().undo(played)!;
    expect(JSON.stringify([back.bubbles!.bubbles.map((b) => [b.at, b.v, b.age, b.off]), at(back)])).toBe(before);
    expect(back.bubbles!.holds(back.body('hen')!)).toBe(true);
  });

  it('does the same in the three rounds of a rope level', () => {
    const [a, b] = [start([wand(), hen()]), start([wand(), hen()], { inks: ['normal', 'rope'] })];
    run(a, 6);
    run(b, 6);
    expect(at(b).y).toBeCloseTo(at(a).y, 1);
  });

  it('is foreseen where it goes', () => {
    const g = board([wand(), hen(5, 1.26), slab('l', 2, 6, 2), slab('roof', 5, 9, 4, 0.3, 25)]);
    const plan = g.bubbles!.foresee(g.bubbles!.wands[0], 30);
    expect(plan.takes).toBe(g.body('hen'));
    expect(plan.bursts).toBeNull();
    g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    run(g, 5);
    const b = g.bubbles!.bubbles[0];
    const planned = plan.way[Math.floor(b.age / 30)];
    expect(Math.hypot(planned[0] - b.at[0], planned[1] - b.at[1])).toBeLessThan(0.7);
  });

  it('can be heard, once each', () => {
    const g = start([wand(5, 0.4, { every: 3 }), hen()]);
    const sounds = gameSounds(g);
    expect(() => run(g, 14, sounds)).not.toThrow();
  });

  it('is put into words', () => {
    expect(describeBubbles(board([wand(5, 0.4, { every: 3, first: 1.5 })]).bubbles!)).toContain('There is a bubble wand: a bubble leaves after 1.5 seconds, and then every 3 seconds');
  });

  it('stays cheap', () => {
    let best = Infinity;
    for (let k = 0; k < 3; k++) {
      const g = board([...[2, 5, 8].map((x, i) => wand(x, 0.4, { every: 1, first: 1 }, { id: `w${i}` })), slab('roof', 5, 9, 10), ...[2, 5, 8].map((x, i) => ball(`hen${i}`, x, 1.26))]);
      g.drawShape(zigzag(0.3, 0.6, 0.2, 3, 7));
      const t = performance.now();
      run(g, 10);
      best = Math.min(best, (performance.now() - t) / 600);
    }
    expect(best).toBeLessThan(1.5);
  });
});
