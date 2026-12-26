import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { sfx } from '../src/game/sound';
import { bodiesOf } from '../src/game/stroke';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { board, bare, run } from './board';

const DOT: Vec[] = [[0.3, 13]];
const platform = (y = 5, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'way', shape: { kind: 'box', w: 4, h: 0.2 }, x: 5, y, fixed: true, oneway: true, ...more });
const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const at = (g: Game, id: string) => g.body(id)!.getPosition();
const go = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game => {
  const g = board(pieces, extra);
  expect(g.drawShape(DOT)).toBe(true);
  return g;
};
/** A bird on her way up or sideways, as if something had thrown her. */
const throwIt = (g: Game, id: string, x: number, y: number) => g.body(id)!.setLinearVelocity({ x, y });

describe('a one-way platform', () => {
  it('carries what lands on it, for good', () => {
    const g = go([platform(), hen(5, 8)]);
    run(g, 10);
    expect(at(g, 'hen').y).toBeCloseTo(5.55, 1);
    expect(g.isMoving()).toBe(false);
  });

  it.each([8, 12, 25])('lets her through from below at %i m/s, and carries her on the way back', (v) => {
    const g = go([platform(), hen(5, 3)]);
    throwIt(g, 'hen', 0, v);
    let slowed = false;
    let was = v;
    run(g, 0.4, () => {
      const now = g.body('hen')!.getLinearVelocity().y;
      if (was - now > 0.2) slowed = true;
      was = now;
    });
    expect(slowed).toBe(false);
    run(g, 9);
    expect(at(g, 'hen').y).toBeCloseTo(5.55, 1);
    expect(at(g, 'hen').x).toBeCloseTo(5, 1);
    expect(g.oneways!.count.passed).toBe(1);
  });

  it('drops her again if she only gets halfway, without a shove', () => {
    // Up to where her middle is just above the platform.
    const g = go([platform(), hen(5, 3)]);
    throwIt(g, 'hen', 0, Math.sqrt(2 * 10 * 2.15));
    let top = 0;
    run(g, 5, () => {
      top = Math.max(top, at(g, 'hen').y);
      expect(at(g, 'hen').x).toBeCloseTo(5, 3);
    });
    expect(top).toBeGreaterThan(5.05);
    expect(at(g, 'hen').y).toBeCloseTo(0.45, 1);
  });

  it('is solid at its ends', () => {
    const g = go([platform(), box('floor2', 2, 4.6, 6, 0.2, { fixed: true }), hen(1.5, 5.2)]);
    throwIt(g, 'hen', 5, 0);
    run(g, 4);
    expect(at(g, 'hen').x).toBeLessThan(2.7);
  });

  it('is a door on its side: through to the left, and not to the right', () => {
    const door = platform(1.2, { shape: { kind: 'box', w: 2.4, h: 0.2 }, angle: 90 });
    const left = go([door, hen(7, 0.45)]);
    throwIt(left, 'hen', -6, 0);
    run(left, 4);
    expect(at(left, 'hen').x).toBeLessThan(4);
    const right = go([door, hen(3, 0.45)]);
    throwIt(right, 'hen', 6, 0);
    run(right, 4);
    expect(at(right, 'hen').x).toBeLessThan(4.5);
  });

  it('is a trapdoor upside down: things fall through, and stay there', () => {
    const g = go([platform(5, { angle: 180 }), hen(5, 7)]);
    run(g, 2);
    expect(at(g, 'hen').y).toBeCloseTo(0.45, 1);
    throwIt(g, 'hen', 0, 14);
    let top = 0;
    run(g, 3, () => (top = Math.max(top, at(g, 'hen').y)));
    expect(top).toBeLessThan(4.6);
  });

  it('lets balloons up from below, and holds plain lines from above', () => {
    const g = board([platform()], { inks: ['balloon', 'normal'] });
    g.drawShape([[4, 3], [6, 3.4]]);
    g.inkPick = 'normal';
    g.drawShape([[4, 7], [6, 7.6]]);
    run(g, 8);
    expect(g.drawn[0].body.getPosition().y).toBeGreaterThan(12);
    expect(g.drawn[1].body.getPosition().y).toBeCloseTo(5.2, 0);
  });

  it('lets a balloon drawn right up against it through', () => {
    const g = board([platform()], { ink: 'balloon' });
    g.drawShape([[4, 4.76], [6, 4.76]]);
    run(g, 6);
    expect(g.drawn[0].body.getPosition().y).toBeGreaterThan(10);
  });

  it.each<[string, Vec[]]>([
    ['a hook over its end', [[5.6, 5.9], [7.4, 5.9], [7.3, 4], [6.6, 4]]],
    ['a hook that slides off', [[6.4, 5.9], [7.4, 5.9], [7.4, 3.5]]],
    ['a clamp around its end', [[3.8, 6.2], [2.4, 6.2], [2.4, 3.8], [3.6, 3.8]]],
    ['a pole that leans on it', [[7.3, 7], [7.9, 0.4]]],
  ])('is a shelf like any other to %s', (_, line) => {
    const [way, shelf] = [true, undefined].map((oneway) => {
      const g = board([platform(5, { oneway })]);
      expect(g.drawShape(line)).toBe(true);
      run(g, 6);
      return g.drawn[0].body;
    });
    expect(way.getPosition()).toEqual(shelf.getPosition());
    expect(way.getAngle()).toBe(shelf.getAngle());
  });

  it('cannot be drawn across, nor from', () => {
    const g = board([platform()]);
    expect(g.drawShape([[5, 6], [5, 4]])).toBe(false);
    expect(g.drawn[0].points.length).toBeGreaterThan(0);
    expect(g.beginStroke([5, 5])).toBe(false);
  });

  it('touches nothing that is on its way through', () => {
    const g = go([platform(), hen(5, 4)]);
    throwIt(g, 'hen', 0, 10);
    run(g, 0.12);
    expect(at(g, 'hen').y).toBeGreaterThan(4.7);
    expect(g.check({ type: 'touch', a: 'hen', b: 'way' })).toBe(false);
    run(g, 5);
    expect(g.check({ type: 'touch', a: 'hen', b: 'way' })).toBe(true);
  });

  it('lets wind through from below only', () => {
    const fan = (y: number, angle: number): PieceDef => box('fan', 5, y, 0.7, 1.6, { fixed: true, angle, wind: { reach: 8, push: 16 } });
    const up = go([platform(3), fan(0.35, 90), hen(5, 1.8)]);
    run(up, 8);
    expect(at(up, 'hen').y).toBeGreaterThan(4);
    // From above it is a shelf like any other, and she stays asleep under it.
    const down = go([platform(5), fan(9, -90), hen(4.6, 0.45)]);
    run(down, 3);
    expect(down.yard!.winds[0].free.every((d) => d < 4)).toBe(true);
  });

  it('is climbed by nobody, and walked on by chicks', () => {
    const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.3 }, x: 3.6, y: 5.5, skin: 'chick', density: 0.6, follows: 1.2 };
    const g = go([platform(), chick, hen(6.4, 5.6)]);
    run(g, 4);
    expect(at(g, 'chick').x).toBeGreaterThan(5.4);
    expect(at(g, 'chick').y).toBeCloseTo(5.4, 1);
    // One that walks into the open side of a door just goes on.
    const door = go([platform(1.2, { shape: { kind: 'box', w: 2.4, h: 0.2 }, angle: -90 }), { ...chick, x: 2, y: 0.3 }, hen(8, 0.45)]);
    run(door, 7);
    expect(at(door, 'chick').x).toBeGreaterThan(7);
  });

  it.each<InkChoice>(['normal', 'rope', 'honey', 'bouncy', 'ice'])('keeps what falls on it up, whatever it is drawn with: %s', (ink) => {
    const g = board([platform()], { inks: [ink] });
    g.drawShape([[4, 7], [6, 7.2]]);
    run(g, 6);
    for (const d of g.drawn) for (const b of bodiesOf(d)) expect(b.getPosition().y).toBeGreaterThan(5);
  });

  it('can have a rope pulled up through it, with what hangs from it', () => {
    const b = board([platform(4), box('weight', 5, 1, 0.4, 0.4, { density: 0.3 })], { inks: ['rope', 'balloon'] });
    b.inkPick = 'balloon';
    b.drawShape([[3.4, 3.3], [6.6, 3.3], [3.4, 2.9], [6.6, 2.9]]);
    b.inkPick = 'rope';
    b.drawShape([[5, 2.7], [5, 1.25]]);
    expect(b.drawn[1].rope!.links.length).toBeGreaterThan(2);
    run(b, 8);
    // The balloon has long gone by now, and it has come down on top.
    expect(at(b, 'weight').y).toBeCloseTo(4.3, 1);
  });

  it('works on the moon, and when fast', () => {
    const g = go([platform(), hen(5, 3)], { moon: true });
    throwIt(g, 'hen', 0, 5);
    run(g, 12);
    expect(at(g, 'hen').y).toBeCloseTo(5.55, 1);
  });

  it('does not hurt an egg that passes', () => {
    const g = go([platform(), hen(5, 3, { skin: 'egg', fragile: 5, id: 'egg' })]);
    throwIt(g, 'egg', 0, 7.8);
    run(g, 5);
    expect(g.status).toBe('running');
    expect(at(g, 'egg').y).toBeCloseTo(5.55, 1);
  });
});

