import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { blank } from '../src/free/toys';
import { FreeGame } from '../src/free/freeGame';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { clearTop } from '../src/game/noteSpot';
import { sfx } from '../src/game/sound';
import { badgeAt, describeStorm, warnOfStorm } from '../src/game/storm';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const loose = { fixed: undefined };
const ball = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const hen = (x: number, y: number): PieceDef => ball('hen', x, y, { skin: 'hen' });
const fox = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'fox', shape: { kind: 'fox', w: 1.6 }, x, y, fixed: true, ...more });
const STORM = { every: 3 };
/** Something that starts the clock and lies low. */
const DOT: Vec[] = [[0.3, 0.3]];
const next = (g: Game) => g.storm!.peak?.def?.id ?? (g.storm!.peak ? 'ink' : null);

function start(pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, { storm: STORM, ...extra });
  expect(g.drawShape(DOT)).toBe(true);
  return g;
}
/** The board just after its first strike. */
const struck = (pieces: PieceDef[], extra: Partial<LevelDef> = {}) => run(start(pieces, extra), 3);
const there = (g: Game, id: string) => g.body(id)!.isActive();

afterEach(() => vi.restoreAllMocks());

describe('what is struck', () => {
  it('is the highest solid thing, and that can be seen before the first shape', () => {
    const g = board([box('low', 2, 1, 1, 2), box('high', 5, 2, 1, 4), hen(8, 0.45)], { storm: STORM });
    expect(next(g)).toBe('high');
    expect(g.storm!.peak!.at).toEqual([5, 4]);
    g.drawShape([[8, 5], [8, 6]]);
    expect(next(g)).toBe('ink');
    expect(g.storm!.peak!.at[1]).toBeCloseTo(6.08, 1);
  });

  it('is not corn, nor anything wholly above the board', () => {
    const star: PieceDef = { id: 'corn', shape: { kind: 'star', r: 0.4 }, x: 5, y: 9 };
    expect(next(board([star, box('post', 3, 1, 1, 2), box('beam', 5, 15, 4, 0.5)], { storm: STORM }))).toBe('post');
    expect(next(board([star], { storm: STORM }))).toBeNull();
  });

  it('is the one further left if two are as high, whatever order they come in', () => {
    const [a, b] = [box('a', 2, 2, 1, 4), box('b', 7, 2, 1, 4)];
    expect(next(board([a, b], { storm: STORM }))).toBe('a');
    expect(next(board([b, a], { storm: STORM }))).toBe('a');
  });

  it('is found at the top corner of something that leans', () => {
    const [x, y] = board([box('ramp', 5, 5, 4, 0.2, { angle: -20 })], { storm: STORM }).storm!.peak!.at;
    expect(x).toBeLessThan(3.3);
    expect(y).toBeCloseTo(5 + 2 * Math.sin(Math.PI / 9) + 0.1 * Math.cos(Math.PI / 9), 5);
  });
});

describe('when', () => {
  it('waits for the first shape, and keeps to its beat', () => {
    const g = board([box('post', 5, 2, 1, 4)], { storm: { every: 2, first: 3 } });
    run(g, 5);
    expect(g.storm!.count.thunders).toBe(0);
    expect(g.storm!.wait).toEqual({ left: 180, of: 180 });
    g.drawShape(DOT);
    const at: number[] = [];
    run(g, 8, () => g.storm!.count.thunders > at.length && at.push(Math.round(g.time * 60)));
    expect(at).toEqual([180, 300, 420]);
  });

  it('keeps the board busy only for as long as a strike would change something', () => {
    const g = start([box('post', 5, 2, 1, 4)]);
    run(g, 2.5);
    expect(g.isMoving()).toBe(true);
    run(g, 1.5);
    expect(g.isMoving()).toBe(false);
  });

  it('is there on no other level', () => {
    expect(board([hen(5, 1)]).storm).toBeNull();
  });
});

