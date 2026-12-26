import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { addPiece, remove, setPiece } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { GEAR_LEVELS } from '../src/game/chapters/gears';
import type { Game } from '../src/game/engine';
import { WIND, describeGears } from '../src/game/gears';
import { DEG } from '../src/game/geometry';
import { SOLUTIONS } from '../src/game/solutions';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { loop, stamp } from './shapes';

const block = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hub = (id: string, x: number, y: number, turn = 0, opens?: string, more: Partial<PieceDef> = {}): PieceDef => block(id, x, y, 0.7, 0.7, { hub: { turn, ...(opens && { opens }) }, ...more });
const gate = (id = 'gate', more: Partial<PieceDef> = {}) => block(id, 9, 8, 0.4, 1, { gate: { to: [9, 12] }, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });

const on = (g: Game, i = 0) => g.gears!.hubs[i].on;
const speed = (g: Game, i = 0) => (on(g, i)?.body.getAngularVelocity() ?? 0) / DEG;
const wound = (g: Game) => g.gates!.gates[0].out;
/** A loop as a hurried hand draws it: wobbly, a bit egg-shaped, beside the middle, and not quite closed. */
const wobbly = (x: number, y: number, r: number, seed = 1): Vec[] =>
  Array.from({ length: 24 }, (_, i): Vec => {
    const a = seed + i * 0.262;
    const far = r * (1 + 0.07 * Math.sin(2 * a + seed) + 0.03 * Math.sin(5 * a));
    return [x + 0.08 + far * Math.cos(a), y - 0.06 + far * Math.sin(a) * 0.94];
  });

/** A motor and a free hub that winds up a gate, with room for a wheel of a metre and one of 0.95 in between. */
const pair = (turn = 60) => [hub('motor', 3, 6, turn), hub('free', 5.2, 6, 0, 'gate'), gate()];

describe('a shape over a hub', () => {
  it('becomes a round wheel if it is a loop, however badly drawn, and turns at the speed of the motor', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = board([hub('motor', 5, 7, -60)]);
      g.drawShape(wobbly(5, 7, 1.2, seed));
      const { wheel, points } = on(g)!;
      expect(wheel!.r).toBeGreaterThan(1.05);
      expect(wheel!.r).toBeLessThan(1.35);
      for (const [x, y] of points) expect(Math.hypot(x, y)).toBeCloseTo(wheel!.r, 5);
      run(g, 2, () => expect(Math.hypot(on(g)!.body.getPosition().x - 5, on(g)!.body.getPosition().y - 7)).toBeLessThan(0.01));
      expect(speed(g)).toBeCloseTo(-60, 0);
      expect(g.check({ type: 'spinning', a: 'motor' })).toBe(true);
    }
  });

  it('is put on as it is if it is a line, and what is on a free hub hangs down in the end', () => {
    const g = board([hub('free', 5, 7)]);
    g.drawShape([[4.9, 7.1], [5.2, 9]]);
    expect(on(g)!.wheel).toBeNull();
    run(g, 30);
    expect(on(g)!.body.getWorldCenter().y).toBeLessThan(6.2);
    expect(g.isMoving()).toBe(false);
    expect(g.check({ type: 'spinning', a: 'free' })).toBe(false);
  });

  it('has to be over the middle, and be more than a dot, a rope or something beside it', () => {
    const lines: Vec[][] = [[[5, 7]], [[5.6, 6], [5.6, 8]], loop(6.5, 7, 0.8), [[4, 7.6], [6, 7.6]]];
    for (const line of lines) {
      const g = board([hub('free', 5, 7)]);
      g.drawShape(line);
      expect(on(g)).toBeNull();
    }
    const g = board([hub('free', 5, 7)], { ink: 'rope' });
    g.drawShape([[4, 7], [6, 7]]);
    expect(on(g)).toBeNull();
  });

  it('is the only one there, and of two hubs it takes the one nearest its middle', () => {
    const g = board([hub('a', 3, 7), hub('b', 5, 7)]);
    const line: Vec[] = [[2, 7], [7.4, 7]];
    expect(g.gears!.plan(line)!.hub.def.id).toBe('b');
    g.drawShape(line);
    expect(on(g, 1)).not.toBeNull();
    expect(on(g, 0)).toBeNull();
    // Another one over the hub that is taken just falls past it.
    g.drawShape([[4.9, 8], [5.1, 9]]);
    expect(g.gears!.hubs.filter((h) => h.on)).toHaveLength(1);
  });

  it('gets no larger than there is room for', () => {
    const g = board([hub('free', 5, 7), block('post', 6.4, 7, 0.4, 3)]);
    g.drawShape(wobbly(5, 7, 1.12, 2));
    expect(on(g)!.wheel!.r).toBeLessThan(1.06);
    const h = board([hub('free', 5, 7)], { noDraw: [{ x: 6.1, y: 0, w: 1, h: 14 }] });
    h.drawShape(loop(5, 7, 1.05));
    expect(on(h)!.wheel!.r + 5).toBeLessThan(6.1);
  });

  it('can be planned while it is being drawn, without changing anything', () => {
    const g = board(pair());
    g.drawShape(loop(3, 6, 1));
    const plan = g.gears!.plan(wobbly(5.2, 6, 0.9))!;
    expect(plan.hub.def.id).toBe('free');
    expect(plan.meshes).toEqual([on(g, 0)]);
    expect(on(g, 1)).toBeNull();
    g.drawShape(wobbly(5.2, 6, 0.9));
    expect(on(g, 1)!.wheel!.r).toBeCloseTo(plan.r!, 6);
  });
});

