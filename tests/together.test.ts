import { describe, expect, it } from 'vitest';
import type { PieceDef } from '../src/game/types';
import type { Game } from '../src/game/engine';
import { MIRROR_X } from '../src/game/mirror';
import { STAMP_IDS, stampLine } from '../src/game/stamps';
import { bodiesOf } from '../src/game/stroke';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';

/** How the parts of the game get on that were not made with each other in mind. */

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const fixed = { fixed: true };
const fire = (x: number, y: number, w = 0.6) => box('fire', x, y, w, 0.4, { fixed: true, fire: true });
const y = (g: Game, id: string) => g.body(id)!.getPosition().y;
const heldBy = (g: Game, id: string) => g.honey!.welds.filter((w) => w.other === g.body(id)).map((w) => w.honey);

describe('the mirror', () => {
  const level = { ...bare([]), mirror: true };

  it.each(STAMP_IDS)('puts a %s on both sides, and takes one out of the tray', (id) => {
    const g = board([], { mirror: true, stamps: [id, id] });
    expect(g.drawShape(stampLine({ id, at: [2.5, 5], turn: 15 }))).toBe(true);
    expect([g.shapes.length, g.drawn.length, g.stamps!.left.length]).toEqual([1, 2, 1]);
    expect(g.drawn[1].twin).toBe(g.drawn[0]);
    run(g, 2);
    const [a, b] = g.drawn.map((d) => d.body.getPosition());
    expect(a.x + b.x).toBeCloseTo(2 * MIRROR_X, 3);
  });

  it('keeps a stamp on one side, and wants room for it on the other', () => {
    const g = board([box('wall', 8, 5, 1, 3, fixed)], { mirror: true, stamps: ['stick'], noDraw: [{ x: 5, y: 8, w: 5, h: 3 }] });
    const pose = (x: number, y: number) => ({ id: 'stick' as const, at: [x, y] as [number, number], turn: 0 });
    expect(g.stamps!.fits(pose(4.5, 2))).toBe(false);
    expect(g.stamps!.settle(pose(4.5, 2))!.at[0]).toBeLessThan(4);
    expect(g.stamps!.fits(pose(2, 5))).toBe(false);
    // Chicken wire doesn't keep out the reflection.
    expect(g.stamps!.fits(pose(7, 9.5))).toBe(false);
    expect(g.placeStamp(pose(3, 9.5))).toBe(true);
  });

  it('lets both go when vanishing ink does, and undo brings both back', () => {
    const played = new Attempt({ ...level, inks: ['vanish'] });
    expect(played.drawShape([[1, 6], [3, 6]])).toBe(true);
    run(played, 2);
    expect(played.drawShape([[1, 9], [3, 9]])).toBe(true);
    run(played, 2.2);
    expect(played.drawn.map((d) => Boolean(d.gone))).toEqual([true, true, false, false]);
    const back = new Rewinder().undo(played)!;
    expect(back.drawn).toHaveLength(2);
    back.waiting = false;
    run(back, 3);
    expect(back.drawn.map((d) => Boolean(d.gone))).toEqual([true, true]);
  });
});