describe('what a strike does', () => {
  it('ends the attempt if it is a bird, and says so', () => {
    for (const [def, name] of [[hen(5, 0.45), 'hen'], [ball('egg', 5, 0.45, { skin: 'egg', fragile: 5 }), 'egg'], [ball('chick', 5, 0.45, { skin: 'chick' }), 'chick']] as const) {
      const g = struck([def]);
      expect(g.status).toBe('lost');
      expect(g.lostMessage).toBe(`Lightning struck the ${name}.`);
    }
  });

  it('sets fire to what burns and burns down a drawn line from the spot', () => {
    const g = struck([box('hay', 5, 0.5, 1, 1, { ...loose, skin: 'hay', burns: 2 })]);
    expect(g.check({ type: 'burning', a: 'hay' })).toBe(true);
    const f = board([box('low', 9, 0.2, 1, 0.4)], { storm: STORM });
    f.drawShape([[5, 0.2], [5, 4]]);
    run(f, 3.2);
    expect(f.fires!.busy).toBe(true);
    run(f, 8);
    expect(f.drawn[0].gone).toBe(true);
  });

  it('leaves ice ink, iron, rods, plain wood and goats as they are, however often', () => {
    for (const def of [box('it', 5, 1.5, 0.2, 3, { rod: true }), box('it', 5, 1, 1, 2), ball('it', 5, 0.45, { metal: true })]) {
      const g = run(struck([def]), 6);
      expect(there(g, 'it')).toBe(true);
      expect(g.fires!.busy).toBe(false);
      expect(g.check({ type: 'struck', a: 'it' })).toBe(true);
    }
    const g = board([], { storm: STORM, ink: 'ice' });
    g.drawShape([[4, 1], [6, 1]]);
    run(g, 8);
    expect(g.drawn[0].gone).toBeFalsy();
  });

  it('takes ice, snowballs, crates and glass away', () => {
    const all: PieceDef[] = [
      box('it', 5, 0.5, 1, 1, { ...loose, melts: 4, density: 0.9 }),
      ball('it', 5, 0.45, { skin: 'snow' }),
      box('it', 5, 0.5, 1, 1, { ...loose, breaks: 10 }),
      box('it', 5, 1, 0.2, 2, { skin: 'glass', breaks: 10 }),
    ];
    for (const def of all) expect(there(struck([def]), 'it'), JSON.stringify(def)).toBe(false);
  });

  it('counts a melted block and a smashed crate as such', () => {
    expect(struck([box('ice', 5, 0.5, 1, 1, { melts: 4 })]).check({ type: 'melted', a: 'ice' })).toBe(true);
    expect(struck([box('crate', 5, 0.5, 1, 1, { ...loose, breaks: 10 })]).check({ type: 'broken', a: 'crate' })).toBe(true);
  });

  it('lights a rocket', () => {
    const g = struck([box('rocket', 5, 0.75, 0.6, 1.5, { ...loose, density: 1, rocket: { push: 24, lasts: 1.4 } })]);
    expect(g.rockets!.busy).toBe(true);
    run(g, 1.5);
    expect(g.check({ type: 'lit', a: 'rocket' })).toBe(true);
    expect(g.body('rocket')!.getPosition().y).toBeGreaterThan(3);
  });

  it('sends foxes and crows off for good, and whatever stood on them comes down', () => {
    const g = struck([fox(5, 0.53), box('step', 8, 0.4, 1, 0.8)]);
    run(g, 3.5);
    expect(there(g, 'fox')).toBe(false);
    expect(g.storm!.count.dashes).toBe(1);
    expect(g.isMoving()).toBe(false);
    const c = start([{ id: 'crow', shape: { kind: 'crow', w: 1 }, x: 5, y: 5, fixed: true, drops: [2, 3] }], { storm: { every: 1 } });
    run(c, 4);
    expect(c.crows!.crows[0].mood).toBe('off');
    // His perch is still there.
    expect(c.storm!.peak!.at[1]).toBeLessThan(5);
  });

  it('comes after the winning step no more', () => {
    const g = start([box('post', 5, 2, 1, 4)], { win: [{ type: 'struck', a: 'post' }], hold: 0 });
    run(g, 10);
    expect(g.status).toBe('won');
    expect(g.time).toBeCloseTo(3, 1);
    expect(g.storm!.count.thunders).toBe(1);
    // The last bolt still fades.
    expect(g.storm!.flash).toBeNull();
  });
});

