import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { gameSounds } from '../src/components/gameSounds';
import type { Game } from '../src/game/engine';
import { isFollower } from '../src/game/followers';
import { Playback } from '../src/game/playback';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';

const hen = (x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const chick = (x: number, y = 0.35, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'chick', shape: { kind: 'ball', r: 0.35 }, x, y, skin: 'chick', density: 0.6, follows: 1.2, ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const shelf = (id: string, x: number, y: number, w: number, more: Partial<PieceDef> = {}) => box(id, x, y, w, 0.3, { fixed: true, ...more });

/** Out of everybody's way. */
const AWAY: Vec[] = [[9.8, 13.5]];

function play(pieces: PieceDef[], seconds = 10, shape: Vec[] = AWAY, extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(shape)).toBe(true);
  return run(g, seconds);
}
const x = (g: Game, id = 'chick') => g.body(id)!.getPosition().x;
const y = (g: Game, id = 'chick') => g.body(id)!.getPosition().y;
const together = (g: Game, a = 'chick', b = 'hen') => g.check({ type: 'touch', a, b });

describe('a chick that follows', () => {
  it('does not keep a seesaw from tipping when honey sticks it there', () => {
    const seesaw: PieceDef = { id: 'saw', shape: { kind: 'plank', w: 5, h: 0.2 }, x: 5, y: 5, pivot: [5, 5], pivotLimit: 30 };
    const g = board([seesaw, chick(7, 5.5), box('bale', 3, 5.6, 1, 1), hen(9.5)], { ink: 'honey' });
    expect(g.drawShape([[6.35, 5.35]])).toBe(true);
    expect(g.honey!.welds.length).toBeGreaterThan(1);
    run(g, 1);
    expect(g.body('saw')!.getAngle()).toBeGreaterThan(0.4);
  });

  it('has its own two feet on a conveyor belt', () => {
    const belt = (speed: number) => box('belt', 5, 5, 9, 0.5, { fixed: true, belt: speed });
    const after = (speed: number) => x(play([belt(speed), chick(3, 5.6), hen(9.2, 5.5), shelf('perch', 9.2, 4.9, 1)], 1.5));
    const still = x(play([shelf('floor', 5, 5.1, 9), chick(3, 5.6), hen(9.2, 5.5)], 1.5));
    expect(after(1)).toBeGreaterThan(still + 0.5);
    expect(after(-0.6)).toBeLessThan(still - 0.3);
    expect(after(-0.6)).toBeGreaterThan(3.3);
    expect(after(-2)).toBeLessThan(2.6);
  });

  it('waits for the first shape, then walks up to the hen without giving her a push, and settles', () => {
    const g = board([hen(7), chick(2)]);
    run(g, 2);
    expect(x(g)).toBe(2);
    g.drawShape(AWAY);
    run(g, 2);
    expect(x(g)).toBeCloseTo(4.4, 0);
    expect(g.isMoving()).toBe(true);
    run(g, 5);
    expect(together(g)).toBe(true);
    expect(x(g, 'hen')).toBeCloseTo(7, 2);
    expect(g.isMoving()).toBe(false);
  });

  it('never rolls, and stands still where there is no hen', () => {
    const slope = shelf('slope', 3, 2, 4, { angle: -20 });
    const g = play([chick(2.5, 2.7), slope]);
    expect(x(g)).toBeCloseTo(2.6, 0);
    expect(g.body('chick')!.getAngle()).toBe(0);
    expect(g.isMoving()).toBe(false);
    // One that doesn't follow rolls down it as ever.
    expect(Math.abs(play([chick(2.5, 2.7, { follows: undefined }), slope]).body('chick')!.getAngle())).toBeGreaterThan(1);
  });

  it('walks off an edge, but stops right above or below her', () => {
    const ledge = shelf('ledge', 3.5, 4, 5);
    expect(y(play([hen(8), chick(2, 4.5), ledge]))).toBeLessThan(0.5);
    const g = play([hen(5), chick(2, 4.5), ledge]);
    expect(y(g)).toBeGreaterThan(4);
    expect(x(g)).toBeCloseTo(5, 0);
    expect(g.isMoving()).toBe(false);
  });

  it('goes to the nearest hen, and turns round when she is moved', () => {
    const g = board([hen(9), hen(1, 0.45, { id: 'other' }), chick(6)]);
    g.drawShape(AWAY);
    run(g, 0.5);
    expect(x(g)).toBeGreaterThan(6.3);
    g.body('hen')!.setPosition({ x: 3, y: 0.45 });
    run(g, 5);
    expect(together(g)).toBe(true);
    expect(g.followers!.followers[0].dir).toBe(-1);
  });

  it('is woken by a hen who moves away after everything has settled', () => {
    const g = play([hen(6), chick(3)], 6);
    expect(g.isMoving()).toBe(false);
    g.body('hen')!.setPosition({ x: 9, y: 0.45 });
    run(g, 4);
    expect(together(g)).toBe(true);
  });

  it.each([[20, true], [40, true], [50, true], [66, false], [90, false]])('at a slope of %i degrees: climbs it, %s', (angle, climbs) => {
    const a = (angle * Math.PI) / 180;
    const g = play([hen(9.5, 9, { fixed: true }), chick(1), box('hill', 3 + 5 * Math.cos(a), 5 * Math.sin(a), 10, 0.1, { fixed: true, angle })], 4);
    if (climbs) expect(y(g)).toBeGreaterThan(1.2);
    else {
      expect(y(g)).toBeLessThan(0.6);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('steps over a line that lies flat, and crosses a bridge of one', () => {
    expect(together(play([hen(8), chick(2)], 10, [[4, 0.1], [5.5, 0.1]]))).toBe(true);
    const banks = [shelf('left', 1.5, 4, 3), shelf('right', 8.5, 4, 3)];
    expect(together(play([hen(8.5, 4.6), chick(1, 4.5), ...banks], 10, [[2.4, 4.35], [7.6, 4.35]]))).toBe(true);
  });

  it('is stopped by a bale, but pushes a dot along', () => {
    const g = play([hen(8), chick(2), box('bale', 5, 0.45, 0.9, 0.9, { density: 0.6, skin: 'hay' })]);
    expect(x(g, 'bale')).toBeCloseTo(5, 1);
    expect(g.isMoving()).toBe(false);
    const dot = play([hen(8, 5, { fixed: true }), chick(2)], 4, [[4, 0.15]]);
    expect(dot.drawn[0].body.getPosition().x).toBeGreaterThan(6);
  });

  it('gets no grip on ice', () => {
    const banks = [shelf('left', 1.5, 4, 3), shelf('right', 8.5, 4, 3)];
    const uphill = (ink?: 'ice') => play([hen(8.5, 5.6, { fixed: true }), chick(1, 4.5), ...banks], 9, [[2.6, 4.3], [7.4, 6]], { ink });
    expect(x(uphill())).toBeGreaterThan(5);
    expect(x(uphill('ice'))).toBeLessThan(5);
  });

  it('only bobs in the water', () => {
    const g = play([hen(9, 4.6), chick(1, 4.5), shelf('left', 1, 4, 3), shelf('right', 9, 4, 2)], 12, AWAY, { water: [{ x: 0, y: 0, w: 10, h: 3 }] });
    expect(x(g)).toBeLessThan(5);
    expect(g.isMoving()).toBe(false);
  });

  it('is held by a basket', () => {
    const g = play([hen(9), chick(3, 0.6), { id: 'cup', shape: { kind: 'cup', w: 2, h: 1.5, t: 0.2 }, x: 3, y: 0.76 }]);
    expect(x(g, 'cup')).toBeCloseTo(3, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('tips a seesaw by walking up it', () => {
    const plank: PieceDef = { id: 'plank', shape: { kind: 'plank', w: 6, h: 0.2 }, x: 5, y: 3, angle: 15, pivot: [5, 3], pivotLimit: 18, pivotFriction: 0.2 };
    const g = board([hen(9.5, 5, { fixed: true }), chick(3, 2.95), plank]);
    g.drawShape(AWAY);
    let least = 1;
    run(g, 6, () => (least = Math.min(least, g.body('plank')!.getAngle())));
    expect(least).toBeLessThan(-0.2);
  });

  it('walks into the fox', () => {
    const g = play([hen(9), chick(2), { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 5.5, y: 0.528, fixed: true, faces: 'left' }]);
    expect(g.status).toBe('lost');
    expect(g.lostMessage).toBe('The fox got the chick.');
  });

  it('queues up behind another that is there already', () => {
    const g = play([hen(8), chick(4), chick(2, 0.35, { id: 'second' })]);
    expect(together(g)).toBe(true);
    expect(together(g, 'second', 'chick')).toBe(true);
    expect(x(g, 'hen')).toBeCloseTo(8, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('walks the same where rope is offered and steps come in three rounds', () => {
    const at = (extra: Partial<LevelDef>) => x(play([hen(8), chick(2)], 3, AWAY, extra));
    expect(at({ inks: ['normal', 'rope'] })).toBeCloseTo(at({}), 1);
  });

  it('gives contacts back as it found them, for whatever else works on them', () => {
    const g = play([hen(8), chick(2)], 2);
    const { contact } = g.body('chick')!.getContactList()!;
    expect(contact.getTangentSpeed()).toBe(0);
    expect(contact.getFriction()).toBeCloseTo(Math.sqrt(0.5 * 0.6));
  });
});

describe('who follows', () => {
  it('is only a chick, and only one that is told to', () => {
    expect(isFollower(chick(1))).toBe(true);
    expect(isFollower(chick(1, 1, { follows: undefined }))).toBe(false);
    expect(isFollower(chick(1, 1, { skin: 'hen' }))).toBe(false);
    expect(isFollower(chick(1, 1, { fixed: true }))).toBe(false);
    expect(board([hen(1), chick(3, 0.35, { follows: undefined })]).followers).toBeNull();
  });

  it('survives a link, and is dropped where it means nothing', () => {
    const level = cleanLevel({ ...bare([hen(1), chick(3), chick(5, 0.35, { id: 'egg', skin: 'egg' }), chick(7, 0.35, { id: 'iron', metal: true })]), win: [{ type: 'touch', a: 'chick', b: 'hen' }] })!;
    expect(level.pieces.map((p) => p.follows)).toEqual([undefined, 1.2, undefined, undefined]);
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok && back.level.pieces.map((p) => p.follows)).toEqual([undefined, 1.2, undefined, undefined]);
  });
});

describe('undo and replay', () => {
  const level = bare([hen(8), chick(1), shelf('ledge', 6, 3, 4)]);
  const trace = (g: Game) => g.pieces.map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getLinearVelocity().x]).concat([[g.followers!.setOffs, g.followers!.arrivals, g.followers!.followers[0].walked]]);

  it('has the chick just where it was', () => {
    const g = new Attempt(level);
    g.drawShape([[3, 0.6], [3.8, 0.6]]);
    run(g, 2);
    const then = trace(g);
    g.drawShape([[6, 5], [6.5, 5.5]]);
    run(g, 2);
    const back = new Rewinder().undo(g)!;
    expect(trace(back)).toEqual(then);
  });

  it('plays a win again to the same end', () => {
    const won = new Attempt({ ...level, win: [{ type: 'touch', a: 'chick', b: 'hen' }], hold: 0.5 });
    won.drawShape([[3, 0.6], [3.8, 0.6]]);
    run(won, 9);
    expect(won.status).toBe('won');
    const again = new Playback(won);
    for (let i = 0; i < 12 * 60 && again.status !== 'won'; i++) again.step();
    expect(again.time).toBe(won.time);
  });
});

describe('peeps', () => {
  afterEach(() => vi.restoreAllMocks());

  it('once as it sets off and once as it gets there', () => {
    const heard: string[] = [];
    for (const name of ['peep', 'peepHome'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([hen(7), chick(4), chick(3, 0.35, { id: 'second' })]);
    const sounds = gameSounds(g);
    g.drawShape(AWAY);
    run(g, 8, sounds);
    expect(heard).toEqual(['peep', 'peepHome']);
  });
});