const turnstile = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'spin', shape: { kind: 'mill', r: 1.2, sails: 4 }, x: 5, y: 5, fixed: true, ratchet: 'right', ...more });
const DEG = Math.PI / 180;

describe('a turnstile', () => {
  it('waits for a push, and is no mill', () => {
    const g = go([turnstile()]);
    run(g, 3);
    expect(g.body('spin')!.getAngle()).toBeCloseTo(0, 5);
    expect(g.mills).toBeNull();
    expect(g.isMoving()).toBe(false);
    expect(g.restless).toBe(false);
  });

  it.each([
    ['right', 5.8, true],
    ['right', 4.2, false],
    ['left', 5.8, false],
    ['left', 4.2, true],
  ] as const)('one for the %s, with a hen at %d', (ratchet, x, turns) => {
    // The arm she lands on slants towards the axle, or she would roll off.
    const g = go([turnstile({ ratchet, angle: x > 5 ? 20 : -20 }), hen(x, 6.2)]);
    let back = 0;
    let most = 0;
    run(g, 8, () => {
      const a = (g.body('spin')!.getAngle() - (x > 5 ? 20 : -20) * DEG) * (ratchet === 'left' ? 1 : -1);
      most = Math.max(most, a);
      back = Math.max(back, most - a);
    });
    expect(most > 40 * DEG).toBe(turns);
    expect(back).toBeLessThan(3 * DEG);
    expect(at(g, 'hen').y > 4).toBe(!turns);
    expect(g.body('spin')!.isAwake()).toBe(false);
  });

  it('holds any load the wrong way, without creeping', () => {
    const g = board([turnstile(), box('iron', 4.1, 6.2, 0.8, 0.8, { metal: true, density: 6 })]);
    g.drawShape(Array.from({ length: 40 }, (_, i): Vec => [i % 2 ? 4.6 : 3.7, 7 + i * 0.1]));
    run(g, 3);
    const a = g.body('spin')!.getAngle();
    run(g, 20);
    expect(Math.abs(g.body('spin')!.getAngle() - a)).toBeLessThan(0.2 * DEG);
    expect(Math.abs(a)).toBeLessThan(5 * DEG);
  });

  it('comes to rest soon after a push, and clicks on the way', () => {
    const g = go([turnstile(), hen(5.9, 9)]);
    run(g, 6);
    expect(g.turnstiles!.count.clicks).toBeGreaterThan(2);
    expect(Math.abs(g.body('spin')!.getAngle())).toBeLessThan(2 * Math.PI);
    expect(g.body('spin')!.isAwake()).toBe(false);
  });

  it('is not started by a dot', () => {
    const g = board([turnstile()]);
    g.drawShape([[5.9, 5.4]]);
    run(g, 0.7);
    expect(Math.abs(g.body('spin')!.getAngle())).toBeLessThan(20 * DEG);
  });

  it('carries a hen over the top for a weight on the other side', () => {
    const g = board([turnstile({ shape: { kind: 'mill', r: 1.6, sails: 4 } }), hen(4, 5.65)]);
    g.drawShape([[5.4, 9], [6.4, 9], [5.4, 9.3], [6.4, 9.3], [5.4, 9.6], [6.4, 9.6]]);
    run(g, 6);
    expect(at(g, 'hen').x).toBeGreaterThan(5);
  });

  it('cuts lines it has swung into, and stays cheap when it is wedged', () => {
    const wedge = [turnstile({ angle: 20 }), box('wall', 6.35, 4.2, 0.6, 1, { fixed: true }), box('sling', 4, 4, 1.1, 1.6, { fixed: true, sling: 10 }), hen(5.9, 6.2), box('hay', 5.7, 7.2, 0.9, 0.9), hen(4.3, 6.4, { id: 'other' })];
    let quickest = Infinity;
    for (let n = 0; n < 3; n++) {
      const g = board(wedge, { inks: ['normal', 'rope'] });
      g.drawShape(Array.from({ length: 24 }, (_, i): Vec => [i % 2 ? 6.4 : 5.2, 8 + i * 0.12]));
      const from = performance.now();
      run(g, 5);
      quickest = Math.min(quickest, performance.now() - from);
      expect(Number.isFinite(g.body('spin')!.getAngle())).toBe(true);
    }
    expect(quickest / 300).toBeLessThan(1.5);
  });

  it('comes back from an undo just as it was', () => {
    const level = bare([turnstile(), platform(2), hen(5.8, 7)]);
    const played = new Attempt(level);
    played.drawShape([[0.4, 12]]);
    run(played, 1.5);
    const then = [at(played, 'hen').y, played.body('spin')!.getAngle()];
    played.drawShape([[4, 9], [6, 9]]);
    run(played, 1);
    const back = new Rewinder().undo(played)!;
    expect([at(back, 'hen').y, back.body('spin')!.getAngle()]).toEqual(then);
    back.waiting = false;
    run(back, 5);
    expect(back.isMoving()).toBe(false);
  });
});