describe('two wheels that touch', () => {
  it('turn in opposite directions with equally fast rims, and are made to fit', () => {
    for (const r of [0.75, 0.9, 1.05]) {
      const g = board(pair());
      g.drawShape(wobbly(3, 6, 1.0, 3));
      g.drawShape(wobbly(5.2, 6, r, 5));
      expect(on(g, 1)!.meshed).toHaveLength(1);
      run(g, 1);
      expect(speed(g, 1)).toBeLessThan(-30);
      expect(speed(g, 0) * on(g, 0)!.wheel!.teeth).toBeCloseTo(-speed(g, 1) * on(g, 1)!.wheel!.teeth, -1);
    }
  });

  it('pass it on down a chain, each the other way round, and three in a ring lock', () => {
    const g = board([hub('m', 1.6, 6, 60), hub('a', 3.8, 6), hub('b', 6, 6), hub('c', 8.2, 6)]);
    for (const x of [1.6, 3.8, 6, 8.2]) g.drawShape(wobbly(x, 6, 0.95, x));
    run(g, 2);
    expect([0, 1, 2, 3].map((i) => Math.sign(Math.round(speed(g, i) / 10)))).toEqual([1, -1, 1, -1]);
    const ring = board([hub('m', 4, 6, 60), hub('a', 6.2, 6), hub('b', 5.1, 6 + 2.2 * Math.sin(60 * DEG))]);
    ring.drawShape(loop(4, 6, 0.97));
    ring.drawShape(loop(6.2, 6, 0.97));
    ring.drawShape(loop(5.1, 6 + 2.2 * Math.sin(60 * DEG), 0.97));
    expect(on(ring, 2)!.meshed).toHaveLength(2);
    run(ring, 2);
    for (const i of [0, 1, 2]) expect(Math.abs(speed(ring, i))).toBeLessThan(5);
    expect(ring.gears!.isStuck(ring.gears!.hubs[0])).toBe(true);
  });

  it('don\u2019t when they are too far apart', () => {
    const g = board(pair());
    g.drawShape(loop(3, 6, 0.6));
    g.drawShape(loop(5.2, 6, 0.6));
    run(g, 2);
    expect(on(g, 1)!.meshed).toEqual([]);
    expect(Math.abs(speed(g, 1))).toBeLessThan(1);
  });
});

describe('a gate on a hub', () => {
  it('is wound up as it turns, stays up while it does, and sinks back afterwards', () => {
    const g = board(pair(), { erasers: 1 });
    run(g, 1);
    g.drawShape(loop(3, 6, 1));
    run(g, 2);
    expect(wound(g)).toBe(0);
    g.drawShape(loop(5.2, 6, 0.95));
    run(g, 3);
    expect(wound(g)).toBeGreaterThan(2.4 * WIND);
    expect(wound(g)).toBeLessThan(3.4 * WIND);
    run(g, 6);
    expect(wound(g)).toBeCloseTo(4, 1);
    g.rubOut(g.drawn[0]);
    run(g, 6);
    expect(wound(g)).toBeLessThan(3.5);
    run(g, 12);
    expect(wound(g)).toBe(0);
  });

  it('gets no further than one swing if a bar only swings', () => {
    const g = board([hub('free', 5, 7, 0, 'gate'), gate()]);
    g.drawShape([[5, 6.9], [4.8, 9.5]]);
    let most = 0;
    run(g, 60, () => (most = Math.max(most, wound(g))));
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThan(2 * Math.PI * WIND);
    expect(wound(g)).toBe(0);
  });

  it('works either way round', () => {
    for (const turn of [80, -80]) {
      const g = board([hub('motor', 5, 7, turn, 'gate'), gate()]);
      g.drawShape(loop(5, 7, 1));
      run(g, 2);
      expect(wound(g)).toBeGreaterThan(1.2);
    }
  });
});

