import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG, type Kind } from '../src/editor/catalog';
import type { Game } from '../src/game/engine';
import { zigzag } from '../src/game/solutions/shapes';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import { Attempt, Rewinder } from '../src/game/undo';
import { BREATH, describeWhirls, tooHeavy } from '../src/game/whirl';
import { bare, board, run } from './board';
import { stopwatch } from './stopwatch';

type Blow = NonNullable<PieceDef['whirl']>;
const whirl = (x = 2, blow: Partial<Blow> = {}, more: Partial<PieceDef> = {}): PieceDef => ({
  id: 'whirl', shape: { kind: 'box', w: 1.6, h: 4 }, x, y: 2, fixed: true, whirl: { to: 8, speed: 1, lifts: 5, ...blow }, ...more,
});
const ball = (id: string, x: number, y = 0.45, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const slab = (id: string, x: number, y: number, w: number, h = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 5, ...more }) as PieceDef;
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const own = (g: Game) => g.whirls!.whirls[0];
const place = (g: Game) => own(g).body.getPosition().x;
const DOT: Vec[] = [[9.6, 0.13]];
/** Some seven metres of line, about as wide as this. */
const heavy = (x0: number, x1: number, y = 0.2): Vec[] => zigzag(x0, x1, y, y + 1.2, 5);

/** Under way, with nothing in the way: what was drawn lies in a corner. */
function start(pieces: PieceDef[], level?: Partial<LevelDef>, line: Vec[] = DOT, ink?: InkChoice): Game {
  const g = board(pieces, level);
  if (ink) g.inkPick = ink;
  expect(g.drawShape(line)).toBe(true);
  return g;
}
/** Until it has let go of something for the first time. */
function dropped(g: Game, seconds = 20): Game {
  for (let i = 0; i < seconds * 60 && !g.whirls!.count.whirlDowns; i++) g.step();
  expect(g.whirls!.count.whirlDowns).toBe(1);
  return g;
}

