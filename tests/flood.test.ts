import { Vec2 } from 'planck';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import type { Game } from '../src/game/engine';
import { BREATH, describeFlood, warnOfFlood } from '../src/game/flood';
import { LEVELS } from '../src/game/levels';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const fixed = { fixed: true };
const FLOOD = { to: 4, speed: 0.5, after: 1 };
/** Something that starts the clock and stays out of the way. */
const DOT: Vec[] = [[0.3, 13]];
const y = (g: Game, id: string) => g.body(id)!.getPosition().y;

function start(pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, { flood: FLOOD, ...extra });
  expect(g.drawShape(DOT)).toBe(true);
  return g;
}

afterEach(() => vi.restoreAllMocks());

describe('rising water', () => {
  it('waits for the first shape, then for its time, and stops at its mark', () => {
    const g = board([], { flood: FLOOD });
    run(g, 5);
    expect(g.flood).toMatchObject({ deep: 0, wait: 1, state: 'coming' });
    g.drawShape(DOT);
    run(g, 0.9);
    expect(g.flood!.state).toBe('coming');
    run(g, 2.1);
    expect(g.flood!.state).toBe('rising');
    expect(g.flood!.deep).toBeCloseTo(1, 6);
    expect(g.pond!.water).toEqual([{ x: 0, y: 0, w: 10, h: g.flood!.deep }]);
    run(g, 10);
    expect(g.flood).toMatchObject({ deep: 4, state: 'full' });
  });

  it('keeps the board busy until it has stopped', () => {
    const g = start([box('step', 5, 0.5, 2, 1, fixed)]);
    run(g, 8.9);
    expect(g.isMoving()).toBe(true);
    run(g, 3);
    expect(g.isMoving()).toBe(false);
  });

  it('is there on no other level', () => {
    const g = board([hen(5, 1)], { water: [{ x: 0, y: 0, w: 10, h: 2 }] });
    expect(g.flood).toBeNull();
    expect(g.pond!.rising).toBeNull();
  });

  it('swallows a pond on its way, without lifting anything twice', () => {
    const water = [{ x: 2, y: 0, w: 3, h: 2 }, { x: 6, y: 5, w: 3, h: 1 }];
    const g = start([], { water });
    run(g, 3);
    expect(g.pond!.water).toEqual([{ x: 2, y: 1, w: 3, h: 1 }, water[1], { x: 0, y: 0, w: 10, h: 1 }]);
    run(g, 7);
    expect(g.pond!.water).toEqual([water[1], { x: 0, y: 0, w: 10, h: 4 }]);
    // The level itself stays as it was made.
    expect(g.level.water).toEqual([{ x: 2, y: 0, w: 3, h: 2 }, { x: 6, y: 5, w: 3, h: 1 }]);
  });
});

describe('what the water does to things', () => {
  it('takes up what floats, at its own pace and without a tremble', () => {
    const g = start([box('log', 5, 0.3, 1.6, 0.6)]);
    run(g, 4);
    const speeds: number[] = [];
    run(g, 4, () => speeds.push(g.body('log')!.getLinearVelocity().y));
    for (const v of speeds) expect(v).toBeCloseTo(FLOOD.speed, 1);
    run(g, 6);
    expect(y(g, 'log')).toBeGreaterThan(3.7);
    expect(g.body('log')!.getLinearVelocity().length()).toBeLessThan(0.02);
  });

  it('wakes what has gone to sleep', () => {
    const g = start([box('log', 5, 0.3, 1.6, 0.6)], { flood: { to: 3, speed: 0.5, after: 5 } });
    run(g, 4.5);
    expect(g.body('log')!.isAwake()).toBe(false);
    run(g, 8);
    expect(y(g, 'log')).toBeGreaterThan(2.5);
  });

  it('leaves what is heavy where it is', () => {
    const g = start([box('safe', 5, 0.3, 1.6, 0.6, { density: 3 })]);
    run(g, 12);
    expect(y(g, 'safe')).toBeCloseTo(0.3, 1);
  });

  it('presses no buttons', () => {
    const g = start([box('button', 5, 0.25, 1.4, 0.5, { fixed: true, button: { opens: 'gate', load: 0.2 } }), box('gate', 8, 1, 0.4, 2, { fixed: true, gate: { to: [8, 6] } })]);
    run(g, 12);
    expect(g.gates!.count.press).toBe(0);
  });

  it('puts out a fire once it gets there', () => {
    const g = start([box('fire', 5, 2, 0.6, 0.4, { fixed: true, fire: true })]);
    run(g, 3);
    expect(g.fires!.isBurning(g.body('fire')!)).toBe(true);
    run(g, 4);
    expect(g.fires!.isBurning(g.body('fire')!)).toBe(false);
  });

  it('puts out a lantern for good, but not one in a boat', () => {
    const lantern = (x: number): PieceDef => box('lantern', x, 1.2, 0.5, 0.7, { density: 2, lamp: 2 });
    const wet = start([lantern(5)], { dark: true });
    run(wet, 10);
    expect(wet.flood!.isOut(wet.body('lantern')!)).toBe(true);
    const dry = board([lantern(5)], { dark: true, flood: FLOOD });
    expect(dry.drawShape([[3.8, 1.6], [3.8, 0.4], [6.2, 0.4], [6.2, 1.6]])).toBe(true);
    run(dry, 12);
    expect(y(dry, 'lantern')).toBeGreaterThan(3);
    expect(dry.flood!.isOut(dry.body('lantern')!)).toBe(false);
  });

  it('sends every fox away, but only once it is up to his belly', () => {
    const fox = (id: string, x: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'fox', w: 1.8 }, x, y: 0.594, ...more });
    const g = start([fox('low', 2, { patrol: { to: 4 } }), fox('high', 8, { y: 2.594, fixed: true, nerve: 3 })]);
    const gone = () => g.yard!.foxes.map((f) => Boolean(f.scare?.fled));
    run(g, 1.6);
    expect(gone()).toEqual([false, false]);
    run(g, 1);
    expect(gone()).toEqual([true, false]);
    run(g, 5);
    expect(gone()).toEqual([true, true]);
    run(g, 3);
    expect(g.isMoving()).toBe(false);
    expect(g.yard!.foxes.every((f) => !f.body.isActive())).toBe(true);
  });
});

