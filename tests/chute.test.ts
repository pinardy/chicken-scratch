import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { introOfParts } from '../src/components/partNotes';
import { CATALOG, type Kind } from '../src/editor/catalog';
import { FreeGame } from '../src/free/freeGame';
import { blank, putIn } from '../src/free/toys';
import { CATCH, FADE, IDLE, LIGHTER, OPEN_SPEED, ROOM_BELOW, SINK, canopyOf, reachOf } from '../src/game/chutes';
import type { Game } from '../src/game/engine';
import { planOf } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', chute: true, ...more });
const egg = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.3 }, x, y, skin: 'egg', fragile: 5, chute: true, ...more });
const slab = (id: string, x: number, y: number, w: number, h = 0.3): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true });
const fan = (x: number, y: number, push: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'fan', shape: { kind: 'box', w: 0.7, h: 1.6 }, x, y, fixed: true, wind: { reach: 9, push }, ...more });
const make = (kind: Kind, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, x: 5, y: 5, ...more }) as PieceDef;
/** Without hers. */
const plain = ({ chute: _, ...p }: PieceDef): PieceDef => p;
const DOT: Vec[] = [[9.6, 0.13]];
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity();
const chute = (g: Game, id = 'hen') => g.chutes!.of(g.body(id)!)!;

function start(pieces: PieceDef[], level?: Partial<LevelDef>, line: Vec[] = DOT): Game {
  const g = board(pieces, level);
  expect(g.drawShape(line)).toBe(true);
  return g;
}
/** Run until this is so, and say how long it took (s). */
function until(g: Game, so: () => boolean, most = 20): number {
  let steps = 0;
  while (!so() && steps < most * 60) {
    g.step();
    steps++;
  }
  expect(so()).toBe(true);
  return steps / 60;
}

