import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { CATALOG } from '../src/editor/catalog';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { HUSH_LEVELS } from '../src/game/chapters/hush';
import type { Game } from '../src/game/engine';
import { GETS_UP, HAND, LOUD, carries, describeHush, isSoftInk, isSoftPiece, loudness, type Ring } from '../src/game/hush';
import { sfx } from '../src/game/sound';
import { HUSH_SOLUTIONS } from '../src/game/solutions/hush';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';

const dog = (x = 8, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'dog', shape: { kind: 'dog', w: 1.4 }, x, y: 0.49, density: 1, naps: 4, ...more });
const ball = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'ball', shape: { kind: 'ball', r: 0.45 }, x, y, ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const awake = (g: Game, id = 'dog') => g.check({ type: 'woken', a: id });

/** Every ring of the next few seconds, after something was drawn. */
function listen(g: Game, seconds: number, ...lines: Vec[][]): Ring[] {
  for (const l of lines) expect(g.drawShape(l)).toBe(true);
  const heard = new Set<Ring>();
  run(g, seconds, () => g.hush!.rings.forEach((r) => heard.add(r)));
  return [...heard];
}
/** A level line this long that is let go this high above the floor. */
const flat = (length: number, drop: number, x = 0.5): Vec[] => [[x, drop + 0.08], [x + length, drop + 0.08]];
const loudest = (rings: Ring[]) => Math.max(0, ...rings.map((r) => r.loud));

