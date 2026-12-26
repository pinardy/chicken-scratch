import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { defaultGoal } from '../src/editor/goals';
import { addPiece } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import { TRACTOR_LEVELS } from '../src/game/chapters/tractor';
import type { Game } from '../src/game/engine';
import { DEG } from '../src/game/geometry';
import { SOLUTIONS } from '../src/game/solutions';
import { wheel } from '../src/game/solutions/tractor';
import { BOGGED, WAIT, describeTractors, tractorHeight, tractorPlan } from '../src/game/tractor';
import { DRAWN, type LevelDef, type PieceDef, type Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { replay } from './replay';

/** One on the floor, 2.4 m long, that drives to the right. Its axles are at x - 0.84 and x + 0.84, 0.18 m up. */
const tractor = (x = 2, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'tractor', shape: { kind: 'tractor', w: 2.4 }, x, y: 0.48, density: 1, drives: -120, ...more });
const trailer = (x: number): PieceDef => ({ id: 'trailer', shape: { kind: 'tractor', w: 2.4 }, x, y: 0.48, density: 1 });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y });
const wall = (x: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'wall', shape: { kind: 'box', w: 0.5, h: 3 }, x, y: 1.5, fixed: true, ...more });

const x = (g: Game, id = 'tractor') => g.body(id)!.getPosition().x;
const y = (g: Game, id = 'tractor') => g.body(id)!.getPosition().y;
const tilt = (g: Game, id = 'tractor') => g.body(id)!.getAngle() / DEG;
const axle = (g: Game, i: number) => g.gears!.hubs[i];
const size = (g: Game, i: number) => axle(g, i).on?.wheel?.r;
const spin = (g: Game, i: number) => (axle(g, i).on?.body.getAngularVelocity() ?? 0) / DEG;
/** Both wheels of the tractor at `at`, each as an arch from the ground and back. */
const wheels = (g: Game, r = 0.5, at = 2) => [g.drawShape(wheel(at - 0.84, r)), g.drawShape(wheel(at + 0.84, r))];
/** A loop as a hurried hand draws it: wobbly, a bit egg-shaped, beside the middle, and not quite closed. Round an axle, the ground gets in its way. */
const wobbly = (cx: number, cy: number, r: number, seed = 1): Vec[] =>
  Array.from({ length: 24 }, (_, i): Vec => {
    const a = 3.4 + seed + i * 0.262;
    const far = r * (1 + 0.07 * Math.sin(2 * a + seed) + 0.03 * Math.sin(5 * a));
    return [cx + 0.05 + far * Math.cos(a), Math.max(0.12, cy + 0.03 + far * Math.sin(a) * 0.94)];
  });

describe('a tractor without wheels', () => {
  it('lies on its belly, and nothing moves, before the first shape and after it', () => {
    const g = board([tractor()]);
    run(g, 2);
    expect(g.status).toBe('ready');
    g.drawShape([[8, 6], [8.6, 6]]);
    run(g, 6);
    expect(x(g)).toBeCloseTo(2, 2);
    expect(y(g)).toBeCloseTo(0.48, 1);
    expect(g.isMoving()).toBe(false);
    expect(g.tractors!.count).toEqual({ engineStarts: 0, putts: 0, engineStops: 0 });
    expect(g.pacing).toBe(false);
  });

  it('is as tall as the editor takes it to be, with its axles inside it', () => {
    const shape = { kind: 'tractor' as const, w: 2.4 };
    const plan = tractorPlan(shape, -120);
    const all = plan.parts.flat();
    expect(Math.max(...all.map((p) => p[1])) - Math.min(...all.map((p) => p[1]))).toBeCloseTo(tractorHeight(shape), 5);
    expect(Math.max(...all.map((p) => Math.abs(p[0])))).toBeCloseTo(1.2, 5);
    expect(plan.axles.map((a) => a[0])).toEqual([-0.84, 0.84]);
    expect(plan.front).toBe(1);
    expect(tractorPlan(shape, 120).front).toBe(-1);
    expect(tractorPlan(shape, undefined).front).toBe(0);
  });
});