describe('a whirlwind', () => {
  it('waits for the first shape, and then goes to and fro at its own speed', () => {
    const g = board([whirl()]);
    run(g, 2);
    expect(place(g)).toBe(2);
    g.drawShape(DOT);
    run(g, 3);
    expect(place(g)).toBeCloseTo(5, 1);
    run(g, 3.1);
    expect(place(g)).toBeCloseTo(8, 5);
    run(g, BREATH / 60 + 2);
    expect(place(g)).toBeCloseTo(6, 0);
    expect(own(g).dir).toBe(-1);
  });

  it('takes a hen up, along with it, and drops her right where it turns', () => {
    const g = start([whirl(), ball('hen', 4)]);
    run(g, 3);
    expect(g.whirls!.holds(g.body('hen')!)).toBe(true);
    run(g, 2);
    expect(at(g).x).toBeCloseTo(place(g), 1);
    expect(at(g).y).toBeCloseTo(4 - 0.45, 1);
    dropped(g);
    expect(at(g).x).toBeCloseTo(8, 1);
    run(g, 1.5);
    expect(at(g).x).toBeCloseTo(8, 1);
    expect(at(g).y).toBeCloseTo(0.45, 1);
  });

  it('goes by weight alone: the number on it is metres of plain line', () => {
    const lifted = (lifts: number, pieces: PieceDef[], line = DOT) => run(start([whirl(2, { lifts }), ...pieces], {}, line), 5).whirls!.count.whirlUps;
    expect(lifted(4, [ball('hen', 4)])).toBe(1);
    expect(lifted(3.8, [ball('hen', 4)])).toBe(0);
    expect(lifted(2, [], [[3, 0.1], [4.9, 0.1]])).toBe(1);
    expect(lifted(2, [], [[3, 0.1], [5.2, 0.1]])).toBe(0);
    expect(tooHeavy(whirl(), 5)).toBe(false);
    expect(tooHeavy(whirl(), 5.2)).toBe(true);
  });

  it('is turned round by what is too heavy, before that is under it, and lets go there', () => {
    const g = dropped(start([whirl(), ball('hen', 3)], {}, heavy(6, 7)));
    expect(g.whirls!.count.whirlBumps).toBe(1);
    expect(place(g)).toBeGreaterThan(4.8);
    expect(place(g)).toBeLessThan(5.6);
    expect(at(g).x).toBeCloseTo(place(g), 1);
    run(g, 3);
    expect(own(g).dir).toBe(-1);
    expect(at(g).x).toBeLessThan(6);
  });

  it('lays a line down as flat as it was', () => {
    const g = start([whirl()], {}, [[3, 0.1], [5.6, 0.1]]);
    run(g, 8);
    const { body } = g.drawn[0];
    expect(body.getWorldCenter().x).toBeCloseTo(8, 1);
    expect(Math.abs(body.getAngle())).toBeLessThan(0.05);
    expect(body.getWorldCenter().y).toBeLessThan(0.2);
  });

  it('hangs what comes later below what came before', () => {
    const g = start([whirl(), ball('hen', 3.4), ball('two', 5)]);
    run(g, 5.5);
    expect(own(g).loads).toHaveLength(2);
    expect(at(g).y - at(g, 'two').y).toBeGreaterThan(0.89);
    expect(at(g).y - at(g, 'two').y).toBeLessThan(1.1);
  });

  it('leaves what it has just dropped alone until it has been away', () => {
    const g = dropped(start([whirl(), ball('hen', 4)]));
    run(g, 6);
    expect(g.whirls!.count.whirlUps).toBe(1);
    expect(at(g).x).toBeCloseTo(8, 1);
  });

  it('holds what it has for good when it stays put, and the board comes to rest', () => {
    const g = start([whirl(4, { speed: 0 }), ball('hen', 4)]);
    run(g, 5);
    expect(at(g).y).toBeCloseTo(3.55, 1);
    expect(g.isMoving()).toBe(false);
    run(g, 5);
    expect(at(g).y).toBeCloseTo(3.55, 1);
    expect(g.whirls!.count.whirlDowns).toBe(0);
  });

  it('blows past what is nailed down, which can scrape something out of it', () => {
    const g = start([whirl(), ball('hen', 3), slab('wall', 6, 2.2, 0.4, 4.4)]);
    run(g, 5.8);
    expect(own(g).loads).toHaveLength(0);
    expect(at(g).x).toBeLessThan(6);
    run(g, 0.3);
    expect(place(g)).toBeCloseTo(8, 5);
  });

  it('lets go of everything when the attempt is over', () => {
    const g = start([whirl(), ball('hen', 3)], { win: [{ type: 'above', a: 'hen', y: 2 }], hold: 0 });
    run(g, 6);
    expect(g.status).toBe('won');
    expect(own(g).loads).toHaveLength(0);
    const x = place(g);
    run(g, 1);
    expect(place(g)).toBe(x);
  });
});