describe('a motor', () => {
  it('stalls against what it can\u2019t push, quietly, and goes on when that is gone', () => {
    const g = board([hub('motor', 5, 7, 60), block('stop', 6.5, 7.8, 0.4, 0.4)], { erasers: 1 });
    g.drawShape([[5, 7], [6.6, 7.1]]);
    run(g, 3);
    expect(Math.abs(speed(g))).toBeLessThan(2);
    expect(g.gears!.count.stalls).toBe(1);
    const a = on(g)!.body.getAngle();
    run(g, 5, () => expect(Math.abs(on(g)!.body.getAngle() - a)).toBeLessThan(0.02));
    expect(g.gears!.count.stalls).toBe(1);
  });

  it('takes along the birds that ride on its wheel, over the top and off on the side it turns to', () => {
    for (const turn of [-60, 60]) {
      const g = board([hub('motor', 5, 5, turn), hen(5, 7)]);
      g.drawShape(loop(5, 5, 1.2));
      run(g, 5);
      expect(Math.sign(g.body('hen')!.getPosition().x - 5)).toBe(-Math.sign(turn));
    }
  });

  it('needs power if it is wired: a wheel of copper takes it along, one of straw doesn\u2019t', () => {
    for (const ink of ['copper', 'normal'] as const) {
      const g = board([hub('motor', 5, 6, 60, undefined, { wired: true }), block('battery', 3.2, 6, 0.8, 1, { battery: true })], { inks: ['normal', 'copper'] });
      g.inkPick = ink;
      g.drawShape(loop(5, 6, 1.25));
      run(g, 3);
      expect(speed(g) > 30, ink).toBe(ink === 'copper');
    }
  });

  it('never takes long over a step, also when everything is jammed', () => {
    const g = board([hub('m', 2, 5, 90), hub('a', 4.1, 5), hub('b', 6.2, 5, 90), hub('c', 5, 7.6, -60), block('stop', 5, 9.1, 3, 0.3), hen(3, 8), hen(6.6, 8)].map((p, i) => ({ ...p, id: `${p.id}${i}` })));
    for (const [x, y] of [[2, 5], [4.1, 5], [6.2, 5], [5, 7.6]]) g.drawShape(wobbly(x, y, 0.95));
    for (let i = 0; i < 4; i++) g.drawShape([[2.5 + i, 7], [3.2 + i, 8.2]]);
    // The quickest of several: how busy the machine is says nothing about the board.
    const times = Array.from({ length: 6 }, () => {
      const from = performance.now();
      run(g, 1);
      return (performance.now() - from) / 60;
    });
    expect(Math.min(...times)).toBeLessThan(2);
  });
});

describe('coming off', () => {
  it('happens when it is rubbed out or fades, and the hub is free for another', () => {
    const g = board([hub('motor', 5, 7, 60)], { erasers: 1 });
    g.drawShape(loop(5, 7, 1));
    run(g, 1);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.5);
    expect(on(g)).toBeNull();
    expect(g.check({ type: 'spinning', a: 'motor' })).toBe(false);
    g.drawShape(loop(5, 7, 0.8));
    expect(on(g)!.wheel).not.toBeNull();
    const v = board([hub('motor', 5, 7, 60)], { ink: 'vanish' });
    v.drawShape(loop(5, 7, 1));
    run(v, 15);
    expect(on(v)).toBeNull();
  });

  it('happens to a wheel that burns through', () => {
    const g = board([hub('motor', 5, 5, 60), { ...CATALOG.fire.make(), id: 'fire', x: 5, y: 3.4 }]);
    g.drawShape(loop(5, 5, 1.1));
    expect(on(g)).not.toBeNull();
    run(g, 15);
    expect(on(g)).toBeNull();
    for (const { body } of g.drawn) expect(Number.isFinite(body.getPosition().x)).toBe(true);
  });
});

