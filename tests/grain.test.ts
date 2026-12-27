import { describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { GRAIN_R, TO_THE_METRE, describeSilos, isGrain, readGrain } from '../src/game/grain';
import { LEVELS } from '../src/game/levels';
import { sfx } from '../src/game/sound';
import { STROKE_W } from '../src/game/stroke';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { zigzag } from './shapes';
import { stopwatch } from './stopwatch';

const silo = (x: number, y: number, grains = 30, every = 0.1, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'silo', shape: { kind: 'box', w: 1.2, h: 1.6 }, x, y, fixed: true, silo: { grains, every }, ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const cup = (id: string, x: number, y: number, w = 2.4, h = 2, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'cup', w, h, t: 0.2 }, x, y, fixed: true, skin: 'basket', ...more });
const ball = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
/** Something out of the way, to set it all off. */
const DOT: Vec[] = [[9.6, 0.1], [9.8, 0.1]];

/** A board that has been running for so many seconds. */
function play(pieces: PieceDef[], seconds: number, level: Partial<LevelDef> = {}, line = DOT): Game {
  const g = board(pieces, level);
  g.drawShape(line);
  return run(g, seconds);
}
const spots = (g: Game) => g.silos!.grains.map(({ body }) => body.getPosition());
const count = (g: Game, where: (x: number, y: number) => boolean) => spots(g).filter(({ x, y }) => where(x, y)).length;
const print = (g: Game) => spots(g).map(({ x, y }) => `${x},${y}`).join(' ');