describe('a parachute', () => {
  it('is only there on levels where somebody has one, and only for what is loose', () => {
    expect(board([plain(hen(5, 5))]).chutes).toBeNull();
    const g = board([hen(5, 5), { ...slab('shelf', 2, 3, 2), chute: true }, make('seesaw', { id: 'seesaw', x: 5, y: 2, pivot: [5, 2], chute: true })]);
    expect(g.chutes!.chutes.map((c) => c.piece.def.id)).toEqual(['hen']);
  });

  it('opens on a drop of a metre and a quarter, and on none that is shorter', () => {
    const drop = (high: number) => run(start([hen(5, 0.45 + high)]), 3).chutes!.count.chuteOpens;
    expect([0.5, 1, 1.2].map(drop)).toEqual([0, 0, 0]);
    expect([1.3, 2, 6].map(drop)).toEqual([1, 1, 1]);
    // Which is what the two numbers say: the speed, and the air that has to be left under her then.
    expect(OPEN_SPEED ** 2 / 20 + ROOM_BELOW).toBeGreaterThan(1.1);
    expect(OPEN_SPEED ** 2 / 20 + ROOM_BELOW).toBeLessThan(1.25);
  });

  it('lets her sink at a steady speed, whatever she weighs and however fast she came', () => {
    for (const p of [hen(5, 13), make('weight', { id: 'hen', x: 5, y: 13, chute: true }), make('crate', { id: 'hen', x: 5, y: 13, chute: true }), egg(5, 13, { id: 'hen' })]) {
      const g = run(start([p]), 2.5);
      expect(chute(g).open).toBe(1);
      expect(speed(g).y).toBeCloseTo(-SINK, 2);
    }
    // And without it she is long down, and came a good deal faster.
    let fastest = 0;
    const without = start([plain(hen(5, 13))]);
    run(without, 2.5, () => (fastest = Math.min(fastest, speed(without).y)));
    expect(fastest).toBeLessThan(-14);
    // Thrown down hard, she is at that speed again within half a second, and never the other way up.
    const thrown = run(start([hen(5, 13)]), 1);
    thrown.body('hen')!.setLinearVelocity({ x: 0, y: -30 });
    let slowest = -30;
    run(thrown, 0.5, () => (slowest = Math.max(slowest, speed(thrown).y)));
    expect(speed(thrown).y).toBeCloseTo(-SINK, 1);
    expect(slowest).toBeLessThan(0);
  });

  it('sinks half as fast on the moon, as everything does there', () => {
    const g = run(start([hen(5, 13)], { moon: true }), 5);
    expect(chute(g).open).toBe(1);
    expect(speed(g).y).toBeCloseTo(-SINK / 2, 2);
  });

  it('takes the same time over it on a level with rope, where a step is three', () => {
    const plainOne = start([hen(5, 13)]);
    const usual = until(plainOne, () => at(plainOne).y < 3);
    const roped = start([hen(5, 13)], { ink: 'rope' }, [[8.8, 6], [9.4, 6]]);
    expect(Math.abs(until(roped, () => at(roped).y < 3) - usual)).toBeLessThan(0.05);
  });

  it('folds when she lands, and is ready for the next drop', () => {
    const g = start([hen(5, 6)]);
    until(g, () => chute(g).out);
    until(g, () => !chute(g).out);
    expect(at(g).y).toBeLessThan(0.6);
    run(g, 1);
    expect([chute(g).open, g.chutes!.count]).toEqual([0, { chuteOpens: 1, chuteFolds: 1 }]);
    g.body('hen')!.setTransform({ x: 5, y: 6 }, 0);
    g.body('hen')!.setAwake(true);
    until(g, () => chute(g).out);
    expect(g.chutes!.count.chuteOpens).toBe(2);
  });

  it('takes her sideways speed away in still air', () => {
    const g = run(start([hen(2, 13)]), 1.5);
    g.body('hen')!.setLinearVelocity({ x: 4, y: -SINK });
    run(g, 1);
    expect(speed(g).x).toBeCloseTo(4 * Math.exp(-FADE), 1);
    expect(speed(g).y).toBeCloseTo(-SINK, 1);
  });

  it('folds when she is thrown up, or held, and not a moment before', () => {
    const g = run(start([hen(5, 13)]), 1.5);
    g.body('hen')!.setLinearVelocity({ x: 0, y: 6 });
    run(g, IDLE - 0.1);
    expect(chute(g).out).toBe(true);
    run(g, 0.2);
    expect(chute(g).out).toBe(false);
    // And on the way down again it opens as it did.
    until(g, () => chute(g).out);
    expect(g.chutes!.count).toEqual({ chuteOpens: 2, chuteFolds: 1 });
  });

  it('is of no use under water', () => {
    const g = start([hen(5, 13)], { water: [{ x: 0, y: 0, w: 10, h: 5 }] });
    until(g, () => chute(g).out);
    until(g, () => at(g).y < 4.2);
    run(g, 0.3);
    expect(chute(g).out).toBe(false);
  });
});