describe('honey and fire', () => {
  const posts = [box('a', 1.5, 3, 0.6, 6, fixed), box('b', 8.5, 3, 0.6, 6, fixed)];

  it('lets both halves of a burnt line hold what they held', () => {
    const g = board([...posts, fire(5, 3.6), box('bale', 7.4, 3.45, 0.8, 0.8)], { ink: 'honey' });
    expect(g.drawShape([[1.9, 4], [8.1, 4]])).toBe(true);
    expect(g.honey!.welds).toHaveLength(4);
    const count = g.honey!.count;
    run(g, 2.4);
    expect(bodiesOf(g.drawn[0])).toHaveLength(2);
    expect(y(g, 'bale')).toBeCloseTo(3.45, 1);
    const [[a], [b], [bale]] = ['a', 'b', 'bale'].map((id) => heldBy(g, id));
    expect(a).not.toBe(b);
    expect(bale).toBe(b);
    expect(g.honey!.count).toBe(count);
    // And once it has burnt, there is nothing left to hold anything.
    run(g, 8);
    expect(g.honey!.welds).toHaveLength(0);
    expect(y(g, 'bale')).toBeLessThan(0.5);
    expect(g.isMoving()).toBe(false);
  });

  it('drops what a dab of honey held to a line that burns', () => {
    const g = board([...posts, fire(3, 5.9), box('bale', 6, 5.4, 0.8, 0.8)], { inks: ['normal', 'honey'] });
    g.inkPick = 'normal';
    expect(g.drawShape([[1.5, 6.3], [8.5, 6.3]])).toBe(true);
    g.inkPick = 'honey';
    expect(g.drawShape([[6, 6.03]])).toBe(true);
    run(g, 1);
    expect(y(g, 'bale')).toBeGreaterThan(5);
    run(g, 9);
    expect(y(g, 'bale')).toBeLessThan(0.5);
  });

  it('comes off a rope that burns', () => {
    const g = board([box('beam', 5, 10, 4, 0.3, fixed), fire(5.5, 6.5), box('bale', 5, 5, 0.8, 0.8)], { inks: ['rope', 'honey'] });
    g.inkPick = 'rope';
    expect(g.drawShape([[5, 9.7], [5, 5.55]])).toBe(true);
    g.inkPick = 'honey';
    expect(g.drawShape([[4.75, 8], [4.75, 6]])).toBe(true);
    run(g, 12);
    expect(g.honey!.welds).toHaveLength(0);
    expect(y(g, 'bale')).toBeLessThan(0.5);
  });
});

it('keeps chicks from walking after a glowing coal', () => {
  const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 2, y: 0.35, skin: 'chick', follows: 1.2 };
  const g = board([chick, { id: 'coal', shape: { kind: 'ball', r: 0.3 }, x: 8, y: 0.3, fire: true }]);
  g.drawShape([[9.8, 13.5]]);
  run(g, 3);
  expect(g.body('chick')!.getPosition().x).toBeCloseTo(2, 1);
});

it('settles with a belt, a mill and a hen who is up against a wall', () => {
  const hen: PieceDef = { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 7, y: 1 };
  const mill: PieceDef = { id: 'mill', shape: { kind: 'mill', r: 1.2, sails: 4 }, x: 3, y: 9, fixed: true, turn: 60 };
  const g = board([hen, mill, box('belt', 7, 0.3, 5, 0.5, { fixed: true, belt: 2 })]);
  g.drawShape([[1, 0.2], [2, 0.2]]);
  run(g, 12);
  expect(g.settledFor).toBeGreaterThan(2);
  expect(g.body('mill')!.getAngularVelocity()).toBeGreaterThan(0.5);
});

it('turns the sails of a mill behind a slingshot, which still holds what lies in it', () => {
  const mill: PieceDef = { id: 'mill', shape: { kind: 'mill', r: 1.5, sails: 4 }, x: 4, y: 7, fixed: true, turn: 60 };
  const g = board([mill, box('sling', 4.8, 7, 1.1, 1.6, { fixed: true, sling: 10 }), box('far', 8, 5, 1.1, 1.6, { fixed: true, sling: 10 }), { id: 'stone', shape: { kind: 'ball', r: 0.2 }, x: 8, y: 6.3 }]);
  g.drawShape([[1, 0.2], [2, 0.2]]);
  run(g, 5);
  expect(g.mills!.count.jams).toBe(0);
  expect(g.body('mill')!.getAngle()).toBeCloseTo((5 * Math.PI) / 3, 0);
  expect(y(g, 'stone')).toBeGreaterThan(5);
});

it.each([1, 2, 3, 4, 5, 6])('survives everything at once, and the same way every time: %i', (seed) => {
  expect(tumble(seed, 6)).toBe(tumble(seed, 6));
});
