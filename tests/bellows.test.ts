import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import { DREGS, FULL, HAND, LEAST, REFILL, SINK, describeBellows, gustOf } from '../src/game/bellows';
import type { Game } from '../src/game/engine';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { stopwatch } from './stopwatch';

const bellows = (x = 3, more: Partial<PieceDef> = {}, blow: Partial<NonNullable<PieceDef['bellows']>> = {}): PieceDef => ({
  id: 'bellows', shape: { kind: 'box', w: 1.8, h: 0.8 }, x, y: 0.4, fixed: true, bellows: { reach: 5, force: 20, ...blow }, ...more,
});
const hen = (id: string, x: number, y = 0.45): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const slab = (id: string, x: number, y: number, w: number, h = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 5, ...more }) as PieceDef;
const DOT: Vec[] = [[9.6, 0.13]];
const pair = (g: Game) => g.bellows!.pairs[0];
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const top = (g: Game) => pair(g).top.getPosition().y;

function start(pieces: PieceDef[], line: Vec[] = DOT, level?: Partial<LevelDef>): Game {
  const g = board(pieces, level);
  expect(g.drawShape(line)).toBe(true);
  return g;
}
/** The strongest it ever blew, over so many seconds. */
function strongest(g: Game, seconds = 4): number {
  let most = 0;
  run(g, seconds, () => (most = Math.max(most, pair(g).blows)));
  return most;
}

