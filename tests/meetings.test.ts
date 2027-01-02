import { describe, expect, it } from 'vitest';
import type { Game } from '../src/game/engine';
import type { LevelDef, PieceDef } from '../src/game/types';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { board } from './board';

/** Where parts that were made apart from each other meet on one board. */

const hen = (x: number, y = 0.45): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
/** A board under way for so many seconds, or until it is over, since something was drawn in the corner. */
function play(pieces: PieceDef[], level: Partial<LevelDef>, seconds: number): Game {
  const game = board(pieces, level);
  game.drawShape([[9.5, 0.1], [9.7, 0.1]]);
  for (let i = 0; i < seconds * 60 && game.status === 'running'; i++) game.step();
  return game;
}

describe('paint', () => {
  const pot = (x: number, y: number, dye: number): PieceDef => ({ id: `pot${dye}`, shape: { kind: 'box', w: 1.2, h: 0.6 }, x, y, fixed: true, dye });

  it('stays on an egg that hatches, and on the chick', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 1.2, h: 0.4 }, x: 4, y: 0.2, fixed: true, fire: true };
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5.4, y: 0.35, skin: 'egg', fragile: 5, hatches: 1 };
    const game = play([fire, egg, pot(5.4, 4, 3), hen(8)], {}, 2);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(game.paint!.colourOf(game.body('egg')!)).toBe(3);
  });

  it('neither puts out a fire nor bends in the wind', () => {
    const coal: PieceDef = { id: 'coal', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 0.35, fire: true };
    const fan: PieceDef = { id: 'fan', shape: { kind: 'box', w: 0.8, h: 1.6 }, x: 1, y: 3, fixed: true, wind: { reach: 8, push: 9 } };
    const game = play([coal, fan, pot(5, 6, 1)], {}, 1);
    expect(game.fires!.kindling.some((k) => k.litAt !== null)).toBe(true);
    expect(game.paint!.colourOf(game.body('coal')!)).toBe(1);
    expect(Math.min(...game.paint!.pots[0].far)).toBeCloseTo(5, 1);
    expect(Math.max(...game.paint!.pots[0].far)).toBeCloseTo(5.7, 1);
  });

  it('is on whatever a mushroom has made bigger, and what is bigger still gets into its nest', () => {
    const cap: PieceDef = { id: 'cap', shape: { kind: 'box', w: 3, h: 0.6 }, x: 5, y: 6, fixed: true, mushroom: 'grow' };
    const nest: PieceDef = { id: 'nest', shape: { kind: 'cup', w: 3, h: 2, t: 0.2 }, x: 5, y: 1, fixed: true, skin: 'basket', takes: 1 };
    const game = play([cap, nest, pot(5, 12, 1), hen(5, 9)], {}, 6);
    expect(game.paint!.colourOf(game.body('hen')!)).toBe(1);
    expect(game.check({ type: 'inZone', a: 'hen', zone: 'nest.inside' })).toBe(true);
  });
});

describe('a thunderstorm', () => {
  it('wakes the bees when it strikes their hive', () => {
    const hive: PieceDef = { id: 'hive', shape: { kind: 'box', w: 0.9, h: 1.1 }, x: 2, y: 9, fixed: true, bees: 5 };
    expect(play([hive, hen(6)], { storm: { every: 2 } }, 1.9).bees!.count.swarms).toBe(0);
    expect(play([hive, hen(6)], { storm: { every: 2 } }, 3).bees!.count.swarms).toBe(1);
  });

  it('takes a chick that has only just hatched for a bird', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 1.2, h: 0.4 }, x: 4, y: 8.2, fixed: true, fire: true };
    const shelf: PieceDef = { id: 'shelf', shape: { kind: 'box', w: 2, h: 0.3 }, x: 5.5, y: 8.25, fixed: true };
    const post: PieceDef = { id: 'post', shape: { kind: 'box', w: 0.2, h: 0.5 }, x: 6.4, y: 8.5, fixed: true };
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5.4, y: 8.75, skin: 'egg', fragile: 5, hatches: 1 };
    const game = play([fire, shelf, post, egg], { storm: { every: 3 } }, 4);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(game.lostMessage).toBe('Lightning struck the chick.');
  });
});

describe('an upside-down zone', () => {
  const upside = [{ x: 3, y: 0, w: 4, h: 8 }];
  const ceiling: PieceDef = { id: 'ceiling', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 6, fixed: true };

  it('has an egg hatch on the ceiling, and the chick walk along it to the hen', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 4.2, y: 5.4, skin: 'egg', fragile: 5, hatches: 1 };
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.4, h: 0.4 }, x: 3.2, y: 5.2, fixed: true, fire: true };
    const game = play([ceiling, fire, egg, hen(6.3, 5.3)], { upside }, 5);
    expect(game.hatching!.count.hatched).toBe(1);
    const chick = game.body('egg')!.getPosition();
    expect(chick.y).toBeGreaterThan(5.4);
    expect(chick.x).toBeGreaterThan(4.9);
  });

  it('is no hiding place from the bees', () => {
    const hive: PieceDef = { id: 'hive', shape: { kind: 'box', w: 0.9, h: 1.1 }, x: 1, y: 9, fixed: true, bees: 5 };
    const ball: PieceDef = { id: 'ball', shape: { kind: 'ball', r: 0.3 }, x: 1, y: 11, metal: true };
    const game = play([ceiling, hive, ball, hen(4.2, 5.3)], { upside }, 5);
    expect(game.bees!.count.swarmed).toBeGreaterThan(0);
    expect(game.body('hen')!.getPosition().x).toBeGreaterThan(5);
  });

  it('has things roll the other way there when the board is tipped', () => {
    const game = board([ceiling, hen(5, 5.4), { id: 'low', shape: { kind: 'ball', r: 0.4 }, x: 8.5, y: 0.4 }], { upside, tilt: 20 });
    game.tip(20);
    game.drawShape([[0.3, 0.1], [0.5, 0.1]]);
    for (let i = 0; i < 45; i++) game.step();
    // The right side is down, so what falls up goes to the left.
    expect(game.body('low')!.getPosition().x).toBeGreaterThan(8.7);
    expect(game.body('hen')!.getPosition().x).toBeLessThan(4.8);
  });
});

describe('mushrooms', () => {
  const patch = (x: number, y: number, mushroom: 'shrink' | 'grow'): PieceDef => ({ id: 'patch', shape: { kind: 'box', w: 1.6, h: 1 }, x, y, fixed: true, mushroom });
  const radius = (game: Game, id: string) => game.body(id)!.getFixtureList()!.getShape().getRadius();

  it('shrink an egg, and a small chick hatches', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.6, h: 0.4 }, x: 3.8, y: 0.2, fixed: true, fire: true };
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 1.6, skin: 'egg', hatches: 1 };
    const game = play([patch(5, 0.5, 'shrink'), fire, egg], {}, 4);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(radius(game, 'egg')).toBeLessThan(0.2);
  });

  it('are nothing for lightning to strike', () => {
    const game = play([patch(5, 12, 'grow'), { id: 'post', shape: { kind: 'box', w: 0.4, h: 3 }, x: 2, y: 1.5, fixed: true }], { storm: { every: 2 } }, 3);
    expect(game.check({ type: 'struck', a: 'post' })).toBe(true);
  });

  it('leave a thing falling up where it did', () => {
    const upside = [{ x: 3, y: 0, w: 4, h: 8 }];
    const ceiling: PieceDef = { id: 'ceiling', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 6, fixed: true };
    const game = play([ceiling, patch(5, 3, 'grow'), hen(5, 1)], { upside }, 5);
    expect(radius(game, 'hen')).toBeCloseTo(0.9, 2);
    expect(game.body('hen')!.getPosition().y).toBeCloseTo(6 - 0.15 - 0.9, 1);
  });

  it('are something to tip things into', () => {
    const game = board([patch(8, 0.5, 'shrink'), hen(5)], { tilt: 20 });
    game.tip(20);
    game.drawShape([[0.3, 0.1], [0.5, 0.1]]);
    for (let i = 0; i < 180; i++) game.step();
    expect(radius(game, 'hen')).toBeCloseTo(0.225, 2);
  });
});