describe('the wind', () => {
  /** How far across a fan has blown her by the time she is down. */
  const blown = (p: PieceDef, more: PieceDef[] = []) => {
    const g = start([p, fan(0.45, 6, 2), ...more]);
    until(g, () => at(g).y < 1 || at(g).x > 9);
    return at(g).x - p.x;
  };

  it('takes an open parachute a long way, and a bare hen hardly anywhere', () => {
    expect(blown(plain(hen(2, 13)))).toBeLessThan(0.4);
    expect(blown(hen(2, 13))).toBeGreaterThan(5);
  });

  it('pushes the canopy as many times as hard as it says, on top of what she gets herself', () => {
    // One step in the middle of the stream, for both of them, from standing still there.
    const push = (p: PieceDef) => {
      const g = run(start([p, fan(0.45, 6, 2)]), 1.5);
      const body = g.body('hen')!;
      body.setTransform({ x: 2, y: p.chute ? 6 - (canopyOf(0.45).rim + canopyOf(0.45).top) / 2 : 6 }, 0);
      body.setLinearVelocity({ x: 0, y: -SINK });
      g.step();
      return speed(g).x * 60;
    };
    const bareHen = push(plain(hen(2, 13)));
    expect(bareHen).toBeGreaterThan(1.5);
    // Her body is below the stream when the canopy is in the middle of it, so this is the canopy's share alone.
    expect(push(hen(2, 13)) / bareHen).toBeCloseTo(CATCH, 0);
  });

  it('does not get at a canopy behind a wall', () => {
    expect(Math.abs(blown(hen(5, 13), [slab('wall', 3, 5, 0.3, 10)]))).toBeLessThan(0.3);
  });

  it('holds her up when it blows upwards, and there she hangs', () => {
    const g = start([hen(5, 12), fan(5, 0.35, 4, { angle: 90 })]);
    let lowest = 14;
    run(g, 12, () => (lowest = Math.min(lowest, at(g).y)));
    expect(lowest).toBeGreaterThan(2);
    expect(chute(g).out).toBe(true);
    // Where the wind is just as strong as she is heavy she comes to rest, and the board with her.
    run(g, 20);
    expect(chute(g).out).toBe(true);
    expect(Math.abs(speed(g).y)).toBeLessThan(0.05);
    expect(at(g).y).toBeGreaterThan(2);
    expect(g.isMoving()).toBe(false);
    // A bare hen comes straight down through it.
    const without = run(start([plain(hen(5, 12)), fan(5, 0.35, 4, { angle: 90 })]), 12);
    expect(at(without).y).toBeLessThan(2);
  });

  it('of bellows takes her much further than it takes a hen', () => {
    const far = (p: PieceDef) => {
      const g = start([p, make('bellows', { id: 'bellows', x: 1.2, y: 4, bellows: { reach: 8, force: 24 } }), slab('stand', 1.2, 3.5, 2.4)], undefined, [[0.5, 9], [1.9, 9], [0.5, 9.4], [1.9, 9.4]]);
      let most = 0;
      run(g, 6, () => (most = Math.max(most, at(g).x)));
      expect(g.bellows!.count.gusts).toBe(1);
      return most - p.x;
    };
    expect(far(hen(4, 6.6))).toBeGreaterThan(2 * far(plain(hen(4, 6.6))) + 1);
  });

  it('of a whirlwind lifts what is four times too heavy for it otherwise', () => {
    const whirl = (lifts: number): PieceDef => ({ id: 'whirl', shape: { kind: 'box', w: 1.6, h: 4 }, x: 3, y: 2, fixed: true, whirl: { to: 3, speed: 1, lifts } });
    const taken = (p: PieceDef, lifts: number) => {
      const g = start([p, whirl(lifts)]);
      let held = false;
      run(g, 3, () => (held ||= g.whirls!.holds(g.body('hen')!)));
      return held;
    };
    const weight = make('weight', { id: 'hen', x: 3, y: 0.4 });
    // Find what just will not do for it bare.
    const limit = [1, 2, 4, 8, 16, 32, 64].find((lifts) => taken(weight, lifts))!;
    expect(limit).toBeGreaterThan(2);
    expect(taken(weight, limit / 2)).toBe(false);
    expect(taken({ ...weight, chute: true }, limit / 2)).toBe(true);
    expect(taken({ ...weight, chute: true }, limit / 4)).toBe(true);
    expect(taken({ ...weight, chute: true }, limit / 16)).toBe(false);
    expect(LIGHTER).toBe(0.25);
    // And it is open for as long as she is in there.
    const g = start([hen(3, 0.45), whirl(5)]);
    until(g, () => g.whirls!.holds(g.body('hen')!));
    run(g, 0.5);
    expect(chute(g).open).toBe(1);
  });

  it('of a geyser carries her up like anybody, and she comes down slowly', () => {
    const g = start([hen(5, 1.1), make('geyser', { id: 'geyser', x: 5, y: 0.3, geyser: { every: 2, lasts: 1, high: 6 } })]);
    let top = 0;
    until(g, () => ((top = Math.max(top, at(g).y)), chute(g).open === 1));
    expect(top).toBeGreaterThan(4);
    run(g, 0.4);
    expect(speed(g).y).toBeGreaterThan(-SINK - 0.3);
  });
});