describe('one-way platforms and turnstiles elsewhere', () => {
  afterEach(() => vi.restoreAllMocks());

  it('let carts and snowballs through, and carry them', () => {
    const cart: PieceDef = { id: 'cart', shape: { kind: 'cart', w: 1.8, h: 1 }, x: 5, y: 2 };
    const ball: PieceDef = { id: 'ball', shape: { kind: 'ball', r: 0.4 }, skin: 'snow', x: 5, y: 2 };
    for (const piece of [cart, ball]) {
      const up = go([platform(4), piece]);
      for (const { body } of up.pieces.filter((p) => p.def.id === piece.id)) body.setLinearVelocity({ x: 0, y: 12 });
      run(up, 5);
      expect(at(up, piece.id).y, piece.id).toBeGreaterThan(4.2);
      expect(at(up, piece.id).y, piece.id).toBeLessThan(5);
      const down = run(go([platform(4), { ...piece, y: 6 }]), 4);
      expect(at(down, piece.id).y, piece.id).toBeGreaterThan(4.2);
    }
  });

  it('go on where they were on a new board in free play', () => {
    const game = FreeGame.from({ level: { ...blank(1), pieces: [platform(4), hen(5, 2.9), turnstile({ x: 2, y: 9 }), hen(2.9, 11.5, { id: 'weight' })] }, lines: [] });
    game.go();
    game.body('hen')!.setLinearVelocity({ x: 0, y: 7 });
    // Halfway through, with the wheel on its way.
    while (at(game, 'hen').y < 3.9) game.step();
    run(game, 0);
    const now = game.board();
    const next = game.changed({ now, next: now });
    for (const g of [game, next]) run(g, 3);
    expect(at(next, 'hen').y).toBeCloseTo(4.55, 1);
    expect(at(next, 'hen').y).toBeCloseTo(at(game, 'hen').y, 6);
    expect(next.body('spin')!.getAngle()).toBeCloseTo(game.body('spin')!.getAngle(), 6);
    expect(next.grab(next.body('spin')!, [2, 9])).toBe(false);
  });

  it('can be heard', () => {
    const heard: string[] = [];
    for (const name of ['ratchet', 'slipThrough'] as const) vi.spyOn(sfx, name).mockImplementation(() => void heard.push(name));
    const g = board([platform(4), hen(5, 3), turnstile({ x: 2, y: 9 }), hen(2.9, 11.5, { id: 'weight' })]);
    const sounds = gameSounds(g);
    g.drawShape(DOT);
    throwIt(g, 'hen', 0, 9);
    run(g, 5, sounds);
    expect(heard.filter((x) => x === 'slipThrough')).toHaveLength(1);
    expect(heard.filter((x) => x === 'ratchet').length).toBeGreaterThan(1);
  });

  it('fit in a link, and a platform is never too thick', () => {
    const level = cleanLevel(bare([platform(4, { angle: 90 }), turnstile({ ratchet: 'left' })]))!;
    expect(level.pieces.map((p) => [p.oneway, p.ratchet])).toEqual([[true, undefined], [undefined, 'left']]);
    expect(decodeLevel(encodeLevel(level))).toMatchObject({ ok: true, level: { pieces: level.pieces.map(({ id: _, ...p }) => p) } });
    expect(cleanLevel(bare([{ ...platform(), shape: { kind: 'box', w: 3, h: 2 } }]))!.pieces[0].shape).toEqual({ kind: 'box', w: 3, h: 0.5 });
  });
});