describe('with the rest of the farm', () => {
  it('gives the twin in the mirror a hub of its own', () => {
    const g = board([hub('left', 2.5, 7, 60), hub('right', 7.5, 7, -60)], { mirror: true });
    g.drawShape(wobbly(2.5, 7, 1));
    run(g, 1);
    expect(speed(g, 0)).toBeCloseTo(60, 0);
    expect(speed(g, 1)).toBeCloseTo(-60, 0);
  });

  it('takes a ready-made ring', () => {
    const g = board([hub('motor', 5, 7, 60)], { stamps: ['ring'] });
    const s = stamp('ring', 5, 7);
    expect(g.drawShape(s.points)).toBe(true);
    expect(on(g)!.wheel).not.toBeNull();
  });

  it('is held by a pin', () => {
    const g = board([hub('motor', 5, 7, 60)], { pins: 2 });
    g.drawShape(loop(5, 7, 1));
    expect(g.tapPin([6, 7])).toBe('pinned');
    g.start();
    run(g, 2);
    expect(Math.abs(speed(g))).toBeLessThan(3);
  });

  it('needs its hubs: without them no level of the chapter is won', () => {
    for (const level of GEAR_LEVELS) {
      expect(replay(level, SOLUTIONS[level.id], level.par.time).game.status, level.id).toBe('won');
      const without = { ...level, pieces: level.pieces.filter((p) => !p.hub) };
      expect(replay(without, SOLUTIONS[level.id], level.par.time).game.status, level.id).not.toBe('won');
      // And standing still they are no use either.
      const still = { ...level, pieces: level.pieces.map((p) => (p.hub || p.wind ? { ...p, wind: undefined, hub: p.hub && { ...p.hub, turn: 0 } } : p)) };
      if (level.id !== 'gear-ride') expect(replay(still, SOLUTIONS[level.id], level.par.time).game.status, level.id).not.toBe('won');
    }
  });

  it('comes back the same after an undo', () => {
    const g = new Attempt(bare(pair()));
    const state = (x: Game) => JSON.stringify([x.drawn.map((d) => [d.body.getPosition(), d.body.getAngle()]), x.gears!.hubs.map((h) => [h.angle, h.held, h.spun, h.way, h.on?.wheel]), wound(x), x.gears!.count]);
    g.drawShape(wobbly(3, 6, 1));
    run(g, 0.7);
    g.drawShape(wobbly(5.2, 6, 0.9));
    run(g, 1.6);
    const before = state(g);
    g.drawShape([[7, 10], [8, 10]]);
    run(g, 1);
    expect(state(new Rewinder().undo(g)!)).toBe(before);
  });

  it('says so to a screen reader', () => {
    expect(describeGears(board(pair(-60)).gears!)).toMatch(/a motor that turns clockwise and a hub that turns freely.*wheel.*gate/);
  });
});

describe('free play and the editor', () => {
  it('keeps wheels turning together when something is added', () => {
    const f = FreeGame.from({ level: { ...blank(1), pieces: pair() }, lines: [] });
    f.drawShape(loop(3, 6, 1));
    f.drawShape(loop(5.2, 6, 0.95));
    f.go();
    run(f, 2);
    const up = wound(f);
    expect(up).toBeGreaterThan(0.8);
    const change = (g: FreeGame, to: (pieces: PieceDef[]) => PieceDef[]) => {
      const now = g.board();
      return g.changed({ now, next: { ...now, pieces: to(now.pieces) } });
    };
    const more = change(f, (pieces) => [...pieces, hen(8, 3)]);
    expect(wound(more)).toBeCloseTo(up, 1);
    run(more, 1);
    expect(speed(more, 1)).toBeLessThan(-30);
    expect(wound(more)).toBeGreaterThan(up);
    // And a wheel falls down if its hub is taken away.
    const less = change(more, (pieces) => pieces.filter((p) => p.id !== 'free'));
    run(less, 3);
    expect(less.drawn[1].body.getPosition().y).toBeLessThan(3);
  });

  it('finds a gate for a new hub, lets go of one that is taken away, and gets through a link', () => {
    const start: LevelDef = bare([gate()]);
    const { level, sel } = addPiece(start, 'hub')!;
    expect(level.pieces.find((p) => p.id === sel)!.hub!.opens).toBe('gate');
    const power = setPiece(level, sel as string, (p) => ({ ...p, wired: true, hub: { turn: -90, opens: 'gate' } }));
    const sent = decodeLevel(encodeLevel(cleanLevel(power)!));
    if (!sent.ok) throw new Error('did not get through');
    const back = sent.level;
    expect(back.pieces[1]).toMatchObject({ wired: true, hub: { turn: -90, opens: back.pieces[0].id } });
    // One that turns freely has no use for power.
    expect(cleanLevel(setPiece(power, sel as string, (p) => ({ ...p, hub: { turn: 0 } })))!.pieces[1].wired).toBeUndefined();
    const gone = remove(level, 'gate').level;
    expect(gone.pieces[0].hub).toEqual({ turn: 60 });
  });
});