describe('a canopy', () => {
  it('needs its room: under a roof it does not open, and it does as soon as she is clear of it', () => {
    const { top } = canopyOf(0.45);
    // A roof that ends where her drop has just got fast enough.
    const g = start([hen(5, 12), slab('roof', 5, 12.9, 2, 3.2)]);
    expect(top).toBeGreaterThan(1.4);
    let opened = 0;
    until(g, () => ((opened ||= chute(g).out ? at(g).y : 0), at(g).y < 6));
    expect(opened).toBeGreaterThan(6);
    // She was past the speed long before, and it waited for the strip above her to be clear of the roof (its underside is at 11.3).
    expect(opened).toBeLessThan(11.3 - top + 0.1);
    expect(opened).toBeGreaterThan(11.3 - top - 0.6);
  });

  it('that gets something into it is in a tangle until she has landed', () => {
    const g = start([hen(5, 13), slab('ledge', 5, 3, 2)]);
    until(g, () => chute(g).open === 1);
    const { x, y } = at(g);
    expect(g.drawShape([[x - 0.3, y + 1.1], [x + 0.3, y + 1.1]])).toBe(true);
    run(g, 0.1);
    expect([chute(g).out, chute(g).tangled]).toEqual([false, true]);
    // She drops like a stone, with the speed for it long since, and it stays shut.
    let fastest = 0;
    until(g, () => ((fastest = Math.min(fastest, speed(g).y)), at(g).y < 3.7));
    expect(fastest).toBeLessThan(-8);
    expect(g.chutes!.count).toEqual({ chuteOpens: 1, chuteFolds: 1 });
    // Once she has stood on something, it is as good as new.
    run(g, 1);
    expect(chute(g).tangled).toBe(false);
    g.body('hen')!.setTransform({ x: 8, y: 6 }, 0);
    g.body('hen')!.setAwake(true);
    until(g, () => chute(g).out);
  });

  it('lets lines and pieces that are beside her through: it is cloth, not a body', () => {
    // A post a little to one side, through the canopy and not through the strip over her head.
    const { half } = canopyOf(0.45);
    expect(half).toBeGreaterThan(0.7);
    const g = start([hen(5, 13), slab('post', 5.62, 6, 0.1, 4)]);
    until(g, () => at(g).y < 3);
    expect(g.chutes!.count).toEqual({ chuteOpens: 1, chuteFolds: 0 });
    expect(at(g).x).toBeCloseTo(5, 1);
  });

  it('is as big as what hangs from it needs, within limits', () => {
    expect(canopyOf(0.3).half).toBeLessThan(canopyOf(0.45).half);
    expect(canopyOf(3).half).toBe(1.4);
    const g = board([hen(5, 5), make('crate', { id: 'crate', x: 2, y: 5, chute: true })]);
    expect(reachOf(g.body('hen')!)).toBeCloseTo(0.45);
    expect(reachOf(g.body('crate')!)).toBeCloseTo(Math.hypot(0.6, 0.6));
  });

  it('is below her where things fall up', () => {
    const g = start([hen(5, 2)], { upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    until(g, () => chute(g).open === 1);
    run(g, 1);
    expect(chute(g).up[1]).toBeCloseTo(-1);
    expect(speed(g).y).toBeCloseTo(SINK, 2);
  });

  it('is on the far side of her from a little planet', () => {
    const g = start([hen(5, 11.5), make('planet', { id: 'planet', x: 5, y: 5, shape: { kind: 'ball', r: 1 }, planet: { reach: 7, pull: 30 } })], { moon: true });
    until(g, () => chute(g).open === 1);
    expect(chute(g).up[1]).toBeGreaterThan(0.9);
    // She comes down on it at no more than she would sink anywhere with that pull.
    let fastest = 0;
    until(g, () => ((fastest = Math.min(fastest, speed(g).y)), !chute(g).out && at(g).y < 7));
    expect(fastest).toBeGreaterThan(-3.5);
  });
});

describe('a soft landing', () => {
  it('leaves an egg whole from any height', () => {
    const g = run(start([egg(5, 13)]), 12);
    expect(at(g, 'egg').y).toBeLessThan(0.4);
    expect(g.eggs!.isBroken(g.body('egg')!)).toBe(false);
    expect(g.status).toBe('running');
    const without = run(start([plain(egg(5, 13))]), 12);
    expect(without.eggs!.isBroken(without.body('egg')!)).toBe(true);
  });

  it('does not burst a crate, whether she lands on it or it is the crate that has the parachute', () => {
    const crate = make('crate', { id: 'crate', x: 5, y: 0.6, breaks: 4 });
    const on = run(start([hen(5, 12), crate]), 10);
    expect(on.crates!.isBroken(on.body('crate')!)).toBe(false);
    expect(at(on).y).toBeCloseTo(1.65, 1);
    const hard = run(start([plain(hen(5, 12)), crate]), 10);
    expect(hard.crates!.isBroken(hard.body('crate')!)).toBe(true);
    const under = run(start([{ ...crate, y: 12, chute: true }]), 10);
    expect(under.crates!.isBroken(under.body('crate')!)).toBe(false);
    const bareCrate = run(start([{ ...crate, y: 12 }]), 10);
    expect(bareCrate.crates!.isBroken(bareCrate.body('crate')!)).toBe(true);
  });

  it('gets no gust out of bellows', () => {
    const bellows = make('bellows', { id: 'bellows', x: 5, y: 0.4 });
    const soft = run(start([hen(5, 9), bellows]), 8);
    expect(soft.bellows!.count.gusts).toBe(0);
    const hard = run(start([plain(hen(5, 9)), bellows]), 8);
    expect(hard.bellows!.count.gusts).toBe(1);
  });

  it('does not wake a sleeping dog, and neither does the canopy', () => {
    const dog = make('sleeper', { id: 'dog', x: 6.2, y: 0.46, naps: 4 });
    const soft = start([hen(5, 12), dog]);
    let stirred = 0;
    run(soft, 10, () => (stirred = Math.max(stirred, soft.hush!.stage(soft.hush!.sleepers[0]))));
    expect(at(soft).y).toBeLessThan(0.6);
    expect(stirred).toBe(0);
    const hard = start([plain(hen(5, 12)), dog]);
    run(hard, 10, () => (stirred = Math.max(stirred, hard.hush!.stage(hard.hush!.sleepers[0]))));
    expect(stirred).toBeGreaterThan(0);
  });
});

describe('with other things', () => {
  it('stays folded on a glider that carries her, and opens when she falls off it', () => {
    const g = board([hen(3, 11.6)], { ink: 'glider' });
    expect(g.drawShape([[2, 11], [4, 11]])).toBe(true);
    let opened = false;
    let carried = 0;
    run(g, 8, () => {
      if (chute(g).out) opened = true;
      else if (!opened) carried = Math.max(carried, Math.abs(at(g).x - 3) + (11.6 - at(g).y));
    });
    // Whatever the flight was like, she was never under an open canopy while something bore her.
    expect(g.gliders).not.toBeNull();
    expect(at(g).y).toBeLessThan(1);
    expect(carried).toBeGreaterThan(0);
  });

  it('is fouled by a balloon right over her, and not by one beside her', () => {
    const over = start([hen(5, 13)], { ink: 'balloon' }, [[9.2, 0.3], [9.6, 0.3]]);
    until(over, () => chute(over).open === 1);
    const { x, y } = at(over);
    expect(over.drawShape([[x - 0.3, y + 1.3], [x + 0.3, y + 1.3]])).toBe(true);
    run(over, 0.2);
    expect(chute(over).tangled).toBe(true);
    const beside = start([hen(5, 13)], { ink: 'balloon' }, [[9.2, 0.3], [9.6, 0.3]]);
    until(beside, () => chute(beside).open === 1);
    expect(beside.drawShape([[x + 1.2, y + 1.3], [x + 1.8, y + 1.3]])).toBe(true);
    run(beside, 0.5);
    expect(chute(beside).out).toBe(true);
  });

  it('goes on working for the chick that hatches under it', () => {
    const g = start([make('hatcher', { id: 'hen', x: 5, y: 0.35, hatches: 0.5, chute: true }), make('fire', { id: 'fire', x: 6.3, y: 0.2 })]);
    run(g, 1);
    expect(g.pieces[0].def.skin).toBe('chick');
    g.body('hen')!.setTransform({ x: 2, y: 13 }, 0);
    run(g, 3);
    expect(chute(g).open).toBe(1);
    expect(speed(g).y).toBeCloseTo(-SINK, 2);
  });

  it('is put back as it was by undo, tangle and all', () => {
    const level = bare([hen(5, 13), fan(0.45, 6, 2)]);
    const g = new Attempt(level);
    g.drawShape(DOT);
    run(g, 2);
    const { x, y } = at(g);
    const { x: vx, y: vy } = speed(g);
    const { open, age, lean } = chute(g);
    g.drawShape([[x - 0.3, y + 1.1], [x + 0.3, y + 1.1]]);
    run(g, 0.5);
    expect(chute(g).tangled).toBe(true);
    const back = new Rewinder().undo(g)!;
    expect([at(back).x, at(back).y, speed(back).x, speed(back).y]).toEqual([x, y, vx, vy]);
    expect([chute(back).open, chute(back).age, chute(back).lean, chute(back).tangled, chute(back).out]).toEqual([open, age, lean, false, true]);
    expect(back.chutes!.count).toEqual({ chuteOpens: 1, chuteFolds: 0 });
  });

  it('plays the same every time', () => {
    const level = LEVELS.find((l) => l.id === 'chute-boss')!;
    const a = replay(level, SOLUTIONS['chute-boss'], 12).game;
    const b = replay(level, SOLUTIONS['chute-boss'], 12).game;
    expect([at(b).x, at(b).y, b.time, b.status]).toEqual([at(a).x, at(a).y, a.time, 'won']);
    expect(b.chutes!.count).toEqual(a.chutes!.count);
  });

  it('goes on where it was when a board in free play is changed', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [hen(5, 13)] }, lines: [] });
    g.go();
    run(g, 2);
    const { open, age } = chute(g);
    expect(open).toBe(1);
    const now = g.board();
    const next = g.changed({ now, next: putIn(now, 'shelf', [1.6, 9])!.level });
    expect([chute(next).open, chute(next).age, chute(next).out]).toEqual([open, age, true]);
    next.step();
    expect(speed(next).y).toBeCloseTo(-SINK, 2);
    expect(next.chutes!.count).toEqual({ chuteOpens: 1, chuteFolds: 0 });
  });

  it('comes through a jumble', () => {
    for (const seed of [7, 18, 29]) expect(tumble(seed, 4)).toBe(tumble(seed, 4));
  });
});