describe('a one-way platform', () => {
  const way = (x: number, y: number, w = 4, angle = 0): PieceDef => ({ id: 'way', shape: { kind: 'box', w, h: 0.2 }, x, y, angle, fixed: true, oneway: true });
  const y = (game: Game, id: string) => game.body(id)!.getPosition().y;

  it('lets the mole throw a hen up through it, and catches her', () => {
    const mole: PieceDef = { id: 'mole', shape: { kind: 'box', w: 1.8, h: 0.6 }, x: 5, y: 0.3, fixed: true, mole: { every: 1, kick: 11 } };
    const game = play([mole, way(5, 4), hen(5, 1)], {}, 6);
    expect(game.oneways!.count.passed).toBe(1);
    expect(y(game, 'hen')).toBeCloseTo(4.1 + 0.45, 1);
  });

  it('is ground for a pig, and lets one through who comes from the wrong side', () => {
    const pig = (at: number): PieceDef => ({ id: 'pig', shape: { kind: 'pig', w: 1.4 }, x: 3.4, y: at, density: 1, trots: 2 });
    const corn = (at: number): PieceDef => ({ id: 'corn', shape: { kind: 'star', r: 0.4 }, x: 6.6, y: at });
    const over = play([way(5, 3, 6), pig(3.6), corn(3.6)], {}, 5);
    expect(over.body('pig')!.getPosition().x).toBeGreaterThan(5);
    expect(y(over, 'pig')).toBeGreaterThan(3.1);
    const through = play([way(5, 3, 6, 180), pig(3.7), corn(3.6)], {}, 3);
    expect(y(through, 'pig')).toBeLessThan(1);
  });

  it('lets things fall up through it, and is a floor to those who fall up from the other side', () => {
    const upside = [{ x: 2, y: 0, w: 6, h: 9 }];
    const ceiling: PieceDef = { id: 'ceiling', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 7, fixed: true };
    expect(y(play([ceiling, way(5, 4), hen(5, 1)], { upside }, 4), 'hen')).toBeCloseTo(7 - 0.15 - 0.45, 1);
    expect(y(play([ceiling, way(5, 4, 4, 180), hen(5, 1)], { upside }, 4), 'hen')).toBeCloseTo(4 - 0.1 - 0.45, 1);
  });

  it.each(['shrink', 'grow'] as const)('comes out all right when mushrooms %s what is on its way through', (mushroom) => {
    const patch: PieceDef = { id: 'patch', shape: { kind: 'box', w: 1.2, h: 0.8 }, x: 6.2, y: 5, fixed: true, mushroom };
    const game = play([way(5, 5, 4, 180), patch, hen(5.2, 7)], {}, 5);
    expect(game.mushrooms!.count.shrunk + game.mushrooms!.count.swelled).toBe(1);
    const r = mushroom === 'grow' ? 0.9 : 0.225;
    expect(y(game, 'hen')).toBeCloseTo(r, 1);
  });

  it('is a floor for a chick who has hatched on it', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.8, h: 0.4 }, x: 3.8, y: 5.3, fixed: true, fire: true };
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 5.45, skin: 'egg', hatches: 1 };
    const game = play([way(5, 5), fire, egg, hen(6.4, 5.55)], {}, 5);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(y(game, 'egg')).toBeGreaterThan(5.1);
  });
});

describe('a turnstile', () => {
  const wheel = (x: number, y: number): PieceDef => ({ id: 'wheel', shape: { kind: 'mill', r: 1.6, sails: 4 }, x, y, ratchet: 'right' });

  it('stays put while the board is tipped, and in an upside-down zone', () => {
    const game = board([wheel(5, 6)], { tilt: 20, upside: [{ x: 5, y: 3, w: 4, h: 6 }] });
    game.tip(20);
    game.drawShape([[0.3, 0.1], [0.5, 0.1]]);
    for (let i = 0; i < 180; i++) game.step();
    expect(game.turnstiles!.turnstiles[0].turned).toBeLessThan(0.02);
  });

  it('is turned by a hen who falls up against it, but only its own way', () => {
    const upside = [{ x: 0, y: 0, w: 10, h: 12 }];
    const turned = (x: number) => play([wheel(5, 6), hen(x, 2)], { upside }, 3).turnstiles!.turnstiles[0].turned;
    // Clockwise: up on the left, down on the right.
    expect(turned(4)).toBeGreaterThan(0.3);
    expect(turned(6)).toBeLessThan(0.05);
  });

  it('is pushed round by bees chasing a hen', () => {
    const hive: PieceDef = { id: 'hive', shape: { kind: 'box', w: 0.9, h: 1.1 }, x: 1, y: 0.55, fixed: true, bees: 5 };
    const knock: PieceDef = { id: 'ball', shape: { kind: 'ball', r: 0.3 }, x: 1, y: 3, metal: true };
    const game = play([hive, knock, { ...wheel(6.5, 1.9), ratchet: 'left' }, hen(3.4)], {}, 6);
    expect(game.bees!.count.swarms).toBe(1);
    expect(game.turnstiles!.turnstiles[0].turned).toBeGreaterThan(0.2);
  });
});

describe('the prize pig', () => {
  it('carries a battery on its back, and lights a lamp for as long as it stands under it', () => {
    const pig: PieceDef = { id: 'pig', shape: { kind: 'pig', w: 1.8 }, x: 2, y: 0.54, density: 1, trots: 1.3 };
    const battery: PieceDef = { id: 'battery', shape: { kind: 'box', w: 0.8, h: 0.5 }, x: 1.95, y: 1.2, battery: true, density: 0.5 };
    const bulb: PieceDef = { id: 'bulb', shape: { kind: 'box', w: 0.6, h: 1.1 }, x: 5, y: 1.95, fixed: true, bulb: 3 };
    const corn: PieceDef = { id: 'corn', shape: { kind: 'star', r: 0.4 }, x: 8.4, y: 0.5 };
    const game = play([pig, battery, bulb, corn], {}, 8);
    expect(game.circuits!.count.powerUps).toBe(1);
    expect(game.circuits!.count.powerDowns).toBe(1);
  });
});

describe('a mole', () => {
  it('can throw a cannonball only once mushrooms have shrunk it', () => {
    const mole: PieceDef = { id: 'mole', shape: { kind: 'box', w: 1.8, h: 0.7 }, x: 4, y: 0.35, fixed: true, mole: { every: 1, first: 3, kick: 12 } };
    const iron: PieceDef = { id: 'iron', shape: { kind: 'ball', r: 0.5 }, x: 4, y: 5, metal: true };
    const patch: PieceDef = { id: 'patch', shape: { kind: 'box', w: 1.6, h: 0.8 }, x: 4, y: 3, fixed: true, mushroom: 'shrink' };
    expect(play([mole, iron, patch], {}, 3.9).moles!.count.heaves).toBe(1);
    const big = play([mole, iron], {}, 3.9).moles!.count;
    expect([big.heaves, big.bonks]).toEqual([0, 1]);
  });
});

const wall = (id: string, x: number, y: number, w: number, h: number): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const geyser = (x: number, extra: Partial<NonNullable<PieceDef['geyser']>> = {}): PieceDef => ({ ...wall('geyser', x, 0.3, 1.4, 0.6), geyser: { every: 4, first: 1, lasts: 2, high: 5, ...extra } });
const kernel = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'kernel', shape: { kind: 'ball', r: 0.25 }, x, y, skin: 'kernel', density: 0.8, pops: 1, ...extra });
const bell = (x: number, y: number): PieceDef => ({ ...wall('bell', x, y, 0.8, 0.8), bell: 1 });
const dog = (x: number, y = 0.5): PieceDef => ({ id: 'dog', shape: { kind: 'dog', w: 1.3 }, x, y, density: 1, herds: 2.5 });
const sheep = (x: number, y = 0.5): PieceDef => ({ id: 'sheep', shape: { kind: 'sheep', w: 1.3 }, x, y, density: 0.8, shies: 2 });
const loop = (x: number, y: number, r: number) => Array.from({ length: 25 }, (_, i): [number, number] => [x + r * Math.cos((i * Math.PI) / 12), y + r * Math.sin((i * Math.PI) / 12)]);

describe('a geyser', () => {
  it('throws a hen against a bell, and that rings it', () => {
    const things = [geyser(4), hen(4, 1.05), bell(4, 4.5)];
    expect(play(things, {}, 0.9).bells!.log).toHaveLength(0);
    expect(play(things, {}, 2.5).bells!.log.length).toBeGreaterThan(0);
  });

  it('puts the fire out under a kernel before it can pop', () => {
    const shelf = [wall('left', 3, 3, 1.2, 0.2), wall('right', 5, 3, 1.2, 0.2)];
    const fire: PieceDef = { ...wall('fire', 4, 2.4, 0.9, 0.4), fire: true };
    const corn = kernel(4.7, 3.4, { pops: 2 });
    const dry = play([...shelf, fire, corn], {}, 4);
    const wet = play([geyser(4), ...shelf, fire, corn], {}, 4);
    expect([dry, wet].map((g) => g.popcorn!.isPopped(g.body('kernel')!))).toEqual([true, false]);
  });

  it('lifts a sheep, who runs on where it sets her down', () => {
    const game = play([geyser(4, { high: 3 }), wall('step', 6.7, 1.2, 4, 0.3), dog(1), sheep(4, 1.1)], {}, 6);
    expect(game.body('sheep')!.getPosition().y).toBeGreaterThan(0.3);
  });
});

describe('a bubble', () => {
  const wand: PieceDef = { ...wall('wand', 4, 0.4, 0.8, 0.8), wand: { every: 20, first: 1, size: 0.7 } };

  it('carries an egg that is about to hatch, and what comes out of it', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 4, y: 1.16, skin: 'egg', fragile: 5, hatches: 2 };
    const fires = [1.9, 3.1].map((y, i): PieceDef => ({ ...wall(`fire${i}`, 2.75, y, 0.4, 0.4), fire: true }));
    const game = play([wand, egg, ...fires, wall('roof', 4, 3.4, 2, 0.2)], {}, 8);
    expect(game.hatching!.count.hatched).toBe(1);
    expect(game.body('egg')!.getPosition().y).toBeGreaterThan(2);
  });

  it('bursts when mushrooms make too much of a hen in it', () => {
    const patch: PieceDef = { ...wall('patch', 4, 4, 1.6, 1), mushroom: 'grow' };
    const game = play([wand, hen(4, 1.26), patch], {}, 6);
    expect(game.bubbles!.count).toMatchObject({ bubblesFilled: 1, bubblesBurst: 1 });
  });

  it('is no way past a fox, but he only gets the hen once she is out of it', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.5 }, x: 4, y: 5, fixed: true };
    const game = play([wand, hen(4, 1.26), fox], {}, 6);
    expect(game.bubbles!.count.bubblesBurst).toBe(1);
  });
});