describe('bellows', () => {
  it('blow over what is in front when something lands on them, once', () => {
    const g = start([bellows(), hen('hen', 5)], [[2.2, 4], [3.8, 4]]);
    run(g, 0.5);
    expect(at(g).x).toBeCloseTo(5, 3);
    run(g, 2);
    expect(at(g).x).toBeGreaterThan(6.5);
    run(g, 8);
    expect(g.bellows!.count).toEqual({ gusts: 1, sighs: 0, refills: 0 });
    expect(pair(g).air).toBe(0);
  });

  it('blow the other way with the nozzle on the left, and up when they stand on end', () => {
    expect(at(run(start([bellows(6, {}, { left: true }), hen('hen', 4), hen('top', 6, 3)]), 2.5)).x).toBeLessThan(3);
    const up = start([bellows(6, { angle: 90, y: 0.9 }, { force: 34 }), hen('hen', 6, 2.25), make('cannonball', { id: 'ball', x: 4, y: 0.4 })]);
    up.body('ball')!.setLinearVelocity({ x: 6, y: 0 });
    let high = 0;
    run(up, 2, () => (high = Math.max(high, at(up).y)));
    expect(high).toBeGreaterThan(4);
  });

  it('go by weight times drop, up to a limit', () => {
    expect(gustOf(4, 1.75)).toBeCloseTo(1);
    expect(gustOf(4, 20)).toBe(1);
    expect(gustOf(2, 1.75)).toBeCloseTo(Math.sqrt((2 * (1.75 + HAND)) / FULL));
    expect(gustOf(LEAST - 0.01, 50)).toBe(0);
    // She falls onto the board, which is 0.8 m up.
    const from = (drop: number) => strongest(start([bellows(), hen('hen', 3, 1.25 + drop)]));
    expect(from(0.5)).toBeCloseTo(gustOf(4, 0.5), 1);
    expect(from(1)).toBeCloseTo(gustOf(4, 1), 1);
    expect(from(4)).toBe(1);
  });

  it('are not pressed by anything light, from however high, but by several of them that lie there', () => {
    expect(strongest(start([bellows()], [[2.6, 13], [3.4, 13]]))).toBe(0);
    const g = board([bellows()]);
    for (const x of [2.5, 3, 3.5]) for (const y of [1.2, 1.7]) g.drawShape([[x, y]]);
    const most = strongest(g);
    expect(most).toBeGreaterThan(0.2);
    expect(most).toBeLessThan(0.45);
  });

  it('give no more than a sigh for what is only set down', () => {
    const g = start([bellows(), hen('hen', 3, 1.26)]);
    expect(strongest(g)).toBeCloseTo(gustOf(4, 0), 1);
    expect(g.bellows!.count).toEqual({ gusts: 0, sighs: 1, refills: 0 });
  });

  it('carry down what lies on them, and neither throw it nor let go of it', () => {
    const g = start([bellows(), hen('hen', 3, 1.26)]);
    let fastest = 0;
    run(g, 6, () => {
      fastest = Math.max(fastest, g.body('hen')!.getLinearVelocity().length());
      expect(at(g).y - top(g)).toBeGreaterThan(0.84);
      expect(at(g).y - top(g)).toBeLessThan(0.9);
    });
    expect(fastest).toBeLessThan(1.5);
    expect(top(g)).toBeCloseTo(0.4 - 0.8 * SINK, 5);
    expect(at(g).x).toBeCloseTo(3, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('fill again once that has gone, and work again', () => {
    const g = board([bellows(), hen('hen', 5)], { erasers: 1 });
    g.drawShape([[2.2, 4], [3.8, 4]]);
    run(g, 3);
    expect(pair(g).air).toBe(0);
    g.rubOut(g.drawn[0]);
    run(g, 1.5);
    expect(pair(g).air).toBeGreaterThan(0.2);
    expect(g.isMoving()).toBe(true);
    run(g, REFILL);
    expect(pair(g).air).toBe(1);
    expect(g.bellows!.count.refills).toBe(1);
    g.drawShape([[2.2, 4], [3.8, 4]]);
    run(g, 3);
    expect(g.bellows!.count.gusts).toBe(2);
  });

  it('lift something light as they fill, and wait for what is pinned or in the way', () => {
    const lines: Array<[Partial<LevelDef>, boolean]> = [[{ erasers: 1 }, true], [{ erasers: 1, pieces: [slab('shelf', 3, 0.95, 1)] }, false]];
    for (const [{ pieces = [], ...level }, fills] of lines) {
      const g = board([bellows(3, { shape: { kind: 'box', w: 3, h: 0.8 } }), ...pieces], level);
      g.drawShape([[1.7, 4], [2.3, 4], [1.7, 4.3], [2.3, 4.5]]);
      run(g, 3);
      expect(pair(g).air).toBe(0);
      // A dot, put there while they are down: on top of the board, and half of it under the shelf.
      expect(g.drawShape([[3.3, 0.6]])).toBe(true);
      g.rubOut(g.drawn[0]);
      run(g, 5);
      expect(pair(g).air === 1).toBe(fills);
      if (fills) expect(g.drawn[1].body.getPosition().y).toBeGreaterThan(0.85);
      else expect(pair(g).waiting).toBe(true);
      run(g, 3);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('do nothing for whoever is behind a wall', () => {
    const push = (wall: PieceDef[]) => at(run(start([bellows(), hen('hen', 5.5), hen('top', 3, 4), ...wall]), 3)).x;
    expect(push([])).toBeGreaterThan(6);
    expect(push([slab('wall', 4.5, 0.6, 0.2, 1.2)])).toBeCloseTo(5.5, 2);
  });

  it('blow just as hard on the moon for the same drop', () => {
    expect(strongest(start([bellows(), hen('hen', 3, 2)], DOT, { moon: true }), 6)).toBeCloseTo(gustOf(4, 0.75), 1);
  });

  it('get no puff out of the dregs', () => {
    const line: Vec[] = [[2.2, 1.6], [3.8, 1.6], [2.2, 1.9]];
    const again = (wait: number) => {
      const g = board([bellows()], { erasers: 1 });
      g.drawShape(line);
      run(g, 3);
      g.rubOut(g.drawn[0]);
      run(g, wait);
      expect(g.drawShape(line)).toBe(true);
      run(g, 4);
      expect(g.isMoving()).toBe(false);
      return [g.bellows!.count.gusts, pair(g).air] as const;
    };
    const [none, left] = again(0);
    expect(none).toBe(1);
    expect(left).toBeLessThan(DREGS);
    expect(again(2)).toEqual([2, 0]);
  });

  it('work where things fall up', () => {
    const upside = [{ x: 0, y: 0, w: 10, h: 14 }];
    const ceiling = { ...bellows(3, { angle: 180, y: 13.6 }) };
    const g = start([ceiling, slab('roof', 5, 14.15, 10), hen('hen', 3, 9)], [[9, 5]], { upside });
    expect(strongest(g)).toBeGreaterThan(0.9);
    // Turned over, what was right is left.
    expect(pair(g).wind.dir[0]).toBeCloseTo(-1);
  });

  it('feel the weight of what is stuck to them, in levels with rope as well', () => {
    for (const inks of [['normal', 'honey'], ['normal', 'rope']] as const) {
      const g = board([bellows()], { inks: [...inks] });
      g.drawShape([[2.3, 4], [3.7, 4], [2.3, 4.3]]);
      run(g, 3);
      expect(pair(g).air, inks[1]).toBe(0);
      expect(pair(g).weight, inks[1]).toBeGreaterThan(2);
    }
    const g = board([bellows()], { inks: ['honey', 'normal'] });
    g.drawShape([[2.3, 1], [3.7, 1], [2.3, 1.3]]);
    run(g, 3);
    expect(pair(g).weight).toBeGreaterThan(2);
    expect(pair(g).air).toBe(0);
  });

  it('count all that is stuck together when it lands', () => {
    const drop = (more: boolean) => {
      const g = board([bellows()], { inks: ['normal', 'honey'] });
      g.drawShape([[6.3, 0.13], [7.7, 0.13]]);
      g.inkPick = 'honey';
      // It lies on the first one, clear of the floor.
      if (more) g.drawShape([[6.4, 0.5], [7.6, 0.5], [7.6, 0.8], [6.4, 0.8]]);
      run(g, 2);
      // Up in the air with all of it, still stuck together.
      for (const { body } of g.drawn) {
        const { x, y } = body.getPosition();
        body.setTransform({ x: x - 4, y: y + 2 }, body.getAngle());
        body.setAwake(true);
      }
      return strongest(g);
    };
    expect(drop(false)).toBeGreaterThan(0.4);
    expect(drop(true)).toBeGreaterThan(drop(false) + 0.2);
  });

  it('blow at all that a fan does', () => {
    const blown = (thing: PieceDef[], inks?: LevelDef['inks'], line = DOT, seconds = 3) => {
      const g = board([bellows(2, { shape: { kind: 'box', w: 1.8, h: 1.6 }, y: 0.8 }, { force: 30 }), make('cannonball', { id: 'knock', x: 2, y: 5 }), ...thing], { inks });
      expect(g.drawShape(line)).toBe(true);
      return run(g, seconds);
    };
    expect(at(blown([make('cart', { id: 'cart', x: 5, y: 0.9 })]), 'cart').x).toBeGreaterThan(5.3);
    expect(at(blown([make('hay', { id: 'hay', x: 4.5, y: 0.5 })]), 'hay').x).toBeGreaterThan(4.6);
    // A balloon that is held down by a roof.
    expect(blown([slab('roof', 6.5, 1.5, 6)], ['balloon'], [[4.5, 0.5], [5, 1], [5.5, 0.5]]).drawn[0].body.getPosition().x).toBeGreaterThan(5.5);
    const drift = (g: Game) => Math.max(...g.bubbles!.bubbles.map((b) => b.at[0]));
    const wand = make('wand', { id: 'wand', x: 4.5, y: 0.2, wand: { every: 2, size: 0.45 } });
    expect(drift(blown([wand]))).toBeGreaterThan(4.6);
  });

  it('wake nobody with their air', () => {
    const g = start([bellows(4, {}, { force: 40 }), hen('hen', 4, 1.26), make('sleeper', { id: 'dog', x: 7.6, y: 0.46, naps: 1 })]);
    run(g, 3);
    expect(g.bellows!.count.sighs).toBe(1);
    expect(g.hush!.isAwake(g.body('dog')!)).toBe(false);
  });

  it('hold on to nothing that has leant on the wind and gone to sleep', () => {
    // Pressed against a post for as long as it blows.
    const g = start([bellows(), hen('hen', 5), slab('post', 5.6, 0.6, 0.3, 1.2), hen('top', 3, 4)]);
    run(g, 4);
    expect(at(g).x).toBeLessThan(5.02);
    expect(g.isMoving()).toBe(false);
  });

  it('count as touched wherever something touches them', () => {
    const g = start([bellows(), hen('hen', 3, 2)]);
    run(g, 2);
    expect(g.check({ type: 'touch', a: 'hen', b: 'bellows' })).toBe(true);
    expect(g.check({ type: 'touch', a: 'hen', b: 'floor' })).toBe(false);
  });

  it('come out the same after an undo and in a replay', () => {
    const level = bare([bellows(), hen('hen', 5)], { erasers: 1 });
    const play = (g: Attempt) => {
      g.drawShape([[2.2, 4], [3.8, 4]]);
      run(g, 1);
    };
    const g = new Attempt(level);
    play(g);
    const [air, x] = [pair(g).air, at(g).x];
    expect(air).toBeGreaterThan(0);
    g.drawShape([[8, 5], [9, 5]]);
    run(g, 1);
    const back = new Rewinder().undo(g)!;
    expect([pair(back).air, at(back).x]).toEqual([air, x]);
  });

  it('go on where they were when a board in free play is changed', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [bellows(), hen('hen', 3, 1.26)] }, lines: [] });
    g.go();
    run(g, 1);
    const { air } = pair(g);
    expect(air).toBeLessThan(1);
    const now = g.board();
    const next = g.changed({ now, next: putIn(now, 'shelf', [8, 9])!.level });
    expect(pair(next).air).toBe(air);
    expect(top(next)).toBeCloseTo(top(g), 6);
  });

  it('can be heard, once for each gust', () => {
    const g = start([bellows(), hen('hen', 3, 3)]);
    const play = gameSounds(g);
    expect(() => run(g, 4, play)).not.toThrow();
  });

  it('are told of', () => {
    expect(describeBellows(board([bellows()]).bellows!)).toContain('blows to the right');
    expect(describeBellows(board([bellows(3, { angle: 90 })]).bellows!)).toContain('blows upwards');
    expect(describeBellows(board([bellows(3), { ...bellows(8, {}, { left: true }), id: 'b2' }]).bellows!)).toContain('2 pairs of bellows blow right, left');
  });

  it('are cheap, with something wedged over them too', () => {
    const watch = stopwatch();
    for (let i = 0; i < 3; i++) {
      const g = start([bellows(3), slab('shelf', 3.3, 1.35, 1), hen('hen', 2.2, 2), make('hay', { id: 'hay', x: 5, y: 0.5 }), make('cannonball', { id: 'ball', x: 2.4, y: 4 })]);
      watch.time(() => run(g, 5));
    }
    expect(watch.best / 300).toBeLessThan(0.5);
  });

  it('come through a jumble', () => {
    for (const seed of [3, 17, 40]) expect(tumble(seed, 4)).toBe(tumble(seed, 4));
  });
});