describe('a silo', () => {
  it('is only made where there is one', () => {
    expect(board([ball('hen', 5, 1)]).silos).toBeNull();
    expect(board([silo(5, 10)]).silos!.silos).toHaveLength(1);
  });

  it('waits for the first shape, and then lets them go one by one', () => {
    const g = board([silo(5, 10, 10, 0.5)]);
    run(g, 2);
    expect(g.silos!.grains).toHaveLength(0);
    g.drawShape(DOT);
    run(g, 1.9);
    expect(g.silos!.grains).toHaveLength(4);
    expect(g.silos!.silos[0].left).toBe(6);
    run(g, 6);
    expect(g.silos!.grains).toHaveLength(10);
  });

  it('starts later if it is told to', () => {
    const late = silo(5, 10, 10, 0.5, { silo: { grains: 10, every: 0.5, first: 2 } });
    expect(play([late], 1.9).silos!.grains).toHaveLength(0);
    expect(play([late], 2.1).silos!.grains).toHaveLength(1);
  });

  it('pours out of its lower end, whichever way that is turned', () => {
    const [g] = [play([silo(5, 5, 1, 0.1, { angle: 90 })], 0.1)];
    const [{ x, y }] = spots(g);
    expect(x).toBeGreaterThan(5.8);
    expect(y).toBeCloseTo(5, 0);
  });

  it('only pours while its button is down, and shares a sign with it', () => {
    const press = box('press', 2, 0.25, 1.6, 0.5, { button: { opens: 'silo', load: 1 } });
    const g = play([silo(7, 10), press], 2);
    expect(g.silos!.grains).toHaveLength(0);
    expect(g.isMoving()).toBe(false);
    g.drawShape(zigzag(1.4, 2.6, 0.7, 1.3, 3));
    run(g, 2);
    expect(g.silos!.grains.length).toBeGreaterThan(8);
    expect(g.silos!.silos[0].sign).toBe(0);
    expect(g.gates!.buttons[0].sign).toBe(0);
  });

  it('has the sign after those of gates and belts, as in the editor', () => {
    const pieces = [
      silo(7, 10),
      box('gate', 5, 5, 0.4, 2, { gate: { to: [5, 8] } }),
      box('belt', 3, 5, 2, 0.4, { belt: 1 }),
      ...['silo', 'belt', 'gate'].map((opens, i) => box(`b${i}`, 1 + 3 * i, 0.25, 1.2, 0.5, { button: { opens } })),
    ];
    const g = board(pieces);
    expect(g.gates!.buttons.map((b) => b.sign)).toEqual([2, 1, 0]);
  });

  it('waits while its mouth is stopped up, and that is no reason for the board not to settle', () => {
    const g = play([silo(5, 3, 60, 0.05), box('floor2', 5, 1.75, 1.6, 0.2), box('l', 4.3, 2.2, 0.2, 0.9), box('r', 5.7, 2.2, 0.2, 0.9)], 12);
    expect(g.silos!.silos[0].left).toBeGreaterThan(30);
    expect(g.silos!.silos[0].stopped).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('counts as moving for as long as there is more to come', () => {
    const g = play([silo(5, 10, 3, 4)], 7);
    expect(g.silos!.grains).toHaveLength(2);
    expect(g.isMoving()).toBe(true);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
  });
});

describe('grain', () => {
  it('weighs what a player can work out: four to the metre, sixteen to the hen', () => {
    const g = play([silo(5, 10, 1), ball('hen', 2, 0.45)], 1);
    const mass = g.silos!.grains[0].body.getMass();
    expect(mass * TO_THE_METRE).toBeCloseTo(STROKE_W, 6);
    expect(g.body('hen')!.getMass() / mass).toBeCloseTo(16, 0);
  });

  it('presses a button, and only once there is enough of it', () => {
    const press = (load: number) => [silo(5, 10, 24), box('press', 5, 0.25, 1.8, 0.5, { button: { load } }), box('l', 3.9, 1, 0.3, 2), box('r', 6.1, 1, 0.3, 2)];
    const g = play(press(6), 9);
    expect(g.gates!.buttons[0].weight).toBeCloseTo(6, 0);
    expect(play(press(5), 9).gates!.buttons[0].down).toBe(true);
    expect(play(press(7), 9).gates!.buttons[0].down).toBe(false);
  });

  it('runs off a slope, and stays on what is flatter', () => {
    const shelf = (angle: number) => play([silo(5, 8, 20), box('shelf', 5, 4, 6, 0.3, { angle })], 12);
    expect(count(shelf(26), (_x, y) => y > 2.5)).toBe(0);
    expect(count(shelf(8), (_x, y) => y > 2.5)).toBeGreaterThan(18);
  });

  it('heaps up on the flat, higher in the middle, and comes to rest', () => {
    const g = play([silo(5, 10, 60, 0.05)], 14);
    const high = Math.max(...spots(g).map((p) => p.y));
    const wide = Math.max(...spots(g).map((p) => p.x)) - Math.min(...spots(g).map((p) => p.x));
    expect(high).toBeGreaterThan(0.9);
    expect(wide).toBeGreaterThan(3);
    expect(count(g, (x, y) => Math.abs(x - 5) > 1.5 && y > 0.7 * high)).toBe(0);
    expect(g.isMoving()).toBe(false);
  });

  it('fills a drawn valley, runs through a gap and is held by a dam', () => {
    const posts = [box('a', 3, 5, 0.4, 0.3), box('b', 7, 5, 0.4, 0.3)];
    const valley = play([silo(5, 10), ...posts], 10, {}, [[2.9, 6.5], [5, 4.8], [7.1, 6.5]]);
    expect(count(valley, (_x, y) => y > 3)).toBe(30);
    const floor = (gap: number) => [silo(5, 10), box('a', 2.5 - gap / 2, 5, 5, 0.3), box('b', 7.5 + gap / 2, 5, 5, 0.3)];
    expect(count(play(floor(0.8), 14), (_x, y) => y < 5)).toBe(30);
    expect(count(play(floor(0.2), 14), (_x, y) => y < 5)).toBe(0);
    const ramp = [silo(3, 10, 20), box('ramp', 5, 4, 8, 0.3, { angle: -26 })];
    expect(count(play(ramp, 10), (_x, y) => y > 2)).toBe(0);
    expect(count(play([...ramp, box('dam', 6.4, 4, 0.3, 1.8)], 10), (x) => x < 6.4)).toBe(20);
  });

  it('never goes through a line or the bottom of a basket, however far it falls', () => {
    const g = board([silo(5, 21, 60, 0.05), box('a', 3, 1.5, 0.3, 3), box('b', 7, 1.5, 0.3, 3), cup('cup', 5, 1, 2.6, 1.6)], { tall: 24 });
    g.drawShape([[2.8, 3.2], [7.2, 3.2]]);
    let under = 0;
    let fastest = 0;
    run(g, 9, () => {
      const y = g.drawn[0].body.getPosition().y;
      under = Math.max(under, count(g, (x, at) => Math.abs(x - 5) < 1.8 && at < y - 0.3));
      fastest = Math.max(fastest, ...g.silos!.grains.map(({ body }) => body.getLinearVelocity().length()));
    });
    expect(under).toBe(0);
    expect(fastest).toBeLessThan(10.5);
    const open = play([silo(5, 21, 40, 0.05), cup('cup', 5, 3, 2.6, 2)], 9, { tall: 24 });
    expect(count(open, (x, y) => Math.abs(x - 5) < 1.3 && y < 1.9)).toBe(0);
  });

  it('lets the pen through, and makes way for what it has drawn', () => {
    const g = play([silo(5, 10, 40, 0.05), cup('cup', 5, 1)], 8);
    expect(g.drawShape([[4.2, 0.6], [5.8, 0.6]])).toBe(true);
    run(g, 6);
    expect(g.isMoving()).toBe(false);
    expect(count(g, (_x, y) => y < 0)).toBe(0);
  });

  it('sinks slowly in the water', () => {
    const water = [{ x: 0, y: 0, w: 10, h: 6 }];
    const dry = play([silo(5, 10, 1)], 1.4);
    const wet = play([silo(5, 10, 1)], 1.4, { water });
    expect(spots(dry)[0].y).toBeLessThan(1);
    expect(spots(wet)[0].y).toBeGreaterThan(4);
    expect(spots(run(wet, 5))[0].y).toBeLessThan(0.2);
  });

  it('is gone once it has fallen up and out', () => {
    const g = play([silo(5, 6, 20, 0.1, { angle: 180 })], 8, { upside: [{ x: 0, y: 0, w: 10, h: 20 }] });
    expect(g.silos!.grains).toHaveLength(0);
    expect(g.isMoving()).toBe(false);
  });
});

describe('the condition filled', () => {
  const full = (pieces: PieceDef[], extra: Partial<LevelDef> = {}, a = 'cup', grains = 10, seconds = 10) => {
    const g = board(pieces, { win: [{ type: 'filled', a, grains }], ...extra });
    g.drawShape(DOT);
    for (let i = 0; i < seconds * 60 && g.status === 'running'; i++) g.step();
    return g;
  };

  it('is met by so many grains that lie in a basket, a cart or a zone', () => {
    expect(full([silo(5, 10, 12), cup('cup', 5, 1)]).status).toBe('won');
    expect(full([silo(5, 10, 9), cup('cup', 5, 1)]).status).toBe('running');
    expect(full([silo(5, 10, 12), cup('cup', 5, 1, 2.4, 2, { fixed: false })]).status).toBe('won');
    expect(full([silo(5, 10, 12), { id: 'cup', shape: { kind: 'cart', w: 2.6, h: 1.8 }, x: 5, y: 0.95 }]).status).toBe('won');
    expect(full([silo(5, 10, 12)], { zones: [{ id: 'spot', x: 5, y: 1, w: 4, h: 2 }] }, 'spot').status).toBe('won');
  });

  it('takes no notice of what only falls through', () => {
    const g = full([silo(5, 10, 60, 0.05)], { zones: [{ id: 'spot', x: 5, y: 6, w: 3, h: 4 }], hold: 0 }, 'spot', 4, 6);
    expect(g.status).toBe('running');
  });

  it('can be what loses it', () => {
    const lose = [{ type: 'filled' as const, a: 'cup', grains: 5 }];
    const win = [{ type: 'above' as const, a: 'drawn', y: 1000 }];
    expect(full([silo(5, 10, 12), cup('cup', 5, 1)], { win, lose }).status).toBe('lost');
    const g = board([silo(5, 10, 12), cup('cup', 5, 1)], { win, lose });
    expect(g.silos!.fills).toMatchObject([{ a: 'cup', wanted: 5, spare: true }]);
  });
});

describe('grain and everything else', () => {
  it('breaks no egg, crate or pane, and softens the fall of an egg', () => {
    const egg = ball('egg', 5, 0.4, { skin: 'egg', fragile: 3, shape: { kind: 'ball', r: 0.35 } });
    expect(play([silo(5, 12, 40, 0.05), egg], 8).eggs!.spill).toBeFalsy();
    const pane = box('pane', 5, 3, 3, 0.2, { skin: 'glass', breaks: 2 });
    const g = play([silo(5, 12, 40, 0.05), pane], 8);
    expect(g.crates!.isBroken(g.body('pane')!)).toBe(false);
    // It lies on a line that is gone after four seconds. Without the grain below, that is the end of it.
    const drop = (grains: number) => {
      const posts = [box('l', 4, 7, 0.4, 0.3), box('r', 6, 7, 0.4, 0.3)];
      const side = silo(2.4, 4.2, grains, 0.05, { angle: 90 });
      return play([side, cup('nest', 5, 1, 3.4, 2), ...posts, ball('egg', 5, 7.62, { skin: 'egg', fragile: 6, shape: { kind: 'ball', r: 0.35 } })], 9, { ink: 'vanish' }, [[3.9, 7.25], [6.1, 7.25]]);
    };
    expect(drop(1).eggs!.spill).toBeTruthy();
    const soft = drop(45);
    expect(soft.eggs!.spill).toBeFalsy();
    expect(soft.body('egg')!.getPosition().y).toBeLessThan(3);
  });

  it('wakes no dog and rings no bell', () => {
    const dog: PieceDef = { id: 'dog', shape: { kind: 'dog', w: 1.4 }, x: 3, y: 0.46, naps: 1 };
    const bell = box('bell', 7, 4, 0.8, 0.8, { bell: 3 });
    const g = play([silo(3, 11, 30, 0.05), dog], 8);
    expect(g.hush?.sleepers.every((s) => s.wokeAt === null) ?? true).toBe(true);
    expect(play([silo(7, 11, 30, 0.05), bell], 8).bells!.log).toHaveLength(0);
  });

  it('stirs no bees and is no weight on a fox\u2019s mind', () => {
    const hive = box('hive', 5, 4, 0.9, 1.1, { bees: 5 });
    expect(play([silo(5, 12, 40, 0.05), hive], 8).bees!.count.swarms).toBe(0);
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 5, y: 0.5, fixed: true, faces: 'left', nerve: 1 };
    const g = play([silo(5, 12, 60, 0.05), box('l', 3.6, 0.8, 0.2, 1.6), box('r', 6.4, 0.8, 0.2, 1.6), fox], 8);
    expect(g.yard!.nerves!.hits).toBe(0);
    expect(g.check({ type: 'fled', a: 'fox' })).toBe(false);
  });

  it('is nothing for a vine to climb, and nothing in its way', () => {
    const pot = box('pot', 5, 0.35, 0.9, 0.7, { vine: 5 });
    const water = [{ x: 4, y: 0, w: 2, h: 0.2 }];
    const walls = [box('l', 3.4, 1, 0.3, 2), box('r', 6.6, 1, 0.3, 2)];
    const way = (grains: number) => {
      const g = play([silo(5, 12, grains, 0.05), pot, ...walls], 8, { water });
      return g.vines!.vines[0].stem.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
    };
    expect(way(60)).toBe(way(1));
  });

  it('lands in the mud without a splash each', () => {
    const g = play([silo(5, 10, 40, 0.05)], 6, { mud: [{ x: 0, y: 0, w: 10, h: 1.5 }] });
    expect(g.mud!.splatCount).toBeLessThan(3);
    expect(g.isMoving()).toBe(false);
  });

  it('is blown by a fan, carried by a belt and turned round by nobody', () => {
    const fan = box('fan', 1, 3, 0.8, 2.4, { wind: { reach: 7, push: 12 } });
    const middle = (g: Game) => spots(g).reduce((sum, p) => sum + p.x, 0) / g.silos!.grains.length;
    expect(middle(play([silo(4, 10, 20), fan], 6))).toBeGreaterThan(middle(play([silo(4, 10, 20)], 6)) + 0.5);
    const belt = box('belt', 5, 3, 4, 0.5, { belt: 1.5 });
    expect(count(play([silo(4.5, 10, 10), belt], 9), (x) => x > 6.9)).toBe(10);
  });

  it('goes down a burrow without a sound', () => {
    const g = play([silo(2, 8, 10, 0.4), box('in', 2, 0.3, 1.6, 0.6, { burrow: { to: 'out' } }), box('out', 7, 0.3, 1.6, 0.6, { burrow: {} })], 12);
    expect(count(g, (x) => x > 5)).toBeGreaterThan(5);
    expect(g.burrows!.count).toBe(0);
  });

  it('does not go into a cannon, nor into a bubble', () => {
    const cannon = box('cannon', 5, 1, 1.8, 1, { cannon: { power: 10, fuse: 1 }, angle: 90 });
    expect(play([silo(5, 10, 20), cannon], 6).cannons!.count.rammed).toBe(0);
    const wand = box('wand', 5, 0.4, 0.8, 0.8, { wand: { every: 2, size: 0.6 } });
    const g = play([silo(5, 12, 30), wand], 8);
    expect(g.bubbles!.count.bubblesBurst).toBeGreaterThan(0);
    expect(g.silos!.grains.some(({ body }) => g.bubbles!.holds(body))).toBe(false);
  });

  it('sticks to no honey, and no rope is tied to it', () => {
    const honey = play([silo(5, 10, 40, 0.05), cup('cup', 5, 1)], 7, { inks: ['honey'] });
    honey.drawShape([[4.3, 1], [5.7, 1]]);
    run(honey, 1);
    expect(honey.honey!.welds.some((w) => isGrain(w.other))).toBe(false);
    const rope = play([silo(5, 10, 40, 0.05), cup('cup', 5, 1)], 7, { inks: ['normal', 'rope'] });
    rope.inkPick = 'rope';
    rope.drawShape([[5, 0.8], [5, 4]]);
    const joints = rope.silos!.grains.filter(({ body }) => body.getJointList());
    expect(joints).toHaveLength(0);
  });

  it('is left alone by a goat', () => {
    const goat: PieceDef = { id: 'goat', shape: { kind: 'goat', w: 1.4 }, x: 3, y: 0.6, faces: 'right', fixed: true };
    const g = play([silo(4.4, 8, 20), goat], 8);
    expect(g.goats!.count.butts).toBe(0);
  });
});

describe('an attempt with grain in it', () => {
  const level = bare([silo(5, 10, 30), cup('cup', 5, 1)]);
  /** The scripted game, up to this many steps. */
  const upTo = (steps: number) => {
    const g = new Attempt(level);
    g.drawShape([[2, 6], [4, 6]]);
    for (let i = 0; i < steps; i++) {
      if (i === 90) g.drawShape([[4, 5], [6, 6]]);
      g.step();
    }
    return g;
  };

  it('comes to the same on every try', () => {
    expect(print(upTo(300))).toBe(print(upTo(300)));
  });

  it('is where it was after an undo', () => {
    const back = new Rewinder().undo(upTo(200))!;
    expect(back.steps).toBe(90);
    expect(back.silos!.grains).toHaveLength(15);
    expect(print(back as Game)).toBe(print(upTo(90)));
    expect(back.silos!.silos[0].left).toBe(15);
  });

  it('goes on in free play when the board is changed', () => {
    let g = FreeGame.from({ level: { ...blank(1), pieces: [silo(5, 10, 30), cup('cup', 5, 1)] }, lines: [] });
    g.go();
    for (let i = 0; i < 100; i++) g.step();
    const [n, left, at] = [g.silos!.grains.length, g.silos!.silos[0].left, print(g)];
    expect(n).toBeGreaterThan(5);
    const now = g.board();
    g = g.changed({ now, next: { ...now, pieces: [...now.pieces, ball('hen', 8, 0.45)] } });
    expect(g.silos!.grains).toHaveLength(n);
    expect(g.silos!.silos[0].left).toBe(left);
    expect(print(g)).toBe(at);
  });

  it('comes through a link as it was', () => {
    const def: LevelDef = { ...blank(1), title: 'A lot of grain', goal: 'Fill it.', pieces: [silo(5, 10, 45, 0.15, { silo: { grains: 45, every: 0.15, first: 2 } }), cup('cup', 5, 1)], win: [{ type: 'filled', a: 'cup', grains: 12 }] };
    const back = decodeLevel(encodeLevel(cleanLevel(def)!));
    expect(back.ok && back.level.pieces[0].silo).toEqual({ grains: 45, every: 0.15, first: 2 });
    expect(back.ok && back.level.win[0]).toMatchObject({ type: 'filled', grains: 12 });
  });
});

describe('what is said and heard of it', () => {
  it('is one sound, however many grains', () => {
    const heard = vi.spyOn(sfx, 'grainRun').mockImplementation(() => {});
    const g = board([silo(5, 10, 60, 0.05)]);
    const sounds = gameSounds(g);
    g.drawShape(DOT);
    run(g, 4, sounds);
    expect(heard.mock.calls.length).toBeGreaterThan(8);
    expect(heard.mock.calls.length).toBeLessThanOrEqual(18);
    run(g, 12, sounds);
    const n = heard.mock.calls.length;
    run(g, 2, sounds);
    expect(heard.mock.calls.length).toBe(n);
    heard.mockRestore();
  });

  it('is put into words', () => {
    const g = play([silo(5, 10, 12), cup('cup', 5, 1)], 8, { win: [{ type: 'filled', a: 'cup', grains: 15 }] });
    expect(describeSilos(board([silo(5, 10, 12)]).silos!)).toContain('A silo with 12 grains in it pours from the lower end.');
    expect(readGrain(g.silos)).toBe('The basket holds 12 grains of 15.');
    expect(readGrain(null)).toBe('');
  });
});

describe('what it costs', () => {
  const two = [silo(3, 11, 60, 0.05), silo(7, 11, 60, 0.05, { id: 'other' }), cup('a', 3, 3), cup('b', 7, 3)];
  /** Milliseconds a step takes, for as long as it is on the move and once it lies still. */
  const cost = (level: Partial<LevelDef>, line: Vec[]) => {
    const [moving, still] = [stopwatch(), stopwatch()];
    for (let k = 0; k < 2; k++) {
      const g = board(two, level);
      g.drawShape(line);
      moving.time(() => run(g, 6));
      run(g, 12);
      expect(g.isMoving()).toBe(false);
      still.time(() => run(g, 6));
    }
    return { moving: moving.best / 360, still: still.best / 360 };
  };

  it('stays small with two full silos', () => {
    const { moving, still } = cost({}, DOT);
    expect(moving).toBeLessThan(1.5);
    expect(still).toBeLessThan(0.2);
  });

  it('and with rope on the board', () => {
    const { moving, still } = cost({ inks: ['normal', 'rope'] }, DOT);
    expect(moving).toBeLessThan(2.5);
    expect(still).toBeLessThan(0.3);
  });
});

describe('the levels', () => {
  it('do not win themselves', () => {
    for (const level of LEVELS.filter((l) => l.chapter === 'grain')) {
      const g = board(level.pieces, level);
      g.drawShape([[9.6, 0.15], [9.7, 0.15]]);
      for (let i = 0; i < 1200 && g.status === 'running'; i++) g.step();
      expect(g.status, level.id).not.toBe('won');
    }
  });

  it('has grains of the size the pictures are drawn to', () => {
    expect(GRAIN_R).toBe(0.12);
  });
});