describe('popcorn', () => {
  const fire: PieceDef = { ...wall('fire', 4, 0.2, 1.2, 0.4), fire: true };

  it('rings a bell as it jumps up against it', () => {
    const things = [fire, wall('pan', 4, 0.7, 1.2, 0.2), kernel(4, 1.1), bell(4, 2.4)];
    expect(play(things, {}, 2).bells!.log.length).toBeGreaterThan(0);
  });
});

describe('a sheepdog', () => {
  it('runs to where the line ends that becomes a wheel', () => {
    const hub: PieceDef = { ...wall('hub', 5, 6, 0.6, 0.6), hub: { turn: 60 } };
    const game = board([hub, dog(1)]);
    game.drawShape(loop(5, 6, 1.5));
    for (let i = 0; i < 300; i++) game.step();
    expect(game.gears!.count.mounts).toBe(1);
    expect(Math.abs(game.body('dog')!.getPosition().x - 6.5)).toBeLessThan(0.6);
  });

  it('is held back by elastic, and comes along when it is made fast', () => {
    const game = board([dog(4), wall('post', 1, 1, 0.3, 2)], { inks: ['elastic', 'normal'] });
    game.inkPick = 'elastic';
    game.drawShape([[1.1, 0.6], [2.4, 0.6], [3.7, 0.6]]);
    game.inkPick = 'normal';
    game.drawShape([[8.8, 0.1], [9, 0.1]]);
    for (let i = 0; i < 300; i++) game.step();
    expect(game.body('dog')!.getPosition().x).toBeLessThan(7);
  });
});

describe('a wheel on a motor', () => {
  const hub = (turn: number): PieceDef => ({ ...wall('hub', 4, 4, 0.6, 0.6), hub: { turn } });

  it('carries a sheep over the top, and sets her down on the other side', () => {
    const game = board([hub(-60), sheep(4, 5.9)], {});
    game.drawShape(loop(4, 4, 1.3));
    for (let i = 0; i < 180; i++) game.step();
    expect(game.body('sheep')!.getPosition().x).toBeGreaterThan(5);
  });

  it('is brought to a stop by elastic to the wall, and lets go of nothing', () => {
    const game = board([hub(60), wall('post', 8, 4, 0.3, 3)], { inks: ['normal', 'elastic'] });
    game.inkPick = 'normal';
    game.drawShape(loop(4, 4, 1.3));
    game.inkPick = 'elastic';
    game.drawShape([[5.35, 4], [6.5, 4], [7.85, 4]]);
    for (let i = 0; i < 900; i++) game.step();
    const wheel = game.drawn[0].body;
    expect(Math.abs(wheel.getAngularVelocity())).toBeLessThan(0.3);
  });
});

describe('a vine', () => {
  const pot = (x: number, y: number, vine = 4): PieceDef => ({ id: 'pot', shape: { kind: 'box', w: 0.9, h: 0.7 }, x, y, fixed: true, vine });
  const stake = wall('stake', 4.7, 4.5, 0.3, 5);

  it('is watered by a geyser, once that has got to its pot', () => {
    const at = (seconds: number) => play([geyser(4, { first: 2 }), pot(4, 2.4), stake], {}, seconds).vines!.vines[0];
    expect(at(1.9).since).toBeNull();
    expect(at(6).long).toBeGreaterThan(2);
    // Out of the way of the water, and too high up for it.
    expect(play([geyser(4), pot(6, 2.4)], {}, 4).vines!.vines[0].since).toBeNull();
    expect(play([geyser(4, { high: 2 }), pot(4, 5)], {}, 4).vines!.vines[0].since).toBeNull();
  });

  describe('that has caught fire at its tip', () => {
    const things = [pot(4, 1), wall('stake', 4.7, 3, 0.3, 4), { ...wall('fire', 4.35, 4.6, 0.4, 0.4), fire: true }];
    const water = [{ x: 3, y: 0, w: 2.2, h: 1.2 }];

    it('is put out by a geyser, and burns down to its pot without one', () => {
      const long = (more: PieceDef[]) => play([...things, ...more], { water }, 12).vines!.vines[0].long;
      expect(long([])).toBe(0);
      expect(long([{ ...geyser(0.5, { every: 3, first: 2, lasts: 2.4, high: 8 }), y: 3, angle: -90 }])).toBeGreaterThan(1);
    });

    it('pops a kernel close by', () => {
      const corn = [wall('ledge', 3.2, 2.6, 0.8, 0.2), kernel(3.3, 3)];
      expect(play([...things, ...corn], { water }, 12).popcorn!.count.corns).toBe(1);
      expect(play([...things.slice(0, 2), ...corn], { water }, 12).popcorn!.count.corns).toBe(0);
    });
  });

  it('gets past a bell and a hub', () => {
    for (const thing of [bell(4.6, 3.2), { ...wall('hub', 4.6, 3.4, 0.6, 0.6), hub: { turn: 60 } }]) {
      expect(play([geyser(4), pot(4, 2), thing], {}, 8).vines!.vines[0].long).toBeGreaterThan(0.5);
    }
  });
});

describe('a sunbeam', () => {
  const sun: PieceDef = { ...wall('sun', 0.5, 3, 0.7, 0.7), angle: -90, beam: 20 };
  const bud = (x: number, y: number): PieceDef => ({ ...wall('bud', x, y, 0.8, 0.8), bud: 1 });

  it('is broken by a tractor, and goes on once that has driven by', () => {
    const tractor: PieceDef = { id: 'tractor', shape: { kind: 'tractor', w: 2.4 }, x: 3.5, y: 0.48, drives: -120 };
    const low: PieceDef = { ...sun, y: 0.6 };
    const game = play([low, tractor, bud(9, 0.6)], {}, 3);
    expect(game.beams!.hasBloomed(game.body('bud')!)).toBe(false);
    const free = play([low, bud(9, 0.6)], {}, 3);
    expect(free.beams!.hasBloomed(free.body('bud')!)).toBe(true);
  });

  it('falls on what lies in the pan of the scales, and lets them come to rest', () => {
    const scales: PieceDef = { ...wall('scales', 6, 2, 0.4, 4), scale: { arm: 2, drop: 1.5 } };
    const down: PieceDef = { ...wall('sun', 4, 13, 0.7, 0.7), angle: 180, beam: 20 };
    const game = board([scales, down], {});
    game.drawShape([[3.7, 4], [4.3, 4]]);
    for (let i = 0; i < 300; i++) game.step();
    expect(game.isMoving()).toBe(false);
  });
});

describe('a row of dominoes', () => {
  const tile = (i: number, x: number, base = 0): PieceDef => ({ id: `t${i}`, shape: { kind: 'box', w: 0.3, h: 1.2 }, x, y: base + 0.6, skin: 'domino' });
  const row = (from: number, n = 4) => Array.from({ length: n }, (_, i) => tile(i, from + 0.7 * i));
  const ramp: PieceDef = { id: 'ramp', shape: { kind: 'box', w: 2, h: 0.3 }, x: 0.85, y: 0.75, fixed: true, angle: -12 };
  const ball: PieceDef = { id: 'ball', shape: { kind: 'ball', r: 0.35 }, x: 0.5, y: 1.35, metal: true };
  const down = (g: Game) => g.dominoes!.down;

  it('rings the bell that hangs at its end', () => {
    const bell: PieceDef = { id: 'bell', shape: { kind: 'box', w: 0.5, h: 0.6 }, x: 5.3, y: 0.9, fixed: true, bell: 3 };
    expect(play([ramp, ball, ...row(2.4), bell], { tune: ['bell'], win: [{ type: 'rung', a: 'bell' }], hold: 0 }, 6).status).toBe('won');
  });

  it('is started by a fan', () => {
    const fan: PieceDef = { id: 'fan', shape: { kind: 'box', w: 0.6, h: 1.2 }, x: 0.8, y: 0.9, fixed: true, wind: { reach: 4, push: 12 } };
    expect(down(play([fan, ...row(2.4)], {}, 5))).toBe(4);
  });

  it('has one that mushrooms have made grow stand as it did, and counts it when it falls', () => {
    const patch: PieceDef = { id: 'patch', shape: { kind: 'box', w: 1.6, h: 0.4 }, x: 5, y: 0.2, fixed: true, mushroom: 'grow' };
    const g = play([patch, tile(0, 5, 0.4)], {}, 4);
    const { def, body } = g.pieces[1];
    expect((def.shape as { h: number }).h).toBeCloseTo(2.4, 1);
    expect(down(g)).toBe(0);
    body.setAwake(true);
    body.setAngularVelocity(-3);
    body.setLinearVelocity({ x: 3.6, y: 0 });
    for (let i = 0; i < 180; i++) g.step();
    expect(down(g)).toBe(1);
  });

  it('stands on a ceiling, and topples along it', () => {
    const upside = [{ x: 0, y: 0, w: 10, h: 8 }];
    const ceiling: PieceDef = { id: 'ceiling', shape: { kind: 'box', w: 10, h: 0.3 }, x: 5, y: 6, fixed: true };
    const up = row(3, 5).map((p) => ({ ...p, y: 5.25 }));
    expect(down(play([ceiling, ...up], { upside }, 4))).toBe(0);
    const g = play([ceiling, ...up, { ...hen(2.6, 1), shape: { kind: 'ball', r: 0.45 } }], { upside }, 5);
    expect(down(g)).toBeGreaterThan(0);
  });

  it('does not hurt an egg that it comes to lie against', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.32 }, x: 5.3, y: 0.35, skin: 'egg', fragile: 4 };
    const g = play([ramp, ball, ...row(2.4), egg], { lose: [{ type: 'broken', a: 'egg' }] }, 6);
    expect(down(g)).toBe(4);
    expect(g.status).toBe('running');
  });
});