describe('a shape round an axle', () => {
  it('becomes its wheel, though the ground is in the way of the pen: an arch from the ground and back is enough', () => {
    for (const r of [0.3, 0.5, 0.8, 1]) {
      const g = board([tractor()]);
      expect(g.drawShape(wheel(1.16, r))).toBe(true);
      expect(size(g, 0)).toBeGreaterThan(r - 0.06);
      expect(size(g, 0)).toBeLessThan(r + 0.06);
      expect(axle(g, 1).on).toBeNull();
    }
  });

  it('does so however badly it is drawn', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = board([tractor()]);
      g.drawShape(wobbly(2.84, 0.18, 0.55, seed));
      expect(size(g, 1), `hand ${seed}`).toBeGreaterThan(0.42);
      expect(size(g, 1), `hand ${seed}`).toBeLessThan(0.68);
    }
  });

  it('starts out no larger than a nut, grows in a moment and lifts the tractor', () => {
    const g = board([tractor()]);
    wheels(g, 0.5);
    expect(axle(g, 0).on!.grown).toBeLessThan(0.15);
    expect(y(g)).toBeCloseTo(0.48, 2);
    run(g, 1);
    expect(axle(g, 0).on!.grown).toBeUndefined();
    // The axle is as high as the wheel reaches from its middle to the tips of its teeth, and the middle of the tractor 0.3 m above that.
    expect(y(g)).toBeGreaterThan(0.9);
    expect(Math.abs(tilt(g))).toBeLessThan(3);
  });

  it('goes on as it is if it is a line, and is the wheel of neither if it goes round both', () => {
    const g = board([tractor()]);
    g.drawShape([[0.7, 0.2], [1.6, 0.2]]);
    expect(axle(g, 0).on).not.toBeNull();
    expect(size(g, 0)).toBeUndefined();
    g.drawShape(wheel(2, 1.5));
    expect(axle(g, 1).on).toBeNull();
  });

  it('leaves room for a wheel on the other axle, and gets no larger than fits next to one that is there', () => {
    const g = board([tractor(5)]);
    wheels(g, 1.1, 5);
    expect(size(g, 0)).toBeGreaterThan(0.9);
    expect(size(g, 1)).toBeGreaterThan(0.25);
    // From middle to middle of the lines, with 0.17 m of line and teeth outside each.
    expect(size(g, 0)! + size(g, 1)! + 0.34).toBeLessThan(1.68);
  });

  it('ends at the tractor if it is no wheel: the pen goes across it only for those', () => {
    const g = board([tractor()]);
    g.drawShape([[5, 0.75], [2, 0.75]]);
    const { body, points } = g.drawn[0];
    const left = Math.min(...points.map(([px, py]) => body.getWorldPoint({ x: px, y: py } as never).x));
    expect(left).toBeGreaterThan(3.15);
    expect(axle(g, 0).on).toBeNull();
    expect(axle(g, 1).on).toBeNull();
  });
});

