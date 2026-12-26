import { CircleShape } from 'planck';
import { describe, expect, it } from 'vitest';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { Game } from '../src/game/engine';
import { GLOW, describeHatching } from '../src/game/hatching';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { stopwatch } from './stopwatch';

const floor: PieceDef = { id: 'table', shape: { kind: 'box', w: 9, h: 0.4 }, x: 5, y: 3, fixed: true };
const egg = (x: number, y = 3.55, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x, y, skin: 'egg', fragile: 5, hatches: 2, ...more });
const fire = (x: number, y = 3.4): PieceDef => ({ id: 'fire', shape: { kind: 'box', w: 1, h: 0.4 }, x, y, fixed: true, fire: true });
const hen = (x: number, y = 3.65, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
/** A little nook that keeps it where it is. */
const nook = (x: number): PieceDef[] => [-1, 1].map((s) => ({ id: `n${s}`, shape: { kind: 'box', w: 0.1, h: 0.1 }, x: x + s * 0.42, y: 3.25, fixed: true }));
const go = (pieces: PieceDef[], extra?: Partial<LevelDef>): Game => {
  const g = board(pieces, extra);
  g.drawShape([[9.7, 13]]);
  return g;
};
const at = (g: Game, id: string) => g.pieces.find((p) => p.def.id === id)!;
const x = (g: Game, id: string) => at(g, id).body.getPosition().x;
const out = (g: Game, id = 'egg') => g.check({ type: 'hatched', a: id });

describe('eggs that hatch', () => {
  it('does so after its time near a fire, all told', () => {
    const g = go([floor, ...nook(4), egg(4), fire(5.5)]);
    run(g, 1.9);
    expect(out(g)).toBe(false);
    expect(g.hatching!.count.pecks).toBe(2);
    expect(g.isMoving()).toBe(true);
    run(g, 0.2);
    expect(out(g)).toBe(true);
    expect(g.hatching!.bursting).toBe(true);
    run(g, 1);
    expect(g.hatching!.bursting).toBe(false);
    expect(g.status).toBe('running');
  });

  it('is only warm inside the ring, and nothing happens before the first shape', () => {
    // From edge to edge.
    const gap = (d: number) => go([floor, ...nook(4), egg(4), fire(4 + 0.35 + 0.5 + d)]);
    expect(out(run(gap(GLOW - 0.05), 3))).toBe(true);
    expect(out(run(gap(GLOW + 0.05), 3))).toBe(false);
    const still = board([floor, ...nook(4), egg(4), fire(5.5)]);
    expect(run(still, 3).hatching!.eggs[0].warmed).toBe(0);
  });

  it('gets warm through a shelf, and next to hay for as long as it burns', () => {
    const over = go([floor, ...nook(4), egg(4), fire(4, 2.2)]);
    expect(out(run(over, 3))).toBe(true);
    const hay: PieceDef = { id: 'hay', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 5.3, y: 3.6, skin: 'hay', burns: 1 };
    const short = run(go([floor, ...nook(4), egg(4), hay, fire(6.2)]), 8);
    const { warmed } = short.hatching!.eggs[0];
    expect(warmed).toBeGreaterThan(0.8);
    expect(warmed).toBeLessThan(1.6);
  });

  it('keeps what warmth it has', () => {
    const g = go([{ ...floor, angle: -8 }, egg(1.5, 4.1), fire(4, 2)]);
    run(g, 6);
    const { warmed, by } = g.hatching!.eggs[0];
    expect(warmed).toBeGreaterThan(0.2);
    expect(by).toBeNull();
  });

  it('is lost in the flames, and when it breaks', () => {
    const scorched = run(go([floor, egg(4), fire(4.86)]), 1);
    expect(scorched.status).toBe('lost');
    expect(scorched.lostMessage).toContain('too hot');
    const g = run(go([egg(4, 4), fire(5.5, 0.2)]), 4);
    expect(g.status).toBe('lost');
    expect(out(g)).toBe(false);
  });

  it('is kept warm by a hen, but only one that is right up against it', () => {
    const near = go([floor, ...nook(4), egg(4), hen(4.8), { ...floor, id: 'stop', shape: { kind: 'box', w: 0.2, h: 1 }, x: 5.34, y: 3.7 }]);
    expect(out(run(near, 5))).toBe(true);
    const apart = go([floor, ...nook(4), egg(4), hen(5.6), { ...floor, id: 'stop', shape: { kind: 'box', w: 0.2, h: 1 }, x: 4.95, y: 3.7 }]);
    expect(out(run(apart, 5))).toBe(false);
  });

  it('does not hatch under water', () => {
    const pond = { water: [{ x: 0, y: 0, w: 10, h: 6 }] };
    const g = go([floor, ...nook(4), egg(4, 3.55, { density: 3 }), fire(5.5, 6.3), hen(4, 4.4, { density: 3 })], pond);
    run(g, 5);
    expect(g.hatching!.eggs[0].warmed).toBeLessThan(0.3);
  });
});

describe('the chick that comes out', () => {
  const yard = (more: PieceDef[] = []) => [floor, ...nook(4), egg(4), fire(2.6), hen(8.5, 3.65, { fixed: true }), ...more];

  it('walks to the hen, on its own feet, by the name of the egg', () => {
    const g = run(go(yard()), 9);
    const { def, body } = at(g, 'egg');
    expect(def).toMatchObject({ id: 'egg', skin: 'chick', follows: 1.2 });
    expect(def.hatches).toBeUndefined();
    expect(def.fragile).toBeUndefined();
    expect(body.isFixedRotation()).toBe(true);
    expect((body.getFixtureList()!.getShape() as CircleShape).getRadius()).toBeLessThan(0.35);
    expect(g.check({ type: 'touch', a: 'egg', b: 'hen' })).toBe(true);
    expect(g.followers!.followers).toHaveLength(1);
    // The level is as it was.
    expect(g.level.pieces.find((p) => p.id === 'egg')).toMatchObject({ skin: 'egg', hatches: 2 });
  });

  it('stays where it is without a hen', () => {
    const g = run(go([floor, ...nook(4), egg(4), fire(2.6)]), 8);
    expect(out(g)).toBe(true);
    expect(x(g, 'egg')).toBeCloseTo(4, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('survives a fall that would have broken the egg', () => {
    const ledge: PieceDef = { ...floor, shape: { kind: 'box', w: 3, h: 0.4 }, x: 3.2, y: 5 };
    const g = run(go([ledge, ...nook(4).map((n) => ({ ...n, y: 5.25 })), egg(4, 5.55), fire(2.6, 5.4), hen(8, 0.45, { fixed: true })]), 9);
    expect(g.status).toBe('running');
    expect(g.check({ type: 'touch', a: 'egg', b: 'hen' })).toBe(true);
  });

  it('is a chick to the fire and to the fox', () => {
    const burnt = run(go([floor, ...nook(4), egg(4), fire(5.5), hen(8.5, 3.65, { fixed: true })]), 8);
    expect(burnt.status).toBe('lost');
    expect(burnt.fires!.scorched).toBeTruthy();
    const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.6 }, x: 6.4, y: 3.728, fixed: true };
    const caught = run(go(yard([fox])), 8);
    expect(caught.status).toBe('lost');
    expect(caught.yard!.caught).toBeTruthy();
    // An egg is safe from it.
    const safe = run(go([floor, ...nook(4), egg(4), { ...fox, x: 5.1 }]), 5);
    expect(safe.status).toBe('running');
  });

  it('floats, and goes down a burrow, like any other', () => {
    const pond = run(go([egg(4, 3.55, { hatches: 1 }), floor, ...nook(4), fire(2.6), hen(9.2, 0.45, { fixed: true })], { water: [{ x: 0, y: 0, w: 10, h: 2 }] }), 6);
    expect(out(pond)).toBe(true);
    const holes: PieceDef[] = [{ id: 'in', shape: { kind: 'box', w: 1.2, h: 0.5 }, x: 5.8, y: 1, fixed: true, burrow: { to: 'exit' } }, { id: 'exit', shape: { kind: 'box', w: 1.2, h: 0.5 }, x: 3, y: 9, fixed: true, burrow: { to: 'in' } }];
    const ledge: PieceDef = { ...floor, shape: { kind: 'box', w: 2.6, h: 0.4 }, x: 3.9 };
    const g = go([ledge, ...nook(4), egg(4), fire(2.6), hen(8.5, 0.45, { fixed: true }), ...holes]);
    let high = 0;
    run(g, 9, () => (high = Math.max(high, at(g, 'egg').body.getPosition().y)));
    expect(high).toBeGreaterThan(8);
  });

  it('may come out in the claws of a crow', () => {
    const crow: PieceDef = { id: 'crow', shape: { kind: 'crow', w: 1 }, x: 2, y: 8, fixed: true, drops: [7, 5] };
    let aloft = 0;
    for (const hatches of [1.5, 2, 2.5, 3, 3.5, 4]) {
      const g = go([floor, ...nook(4), egg(4, 3.55, { hatches }), fire(2.6), { ...fire(4), id: 'second', y: 6.2 }, crow]);
      const { body } = at(g, 'egg');
      let before = false;
      run(g, 12, () => {
        if (out(g) && !before && g.crows!.carries(body)) aloft++;
        before = out(g);
      });
      expect(body.isDynamic()).toBe(true);
      expect(body.getMass()).toBeGreaterThan(0);
      expect(body.getPosition().y).toBeLessThan(5);
    }
    expect(aloft).toBeGreaterThan(0);
  });

  it('stays tied to what it was tied to', () => {
    const g = board([floor, ...nook(4), egg(4), fire(2.6)], { inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    expect(g.drawShape([[4, 3.6], [4, 6]])).toBe(true);
    run(g, 5);
    expect(out(g)).toBe(true);
    const p = at(g, 'egg').body.getPosition();
    expect(Number.isFinite(p.x + p.y)).toBe(true);
    expect(p.y).toBeGreaterThan(3);
  });
});

describe('undo and replay', () => {
  const level: LevelDef = bare([floor, ...nook(4), egg(4), fire(2.6), hen(8.5, 3.65, { fixed: true })]);
  const state = (g: Game) => JSON.stringify([g.pieces.map(({ def, body }) => [def.skin, body.getPosition(), body.getLinearVelocity(), body.getAngle()]), g.hatching!.eggs.map((e) => [e.warmed, e.by, e.shell]), g.hatching!.count]);

  it('puts the chick back in its shell', () => {
    let g = new Attempt(level);
    g.drawShape([[9.7, 13]]);
    run(g, 1.5);
    const before = state(g);
    g.drawShape([[1, 13]]);
    run(g, 3);
    expect(out(g)).toBe(true);
    g = new Rewinder().undo(g)!;
    expect(state(g)).toBe(before);
    expect(out(g)).toBe(false);
    g.start();
    run(g, 6);
    expect(g.check({ type: 'touch', a: 'egg', b: 'hen' })).toBe(true);
  });

  it('goes the same way every time', () => {
    const once = () => {
      const g = new Game(level);
      g.drawShape([[4, 8], [6, 7]]);
      return state(run(g, 7));
    };
    expect(once()).toBe(once());
  });
});

describe('free play', () => {
  it('takes the warmth along to a changed board, and the chick', () => {
    const free = FreeGame.from({ level: { ...blank(1), pieces: [floor, ...nook(4), egg(4), fire(2.6)] }, lines: [] });
    free.go();
    for (let i = 0; i < 60; i++) free.step();
    const add = (g: FreeGame, p: PieceDef) => {
      const now = g.board();
      return g.changed({ now, next: { ...now, pieces: [...now.pieces, p] } });
    };
    let g = add(free, hen(8.5, 3.65, { id: 'hen', fixed: true }));
    expect(g.hatching!.eggs[0].warmed).toBeCloseTo(1, 1);
    for (let i = 0; i < 90; i++) g.step();
    expect(at(g, 'egg').def.skin).toBe('chick');
    g = add(g, { id: 'crate', shape: { kind: 'box', w: 0.5, h: 0.5 }, x: 9, y: 8 });
    for (let i = 0; i < 360; i++) g.step();
    expect(g.check({ type: 'touch', a: 'egg', b: 'hen' })).toBe(true);
  });
});

it('says what a screen reader should know', () => {
  expect(describeHatching(board([egg(4)]).hatching!)).toContain('an egg that hatches after 2 seconds');
  expect(describeHatching(board([egg(4), egg(6, 3.55, { id: 'b', hatches: 1 })]).hatching!)).toContain('2 eggs that hatch after 1 second to 2 seconds');
});

it('costs next to nothing', () => {
  const pieces = [floor, ...[1, 2, 3, 6, 7, 8].map((at, i) => egg(at, 3.55, { id: `e${i}`, hatches: 20 })), fire(4.5)];
  const watch = stopwatch();
  for (let n = 0; n < 5; n++) {
    const g = go(pieces);
    const h = g.hatching!;
    watch.time(() => {
      for (let i = 0; i < 2000; i++) h.after(1 / 60, true);
    });
  }
  expect(watch.best / 2000).toBeLessThan(0.1);
});