describe('a sleeping dog', () => {
  const asleep = (x: number, y = 0.46): PieceDef => ({ id: 'rex', shape: { kind: 'dog', w: 1.3 }, x, y, density: 1, naps: 4 });
  const awake = (g: Game) => g.hush!.isAwake(g.body('rex')!);

  it('is told from a sheepdog on the same board, who does as he always did', () => {
    const game = play([dog(1), asleep(7)], {}, 0.5);
    expect([game.herd!.dogs.length, game.hush!.sleepers.length]).toEqual([1, 1]);
    expect(awake(game)).toBe(false);
  });

  it('is woken by thunder anywhere on the board', () => {
    expect(awake(play([asleep(5)], { storm: { every: 2 } }, 1.9))).toBe(false);
    expect(awake(play([asleep(5)], { storm: { every: 2 } }, 2.3))).toBe(true);
  });

  it('is woken by what a geyser does to him, and by a flood', () => {
    expect(awake(play([asleep(5)], { flood: { to: 2, speed: 0.5 } }, 4))).toBe(true);
    const geyser: PieceDef = { id: 'geyser', shape: { kind: 'box', w: 1.4, h: 0.6 }, x: 5, y: 0.3, fixed: true, geyser: { every: 2, lasts: 1.5, high: 5 } };
    expect(awake(play([geyser, asleep(5, 1.1)], {}, 4))).toBe(true);
  });

  it('falls onto the ceiling of an upside-down zone, and stands on it', () => {
    const game = play([{ id: 'ceiling', shape: { kind: 'box', w: 4, h: 0.3 }, x: 5, y: 6, fixed: true }, asleep(5, 2)], { upside: [{ x: 3, y: 0, w: 4, h: 8 }] }, 5);
    expect(awake(game)).toBe(true);
    expect(game.body('rex')!.getPosition().y).toBeGreaterThan(4.5);
  });
});

describe('a shower of paint', () => {
  const pot: PieceDef = { ...wall('pot', 5, 8, 1.2, 0.8), dye: 1 };
  const wand: PieceDef = { ...wall('wand', 2.6, 3, 0.8, 0.8), angle: -90, wand: { every: 20, first: 1, size: 0.6 } };

  it('runs off a bubble, and leaves the hen in it as she was', () => {
    // The bubble carries her to the right and up, all the way through the shower.
    const game = play([{ ...pot, x: 4.7, y: 9 }, wand, wall('ledge', 3.45, 2.45, 0.5, 0.2), hen(3.45, 3.01)], {}, 4);
    expect(game.bubbles!.holds(game.body('hen')!)).toBe(true);
    expect(game.body('hen')!.getPosition().y).toBeGreaterThan(5);
    expect(game.paint!.count.painted).toBe(0);
  });

  it('colours dominoes and leaves them standing', () => {
    const tile: PieceDef = { id: 'tile', shape: { kind: 'box', w: 0.3, h: 1.2 }, x: 5, y: 0.6, skin: 'domino' };
    const game = play([pot, tile], {}, 2);
    expect(game.paint!.colourOf(game.body('tile')!)).toBe(1);
    expect(game.dominoes!.down).toBe(0);
  });
});

describe('a row of dominoes beside a sleeping dog', () => {
  it('is heard, and wakes him', () => {
    const tiles = [0, 1, 2, 3].map((i): PieceDef => ({ id: `t${i}`, shape: { kind: 'box', w: 0.3, h: 1.2 }, x: 2 + i * 0.7, y: 0.6, skin: 'domino' }));
    const rex: PieceDef = { id: 'rex', shape: { kind: 'dog', w: 1.3 }, x: 6.6, y: 0.46, density: 1, naps: 1 };
    const game = board([...tiles, rex], {});
    game.drawShape([[1.2, 1.6], [2, 1.5]]);
    game.body('t0')!.setAwake(true);
    game.body('t0')!.setAngularVelocity(-3);
    game.body('t0')!.setLinearVelocity({ x: 1.8, y: 0 });
    for (let i = 0; i < 240; i++) game.step();
    expect(game.dominoes!.down).toBeGreaterThan(2);
    expect(game.hush!.isAwake(game.body('rex')!)).toBe(true);
  });
});

describe('a little planet', () => {
  const world: PieceDef = { id: 'world', shape: { kind: 'ball', r: 1.2 }, x: 5, y: 7, fixed: true, planet: { reach: 3.5, pull: 12 } };

  it('has bubbles rise away from it, on whichever side they are', () => {
    const wand: PieceDef = { ...wall('wand', 5, 5.4, 0.8, 0.8), angle: 180, wand: { every: 20, first: 0.5, size: 0.5 } };
    const y = (game: Game) => game.bubbles!.bubbles[0].at[1];
    expect(y(play([world, wand], {}, 2))).toBeLessThan(4);
    expect(y(play([wand], {}, 2))).toBeGreaterThan(y(play([world, wand], {}, 2)));
  });

  it('has paint fall on it', () => {
    const pot: PieceDef = { ...wall('pot', 8, 7, 0.6, 1), dye: 3 };
    const crate: PieceDef = { id: 'crate', shape: { kind: 'box', w: 0.6, h: 0.6 }, x: 6.55, y: 7, density: 1 };
    const game = play([world, pot, crate], {}, 1);
    expect(game.paint!.colourOf(game.body('crate')!)).toBe(3);
    expect(play([pot, crate], {}, 1).paint!.count.painted).toBe(0);
  });

  it('has a row of dominoes topple round it', () => {
    const tiles = [0, 1, 2, 3, 4].map((i): PieceDef => {
      const a = Math.PI / 2 - i * 0.42;
      const far = 1.8 + 0.45;
      return { id: `t${i}`, shape: { kind: 'box', w: 0.25, h: 0.9 }, x: 5 + far * Math.cos(a), y: 7 + far * Math.sin(a), angle: (a * 180) / Math.PI - 90, skin: 'domino' };
    });
    const game = board([{ ...world, shape: { kind: 'ball', r: 1.8 } }, ...tiles], {});
    game.drawShape([[0.2, 0.1], [0.4, 0.1]]);
    for (let i = 0; i < 90; i++) game.step();
    expect(game.dominoes!.down).toBe(0);
    const first = game.body('t0')!;
    first.setAwake(true);
    first.setAngularVelocity(-4);
    first.setLinearVelocity({ x: 2, y: 0 });
    for (let i = 0; i < 300; i++) game.step();
    expect(game.dominoes!.down).toBeGreaterThan(3);
  });
});

describe('a cannon', () => {
  const cannon = (x: number, y: number, angle: number): PieceDef => ({ ...wall('cannon', x, y, 1.8, 1.2), angle, cannon: { power: 14, fuse: 0.5 } });
  /** It sits in the mouth of the cannon at 3, 1 that points straight up. */
  const load = hen(3, 2.1);

  it('goes off with a bang that wakes the dog', () => {
    const rex: PieceDef = { id: 'rex', shape: { kind: 'dog', w: 1.3 }, x: 8, y: 0.46, density: 1, naps: 4 };
    const game = play([cannon(3, 1, 90), load, rex], {}, 0.4);
    expect(game.hush!.isAwake(game.body('rex')!)).toBe(false);
    for (let i = 0; i < 40; i++) game.step();
    expect(game.cannons!.count.booms).toBe(1);
    expect(game.hush!.isAwake(game.body('rex')!)).toBe(true);
  });

  it('has its dots bend towards a planet', () => {
    const world: PieceDef = { id: 'world', shape: { kind: 'ball', r: 1 }, x: 6.5, y: 6, fixed: true, planet: { reach: 4, pull: 20 } };
    const end = (pieces: PieceDef[]) => {
      const { cannons } = board([cannon(3, 1, 90), ...pieces], {});
      return cannons!.arcOf(cannons!.cannons[0]).at(-1)!;
    };
    expect(end([world])[0]).toBeGreaterThan(end([])[0] + 0.5);
  });

  it('leaves a hen alone who comes up to its mouth in a bubble', () => {
    const wand: PieceDef = { ...wall('wand', 3, 0.4, 0.8, 0.8), wand: { every: 20, first: 0.3, size: 0.55 } };
    const game = play([cannon(3, 6, -90), wand, hen(3, 1.26)], {}, 6);
    expect(game.bubbles!.holds(game.body('hen')!)).toBe(true);
    expect(game.body('hen')!.getPosition().y).toBeGreaterThan(4.2);
    expect(game.cannons!.count.rammed).toBe(0);
  });

  it('fires what has been painted, and the paint stays on', () => {
    const pot: PieceDef = { ...wall('pot', 3, 9, 1, 0.8), dye: 2 };
    const game = play([cannon(3, 1, 90), load, pot], {}, 1.2);
    expect(game.cannons!.count.booms).toBe(1);
    expect(game.paint!.colourOf(game.body('hen')!)).toBe(2);
  });
});

