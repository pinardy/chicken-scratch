import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { CATALOG } from '../src/editor/catalog';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { flipShape, mirrored } from '../src/game/daily/twist';
import { VINE_LEVELS } from '../src/game/chapters/vines';
import { VINE_SOLUTIONS } from '../src/game/solutions/vines';
import { canOutline, describeCans, spoutOf } from '../src/game/cans';
import { REACH } from '../src/game/climb';
import type { Game } from '../src/game/engine';
import { dist } from '../src/game/geometry';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { describeVines } from '../src/game/vines';
import { bare, board, run } from './board';
import { replay } from './replay';

const pot = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'pot', shape: { kind: 'box', w: 0.9, h: 0.7 }, x: 5, y: 0.35, fixed: true, vine: 6, ...more });
const can = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'can', shape: { kind: 'box', w: 1.1, h: 0.8 }, x: 3, y: 0.4, density: 0.6, pours: 3, ...more });
const block = (x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: `b${x}-${y}`, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
/** Two rails and a stop that hold a can so that it pours at once, from just right of x. */
const pouring = (x: number, y: number): PieceDef[] => [
  block(x, y, 1.5, 0.3, { angle: -42 }),
  block(x + 0.63, y - 0.2, 0.15, 0.25, { angle: -42 }),
  can({ x: x + 0.57, y: y + 0.23, angle: -42 }),
];
const puddle: Partial<LevelDef> = { water: [{ x: 4, y: 0, w: 2, h: 0.2 }] };
/** Out of everyone's way, only to set the clock going. */
const go = (g: Game) => (g.drawShape([[0.3, 13], [0.3, 12.5]]), g);
const vine = (g: Game, i = 0) => g.vines!.vines[i];
const tip = (g: Game) => vine(g).stem.at(-1)!;

describe('a vine', () => {
  it('sleeps until it gets some water, and then stands a metre high by itself', () => {
    const dry = run(go(board([pot()])), 4);
    expect(vine(dry).parts).toHaveLength(0);
    expect(dry.isMoving()).toBe(false);
    const g = run(go(board([pot()], puddle)), 4);
    expect(tip(g)[0]).toBeCloseTo(5, 1);
    expect(tip(g)[1]).toBeCloseTo(0.7 + REACH, 1);
    // It waits, and that is no reason for the board not to settle.
    expect(g.check({ type: 'grown', a: 'pot' })).toBe(false);
    expect(g.isMoving()).toBe(false);
  });

  it('climbs a post at a metre a second, and flowers when it is as long as it gets', () => {
    const g = go(board([pot({ vine: 3 }), block(4.2, 3, 0.3, 6)], puddle));
    run(g, 2);
    expect(vine(g).long).toBeGreaterThan(1.2);
    expect(vine(g).long).toBeLessThan(1.7);
    run(g, 2);
    expect(vine(g).long).toBeCloseTo(3, 1);
    expect(g.check({ type: 'grown', a: 'pot' })).toBe(true);
    expect(g.vines!.count).toMatchObject({ sprouts: 1, blooms: 1 });
    run(g, 2);
    expect(g.isMoving()).toBe(false);
    expect(g.vines!.stirring).toBe(false);
  });

  it('is woken by a flood as well', () => {
    const g = run(go(board([pot({ y: 1.35 })], { flood: { to: 1.5, speed: 0.5 } })), 6);
    expect(vine(g).parts.length).toBeGreaterThan(3);
  });

  it('goes where the player leads it, and what has grown stays when the line has gone', () => {
    const level: Partial<LevelDef> = { ...puddle, erasers: 1 };
    const g = board([pot(), block(8.9, 3, 2, 0.3)], level);
    expect(g.drawShape([[5.2, 0.85], [7.9, 3.35]])).toBe(true);
    run(g, 6);
    expect(tip(g)[0]).toBeGreaterThan(7);
    const long = vine(g).long;
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 1);
    expect(vine(g).long).toBeGreaterThanOrEqual(long);
    // And it holds what lands on it, although it hangs there by itself.
    expect(g.drawShape([[6, 3.5], [6.2, 3.5]])).toBe(true);
    run(g, 0.7);
    expect(g.drawn.at(-1)!.body.getPosition().y).toBeGreaterThan(1.2);
  });

  it('gets no hold on ice, on dots, or on the walls', () => {
    const over = block(5.3, 2, 3, 0.3);
    expect(tip(run(go(board([pot(), over], puddle)), 6))[1]).toBeGreaterThan(2.5);
    expect(tip(run(go(board([pot(), { ...over, coat: 'ice' }], puddle)), 6))[1]).toBeLessThan(1.8);
    expect(tip(run(go(board([pot({ x: 0.45 })], { water: [{ x: 0, y: 0, w: 1, h: 0.2 }] })), 6))[1]).toBeLessThan(1.8);
  });

  it('goes under a shelf by the shorter way, and up on from there', () => {
    const left = run(go(board([pot(), block(5.6, 2, 3, 0.3)], puddle)), 6);
    expect(tip(left)[0]).toBeLessThan(4.3);
    const right = run(go(board([pot(), block(4.4, 2, 3, 0.3)], puddle)), 6);
    expect(tip(right)[0]).toBeGreaterThan(5.7);
  });

  it('grows downwards when it has been planted upside down', () => {
    const g = run(go(board([pot({ y: 8, angle: 180 }), block(5.8, 5.5, 0.3, 4)], { upside: [{ x: 0, y: 4, w: 10, h: 6 }], water: [{ x: 4, y: 8.2, w: 2, h: 1 }] })), 5);
    expect(tip(g)[1]).toBeLessThan(5);
  });

  it('never pushes anything about: it waits for what is in its way', () => {
    const bale: PieceDef = { id: 'bale', shape: { kind: 'box', w: 1.4, h: 0.8 }, x: 5, y: 1.9, density: 0.2 };
    const g = go(board([pot({ y: 0.35 }), block(4.1, 0.75, 0.3, 1.5), block(5.9, 0.75, 0.3, 1.5), bale], puddle));
    run(g, 0.5);
    const { x, y } = g.body('bale')!.getPosition().clone();
    run(g, 6);
    expect(g.body('bale')!.getPosition().x).toBeCloseTo(x, 2);
    expect(g.body('bale')!.getPosition().y).toBeCloseTo(y, 2);
  });

  it('reaches corn, although neither of them can move', () => {
    const corn: PieceDef = { id: 'corn', shape: { kind: 'star', r: 0.4 }, x: 5, y: 2 };
    const g = go(board([pot(), corn], puddle));
    run(g, 0.5);
    expect(g.check({ type: 'touch', a: 'pot', b: 'corn' })).toBe(false);
    run(g, 2);
    expect(g.check({ type: 'touch', a: 'pot', b: 'corn' })).toBe(true);
    expect(g.check({ type: 'touch', a: 'corn', b: 'pot' })).toBe(true);
  });

  it('bears a hen', () => {
    const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5.4, y: 7 };
    // Under the shelf and out along it, so that there is a level stretch to land on.
    const g = go(board([pot({ vine: 14 }), hen, block(3, 2, 0.3, 3.4)], { ...puddle, inks: ['vanish'] }));
    expect(g.drawShape([[5.1, 0.85], [9.5, 2.6]])).toBe(true);
    run(g, 1);
    expect(g.body('hen')!.getPosition().y).toBeLessThan(7);
    expect(g.vines!.vines[0].body.getPosition().y).toBeCloseTo(0.35, 6);
  });

  it('goes through chicken wire', () => {
    const g = run(go(board([pot(), block(4.2, 3, 0.3, 6)], { ...puddle, noDraw: [{ x: 0, y: 1.5, w: 10, h: 8 }] })), 5);
    expect(tip(g)[1]).toBeGreaterThan(4);
  });

  it('burns like a line, all the way down, and grows no more', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 0.8, h: 0.4 }, x: 4.8, y: 3, fixed: true, fire: true };
    const g = go(board([pot(), block(4.2, 3, 0.3, 6), fire], puddle));
    let most = 0;
    run(g, 9, () => (most = Math.max(most, vine(g).long)));
    expect(most).toBeGreaterThan(1.8);
    expect(vine(g).parts).toHaveLength(0);
    expect(g.check({ type: 'grown', a: 'pot' })).toBe(false);
    expect(g.vines!.busy).toBe(false);
  });

  it('is cut by scissors, and what has no root any more is gone', () => {
    const snips: PieceDef = { id: 'snips', shape: { kind: 'box', w: 1.8, h: 0.8 }, x: 3.8, y: 3, fixed: true, snips: { every: 4.5 } };
    const g = go(board([pot({ vine: 8 }), block(4.2, 1.6, 0.3, 2), block(4.2, 4.6, 0.3, 2.6), snips], puddle));
    run(g, 4.4);
    expect(tip(g)[1]).toBeGreaterThan(3.3);
    run(g, 0.3);
    expect(tip(g)[1]).toBeLessThan(3.1);
    expect(g.vines!.count.vineCuts).toBe(1);
    run(g, 5);
    expect(tip(g)[1]).toBeLessThan(3.1);
    expect(g.isMoving()).toBe(false);
  });

  it('shows the way it would go, also along a line that is still being drawn', () => {
    const g = board([pot(), block(8.9, 3, 2, 0.3)], puddle);
    const plain = g.vines!.route(vine(g));
    expect(plain.at(-1)![1]).toBeCloseTo(1.7, 1);
    const led = g.vines!.route(vine(g), [[[5.2, 0.85], [7.9, 3.35]]]);
    expect(led.at(-1)![0]).toBeGreaterThan(7);
    // And that is the way it goes.
    g.drawShape([[5.2, 0.85], [7.9, 3.35]]);
    run(g, 7);
    expect(dist(tip(g), led.at(-1)!)).toBeLessThan(0.6);
  });

  it('comes to the same on every try, and after an undo', () => {
    const level = bare([pot({ vine: 9 }), ...pouring(3.95, 4.5), block(8.9, 3, 2, 0.3), { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 6.5, y: 9 }], {});
    const play = (g: Attempt) => {
      g.drawShape([[5.2, 0.85], [7.9, 3.35]]);
      run(g, 3);
      g.drawShape([[8.4, 3.4], [8.4, 5]]);
      run(g, 5);
      return JSON.stringify([vine(g).stem, g.cans!.drops, g.body('hen')!.getPosition()]);
    };
    const first = new Attempt(level);
    const end = play(first);
    expect(play(new Attempt(level))).toBe(end);
    // Back to before the second shape, and on again.
    const again = new Rewinder().undo(first)!;
    again.drawShape([[8.4, 3.4], [8.4, 5]]);
    run(again, 5);
    expect(JSON.stringify([vine(again).stem, again.cans!.drops, again.body('hen')!.getPosition()])).toBe(end);
  });
});