describe('a knock', () => {
  it('is as loud as weight times drop makes it', () => {
    for (const [length, drop] of [[1, 2], [4, 1], [4, 2], [2, 8], [6, 5]]) expect(loudest(listen(board([dog(9.2)]), 3, flat(length, drop))) / loudness(length, drop), `${length} m from ${drop}`).toBeCloseTo(1, 0);
    // A hen weighs as much as four metres.
    expect(loudest(listen(board([dog(9.2), ball(2, 2.45)]), 2, flat(0.3, 0.1, 4))) / loudness(4, 2)).toBeCloseTo(1, 1);
    // Twice as far takes four times as much of either.
    expect(loudness(4, HAND + 1)).toBeCloseTo(2 * loudness(1, HAND + 1));
    expect(loudness(1, HAND + 4)).toBeCloseTo(2 * loudness(1, HAND + 1));
  });

  it('is none from less than a hand’s width, however heavy, right beside him or on top of him', () => {
    expect(listen(board([dog(9.2)]), 3, flat(7.5, 0.4))).toEqual([]);
    const heavy = board([dog(), box('slab', 5.5, 0.9, 3, 1, { density: 3, metal: true })]);
    expect(listen(heavy, 3, flat(0.3, 0.1))).toEqual([]);
    const on = board([dog()]);
    expect(listen(on, 3, [[7, 0.9], [9, 0.9]])).toEqual([]);
    expect(awake(on)).toBe(false);
  });

  it('always wakes him when it is a plank from the top of the board', () => {
    for (const x of [0.4, 3, 6]) {
      const g = board([dog()]);
      listen(g, 3, flat(3.5, 13, x));
      expect(awake(g), `${x}`).toBe(true);
    }
  });

  it('is counted once in a level with ropes, where every step has rounds', () => {
    const g = board([dog(9.2)], { inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    const rings = listen(g, 0.1, [[7.4, 0.2], [8, 0.2]]);
    expect(rings).toEqual([]);
    g.inkPick = 'normal';
    const all = listen(g, 3, flat(4, 2));
    expect(loudest(all) / loudness(4, 2)).toBeCloseTo(1, 1);
    expect(all.length).toBeLessThan(4);
  });

  it('takes four times the drop on the moon', () => {
    expect(loudest(listen(board([dog(9.2), ball(2, 8.45)], { moon: true }), 4, flat(0.3, 0.1, 4))) / loudness(4, 2)).toBeCloseTo(1, 1);
  });

  it('is not what rolls, leans or slides along', () => {
    const g = board([dog(9.2), box('slope', 2, 1, 5, 0.3, { angle: -15, fixed: true }), ball(0.7, 2)]);
    expect(loudest(listen(g, 5, flat(0.3, 0.1, 8)))).toBeLessThan(1);
    expect(g.body('ball')!.getPosition().x).toBeGreaterThan(5);
  });
});

describe('soft things', () => {
  const inks: InkChoice[] = ['normal', 'bouncy', 'ice', 'balloon', 'rope', 'honey', 'vanish', 'copper', 'elastic', 'glider', 'echo', 'magnet', 'sprout', 'portal', 'clay', 'motor'];

  it('make no noise', () => {
    expect(inks.filter(isSoftInk)).toEqual(['balloon', 'rope', 'honey', 'elastic']);
    // A steep line in glider ink drops. One that sails lands softly (see glider.test.ts).
    // Growing ink comes down when it has grown, which is soon for a line that is drawn towards the wall.
    // A portal hangs in the air for good. Clay that falls is still soft (see clay.test.ts).
    for (const ink of inks.filter((i) => i !== 'portal' && i !== 'clay')) expect(loudest(listen(board([dog(9.2)], { inks: [ink, ink === 'normal' ? 'bouncy' : 'normal'] }), 3, ink === 'glider' ? [[1, 2], [1.6, 5]] : ink === 'sprout' ? flat(4, 4).reverse() : flat(4, 4))) > 0, ink).toBe(!isSoftInk(ink));
    const made = (kind: keyof typeof CATALOG) => isSoftPiece({ id: 'x', x: 0, y: 0, ...CATALOG[kind].make() });
    expect((Object.keys(CATALOG) as Array<keyof typeof CATALOG>).filter(made)).toEqual(['hay', 'snowball', 'jelly']);
  });

  it('swallow the noise of what lands on them', () => {
    const on = (floor: PieceDef) => loudest(listen(board([dog(9.2), floor, ball(2.5, 6)]), 3, flat(0.3, 0.1, 6)));
    expect(on(box('bale', 2.5, 0.5, 4, 1, { fixed: true, skin: 'hay' }))).toBeLessThan(1);
    expect(on(box('drift', 2.5, 0.5, 4, 1, { fixed: true, coat: 'snow' }))).toBeLessThan(1);
    expect(on(box('stage', 2.5, 0.5, 4, 1, { fixed: true }))).toBeGreaterThan(4);
  });
});

describe('the sleeping dog', () => {
  it('wakes when the front of the ring gets to him, and stays awake', () => {
    const g = board([dog()]);
    let hit = -1;
    let up = -1;
    g.drawShape(flat(4, 6, 1));
    run(g, 3, () => {
      if (hit < 0 && g.hush!.rings.length) hit = g.hush!.clock;
      if (up < 0 && awake(g)) up = g.hush!.clock;
    });
    expect(up - hit).toBeGreaterThan(0.05);
    expect(up - hit).toBeLessThan(0.36);
    expect(g.hush!.rings.some((r) => r.woke.length > 0)).toBe(true);
    run(g, 10);
    expect(awake(g)).toBe(true);
    expect(g.hush!.count.woofs).toBe(2);
    // On his feet, where he lay.
    const { x, y } = g.body('dog')!.getPosition();
    expect(x).toBeCloseTo(8, 1);
    expect(y).toBeCloseTo(0.49, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('does not add one knock to another, and settles again', () => {
    const g = board([dog()]);
    // From 2.6 m a metre of line is heard for 2.1 m, and it is 2.3 m to him.
    const stages = new Set<number>();
    for (let i = 0; i < 5; i++) {
      expect(g.drawShape(flat(1, 2.6, 4.5))).toBe(true);
      run(g, 1.5, () => stages.add(g.hush!.stage(g.hush!.sleepers[0])));
    }
    expect(awake(g)).toBe(false);
    expect(stages.has(2)).toBe(true);
    run(g, 5);
    expect(g.hush!.stage(g.hush!.sleepers[0])).toBe(0);
    expect(g.isMoving()).toBe(false);
  });

  it('hears further the lighter he sleeps', () => {
    expect(carries(2, 1)).toBeCloseTo(4);
    expect(carries(2, 4)).toBeCloseTo(2);
    expect(carries(2, 10)).toBeLessThan(1.3);
    const g = board([dog(8, { naps: 1 }), dog(8, { id: 'deep', naps: 10, y: 1.6 }), box('shelf', 8, 1, 2, 0.2, { fixed: true })]);
    listen(g, 3, flat(3, 2));
    expect([awake(g), awake(g, 'deep')]).toEqual([true, false]);
  });

  it('wakes when he is thrown about, and gets back on his feet', () => {
    const g = board([dog(5, { y: 6, angle: 170 })]);
    listen(g, 4, flat(0.3, 0.1));
    expect(awake(g)).toBe(true);
    const a = g.body('dog')!.getAngle();
    expect(Math.cos(a)).toBeGreaterThan(0.99);
  });

  it('wakes in the water', () => {
    const g = board([dog(5, { y: 3 })], { water: [{ x: 0, y: 0, w: 10, h: 2 }] });
    listen(g, 4, [[1, 2.2], [1.4, 2.2]]);
    expect(awake(g)).toBe(true);
  });

  it('sleeps on a cart that rolls along', () => {
    const { game } = replay(HUSH_LEVELS.find((l) => l.id === 'hush-cart')!, HUSH_SOLUTIONS['hush-cart']);
    expect(game.status).toBe('won');
    expect(game.body('dog')!.getPosition().x).toBeLessThan(3);
  });

  it('has the hens scatter only if that was the end of it', () => {
    const hen = ball(5, 0.45, { id: 'hen', skin: 'hen' });
    const high = (level: Partial<LevelDef>) => {
      const g = board([dog(), hen], level);
      let top = 0;
      g.drawShape(flat(3, 9, 0.3));
      run(g, 4, () => (top = Math.max(top, g.body('hen')!.getPosition().y)));
      return [g.status, top] as const;
    };
    const [lost, up] = high({ lose: [{ type: 'woken', a: 'dog' }] });
    expect(lost).toBe('lost');
    expect(up).toBeGreaterThan(1);
    const [on, flown] = high({});
    expect(on).toBe('running');
    expect(flown).toBeLessThan(0.6);
  });
});

describe('what is loud by itself', () => {
  const quiet = box('pad', 2, 0.2, 3, 0.4, { fixed: true, skin: 'hay' });
  const ringOf = (g: Game, seconds: number) => loudest(listen(g, seconds, [[9.6, 0.1]]));

  it.each<[string, number, number, PieceDef[], Partial<LevelDef>]>([
    ['thunder', LOUD.thunder, 3, [], { storm: { every: 2 } }],
    ['a rocket', LOUD.bang, 6, [box('rocket', 2, 1, 0.5, 1.2, { density: 1, rocket: { push: 25, lasts: 1 } }), box('fire', 2, 0.2, 1.2, 0.4, { fixed: true, fire: true })], {}],
    ['popcorn', LOUD.corn, 6, [{ id: 'corn', shape: { kind: 'ball', r: 0.25 }, x: 2, y: 0.65, skin: 'kernel', density: 0.8, pops: 1 }, box('fire', 2.9, 0.2, 1.2, 0.4, { fixed: true, fire: true }), box('post', 1.5, 0.5, 0.2, 1, { fixed: true })], {}],
    ['a crate', LOUD.crate, 3, [quiet, box('crate', 2, 0.9, 1, 1, { fixed: true, breaks: 1 }), box('bale', 2, 6, 1, 1, { skin: 'hay', density: 1 })], {}],
    ['glass', LOUD.glass, 3, [quiet, box('pane', 2, 1.4, 0.2, 2, { fixed: true, breaks: 1, skin: 'glass' }), box('bale', 2, 6, 1, 1, { skin: 'hay', density: 1 })], {}],
    ['a thin plank', LOUD.glass, 3, [quiet, box('thin', 2, 1.4, 3, 0.15, { fixed: true, snaps: 1, skin: 'plank' }), box('bale', 2, 6, 1, 1, { skin: 'hay', density: 1 })], {}],
    ['a bell', LOUD.bell, 3, [box('bell', 2, 2, 1, 1, { fixed: true, bell: 1 }), box('bale', 2, 4, 0.6, 0.6, { skin: 'hay', density: 1 })], {}],
  ])('%s', (_, loud, seconds, pieces, level) => {
    const heard = ringOf(board([dog(8, { naps: 10 }), ...pieces], level), seconds);
    expect(heard).toBeGreaterThanOrEqual(loud);
    expect(heard).toBeLessThanOrEqual(loud + LOUD.bellHard);
  });

  it('and the bark of a sheepdog', () => {
    const g = board([dog(9), { ...dog(1), id: 'shep', naps: undefined, herds: 2.5 }, { id: 'sheep', shape: { kind: 'sheep', w: 1.3 }, x: 3.5, y: 0.455, density: 0.8, shies: 2 }]);
    const heard = listen(g, 5, [[2.5, 0.2], [2.8, 0.2]]);
    if (g.herd!.count.barks) expect(loudest(heard)).toBe(LOUD.bark);
    expect(g.herd!.count.barks).toBeGreaterThan(0);
  });
});

describe('an attempt with a sleeping dog', () => {
  const level = { ...bare([dog()]), lose: [{ type: 'woken' as const, a: 'dog' }] };

  it('goes the same way again after an undo', () => {
    const a = new Attempt(level);
    a.drawShape(flat(1, 2.6, 4.5));
    for (let i = 0; i < 70; i++) a.step();
    const { near, at } = a.hush!.sleepers[0];
    const { clock } = a.hush!;
    expect(near).toBeGreaterThan(0.5);
    a.drawShape(flat(4, 9, 1));
    for (let i = 0; i < 200; i++) a.step();
    expect(a.status).toBe('lost');
    const back = new Rewinder().undo(a)!;
    expect(back.status).toBe('running');
    expect([back.hush!.sleepers[0].near, back.hush!.sleepers[0].at, back.hush!.clock]).toEqual([near, at, clock]);
    expect(awake(back)).toBe(false);
  });

  it('is told in sounds', () => {
    const heard: string[] = [];
    for (const name of ['knock', 'bark', 'snore', 'stir'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([dog(), ball(1, 0.45)]);
    const sounds = gameSounds(g);
    g.drawShape(flat(1, 2.6, 4.5));
    run(g, 2, sounds);
    expect(heard).toEqual(['knock', 'stir']);
    g.drawShape(flat(4, 9, 1));
    run(g, 3, sounds);
    expect(heard.filter((h) => h === 'bark')).toHaveLength(2);
    expect(heard).not.toContain('snore');
  });
  afterEach(() => void vi.restoreAllMocks());
});

describe('a sleeping dog elsewhere', () => {
  it('goes into a link and comes out of it', () => {
    const back = decodeLevel(encodeLevel(HUSH_LEVELS[0]));
    if (!back.ok) throw new Error(back.why);
    expect(back.level.lose).toHaveLength(1);
    expect(back.level.pieces.find((q) => q.naps)).toMatchObject({ naps: 4, shape: { kind: 'dog' } });
  });

  it('can be poked awake in free play, and nods off again', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [dog(5)] }, lines: [] });
    g.go();
    for (let i = 0; i < 30; i++) g.step();
    g.poke('dog');
    for (let i = 0; i < 30; i++) g.step();
    expect(awake(g)).toBe(true);
    for (let i = 0; i < 60 * (GETS_UP + 9); i++) g.step();
    expect(awake(g)).toBe(false);
  });

  it('is put into words', () => {
    expect(describeHush(board([dog()]).hush!)).toMatch(/^A dog is asleep, 8 across and 0.5 up\. A knock near him wakes him/);
    expect(describeHush(board([dog(), dog(3, { id: 'two' })]).hush!)).toMatch(/^2 dogs are asleep: 8 across and 0.5 up, asleep; and 3 across/);
  });
});