describe('whirlwind, zip line, balloon, grain and keys', () => {
  const make = (kind: Kind, id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ ...CATALOG[kind].make(), id, x, y, ...more });
  const tall = (to: number, speed: number): PieceDef => make('whirl', 'whirl', to === 5 ? 5 : 1.5, 2.5, { shape: { kind: 'box', w: 1.6, h: 5 }, whirl: { to, speed, lifts: 15 } });
  const wire = make('cable', 'wire', 0.5, 5, { shape: { kind: 'box', w: 0.3, h: 10 }, cable: { to: [9, 7] } });
  const token = (x: number, y: number) => make('key', 'key', x, y, { shape: { kind: 'ball', r: 0.3 } });
  const heightOf = (game: Game, id: string) => game.body(id)!.getPosition().y;

  it('has the whirlwind bring a key to a cage, and the hen is out', () => {
    const game = play([tall(8, 1.5), token(3, 0.4), make('cage', 'cage', 8, 3.5), hen(8, 3.2)], {}, 7);
    expect(game.keys!.isOpen(game.body('cage')!)).toBe(true);
    expect(heightOf(game, 'hen')).toBeLessThan(1);
  });

  it('has the gondola take a key to a door, and go on once that is open', () => {
    const door = make('door', 'door', 6, 6.8, { shape: { kind: 'box', w: 0.4, h: 1.4 } });
    const far = (pieces: PieceDef[]) => play([wire, make('gondola', 'cart', 2, 8.2), door, ...pieces], {}, 7).body('cart')!.getPosition().x;
    expect(far([])).toBeLessThan(6);
    expect(far([token(5.52, 6.4)])).toBeGreaterThan(7);
  });

  it('comes to rest in the end with grain up in the air', () => {
    const game = play([tall(5, 0), make('silo', 'silo', 5, 10)], {}, 4);
    expect(game.silos!.grains.some((g) => g.body.getPosition().y > 2)).toBe(true);
    for (let i = 0; i < 40 * 60 && game.isMoving(); i++) game.step();
    expect(game.isMoving()).toBe(false);
  });

  it('has the whirlwind lift a balloon that is cold, with the hen in it', () => {
    const game = play([tall(8, 1.5), make('airship', 'ship', 4, 0.5), hen(4, 0.8)], {}, 9);
    expect(game.body('ship')!.getPosition().x).toBeGreaterThan(7);
    expect(game.body('hen')!.getPosition().x).toBeGreaterThan(7);
  });

  it('has the whirlwind set a hen down on a sleeping fox, and nobody minds', () => {
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.2 }, x: 8, y: 0.4 };
    const drop = (level: Partial<LevelDef>) => play([fox, hen(3), make('whirl', 'whirl', 1.5, 2, { whirl: { to: 8, speed: 1.5, lifts: 15 } })], level, 8).status;
    expect(drop({ daynight: { day: 9, night: 3 } })).toBe('running');
    expect(drop({})).toBe('lost');
  });

  it('has a firefly light the balloon, as soon as it is night', () => {
    const game = board([make('firefly', 'spark', 5, 2.75), make('airship', 'ship', 5, 0.5), hen(8)], { daynight: { day: 3, night: 9 } });
    game.drawShape([[4.4, 2.8], [5.6, 2.8]]);
    for (let i = 0; i < 2.9 * 60; i++) game.step();
    expect(heightOf(game, 'ship')).toBeLessThan(0.6);
    for (let i = 0; i < 5 * 60; i++) game.step();
    expect(heightOf(game, 'ship')).toBeGreaterThan(4);
  });

  it('drops the grain on a flower when that shuts', () => {
    const above = (seconds: number) => {
      const game = play([make('bloom', 'flower', 5, 3), make('silo', 'silo', 5, 8), hen(8)], { daynight: { day: 5, night: 5 } }, seconds);
      return game.silos!.grains.filter((g) => g.body.getPosition().y > 3).length;
    };
    expect(above(4.9)).toBeGreaterThan(15);
    expect(above(7)).toBe(0);
  });

  it('has a gondola wait at a flower until it shuts', () => {
    const x = (seconds: number) => play([wire, make('gondola', 'cart', 2, 8.2), make('bloom', 'flower', 6, 6.3), hen(2, 8.3)], { daynight: { day: 4, night: 9 } }, seconds).body('cart')!.getPosition().x;
    expect(x(3.9)).toBeLessThan(5.5);
    expect(x(7)).toBeGreaterThan(8);
  });

  it('lets jelly out of its cage in one piece, and squeezes it through a gap under a heap of grain', () => {
    const caged = play([make('cage', 'cage', 5, 4, { shape: { kind: 'box', w: 2.2, h: 2 } }), make('jelly', 'jelly', 5, 3.6), token(5, 6)], {}, 4);
    expect(heightOf(caged, 'jelly')).toBeLessThan(0.6);
    const shelves = [2.6, 7.4].map((at): PieceDef => ({ id: `shelf${at}`, shape: { kind: 'box', w: 3.6, h: 0.2 }, x: at, y: 2.8, fixed: true }));
    const game = play([...shelves, make('jelly', 'jelly', 5, 3.4, { jelly: 10 }), make('silo', 'silo', 5, 10, { silo: { grains: 60, every: 0.05 } })], {}, 6);
    expect(heightOf(game, 'jelly')).toBeLessThan(0.6);
  });

  it('sails with grain on board, and comes down sooner for it', () => {
    const far = (pieces: PieceDef[]) => {
      const game = board([hen(9.4), ...pieces], { inks: ['glider'] });
      game.drawShape([[0.5, 8], [3, 8]]);
      let y = 8;
      for (let i = 0; i < 3 * 60; i++) { game.step(); y = game.drawn[0].body.getPosition().y; }
      return y;
    };
    expect(far([make('silo', 'silo', 2, 11, { silo: { grains: 30, every: 0.05 } })])).toBeLessThan(far([]) - 0.2);
  });
});