describe('a board with a whirlwind', () => {
  it('comes to rest once there is nothing left to pick up, but not before', () => {
    const none = run(start([whirl()]), 2);
    expect(none.isMoving()).toBe(false);
    const some = start([whirl(1, { to: 9, speed: 0.5 }), ball('hen', 6)]);
    let rested = false;
    run(some, 6, () => (rested ||= some.settledFor > 0.5));
    expect(rested).toBe(false);
  });

  it('is given up when it only ever goes round in circles', () => {
    const g = start([whirl(3, { to: 7, speed: 4 }), ball('hen', 5)]);
    let first = 0;
    run(g, 90, () => { if (!first && g.settledFor > 3) first = g.time; });
    expect(first).toBeGreaterThan(5);
    expect(first).toBeLessThan(80);
  });

  it('isn\u2019t given up on its first trip, however many things it picks up', () => {
    const g = board([whirl(), ball('hen', 4)]);
    for (let i = 0; i < 9; i++) g.drawShape([[2, 0.3 + i * 0.4]]);
    run(g, 5);
    expect(own(g).loads.length).toBeGreaterThan(8);
    expect(g.isMoving()).toBe(true);
  });

  it('is where it was after an undo', () => {
    const played = new Attempt(bare([whirl(), ball('hen', 3), ball('two', 5)]));
    played.drawShape(DOT);
    run(played, 4.4);
    const all = (g: Game) => JSON.stringify([place(g), own(g).dir, own(g).loads.map((l) => [l.age, l.calm]), at(g), at(g, 'two')]);
    const before = all(played);
    played.drawShape(heavy(6, 7));
    run(played, 3);
    const back = new Rewinder().undo(played)!;
    expect(all(back)).toBe(before);
    expect(back.whirls!.holds(back.body('hen')!)).toBe(true);
  });

  it('plays the same every time, also in the three rounds of a rope level', () => {
    const go = (extra: Partial<LevelDef> = {}) => run(start([whirl(), ball('hen', 3), ball('two', 5)], extra), 9);
    expect(at(go())).toEqual(at(go()));
    const rope = go({ inks: ['normal', 'rope'] });
    expect(at(rope).x).toBeCloseTo(at(go()).x, 0);
    expect(rope.whirls!.count).toEqual(go().whirls!.count);
  });

  it('can be heard and put into words', () => {
    const g = start([whirl(), ball('hen', 3)], {}, heavy(6, 7));
    const sounds = gameSounds(g);
    expect(() => run(g, 9, sounds)).not.toThrow();
    const words = describeWhirls(g.whirls!);
    expect(words).toContain('A whirlwind goes to and fro between 2.0 and 8.0 metres across');
    expect(words).toContain('no more than 5 metres of line, a hen for one');
    expect(describeWhirls(board([whirl(2, { lifts: 2 })]).whirls!)).toContain('and no hen');
  });

  it('stays cheap', () => {
    const watch = stopwatch();
    for (let k = 0; k < 3; k++) {
      const g = board([whirl(2, { lifts: 40 }), whirl(8, { to: 2, lifts: 40 }, { id: 'other' }), ...[1.5, 2.8, 4.1, 5.4, 6.7, 8].map((x, i) => ball(`hen${i}`, x)), slab('roof', 5, 3, 3)]);
      g.drawShape(zigzag(4.6, 5.4, 1.2, 2.6, 5));
      watch.time(() => run(g, 10));
    }
    expect(watch.best / 600).toBeLessThan(1.5);
  });
});