describe('taking part in everything else', () => {
  const pieces = [ball('iron', 5, 4.45, { metal: true }), box('post', 5, 2, 0.6, 4), box('hay', 8, 0.5, 1, 1, { ...loose, skin: 'hay', burns: 2 })];
  const state = (g: Game) => [g.time, g.storm!.age, g.storm!.steps, g.storm!.count, g.storm!.bolt, next(g), g.body('iron')!.getPosition().x];

  it('goes back in time with undo, and strikes the same again', () => {
    let g = new Attempt(board(pieces, { storm: STORM }).level);
    g.drawShape([[4.2, 5.4], [3, 6]]);
    run(g, 3.5);
    const before = structuredClone(state(g));
    g.drawShape([[8, 9], [8, 10]]);
    run(g, 3.5);
    expect(state(g)).not.toEqual(before);
    g = new Rewinder().undo(g)!;
    expect(state(g)).toEqual(before);
  });

  it('goes by steps, however many come at once', () => {
    const [slow, fast] = [start(pieces), start(pieces)];
    for (let i = 0; i < 1200; i++) slow.advance(1 / 60);
    for (let i = 0; i < 400; i++) fast.advance(1 / 20);
    const till = Math.max(slow.storm!.age, fast.storm!.age) + 1;
    for (const g of [slow, fast]) while (g.storm!.age < till) g.step();
    expect(state(fast)).toEqual(state(slow));
  });

  it('goes into a link and comes out again', () => {
    for (const level of LEVELS.filter((l) => l.chapter === 'storm')) {
      const back = decodeLevel(encodeLevel(level));
      expect('level' in back && back.level?.storm).toEqual(level.storm);
    }
  });

  it('goes on in free play when the board changes, and nobody loses', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [hen(5, 0.45), box('hay', 8, 0.4, 0.8, 0.8, { ...loose, skin: 'hay', burns: 2 })] }, lines: [] });
    g.go();
    run(g, 1);
    const now = g.board();
    const stormy = g.changed({ now, next: { ...now, storm: STORM } });
    run(stormy, 2);
    const again = stormy.copy();
    expect(again.storm!.age).toBe(stormy.storm!.age);
    run(again, 1.2);
    expect(again.storm!.count.thunders).toBe(1);
    expect(again.status).toBe('running');
    const calm = again.board();
    expect(again.changed({ now: calm, next: { ...calm, storm: undefined } }).storm).toBeNull();
  });

  it('is heard', () => {
    const heard: string[] = [];
    for (const name of ['brew', 'thunder', 'yelp'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([fox(5, 0.53)], { storm: STORM });
    const sounds = gameSounds(g);
    g.drawShape(DOT);
    run(g, 4, sounds);
    expect(heard).toEqual(['brew', 'thunder', 'yelp']);
  });

  it('is announced', () => {
    const g = board([hen(5, 0.45)], { storm: { every: 4, first: 2 } });
    expect(describeStorm(g.storm!)).toContain('after 2 seconds, and then every 4 seconds');
    expect(describeStorm(g.storm!)).toContain('At the moment that is the hen.');
    expect(warnOfStorm({ every: 4 })).toBe('Nothing moves until your first shape lands. 4 seconds later lightning strikes whatever is highest.');
  });

  it('keeps its badge on the screen, and the opening note off it', () => {
    for (const x of [0.1, 5, 9.9]) for (const y of [0, 5, 13, 14, 20]) {
      const [bx, by] = badgeAt([x, y]);
      expect(bx).toBeGreaterThan(0.42);
      expect(bx).toBeLessThan(9.58);
      expect(by).toBeGreaterThan(0.42);
      expect(by).toBeLessThan(13.58);
    }
    const note = { top: 13.7, w: 8, h: 1 };
    expect(clearTop(board([box('mast', 5, 2, 0.4, 4)], { storm: STORM }), 5, note)).toBe(13.7);
    // The mast itself is out of its way, but not what hangs above it.
    const mast = [box('mast', 5, 6, 0.4, 12)];
    expect(clearTop(board(mast, { storm: STORM }), 5, note)).toBeLessThan(clearTop(board(mast), 5, note));
  });
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'storm');

  // On that one there is nothing to it but the storm.
  it.each(levels.filter((l) => l.id !== 'storm-umbrella').map((l) => [l.id, l] as const))('%s can’t be solved that way without the storm', (id, level) => {
    expect(replay({ ...level, storm: undefined }, SOLUTIONS[id], 30).game.status).not.toBe('won');
  });

  it('has a hen who can’t stay up there without something over her head', () => {
    const { game } = replay(levels.find((l) => l.id === 'storm-umbrella')!, [{ at: 0, points: [[9, 0.5]] }], 14);
    expect(game.lostMessage).toBe('Lightning struck the hen.');
  });
});