describe('sleepwalkers, echoes, knives, bellows, drops and lines that are there already', () => {
  const walker = (x: number, y = 0.45, walks = 1): PieceDef => ({ ...hen(x, y), walks });
  const bellows = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ ...CATALOG.bellows.make(), id: 'bellows', x, y, ...more });
  const heavy = (x: number, y: number): PieceDef => ({ id: 'heavy', shape: { kind: 'ball', r: 0.4 }, x, y, metal: true });
  const drop = (x: number, y: number): PieceDef => ({ ...CATALOG.inkdrop.make(), id: 'drop', x, y, inkDrop: 2 });
  const xOf = (g: Game, id = 'hen') => g.body(id)!.getPosition().x;
  const go = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.step(); return g; };

  it('drops a sleepwalker when the bridge under her is cut', () => {
    const banks = [1.5, 8.5].map((x): PieceDef => ({ id: `bank${x}`, shape: { kind: 'box', w: 3, h: 3 }, x, y: 1.5, fixed: true }));
    const cross = (cut: boolean) => {
      const g = board([...banks, walker(1, 3.45)], { knives: 1 });
      expect(g.drawShape([[2.2, 3.1], [7.8, 3.1]])).toBe(true);
      go(g, 3.5);
      if (cut) expect(g.cut([5, 2.5], [5, 3.6]) || g.cut([5.6, 2.5], [5.6, 4.2])).toBe(true);
      return go(g, 5).body('hen')!.getPosition().y;
    };
    expect(cross(false)).toBeGreaterThan(3);
    expect(cross(true)).toBeLessThan(1);
  });

  it('has an echo wait for a sleepwalker to get out of its place', () => {
    const g = board([walker(1, 0.45, 0.5)], { inks: ['echo'] });
    // It falls down to the floor, and she is under way to where it was by the time it is due.
    expect(g.drawShape([[2.6, 0.5], [3, 0.5]])).toBe(true);
    let came = Infinity;
    for (let i = 0; i < 12 * 60; i++) {
      g.step();
      if (came === Infinity && g.echoes!.count) came = g.time;
    }
    expect(came).toBeGreaterThan(3.2);
    expect(came).toBeLessThan(12);
  });

  it('has the echo of a line that was cut come whole', () => {
    const g = board([hen(9)], { inks: ['echo'], knives: 1 });
    g.drawShape([[2, 6], [5, 6]]);
    go(g, 1);
    const y = g.drawn[0].body.getPosition().y;
    expect(g.cut([3.5, y - 1], [3.5, y + 1])).toBe(true);
    go(g, 3);
    expect(g.echoes!.count).toBe(1);
    const lengths = g.drawn.map((d) => Math.abs(d.points.at(-1)![0] - d.points[0][0])).sort((a, b) => a - b);
    expect(lengths[0]).toBeLessThan(1.6);
    expect(lengths.at(-1)).toBeCloseTo(3, 1);
    expect(g.shapes).toHaveLength(1);
  });

  it('blows a sleepwalker back for as long as the gust lasts, and she goes on', () => {
    const pushed = (weight: boolean) => {
      const g = board([bellows(2, 0.5, { bellows: { reach: 6, force: 30 } }), walker(6, 0.45, -1), ...(weight ? [heavy(2, 6)] : [])]);
      g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
      return xOf(go(g, 2.2));
    };
    expect(pushed(true)).toBeGreaterThan(pushed(false) + 0.5);
  });

  it('gets a second gust out of bellows with the echo of a line, once they are full again', () => {
    const g = board([bellows(3, 0.5), hen(9)], { inks: ['echo'], erasers: 1 });
    // Heavy enough to press them, rubbed out in time for them to fill up.
    expect(g.drawShape([[2.6, 7], [3.4, 7], [2.6, 7.3], [3.4, 7.3]])).toBe(true);
    go(g, 1.6);
    expect(g.bellows!.count.gusts + g.bellows!.count.sighs).toBe(1);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    go(g, 3.5);
    expect(g.bellows!.count.gusts + g.bellows!.count.sighs).toBe(2);
  });

  it('pours ink for a sleepwalker and for an echo that get to a drop', () => {
    const walked = board([walker(1), drop(4, 0.5)], { inkLimit: 1 });
    walked.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    expect(go(walked, 5).drops!.count.dropsTaken).toBe(1);
    // The first one is caught by a shelf that is rubbed out of the way, so only the echo gets there.
    const heard = board([hen(9), drop(3, 2)], { inks: ['echo'], inkLimit: 5, erasers: 1 });
    heard.drawShape([[2.7, 5], [3.3, 5]]);
    expect(heard.rubOut(heard.drawn[0])).toBe(true);
    go(heard, 2);
    expect(heard.drops!.count.dropsTaken).toBe(0);
    expect(go(heard, 3).drops!.count.dropsTaken).toBe(1);
  });

  it('cuts through a line that was there from the start, and lets a sleepwalker start on one', () => {
    const line = { points: [[1, 5], [9, 5]] as [number, number][], held: 'ends' as const };
    const g = board([walker(2, 7)], { knives: 1, sketch: [line], placing: { piece: 'hen', x: 1, y: 6, w: 8, h: 3 } });
    expect(g.place([4, 7])).toBe(true);
    g.start();
    go(g, 2);
    expect(xOf(g)).toBeGreaterThan(4.5);
    expect(g.body('hen')!.getPosition().y).toBeGreaterThan(5);
    expect(g.cut([xOf(g) + 1, 4], [xOf(g) + 1, 6])).toBe(true);
    go(g, 4);
    expect(g.body('hen')!.getPosition().y).toBeLessThan(5);
  });

  it('holds an echo that is on its way down, and leaves drops of ink alone', () => {
    const g = board([hen(9), drop(8, 6)], { inks: ['echo'], inkLimit: 9, whistles: 2 });
    g.drawShape([[2, 9], [4, 9]]);
    go(g, 3.4);
    expect(g.echoes!.count).toBe(1);
    const echo = g.drawn[1].body;
    expect(echo.getPosition().y).toBeLessThan(9);
    expect(g.whistle([8, 6])).toBe(false);
    expect(g.whistle([echo.getPosition().x, echo.getPosition().y])).toBe(true);
    const y = echo.getPosition().y;
    go(g, 2);
    expect(echo.getPosition().y).toBeCloseTo(y, 3);
    expect(go(g, 3).drawn[1].body.getPosition().y).toBeLessThan(1);
  });

  it('can cut what stands still, and nothing hangs in the air for good', () => {
    const g = board([hen(9)], { knives: 1, whistles: 2 });
    g.drawShape([[2, 8], [6, 8]]);
    go(g, 0.3);
    const { x, y } = g.drawn[0].body.getPosition();
    expect(g.whistle([x, y])).toBe(true);
    go(g, 0.5);
    expect(g.cut([4, y - 1], [4, y + 1])).toBe(true);
    go(g, 6);
    const left = g.drawn.filter((d) => !d.gone);
    expect(left).toHaveLength(2);
    for (const d of left) expect(d.body.getPosition().y).toBeLessThan(0.6);
    expect(g.whistles!.holds).toHaveLength(0);
  });

  it('lets no gust move what stands still', () => {
    const g = board([bellows(2, 0.5, { bellows: { reach: 7, force: 40 } }), hen(5), heavy(2, 6)], { whistles: 1 });
    g.drawShape([[9.5, 0.1], [9.7, 0.1]]);
    go(g, 0.3);
    expect(g.whistle([5, 0.45])).toBe(true);
    go(g, 2.5);
    expect(g.bellows!.count.gusts).toBe(1);
    expect(xOf(g)).toBeCloseTo(5, 2);
  });
});

describe('hops, swaps, frost, scarecrows, the new inks, pens, boards, roosters and parachutes', () => {
  const bale = (x: number, y: number): PieceDef => ({ id: 'bale', shape: { kind: 'box', w: 1, h: 1 }, x, y, skin: 'hay', density: 0.3 });
  const bank = (x: number, w: number, h: number): PieceDef => ({ id: `bank${x}`, shape: { kind: 'box', w, h }, x, y: h / 2, fixed: true });
  const at = (g: Game, id = 'hen'): [number, number] => [g.body(id)!.getPosition().x, g.body(id)!.getPosition().y];
  const go = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.step(); return g; };
  const start = (g: Game) => expect(g.drawShape([[0.3, 9.5], [0.5, 9.5]])).toBe(true);

  it('lets nothing change places with what is frozen in, and uses no swap up for trying', () => {
    const g = board([bank(1.5, 3, 2), hen(1.5, 2.45), bale(6, 1.2)], { water: [{ x: 3, y: 0, w: 7, h: 1.5 }], frosts: 1, swaps: 1 });
    start(g);
    go(g, 2);
    expect(g.frost([6, 1])).toBe(true);
    go(g, 0.5);
    const before = [at(g), at(g, 'bale')];
    expect(g.swap(before[0], before[1])).toBe(false);
    expect(g.swaps!.count.swapped).toBe(0);
    // Once the pond has thawed, the two go.
    go(g, 5);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
  });

  it('has a hen hop from the ice, and not while she is frozen in', () => {
    const skater = board([bank(1.5, 3, 2), hen(1.5, 2.45)], { water: [{ x: 3, y: 0, w: 7, h: 1.9 }], frosts: 1, hops: 3 });
    expect(skater.frost([6, 1])).toBe(true);
    go(skater, 0.3);
    skater.body('hen')!.setLinearVelocity({ x: 3, y: 0 });
    go(skater, 0.8);
    expect(at(skater)[0]).toBeGreaterThan(3);
    expect(skater.hop(at(skater))).toBe(true);
    go(skater, 0.3);
    expect(at(skater)[1]).toBeGreaterThan(3.2);

    const stuck = board([hen(6, 3)], { water: [{ x: 3, y: 0, w: 7, h: 1.9 }], frosts: 1, hops: 3 });
    start(stuck);
    go(stuck, 0.75);
    expect(stuck.frost([6, 1])).toBe(true);
    go(stuck, 0.5);
    const held = at(stuck);
    expect(stuck.hop(held)).toBe(false);
    expect(stuck.hops!.left).toBe(3);
    expect(at(go(stuck, 0.5))).toEqual(held);
  });

  it('grows a line of growing ink on every small board alike', () => {
    const g = board([hen(1)], { panels: { n: 2, stacked: true }, inks: ['sprout'] });
    g.inkPick = 'sprout';
    expect(g.drawShape([[3, 3], [4, 3]])).toBe(true);
    go(g, 3);
    expect(g.drawn).toHaveLength(2);
    expect(g.shapes).toHaveLength(1);
    const widths = g.drawn.map(({ body }) => {
      let [lo, hi] = [Infinity, -Infinity];
      for (let f = body.getFixtureList(); f; f = f.getNext()) [lo, hi] = [Math.min(lo, f.getAABB(0).lowerBound.x), Math.max(hi, f.getAABB(0).upperBound.x)];
      return hi - lo;
    });
    // One metre drawn, three grown.
    expect(widths[0]).toBeGreaterThan(3.9);
    expect(widths[1]).toBeCloseTo(widths[0], 1);
  });

  it('draws the copy on the other board with the same pen, and pulls iron with magnet ink on both', () => {
    const thick = board([hen(1)], { panels: { n: 2, stacked: true }, pens: ['normal', 'thick'] });
    thick.penPick = 'thick';
    expect(thick.drawShape([[3, 3], [5, 3]])).toBe(true);
    const [one, other] = thick.drawn.map(({ body }) => body.getMass());
    expect(other).toBeCloseTo(one, 5);
    const usual = board([hen(1)], { panels: { n: 2, stacked: true } });
    usual.drawShape([[3, 3], [5, 3]]);
    expect(one).toBeGreaterThan(1.8 * usual.drawn[0].body.getMass());

    const iron: PieceDef = { id: 'iron', shape: { kind: 'ball', r: 0.3 }, x: 7.6, y: 7.5, metal: true };
    const pull = (ink: 'magnet' | 'normal') => {
      const g = board([iron, hen(9)], { panels: { n: 2, stacked: true }, inks: [ink] });
      g.inkPick = ink;
      expect(g.drawShape([[3, 2], [6, 2]])).toBe(true);
      go(g, 3);
      // The iron is on the upper board, beside where the copy comes down.
      return at(g, 'iron')[0];
    };
    expect(pull('normal')).toBeCloseTo(7.6, 1);
    expect(pull('magnet')).toBeLessThan(7.3);
  });

  it('keeps the parachute with the hen when she changes places, and opens it after a hop', () => {
    const g = board([bank(1.5, 3, 8), { ...hen(1.5, 8.45), chute: true }, bale(7, 0.5)], { swaps: 1 });
    start(g);
    g.body('hen')!.setLinearVelocity({ x: 3, y: 0 });
    go(g, 1.6);
    expect(g.chutes!.of(g.body('hen')!)!.open).toBe(1);
    const [up, down] = [at(g), at(g, 'bale')];
    expect(g.swap(up, down)).toBe(true);
    go(g, 0.5);
    // She is down, her parachute folded; the bale has none and falls like a bale.
    expect(at(g)[1]).toBeLessThan(0.6);
    expect(g.chutes!.of(g.body('hen')!)!.open).toBe(0);
    expect(at(g, 'bale')[1]).toBeLessThan(up[1] - 1);

    const hopper = board([{ ...hen(5), chute: true }], { hops: 2 });
    expect(hopper.hop([5, 0.45])).toBe(true);
    let [opened, air] = [false, 0];
    for (let i = 0; i < 300; i++) {
      hopper.step();
      opened ||= hopper.chutes!.of(hopper.body('hen')!)!.open > 0;
      if (at(hopper)[1] > 0.5) air = i / 60;
    }
    expect(opened).toBe(true);
    // Up and down without it takes 1.13 s.
    expect(air).toBeGreaterThan(1.25);
  });

  it('has a scarecrow frozen into the pond go on scaring, and a rooster take it for a post in his way', () => {
    const pond = board([hen(9, 3)], { water: [{ x: 0, y: 0, w: 8, h: 1.9 }], frosts: 1, scarecrows: 1 });
    expect(pond.scare([4, 3])).toBe(true);
    start(pond);
    go(pond, 2);
    expect(pond.frost([2, 1])).toBe(true);
    go(pond, 2);
    expect(pond.scarecrows!.standing).toHaveLength(1);
    expect(pond.scarecrows!.scares([4, 2.5])).toBe(true);

    const walk = (scarecrow: boolean) => {
      const rooster: PieceDef = { ...hen(1), id: 'rooster', rival: { speed: 1, to: 'corn' } };
      const corn: PieceDef = { id: 'corn', shape: { kind: 'ball', r: 0.25 }, x: 9, y: 0.25, fixed: true };
      const g = board([rooster, corn], { scarecrows: 1 });
      if (scarecrow) expect(g.scare([5, 1])).toBe(true);
      start(g);
      return at(go(g, 6), 'rooster')[0];
    };
    expect(walk(false)).toBeGreaterThan(6.5);
    expect(walk(true)).toBeLessThan(walk(false) - 1);
  });
});