describe('the engine', () => {
  it('starts as soon as both axles have something, and drives the way it faces', () => {
    for (const drives of [-120, 120]) {
      const g = board([tractor(5, { drives })]);
      wheels(g, 0.5, 5);
      run(g, 0.2);
      expect(g.tractors!.count.engineStarts).toBe(1);
      run(g, 1.3);
      expect(g.pacing).toBe(true);
      const from = x(g);
      run(g, 1);
      // 120 degrees a second at a rim of 0.65 m is 1.36 m/s.
      expect((x(g) - from) * -Math.sign(drives)).toBeGreaterThan(1.1);
      expect((x(g) - from) * -Math.sign(drives)).toBeLessThan(1.5);
      expect(spin(g, 0)).toBeCloseTo(drives, -1);
    }
  });

  it('waits a while for the second wheel, and then goes on the one', () => {
    const g = board([tractor()]);
    g.drawShape(wheel(2.84, 0.5));
    run(g, WAIT - 0.2);
    expect(g.tractors!.count.engineStarts).toBe(0);
    expect(x(g)).toBeCloseTo(2, 1);
    expect(g.isMoving()).toBe(true);
    run(g, 0.4);
    expect(g.tractors!.count.engineStarts).toBe(1);
    run(g, 4);
    // The one wheel drags it along on its belly.
    expect(x(g)).toBeGreaterThan(5);
  });

  it('is faster on big wheels and stronger on smaller ones', () => {
    const far = (r: number) => {
      const g = board([tractor()]);
      wheels(g, r);
      return x(run(g, 3));
    };
    expect(far(0.6)).toBeGreaterThan(far(0.3) + 1);
    // Up 31 degrees: wheels of a metre make it, big ones stall.
    const up = (r: number) => {
      const g = board([tractor(), { id: 'hill', shape: { kind: 'poly', points: [[0, 0], [6, 0], [6, 3.6]] }, x: 4, y: 0, fixed: true }]);
      wheels(g, r);
      return y(run(g, 10));
    };
    expect(up(0.5)).toBeGreaterThan(3);
    expect(up(0.62)).toBeLessThan(2.2);
  });

  it('tilts on wheels of two sizes, and takes a step that way that it can\u2019t on two alike', () => {
    const step: PieceDef = { id: 'step', shape: { kind: 'box', w: 4, h: 0.6 }, x: 8, y: 0.3, fixed: true };
    const g = board([tractor(1.7), step]);
    g.drawShape(wheel(0.86, 0.4));
    g.drawShape(wheel(2.54, 0.85));
    run(g, 1);
    expect(tilt(g)).toBeGreaterThan(8);
    run(g, 9);
    expect(x(g)).toBeGreaterThan(7);
    const same = board([tractor(1.7), step]);
    wheels(same, 0.62, 1.7);
    expect(x(run(same, 10))).toBeLessThan(5.5);
  });

  it('leans on what it can\u2019t push with its wheels still, lets the board come to rest, and goes on when the way is free', () => {
    const g = board([tractor(), wall(6)]);
    wheels(g);
    run(g, 8);
    expect(x(g)).toBeLessThan(4.4);
    expect(Math.abs(spin(g, 0))).toBeLessThan(2);
    expect(g.isMoving()).toBe(false);
    // Nothing to see, so nothing to paint.
    expect(g.pacing).toBe(false);
    run(g, 10);
    expect(g.tractors!.count.engineStops).toBe(0);
    g.body('wall')!.setActive(false);
    run(g, 3);
    expect(x(g)).toBeGreaterThan(6);
  });

  it('cuts out when its wheels spin and get it nowhere, and tries again with another wheel', () => {
    const g = board([tractor(), wall(6)], { inks: ['normal', 'ice'], erasers: 2 });
    g.inkPick = 'ice';
    wheels(g);
    run(g, 6);
    // Wheels of ice find no hold, and rattle against the wall.
    expect(Math.abs(spin(g, 0))).toBeGreaterThan(60);
    expect(g.tractors!.count.engineStops).toBe(0);
    run(g, BOGGED + 5);
    expect(g.tractors!.count).toMatchObject({ engineStarts: 1, engineStops: 1 });
    expect(Math.abs(spin(g, 0))).toBeLessThan(1);
    expect(g.isMoving()).toBe(false);
    expect(g.pacing).toBe(false);
    run(g, 5);
    expect(g.tractors!.count.engineStarts).toBe(1);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 1);
    expect(axle(g, 0).on).toBeNull();
    expect(g.tractors!.count.engineStarts).toBe(1);
    g.drawShape(wobbly(axle(g, 0).at[0], axle(g, 0).at[1], 0.4));
    run(g, 0.5);
    expect(g.tractors!.count.engineStarts).toBe(2);
  });

  it('is as strong as the tractor is heavy: on the moon it drives and stalls as on the farm', () => {
    const g = board([tractor(), wall(6)], { moon: true });
    wheels(g);
    run(g, 1.5);
    const from = x(g);
    expect(x(run(g, 1)) - from).toBeGreaterThan(1);
    run(g, 8);
    expect(g.isMoving()).toBe(false);
    expect(g.tractors!.count.engineStops).toBe(0);
  });

  it('putters by the metre, and only while it drives', () => {
    const g = board([tractor(), wall(6)]);
    wheels(g);
    run(g, 8);
    const { putts } = g.tractors!.count;
    // Two metres at one putt every 0.3 m.
    expect(putts).toBeGreaterThan(4);
    expect(putts).toBeLessThan(10);
    run(g, 5);
    expect(g.tractors!.count.putts).toBe(putts);
  });

  it('never takes long over a step, also when it is wedged', () => {
    const g = board([tractor(), trailer(5), wall(7.2), hen(2, 1.3), { ...hen(5, 1.3), id: 'hen2' }], { inks: ['normal', 'rope'] });
    wheels(g, 0.6);
    wheels(g, 0.6, 5);
    for (let i = 0; i < 4; i++) g.drawShape([[3.3 + i * 0.1, 2 + i], [4.4, 2.6 + i]]);
    const times = Array.from({ length: 6 }, () => {
      const from = performance.now();
      run(g, 1);
      return (performance.now() - from) / 60;
    });
    expect(Math.min(...times)).toBeLessThan(1);
  });
});