describe('birds in the water', () => {
  it('lets one hold her breath for a moment, and no longer', () => {
    const g = start([hen(5, 0.45)]);
    let under = 0;
    run(g, 8, () => {
      if (!under && g.flood!.lungs[0].held > 0) under = g.time;
    });
    expect(g.status).toBe('lost');
    expect(under).toBeGreaterThan(2.5);
    expect(g.time - under).toBeCloseTo(BREATH, 1);
    expect(g.lostMessage).toBe('The hen went under.');
    // The water stops there too.
    const { deep } = g.flood!;
    run(g, 2);
    expect(g.flood!.deep).toBe(deep);
  });

  it('gives her all her breath back when she comes up', () => {
    const g = start([hen(5, 0.45)]);
    const [lungs] = g.flood!.lungs;
    while (lungs.held < 1.5) g.step();
    g.body('hen')!.setPosition(new Vec2(5, 5));
    run(g, 0.05);
    expect(lungs.held).toBe(0);
    // Back down she goes, and has all of it again.
    run(g, 2);
    expect(g.status).toBe('running');
  });

  it('takes her up in a boat, and has nothing on one who is nailed down or in free play', () => {
    const g = board([hen(5, 1.4)], { flood: FLOOD });
    expect(g.drawShape([[3.6, 1.8], [3.6, 0.5], [6.4, 0.5], [6.4, 1.8]])).toBe(true);
    run(g, 14);
    expect(g.status).toBe('running');
    expect(y(g, 'hen')).toBeGreaterThan(3.5);
    expect(run(start([hen(5, 0.45, fixed)]), 12).status).toBe('running');
    expect(run(start([hen(5, 0.45)], { free: true }), 12).status).toBe('running');
  });

  it('gives no air to a boat that is held under', () => {
    const g = board([hen(5, 1.4), box('roof', 5, 2.6, 6, 0.3, fixed)], { flood: FLOOD });
    expect(g.drawShape([[3.6, 1.8], [3.6, 0.5], [6.4, 0.5], [6.4, 1.8]])).toBe(true);
    run(g, 14);
    expect(g.lostMessage).toBe('The hen went under.');
  });
});

describe('taking part in everything else', () => {
  it('comes back as it was when a shape is taken back', () => {
    const def: LevelDef = { ...board([box('log', 5, 0.3, 1.6, 0.6)], { flood: FLOOD }).level };
    let g = new Attempt(def);
    g.drawShape(DOT);
    run(g, 3);
    const before = [g.flood!.deep, y(g, 'log')];
    g.drawShape([[8, 9], [9, 9]]);
    run(g, 3);
    g = new Rewinder().undo(g)!;
    expect([g.flood!.deep, y(g, 'log')]).toEqual(before);
    run(g, 1);
    expect(g.flood!.deep).toBe(before[0]);
  });

  it('is as deep after the same time, however the steps were dealt out', () => {
    const [slow, fast] = [start([box('log', 5, 0.3, 1.6, 0.6)]), start([box('log', 5, 0.3, 1.6, 0.6)])];
    for (let i = 0; i < 300; i++) slow.advance(1 / 60);
    for (let i = 0; i < 100; i++) fast.advance(1 / 20);
    expect(fast.flood!.deep).toBeCloseTo(slow.flood!.deep, 1);
  });

  it('goes into a link and comes out again', () => {
    const level: LevelDef = { ...LEVELS.find((l) => l.id === 'flood-rising-damp')!, flood: { to: 6.25, speed: 0.35, after: 2.5 } };
    const back = decodeLevel(encodeLevel(level));
    expect('level' in back && back.level?.flood).toEqual(level.flood);
  });

  it('is heard dripping, rising, and when someone goes under', () => {
    const heard: string[] = [];
    for (const name of ['countDown', 'gurgle', 'gulp'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([hen(5, 0.45)], { flood: { ...FLOOD, after: 3.5 } });
    const sounds = gameSounds(g);
    g.drawShape(DOT);
    run(g, 8, sounds);
    expect(heard.filter((h) => h === 'countDown')).toHaveLength(3);
    expect(heard).toContain('gurgle');
    expect(heard.filter((h) => h === 'gulp')).toHaveLength(1);
  });

  it('is announced', () => {
    const g = board([], { flood: FLOOD });
    expect(describeFlood(g.flood!)).toContain('until it is 4 metres deep');
    expect(warnOfFlood(FLOOD)).toBe('Nothing moves until your first shape lands. A second later the water comes up.');
  });
});

describe('the levels', () => {
  it.each(LEVELS.filter((l) => l.chapter === 'flood').map((l) => [l.id, l] as const))('%s can\u2019t be solved that way without the water', (id, level) => {
    expect(replay({ ...level, flood: undefined }, SOLUTIONS[id], 14).game.status).not.toBe('won');
  });
});