describe('portals, clay, motors, levers and doubles', () => {
  const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
  const iron = (x: number, y: number): PieceDef => ({ id: 'iron', shape: { kind: 'ball', r: 0.3 }, x, y, metal: true });
  const at = (g: Game, id = 'hen'): [number, number] => [g.body(id)!.getPosition().x, g.body(id)!.getPosition().y];
  const go = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.step(); return g; };
  const draw = (g: Game, ink: NonNullable<LevelDef['ink']>, points: [number, number][]) => {
    g.inkPick = ink;
    expect(g.drawShape(points), ink).toBe(true);
    return g.drawn[g.drawn.length - 1];
  };

  it('sends a doubled weight through a portal, and both of them come out', () => {
    const g = board([iron(2, 8), hen(8.5)], { inks: ['portal', 'normal'], clones: 1 });
    draw(g, 'portal', [[1, 4], [3.4, 4]]);
    draw(g, 'portal', [[5, 9], [7.4, 9]]);
    expect(g.clone([2.2, 8])).toBe(true);
    go(g, 2);
    expect(g.portals!.count.portalPasses).toBe(2);
    expect(at(g, 'iron')[0]).toBeGreaterThan(4.5);
  });

  it('has a stick in motor ink go through a portal and turn on', () => {
    const g = board([hen(9)], { inks: ['portal', 'motor'] });
    draw(g, 'portal', [[1, 3], [4, 3]]);
    draw(g, 'portal', [[5.5, 11], [8.5, 11]]);
    const stick = draw(g, 'motor', [[2, 8], [3, 8]]);
    for (let i = 0; i < 180 && !g.portals!.count.portalPasses; i++) g.step();
    expect(g.portals!.count.portalPasses).toBe(1);
    go(g, 0.2);
    expect(stick.body.getWorldCenter().x).toBeGreaterThan(5);
    expect(stick.body.getAngularVelocity()).toBeLessThan(-1);
  });

  it('lets soft clay fall past a portal', () => {
    const g = board([hen(9)], { inks: ['portal', 'clay'] });
    draw(g, 'portal', [[1, 3], [4, 3]]);
    draw(g, 'portal', [[5.5, 11], [8.5, 11]]);
    draw(g, 'clay', [[1.5, 5], [3.5, 5]]);
    go(g, 5);
    expect(g.portals!.count.portalPasses).toBe(0);
    expect(g.drawn[2].body.getWorldCenter().y).toBeLessThan(0.5);
  });

  it('holds clay and a motor in the ice, and lets both go again', () => {
    for (const ink of ['clay', 'motor'] as const) {
      const g = board([hen(1)], { inks: [ink], water: [{ x: 3, y: 0, w: 7, h: 1.9 }], frosts: 1 });
      const line = draw(g, ink, [[5, 2.4], [7, 2.4]]);
      go(g, 1.2);
      expect(g.frost([8.5, 1]), ink).toBe(true);
      go(g, 0.5);
      const held = { ...line.body.getWorldCenter() };
      go(g, 2);
      expect(line.body.getWorldCenter().x, ink).toBeCloseTo(held.x, 1);
      expect(line.body.getWorldCenter().y, ink).toBeCloseTo(held.y, 1);
      go(g, 4);
      expect(Number.isFinite(line.body.getWorldCenter().x), ink).toBe(true);
      if (ink === 'motor') expect(Math.abs(line.body.getAngularVelocity())).toBeGreaterThan(0.2);
    }
  });

  it('lets the dog sleep on when soft clay comes down beside him, and not when a hard line does', () => {
    const dog: PieceDef = { id: 'dog', shape: { kind: 'dog', w: 1.3 }, x: 3, y: 0.46, density: 1, naps: 3 };
    const awake = (ink: 'clay' | 'copper') => {
      const g = board([dog, hen(9.4)], { inks: [ink] });
      draw(g, ink, [[5, 2.5], [7, 2.5]]);
      go(g, 2.5);
      return g.hush!.isAwake(g.body('dog')!);
    };
    expect(awake('clay')).toBe(false);
    expect(awake('copper')).toBe(true);
  });

  it('draws the same motor and the same clay on every small board', () => {
    for (const ink of ['motor', 'clay', 'portal'] as const) {
      const g = board([], { inks: [ink], panels: { n: 2, stacked: true } });
      draw(g, ink, [[3, 3], [5, 3]]);
      expect(g.drawn, ink).toHaveLength(2);
      for (let i = 0; i < 90; i++) g.step();
      const [a, b] = g.drawn.map((d) => d.body.getWorldCenter());
      expect(a.x, ink).toBeCloseTo(b.x, 1);
      if (ink === 'motor') expect(g.drawn[0].body.getAngularVelocity()).toBeCloseTo(g.drawn[1].body.getAngularVelocity(), 1);
    }
  });

  it('opens a gate with a lever onto a portal, and swaps what has come out', () => {
    const gate = box('gate', 2, 6, 2.4, 0.3, { gate: { to: [-2, 6] } });
    const lever = box('lever', 9, 11, 0.8, 1, { lever: { to: ['gate'] } });
    const g = board([gate, lever, iron(2, 7), { ...hen(8.5), id: 'hen' }], { inks: ['portal', 'normal'], swaps: 1 });
    // The gate takes the iron along as it opens, to the left.
    draw(g, 'portal', [[0.1, 2.5], [2.4, 2.5]]);
    draw(g, 'portal', [[5, 9], [7.3, 9]]);
    go(g, 1);
    expect(g.portals!.count.portalPasses).toBe(0);
    expect(g.flip([9, 11])).toBe(true);
    for (let i = 0; i < 400 && !g.portals!.count.portalPasses; i++) g.step();
    expect(g.portals!.count.portalPasses).toBe(1);
    go(g, 3);
    const [a, b] = [at(g), at(g, 'iron')];
    expect(g.swap(a, b)).toBe(true);
    expect(at(g)[0]).toBeCloseTo(b[0], 1);
  });

  it('sends a hen back to the other side of the portal she came through', () => {
    const g = board([hen(2, 8)], { inks: ['portal', 'normal'], rewinds: 1 });
    draw(g, 'portal', [[1, 4], [3.4, 4]]);
    draw(g, 'portal', [[5, 9], [7.4, 9]]);
    go(g, 2);
    expect(g.portals!.count.portalPasses).toBe(1);
    expect(at(g)[0]).toBeGreaterThan(5);
    expect(g.rewind(at(g))).toBe(true);
    expect(at(g)[0]).toBeCloseTo(2, 1);
    // And through she goes once more.
    go(g, 2);
    expect(g.portals!.count.portalPasses).toBe(2);
  });

  it('sends a line of clay back hard, and no line that is soft', () => {
    const g = board([hen(9)], { inks: ['clay'], rewinds: 2 });
    const line = draw(g, 'clay', [[2, 6], [4, 6]]);
    go(g, 1.5);
    const soft = line.body.getWorldCenter();
    expect(g.rewind([soft.x, soft.y])).toBe(false);
    go(g, 3);
    expect(line.rope?.clay ?? null).toBeNull();
    expect(g.rewinds!.left).toBe(2);
  });

  it('blows a double as far as the first, and a motor about', () => {
    const bale: PieceDef = { id: 'bale', shape: { kind: 'box', w: 1, h: 1 }, x: 2, y: 0.5, skin: 'hay', density: 0.3 };
    const g = board([bale, hen(9.4)], { clones: 1, gusts: 2 });
    expect(g.clone([2, 0.9])).toBe(true);
    expect(g.gust([1, 1], [3, 1])).toBe(true);
    go(g, 3);
    expect(at(g, 'bale')[0]).toBeGreaterThan(2.3);

    const wheel = (blown: boolean) => {
      const m = board([hen(9.4)], { inks: ['motor'], gusts: 1 });
      const line = draw(m, 'motor', [[4, 3], [5, 3]]);
      if (blown) expect(m.gust([5.6, 3], [3, 3])).toBe(true);
      go(m, 1);
      return line.body.getWorldCenter().x;
    };
    expect(wheel(true)).toBeLessThan(wheel(false) - 0.5);
  });

  it('leaves portals where they are in any wind, and blows a hen through one', () => {
    const g = board([box('shelf', 2, 4, 4, 0.3), hen(1.5, 4.6)], { inks: ['portal', 'normal'], gusts: 1 });
    const one = draw(g, 'portal', [[3.4, 4.4], [3.4, 6]]);
    draw(g, 'portal', [[7, 8], [7, 9.6]]);
    go(g, 0.5);
    expect(g.gust([1.2, 4.6], [3, 4.6])).toBe(true);
    for (let i = 0; i < 240 && !g.portals!.count.portalPasses; i++) g.step();
    expect(g.portals!.count.portalPasses).toBe(1);
    expect(at(g)[0]).toBeGreaterThan(6);
    expect(one.body.getWorldCenter().x).toBeCloseTo(3.4, 2);
  });

  it('puts a lever, a gust and a rewind together: what the gate let out goes back behind it', () => {
    const gate = box('gate', 4, 1, 0.4, 2, { gate: { to: [4, 4] } });
    const lever = box('lever', 9, 11, 0.8, 1, { lever: { to: ['gate'] } });
    const g = board([gate, lever, hen(1.5)], { gusts: 1, rewinds: 1 });
    expect(g.flip([9, 11])).toBe(true);
    expect(g.gust([1, 0.5], [3, 0.5])).toBe(true);
    go(g, 1.5);
    expect(at(g)[0]).toBeGreaterThan(4.5);
    expect(g.flip([9, 11])).toBe(true);
    go(g, 1.5);
    expect(g.rewind(at(g))).toBe(true);
    expect(at(g)[0]).toBeLessThan(3.9);
  });
});