describe('a trailer', () => {
  it('has no engine: it stands on its wheels until something takes it along', () => {
    const g = board([trailer(5)]);
    wheels(g, 0.5, 5);
    run(g, 4);
    expect(Math.abs(x(g, 'trailer') - 5)).toBeLessThan(0.3);
    expect(y(g, 'trailer')).toBeGreaterThan(0.9);
    expect(g.isMoving()).toBe(false);
    expect(g.tractors!.count.engineStarts).toBe(0);
    expect(g.pacing).toBe(false);
  });

  it('is pulled by a rope, which hangs behind the wheels of what it is tied to', () => {
    const g = board([trailer(1.5), tractor(4.7)], { inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    g.drawShape([[2.6, 0.6], [3.1, 0.85], [3.6, 0.6]]);
    expect(g.drawn[0].rope!.ties.every(Boolean)).toBe(true);
    g.inkPick = 'normal';
    // The wheels next to the rope are drawn right across it.
    wheels(g, 0.5, 1.5);
    wheels(g, 0.5, 4.7);
    expect([0, 1, 2, 3].map((i) => size(g, i)! > 0.4)).toEqual([true, true, true, true]);
    run(g, 4);
    expect(x(g, 'tractor')).toBeGreaterThan(7);
    expect(x(g, 'trailer')).toBeGreaterThan(3.8);
    expect(x(g, 'tractor') - x(g, 'trailer')).toBeLessThan(3.6);
  });
});

describe('with the rest of the farm', () => {
  it('turns its wheels in front of a bird: she rides on the bed, and no wheel touches her', () => {
    const g = board([tractor(), hen(1.7, 1.3), wall(8)]);
    wheels(g, 0.75);
    let touched = false;
    run(g, 6, () => (touched ||= g.check({ type: 'touch', a: 'hen', b: DRAWN })));
    expect(touched).toBe(false);
    expect(x(g)).toBeGreaterThan(5);
    // Still on the bed, between the engine and the tailboard.
    expect(Math.abs(x(g, 'hen') - x(g))).toBeLessThan(1);
    expect(y(g, 'hen') - y(g)).toBeLessThan(0.6);
  });

  it('loses a wheel to scissors, to the eraser and to ink that fades', () => {
    const g = board([tractor(), { ...CATALOG.snips.make(), id: 'snips', x: 5.5, y: 1.9, angle: -90 }]);
    wheels(g);
    run(g, 4);
    expect(axle(g, 1).on).toBeNull();
    expect(g.snips!.count.snipped).toBe(1);

    const fading = board([tractor()], { inks: ['vanish'] });
    fading.inkPick = 'vanish';
    wheels(fading);
    run(fading, 12);
    expect([axle(fading, 0).on, axle(fading, 1).on]).toEqual([null, null]);
    expect(y(fading)).toBeLessThan(0.55);
    expect(fading.isMoving()).toBe(false);
  });

  it('is slowed by mud, held fast by wheels of honey, and wades through a pond like the iron it is', () => {
    const far = (level: Partial<LevelDef>, ink: 'normal' | 'honey' = 'normal') => {
      const g = board([tractor()], { inks: ['normal', 'honey'], ...level });
      g.inkPick = ink;
      wheels(g);
      return [x(run(g, 4)), y(g), g.isMoving()] as const;
    };
    const [plain] = far({});
    expect(plain).toBeGreaterThan(6);
    expect(far({ mud: [{ x: 3.5, y: 0, w: 3, h: 1.2 }] })[0]).toBeLessThan(plain - 0.8);
    expect(far({ water: [{ x: 3.5, y: 0, w: 4, h: 1.5 }] })).toEqual([expect.closeTo(plain, 1), expect.closeTo(0.97, 1), true]);
    expect(far({}, 'honey')).toEqual([expect.closeTo(2, 1), expect.closeTo(0.48, 1), false]);
  });

  it('falls to the ceiling of an upside-down zone, wheels in the air, and its engine cuts out there', () => {
    const g = board([tractor()], { upside: [{ x: 3.5, y: 0, w: 3, h: 14 }] });
    wheels(g);
    run(g, 14);
    expect(y(g)).toBeGreaterThan(13);
    expect(g.tractors!.count.engineStops).toBe(1);
    expect(g.isMoving()).toBe(false);
  });

  it('carries power through a wheel of copper', () => {
    const g = board([trailer(4.2), { ...CATALOG.battery.make(), id: 'battery', x: 3.36, y: 3.2 }], { inks: ['copper'] });
    g.inkPick = 'copper';
    wheels(g, 0.6, 4.2);
    run(g, 1);
    g.drawShape([[3.3, 2.75], [3.3, 1.9]]);
    const [wire, on] = [g.drawn[2].body, axle(g, 0).on!.body];
    let live = false;
    run(g, 3, () => {
      for (let c = wire.getContactList(); c; c = c.next) if (c.other === on && c.contact.isTouching() && g.circuits!.isLive(wire)) live ||= g.circuits!.isLive(on);
    });
    expect(live).toBe(true);
  });

  it('gives the twin of a wheel in the mirror to the tractor over there', () => {
    const g = board([tractor(2.5), tractor(7.5, { id: 'twin', drives: 120 })], { mirror: true });
    g.drawShape(wheel(1.66, 0.5));
    g.drawShape(wheel(3.34, 0.5));
    expect(g.gears!.hubs.map((h) => (h.on?.wheel?.r ?? 0) > 0.4)).toEqual([true, true, true, true]);
    run(g, 2);
    expect(x(g)).toBeGreaterThan(3.2);
    expect(x(g) + x(g, 'twin')).toBeCloseTo(10, 1);
  });

  it('comes back the same after an undo, and plays the same again', () => {
    const state = (g: Game) => JSON.stringify([g.pieces.map((p) => [p.body.getPosition(), p.body.getAngle()]), g.drawn.map((d) => [d.body.getPosition(), d.body.getAngle()]), g.gears!.hubs.map((h) => [h.off, h.on?.wheel, h.on?.grown]), g.tractors!.tractors.map((t) => [t.started, t.waited, t.spun, t.from, t.heard, t.cut?.length]), g.tractors!.count]);
    const play = () => {
      const g = new Attempt(bare([tractor(), hen(1.7, 1.3), wall(5)], { inks: ['normal', 'ice'] }));
      g.inkPick = 'ice';
      g.drawShape(wheel(1.16, 0.5));
      run(g, 1.2);
      g.drawShape(wheel(2.84, 0.6));
      run(g, 12);
      return g;
    };
    const g = play();
    const before = state(g);
    expect(g.tractors!.count.engineStops).toBe(1);
    expect(state(play())).toBe(before);
    g.inkPick = 'normal';
    g.drawShape([[8, 6], [9, 6.5]]);
    run(g, 2);
    expect(state(g)).not.toBe(before);
    expect(state(new Rewinder().undo(g)!)).toBe(before);
  });

  it('survives everything at once, and the same way every time', () => {
    // The seeds of tests/jumble.ts that put a tractor and a trailer on the ground, one of them on the moon.
    for (const seed of [2, 8, 20]) expect(tumble(seed, 6)).toBe(tumble(seed, 6));
  });

  it('says so to a screen reader', () => {
    expect(describeTractors(board([tractor()]).tractors!)).toMatch(/a tractor that drives to the right without wheels.*loop.*axle.*engine starts/);
    expect(describeTractors(board([tractor(2, { drives: 90 }), trailer(6)]).tractors!)).toMatch(/a tractor that drives to the left and a trailer/);
  });
});

describe('the chapter', () => {
  it('needs the engine and needs the wheels: no level is won without either, or by itself', () => {
    expect(TRACTOR_LEVELS.map((l) => l.id)).toEqual(['tractor-first', 'tractor-step', 'tractor-beam', 'tractor-both', 'tractor-tow', 'tractor-boss']);
    for (const level of TRACTOR_LEVELS) {
      expect(replay(level, SOLUTIONS[level.id], level.par.time).game.status, level.id).toBe('won');
      const coasting = { ...level, pieces: level.pieces.map((p) => ({ ...p, drives: undefined })) };
      expect(replay(coasting, SOLUTIONS[level.id], level.par.time).game.status, level.id).not.toBe('won');
      // Lines that are no wheels: the same ones, a metre and a half up.
      const lifted = SOLUTIONS[level.id].map((s) => (s.ink === 'rope' || s.points.some(([, py]) => py > 3) ? s : { ...s, points: s.points.map(([px, py]): Vec => [px, py + 1.5]) }));
      expect(replay(level, lifted, level.par.time).game.status, level.id).not.toBe('won');
      expect(replay(level, [{ at: 0, points: [[9.7, 13.5]] }], 15).game.status, level.id).not.toBe('won');
    }
  });

  it('gets through the editor and a link as it is, and is won there too', () => {
    for (const level of TRACTOR_LEVELS) {
      const clean = cleanLevel(level)!;
      expect(clean.pieces, level.id).toEqual(level.pieces);
      expect([clean.zones, clean.win, clean.noDraw, clean.inks, clean.par, clean.hold], level.id).toEqual([level.zones, level.win, level.noDraw, level.inks, level.par, level.hold]);
      const sent = decodeLevel(encodeLevel(level));
      if (!sent.ok) throw new Error(`${level.id} did not get through`);
      expect(sent.level.pieces.map(({ id: _, hub, ...p }) => [p, hub?.turn]), level.id).toEqual(level.pieces.map(({ id: _, hub, ...p }) => [p, hub?.turn]));
      expect(replay(sent.level, SOLUTIONS[level.id], level.par.time).game.status, level.id).toBe('won');
    }
  });
});

describe('free play and the editor', () => {
  it('keeps driving when something is added to the board', () => {
    const f = FreeGame.from({ level: { ...blank(1), pieces: [tractor()] }, lines: [] });
    f.drawShape(wheel(1.16, 0.5));
    f.drawShape(wheel(2.84, 0.5));
    f.go();
    run(f, 2);
    const at = x(f);
    expect(at).toBeGreaterThan(3);
    const now = f.board();
    const more = f.changed({ now, next: { ...now, pieces: [...now.pieces, hen(8, 3)] } });
    expect(x(more)).toBeCloseTo(at, 1);
    expect(more.tractors!.count.engineStarts).toBe(1);
    expect(size(more, 0)).toBeGreaterThan(0.4);
    run(more, 1);
    expect(x(more)).toBeGreaterThan(at + 1);
    expect(more.tractors!.count.engineStarts).toBe(1);
  });

  it('puts a new one on the ground, can name it in a goal, and takes a trailer through a link', () => {
    const start: LevelDef = bare([]);
    const { level, sel } = addPiece(start, 'tractor')!;
    const made = level.pieces.find((p) => p.id === sel)!;
    expect(made).toMatchObject({ shape: { kind: 'tractor', w: 2.4 }, drives: -120 });
    expect(made.y).toBeCloseTo(tractorHeight({ kind: 'tractor', w: 2.4 }) / 2, 2);
    expect(defaultGoal(level)).toBeTruthy();
    const towed: LevelDef = { ...level, pieces: [made, { ...made, id: 'p9', x: 6, drives: undefined }] };
    const sent = decodeLevel(encodeLevel(cleanLevel(towed)!));
    if (!sent.ok) throw new Error('did not get through');
    expect(sent.level.pieces.map((p) => p.drives)).toEqual([-120, undefined]);
  });
});