describe('a whirlwind and the rest of the farm', () => {
  it('is turned by a pinned line however light', () => {
    const g = board([whirl(), ball('hen', 3)], { pins: 1 });
    g.drawShape([[6, 2], [6.8, 2]]);
    expect(g.tapPin([6.4, 2])).toBe('pinned');
    g.start();
    dropped(g);
    expect(place(g)).toBeLessThan(6);
    expect(g.whirls!.count.whirlBumps).toBe(1);
  });

  it('counts what is stuck together as one', () => {
    const lifted = (ink: InkChoice) => {
      const g = start([whirl(2, { lifts: 4.4 }), ball('hen', 5)], { inks: ['normal', 'honey'] }, [[4.6, 1.02], [5.4, 1.02]], ink);
      run(g, 5);
      return at(g).y > 1;
    };
    expect(lifted('normal')).toBe(true);
    expect(lifted('honey')).toBe(false);
  });

  it('counts a rope and what hangs on it as one', () => {
    const g = start([whirl(2, { lifts: 4.4 }), ball('hen', 5)], { inks: ['normal', 'rope'] }, [[5, 0.6], [5.3, 1.6], [6.6, 1.6]], 'rope');
    run(g, 6);
    expect(at(g).y).toBeLessThan(1);
  });

  it('blows past a fox, a gate and a pig, and leaves them where they are, however much it can lift', () => {
    for (const lifts of [0.5, 40]) {
      const g = start([whirl(2, { lifts }), make('fox', { x: 4.5, y: 0.5 }), make('gate', { x: 6, y: 2 }), make('pig', { x: 6.8, y: 0.5 })]);
      run(g, 6.1);
      expect(place(g)).toBeCloseTo(8, 5);
      expect(g.whirls!.count).toEqual({ whirlUps: 0, whirlDowns: 0, whirlBumps: 0 });
    }
  });

  it('holds things just as high on the moon as here', () => {
    const high = [{}, { moon: true }].map((level) => at(run(start([whirl(), ball('hen', 3.4)], level), 5)).y);
    expect(high[0]).toBeCloseTo(3.55, 2);
    expect(high[1]).toBeCloseTo(3.55, 2);
  });

  it('does the same under water, on the moon and upside down', () => {
    for (const level of [{ water: [{ x: 0, y: 0, w: 10, h: 3 }] }, { moon: true }, { upside: [{ x: 0, y: 0, w: 10, h: 14 }] }] as Array<Partial<LevelDef>>) {
      const g = start([whirl(2, {}, level.upside && { y: 12 }), ball('hen', 3.4, level.upside ? 13.5 : 0.45)], level);
      run(g, 5);
      expect(own(g).loads, JSON.stringify(level)).toHaveLength(1);
      expect(at(g).x).toBeCloseTo(place(g), 0);
      expect(at(g).y).toBeCloseTo(own(g).high - 0.45, 0);
    }
  });

  it('gives a burning crate a ride, which sets fire to what hangs above it', () => {
    const g = start([whirl(1.2, { lifts: 40 }), make('hay', { x: 3, y: 0.5, burns: 6 }), make('crate', { x: 4.6, y: 1, burns: 6 }), make('fire', { x: 4.6, y: 0.2 })]);
    let both = false;
    run(g, 9, () => { both ||= g.fires!.isBurning(g.body('crate')!) && g.fires!.isBurning(g.body('hay')!) && own(g).loads.length === 2; });
    expect(both).toBe(true);
  });

  it('leaves what is in a bubble to the bubble', () => {
    const wand: PieceDef = { id: 'wand', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 5, y: 0.4, fixed: true, wand: { every: 20, first: 0.5, size: 0.6 } };
    const g = start([whirl(3, { to: 9 }, { shape: { kind: 'box', w: 1.6, h: 9 }, y: 4.5 }), wand, ball('hen', 5, 1.26)]);
    run(g, 2.5);
    expect(g.bubbles!.holds(g.body('hen')!)).toBe(true);
    expect(g.whirls!.count.whirlUps).toBe(0);
    expect(at(g).x).toBeCloseTo(5, 0);
  });

  it('goes right through another, and keeps what it has', () => {
    const g = start([whirl(1, { to: 9 }), whirl(9, { to: 1 }, { id: 'other' }), ball('hen', 2)]);
    run(g, 7);
    expect(at(g).x).toBeGreaterThan(6.5);
  });

  it('keeps hold of what it has in free play when the board changes, and lets a player take it', () => {
    const farm = () => {
      const g = FreeGame.from({ level: { ...blank(1), pieces: [whirl(), ball('hen', 3)] }, lines: [] });
      g.go();
      return g;
    };
    const go = (g: FreeGame, seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) g.step();
      return g;
    };
    const plain = go(farm(), 5);
    let g = go(farm(), 3);
    const now = g.board();
    g = go(g.changed({ now, next: putIn(now, 'shelf', [1, 9])!.level }), 2);
    expect(place(g)).toBeCloseTo(place(plain), 6);
    expect(at(g).x).toBeCloseTo(at(plain).x, 6);
    expect(at(g).y).toBeCloseTo(at(plain).y, 6);
    const hen = g.body('hen')!;
    expect(g.whirls!.holds(hen)).toBe(true);
    g.grab(hen, [at(g).x, at(g).y]);
    go(g, 0.1);
    expect(g.whirls!.holds(hen)).toBe(false);
  });
});