describe('a watering can', () => {
  it('keeps its water in while it stands, and pours for so long once it is tipped', () => {
    const still = run(go(board([can()])), 3);
    expect(still.cans!.cans[0].left).toBe(180);
    const g = go(board([...pouring(3.95, 4.5), pot()]));
    run(g, 1.5);
    expect(vine(g).since).not.toBeNull();
    expect(g.cans!.cans[0].left).toBeLessThan(180);
    run(g, 4);
    expect(g.cans!.cans[0].left).toBe(0);
    expect(g.cans!.busy).toBe(false);
  });

  it('pours only towards its spout', () => {
    const turned = (angle: number) => run(go(board([can({ x: 5, y: 6, angle, pivot: [5, 6], pivotFriction: 1000 })])), 1).cans!.cans[0].left < 180;
    expect([0, -30, -45, -90, -170, 170, 90, 45].map(turned)).toEqual([false, false, true, true, true, true, false, false]);
  });

  it('wets only the first thing below it: a line is a roof', () => {
    const g = board([...pouring(3.95, 4.5), pot(), block(4, 1.3, 0.3, 2.6), block(6, 1.3, 0.3, 2.6)]);
    g.drawShape([[3.9, 2.8], [6.1, 2.8]]);
    run(g, 5);
    expect(vine(g).since).toBeNull();
  });

  it('puts out a fire below it, and a burning line', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 1, h: 0.4 }, x: 5, y: 0.2, fixed: true, fire: true };
    const g = go(board([...pouring(3.95, 4.5), fire]));
    expect(g.fires!.kindling[0].litAt).not.toBeNull();
    run(g, 3);
    expect(g.fires!.kindling[0].litAt).toBeNull();
    // It is out for good, and the next thing to come by is safe.
    g.drawShape([[4.4, 0.6], [6, 0.6]]);
    run(g, 3);
    expect(g.fires!.busy).toBe(false);
    expect(g.drawn.at(-1)!.gone).toBeFalsy();
  });

  it('has its spout on its outline, on the right', () => {
    const [x, y] = spoutOf(can());
    expect(x).toBeGreaterThan(0.4);
    expect(y).toBeGreaterThan(0.2);
    for (const [px, py] of canOutline(can())) {
      expect(Math.abs(px)).toBeLessThanOrEqual(0.55 + 1e-9);
      expect(Math.abs(py)).toBeLessThanOrEqual(0.4 + 1e-9);
    }
  });

  it('can have its spout on the left instead, and pours when it is tipped that way', () => {
    const spilt = (more: Partial<PieceDef>) => {
      const g = board([can({ y: 5, fixed: true, ...more })]);
      g.drawShape([[9, 0.1], [9.5, 0.1]]);
      run(g, 1);
      return g.cans!.cans[0].poured;
    };
    expect(spoutOf(can({ faces: 'left' }))).toEqual([-spoutOf(can())[0], spoutOf(can())[1]]);
    expect([spilt({ angle: -60 }), spilt({ angle: 60 })].map(Boolean)).toEqual([true, false]);
    expect([spilt({ angle: -60, faces: 'left' }), spilt({ angle: 60, faces: 'left' })].map(Boolean)).toEqual([false, true]);
    const level = bare([can({ faces: 'left' })], { win: [{ type: 'above', a: 'can', y: 3 }] });
    expect(decodeLevel(encodeLevel(cleanLevel(level)!))).toMatchObject({ level: { pieces: [{ faces: 'left' }] } });
  });

  it('is mirrored with the rest of the level', () => {
    for (const l of VINE_LEVELS) expect(replay(mirrored(l), VINE_SOLUTIONS[l.id].map(flipShape)).game.status, l.id).toBe('won');
  });
});