describe('yoked hens', () => {
  const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
  const bird = (id: string, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
  const pair = (length = 3, more: Partial<PieceDef> = {}) => [bird('hen', 3, 6.75, { yoke: { to: 'mate', length }, ...more }), bird('mate', 5, 6.75)];
  const at = (g: Game, id = 'hen'): [number, number] => [g.body(id)!.getPosition().x, g.body(id)!.getPosition().y];
  const apart = (g: Game) => Math.hypot(at(g)[0] - at(g, 'mate')[0], at(g)[1] - at(g, 'mate')[1]);
  const go = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.step(); return g; };
  const shelf = box('shelf', 4, 6.15, 4, 0.3);

  it('are blown about by a gust, and the one takes the other along', () => {
    const g = board([shelf, ...pair(2.5)], { gusts: 1 });
    expect(g.gust([4.6, 6.75], [7, 6.75])).toBe(true);
    let most = 0;
    for (let i = 0; i < 240; i++) {
      g.step();
      most = Math.max(most, apart(g));
    }
    expect(at(g)[1]).toBeLessThan(1);
    expect(most).toBeLessThan(2.5 + 0.9 + 0.2);
  });

  it('go through no portal, and neither is swapped, doubled or sent back', () => {
    const g = board([shelf, ...pair(), bird('other', 8.5, 0.45)], { inks: ['portal', 'normal'], swaps: 1, clones: 1, rewinds: 1, gusts: 1 });
    g.inkPick = 'portal';
    expect(g.drawShape([[6.3, 4], [8.3, 4]])).toBe(true);
    expect(g.drawShape([[0.3, 9], [2.3, 9]])).toBe(true);
    expect(g.gust([4.6, 6.75], [7, 6.75])).toBe(true);
    go(g, 1);
    expect(g.swap(at(g), at(g, 'other'))).toBe(false);
    expect(g.clone(at(g))).toBe(false);
    expect(g.rewind(at(g, 'mate'))).toBe(false);
    go(g, 2);
    expect(g.portals!.count.portalPasses).toBe(0);
  });

  it('hop, and come down on a parachute, with the other on the string', () => {
    const g = board([shelf, ...pair(3, { chute: true })], { hops: 2, gusts: 1 });
    expect(g.hop(at(g))).toBe(true);
    go(g, 0.3);
    expect(at(g)[1]).toBeGreaterThan(7.3);
    go(g, 1.5);
    expect(g.gust([4.6, 6.75], [7, 6.75])).toBe(true);
    go(g, 6);
    for (const id of ['hen', 'mate']) expect(at(g, id).every(Number.isFinite), id).toBe(true);
    expect(apart(g)).toBeLessThan(4.1);
  });

  it('hang on a motor that is pinned, and are turned by it', () => {
    const g = board([...pair(4)], { inks: ['motor'], pins: 1 });
    g.inkPick = 'motor';
    expect(g.drawShape([[3, 4], [5, 4]])).toBe(true);
    expect(g.tapPin([4, 4])).toBe('pinned');
    g.start();
    go(g, 5);
    for (const id of ['hen', 'mate']) expect(at(g, id)[1], id).toBeGreaterThan(0.3);
    expect(apart(g)).toBeLessThan(5.1);
  });

  it('are held in the ice one at a time, and the other hangs on', () => {
    const g = board([box('ledge', 2.2, 4, 1.6, 0.3), bird('hen', 2, 4.6, { yoke: { to: 'mate', length: 3 } }), bird('mate', 4.6, 2.4), bird('other', 9.4, 9)], { water: [{ x: 3.5, y: 0, w: 6.5, h: 1.9 }], frosts: 1, inks: ['copper'] });
    g.inkPick = 'copper';
    expect(g.drawShape([[8.6, 7], [8.8, 7]])).toBe(true);
    go(g, 1);
    expect(g.frost([7, 1])).toBe(true);
    go(g, 3);
    expect(apart(g)).toBeLessThan(4.1);
    go(g, 4);
    expect(apart(g)).toBeLessThan(4.1);
  });
});

describe('hens with a talent', () => {
  const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
  const star = (talent: NonNullable<PieceDef['talent']> | undefined, x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...(talent && { talent }), ...more });
  const at = (g: Game, id = 'hen'): [number, number] => [g.body(id)!.getPosition().x, g.body(id)!.getPosition().y];
  const go = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.step(); return g; };
  const start = (g: Game) => { g.inkPick = 'normal'; expect(g.drawShape([[9.5, 0.1], [9.7, 0.1]])).toBe(true); };

  it('are blown by a gust as far as they are light', () => {
    const blown = (talent?: NonNullable<PieceDef['talent']>) => {
      const g = board([star(talent, 2, 0.45)], { gusts: 1 });
      expect(g.gust([1.2, 0.6], [3, 0.6])).toBe(true);
      return at(go(g, 0.8))[0] - 2;
    };
    expect(blown('feather')).toBeGreaterThan(blown());
    expect(blown()).toBeGreaterThan(blown('heavy') + 0.3);
  });

  it('go through portals, and the sticky one clings to what she comes out on', () => {
    for (const talent of ['heavy', 'feather', 'sticky'] as const) {
      const g = board([star(talent, 2, 8)], { inks: ['portal', 'normal'] });
      g.inkPick = 'portal';
      expect(g.drawShape([[1, 4], [3.4, 4]])).toBe(true);
      expect(g.drawShape([[5, 9], [7.4, 9]])).toBe(true);
      go(g, 3);
      expect(g.portals!.count.portalPasses, talent).toBe(1);
      expect(at(g)[1], talent).toBeLessThan(0.6);
    }
  });

  it('can be swapped and sent back, but not while one of them clings to something', () => {
    const bale: PieceDef = { id: 'bale', shape: { kind: 'box', w: 1, h: 1 }, x: 7, y: 0.5, skin: 'hay', density: 0.3 };
    const g = board([box('shelf', 2, 2, 3, 0.3), star('sticky', 2, 6), bale], { swaps: 1, rewinds: 1 });
    start(g);
    go(g, 1.4);
    const held = at(g);
    expect(held[1]).toBeLessThan(2.7);
    expect(g.swap(held, at(g, 'bale'))).toBe(false);
    expect(g.rewind(held)).toBe(false);
    go(g, 2);
    expect(g.swap(at(g), at(g, 'bale'))).toBe(true);
    go(g, 1);
    for (const id of ['hen', 'bale']) expect(at(g, id).every(Number.isFinite), id).toBe(true);
    expect(at(g)[0]).toBeGreaterThan(5);
    expect(g.rewind(at(g))).toBe(true);
    go(g, 3);
    expect(at(g)[1]).toBeGreaterThan(0.3);
  });

  it('pull at a yoke with their weight', () => {
    const g = board([box('beam', 5, 10, 2, 0.3), star('heavy', 3.6, 7, { yoke: { to: 'mate', length: 8, over: true } }), { ...star(undefined, 6.4, 7), id: 'mate' }], {});
    start(g);
    go(g, 3);
    expect(at(g)[1]).toBeLessThan(at(g, 'mate')[1] - 2);
  });
});
