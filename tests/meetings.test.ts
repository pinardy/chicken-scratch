import { describe, expect, it } from 'vitest';
import type { Game } from '../src/game/engine';
import type { LevelDef, PieceDef } from '../src/game/types';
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