describe('vines everywhere else', () => {
  it('lets go of what was tied or glued to it when it is cut off there', () => {
    for (const ink of ['rope', 'honey'] as const) {
      const snips: PieceDef = { id: 'snips', shape: { kind: 'box', w: 1.8, h: 0.8 }, x: 3.8, y: 3, fixed: true, snips: { every: 7 } };
      const g = go(board([pot({ vine: 14 }), block(4.2, 1.6, 0.3, 2), block(4.2, 5.4, 0.3, 4.2), snips], { ...puddle, inks: ['normal', ink] }));
      run(g, 6.5);
      const [x, y] = vine(g).stem.find((p) => p[1] > 5.4)!;
      g.inkPick = ink;
      expect(g.drawShape([[x - 0.17, y], [x - 1.2, y + 0.3]]), ink).toBe(true);
      const line = g.drawn.at(-1)!.body;
      const hangs = line.getPosition().y;
      run(g, 0.3);
      expect(g.check({ type: 'touch', a: 'pot', b: 'drawn' }), ink).toBe(true);
      run(g, 3);
      expect(g.check({ type: 'touch', a: 'pot', b: 'drawn' }), ink).toBe(false);
      // Honey has got the post as well.
      if (ink === 'rope') expect(line.getPosition().y).toBeLessThan(hangs - 2);
      expect(g.vines!.count.vineCuts, ink).toBe(1);
      expect(g.vines!.busy).toBe(false);
    }
  });

  it('goes up in flames when lightning strikes it, unless it stands in water', () => {
    const g = run(go(board([pot(), block(4.2, 3, 0.3, 6)], { ...puddle, storm: { every: 5 } })), 4.5);
    expect(tip(g)[1]).toBeGreaterThan(3);
    g.vines!.light(vine(g).parts.at(-1)!.fixtures[0]);
    expect(g.vines!.burning).toHaveLength(1);
    run(g, 8);
    expect(g.vines!.burning).toHaveLength(0);
    expect(vine(g).long).toBeLessThan(0.5);
  });

  it('keeps growing in free play when something else is dropped in', () => {
    const level = { ...blank(1), pieces: [pot(), block(4.2, 3, 0.3, 6)], ...puddle };
    let g = FreeGame.from({ level, lines: [] });
    g.go();
    run(g, 2);
    const long = vine(g).long;
    const now = g.board();
    g = g.changed({ now, next: { ...now, pieces: [...now.pieces, { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 8, y: 5 }] } });
    expect(vine(g).long).toBeCloseTo(long, 6);
    run(g, 2);
    expect(vine(g).long).toBeGreaterThan(long + 1.5);
  });

  it('goes into a link and comes out the same', () => {
    const level = cleanLevel(bare([{ ...CATALOG.vine.make(), id: 'pot', x: 5, y: 0.35, vine: 7.5 }, { ...CATALOG.can.make(), id: 'can', x: 2, y: 0.4, pours: 2.5 }], { title: 'Beans', goal: 'Grow it.', win: [{ type: 'grown', a: 'pot' }] }))!;
    const link = decodeLevel(encodeLevel(level));
    if (!link.ok) throw new Error('no level in the link');
    const back = link.level;
    expect(back.pieces.map((p) => p.vine ?? p.pours)).toEqual([7.5, 2.5]);
    expect(back.win).toEqual([{ type: 'grown', a: back.pieces[0].id }]);
  });

  it('is put into words', () => {
    const g = board([pot(), can()]);
    expect(describeVines(g.vines!)).toBe('There is a pot with a seed in it. Once water has got to it, a vine up to 6 metres long grows out of it, up along whatever there is to hold on to. By itself a vine gets no further than 1 metre.');
    expect(describeCans(g.cans!)).toContain('3 seconds');
  });
});