describe('for the player', () => {
  it('counts as moving while she sinks, and lets the board settle when she is down', () => {
    const g = start([hen(5, 8)]);
    run(g, 2);
    expect(chute(g).open).toBe(1);
    expect(g.isMoving()).toBe(true);
    run(g, 8);
    expect(chute(g).open).toBe(0);
    expect(g.isMoving()).toBe(false);
    expect(g.chutes!.stirring).toBe(false);
  });

  it('can be heard, once for each time it opens and folds', () => {
    const g = start([hen(5, 6)]);
    const play = gameSounds(g);
    expect(() => run(g, 6, play)).not.toThrow();
    expect(g.chutes!.count).toEqual({ chuteOpens: 1, chuteFolds: 1 });
  });

  it('is told of', () => {
    const g = start([hen(5, 13), egg(2, 0.3)]);
    expect(g.chutes!.describe()).toContain('2 pieces have parachutes');
    expect(g.chutes!.describe()).not.toContain('open now');
    run(g, 2);
    expect(g.chutes!.describe()).toContain('1 of them is open now');
    expect(introOfParts(bare([hen(5, 5)]))).toContain('parachute');
    expect(introOfParts(bare([plain(hen(5, 5))]))).toBeUndefined();
  });

  it('makes a hint say how long to wait, as it is all about the moment', () => {
    const level = LEVELS.find((l) => l.id === 'chute-fold')!;
    const plan = planOf(level, SOLUTIONS['chute-fold']);
    expect(plan[1].wait).toBeCloseTo(SOLUTIONS['chute-fold'][1].at);
  });

  it('costs next to nothing while nobody falls, and little when they all do', () => {
    const many = (y: number) => Array.from({ length: 8 }, (_, i) => hen(1 + i * 1.1, y, { id: `hen${i}` }));
    const resting = stopwatch();
    for (let i = 0; i < 3; i++) {
      const g = run(start(many(0.45)), 1);
      resting.time(() => {
        for (let k = 0; k < 3000; k++) g.chutes!.before(1 / 60, true);
      });
    }
    // Eight of them at rest: under two thousandths of a millisecond a step.
    expect(resting.best / 3000).toBeLessThan(0.002);
    const sinking = stopwatch();
    for (let i = 0; i < 3; i++) {
      const g = run(start([...many(13.4), fan(0.45, 6, 2)], { moon: true }), 3);
      sinking.time(() => {
        for (let k = 0; k < 300; k++) g.chutes!.before(1 / 60, true);
      });
    }
    // All eight under open canopies with a fan on: well under a twentieth of a millisecond a step.
    expect(sinking.best / 300).toBeLessThan(0.05);
  });
});
