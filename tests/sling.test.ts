import { Vec2 } from 'planck';
import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import type { Game } from '../src/game/engine';
import { dist } from '../src/game/geometry';
import { WAIT_TO_PULL, planOf, sayWhere, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { alike, ghostAfterRestart, ghostAfterUndo, marksOf } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { FULL, GRIP, LEAST, describeSlings } from '../src/game/sling';
import type { PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const SLING_LEVELS = LEVELS.filter((l) => l.pieces.some((p) => p.sling));
const byId = (id: string) => LEVELS.find((l) => l.id === id)!;

const sling = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'sling', shape: { kind: 'box', w: 1.4, h: 1.6 }, x: 3, y: 0.8, fixed: true, sling: 12, ...more });
const thing = (id: string, r: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r }, x: 3, y: 2.4, ...more });
const box = (id: string, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x: 3, y: 2.4, ...more });
/** Somewhere far from everything, to set a board going. */
const start = (g: Game) => expect(g.drawShape([[9.6, 0.1]])).toBe(true);
const pouch = (g: Game, n = 0): Vec => g.slings!.slings[n].at;
/** Pull this far to the lower left. */
const back = (g: Game, far: number, n = 0): { sling: number; to: Vec } => ({ sling: n, to: [pouch(g, n)[0] - far * Math.SQRT1_2, pouch(g, n)[1] - far * Math.SQRT1_2] });
const speed = (g: Game, id: string) => g.body(id)!.getLinearVelocity().length();
const at = (g: Game, id: string): Vec => [g.body(id)!.getWorldCenter().x, g.body(id)!.getWorldCenter().y];

describe('the pouch', () => {
  const loads: PieceDef[] = [
    thing('hen', 0.45, { skin: 'hen' }),
    thing('small', 0.25),
    thing('big', 0.6),
    thing('egg', 0.33, { skin: 'egg', fragile: 5 }),
    box('bale', 0.9, 0.9),
    box('box', 0.5, 0.5),
  ];

  it.each(loads.map((l) => [l.id, l] as const))('holds a thing like this, in peace: %s', (id, load) => {
    const g = board([sling(), { ...load, x: 3.05 }]);
    start(g);
    run(g, 4);
    expect(dist(at(g, id), pouch(g))).toBeLessThan(0.45);
    expect(g.slings!.load(0)).toEqual([g.body(id)]);
    expect(g.slings!.isCalm(0)).toBe(true);
    expect(g.isMoving()).toBe(false);
  });

  it('catches what comes in from the side at a fair speed', () => {
    for (const v of [1, 2, 3, 4]) {
      const g = board([sling(), thing('hen', 0.4, { x: 3 - v / 2, y: 3.35 })]);
      start(g);
      g.body('hen')!.setLinearVelocity(new Vec2(v, 0));
      expect(run(g, 3).slings!.load(0), `${v} m/s`).toHaveLength(1);
    }
  });

  it('can be drawn in, but not once there is something to pull', () => {
    const g = board([sling()]);
    expect(g.beginPull(pouch(g))).toBe(false);
    expect(g.drawShape([[2.8, 2], [3.2, 2]])).toBe(true);
    run(g, 2);
    expect(g.slings!.load(0)).toEqual([g.drawn[0].body]);
    expect(g.beginStroke(pouch(g))).toBe(false);
    expect(g.beginStroke([3 + GRIP + 0.4, 2.2])).toBe(true);
    g.cancelStroke();
    expect(g.beginPull(pouch(g))).toBe(true);
  });

  it('lets go of nothing that is held to the board', () => {
    const g = board([sling(), box('beam', 3, 0.2, { pivot: [3, 1.5], y: 1.5 })]);
    start(g);
    expect(g.slings!.load(0)).toEqual([]);
    const pinned = board([sling()], { pins: 1 });
    pinned.drawShape([[2.8, 1.6], [3.2, 1.6]]);
    expect(pinned.slings!.load(0)).toHaveLength(1);
    pinned.tapPin([3, 1.6]);
    pinned.start();
    expect(pinned.slings!.load(0)).toHaveLength(0);
  });

  it('shoots what is stuck together with honey as one', () => {
    const g = board([sling(), thing('hen', 0.4, { y: 1.45 }), thing('other', 0.3, { x: 3.1, y: 2.6 })], { ink: 'honey' });
    // From one to the other, but not begun in the pouch, where a press would pull.
    expect(g.drawShape([[3.05, 2.2], [3.05, 1.94]])).toBe(true);
    run(g, 0.2);
    expect(g.slings!.load(0)).toHaveLength(3);
    expect(g.shoot(back(g, FULL))).toBe(true);
    expect(speed(g, 'other')).toBeCloseTo(12);
  });
});

describe('a shot', () => {
  const loaded = (load: PieceDef, more: Partial<PieceDef> = {}) => board([sling(more), { ...load, y: 1.5 }]);

  it('goes the other way from the pull, faster the further that was, up to its power', () => {
    for (const [far, share] of [[FULL, 1], [FULL / 2, 0.5], [FULL * 3, 1]]) {
      const g = loaded(thing('hen', 0.45));
      expect(g.shoot(back(g, far))).toBe(true);
      const { x, y } = g.body('hen')!.getLinearVelocity();
      expect(x).toBeCloseTo(12 * share * Math.SQRT1_2, 3);
      expect(y).toBeCloseTo(12 * share * Math.SQRT1_2, 3);
    }
  });

  it('is as fast for something heavy as for something light', () => {
    for (const load of [thing('load', 0.45, { density: 8 }), thing('load', 0.2, { density: 0.2 })]) {
      const g = loaded(load);
      g.shoot(back(g, FULL));
      expect(speed(g, 'load')).toBeCloseTo(12, 3);
    }
  });

  it('leaves the slingshot without touching it, and follows the dots', () => {
    for (const load of [thing('load', 0.45), thing('load', 0.6), box('load', 0.9, 0.9)]) {
      const g = loaded(load);
      start(g);
      run(g, 2);
      const pull = back(g, FULL);
      const dots = g.slings!.dots(pull);
      expect(dots).toHaveLength(6);
      g.shoot(pull);
      for (const dot of dots) {
        run(g, 4 / 60);
        expect(dist(at(g, 'load'), dot)).toBeLessThan(0.02);
      }
    }
  });

  it('stops the dots at whatever is in the way', () => {
    const g = board([sling(), thing('hen', 0.4, { y: 1.45 }), box('wall', 0.3, 6, { x: 5, y: 3, fixed: true })]);
    const dots = g.slings!.dots(back(g, FULL));
    expect(dots.length).toBeGreaterThan(0);
    for (const [x] of dots) expect(x).toBeLessThan(4.85);
  });

  it('comes to nothing if the pull is too short, or the pouch is empty', () => {
    const g = loaded(thing('hen', 0.45));
    expect(g.shoot(back(g, LEAST - 0.02))).toBe(false);
    expect(g.status).toBe('ready');
    g.beginPull(pouch(g));
    expect(g.endPull()).toBe(false);
    expect(g.pull).toBeNull();
    expect(board([sling()]).shoot({ sling: 0, to: [2, 0.5] })).toBe(false);
  });

  it('is never aimed down its own post', () => {
    const g = loaded(thing('hen', 0.45));
    const { speed: v } = g.slings!.aim({ sling: 0, to: [2.9, 4] })!;
    expect(v[1]).toBeCloseTo(-6);
    expect(v[0]).toBeGreaterThan(0);
    // One that hangs from the ceiling has its post above.
    const hung = board([sling({ angle: 180, y: 8 })]);
    expect(hung.slings!.aim({ sling: 0, to: [3, 12] })!.speed[1]).toBeLessThan(-11);
  });

  it('works again, for whoever comes back', () => {
    const g = loaded(thing('hen', 0.45));
    expect(g.shoot({ sling: 0, to: [3, 0] })).toBe(true);
    expect(g.slings!.load(0)).toHaveLength(1);
    run(g, 1);
    expect(g.slings!.loaded).toBe(false);
    run(g, 4);
    expect(g.slings!.loaded).toBe(true);
    expect(g.shoot({ sling: 0, to: [2, 0] })).toBe(true);
    expect(g.slings!.count).toBe(2);
  });

  it('neither cracks an egg nor smashes a crate by itself', () => {
    const g = loaded(thing('egg', 0.33, { skin: 'egg', fragile: 2 }));
    g.shoot({ sling: 0, to: [3, 0] });
    run(g, 0.5);
    expect(g.eggs!.spill).toBeNull();
    const c = loaded(box('crate', 0.8, 0.8, { breaks: 3 }));
    c.shoot({ sling: 0, to: [3, 0] });
    run(c, 0.5);
    expect(c.body('crate')!.isActive()).toBe(true);
  });

  it('lets a crate be smashed by something heavy, not by a dot', () => {
    const crate = box('crate', 0.4, 3, { x: 7, y: 2.5, fixed: true, breaks: 6 });
    const hit = (load: PieceDef) => {
      const g = board([sling(), { ...load, y: 1.5 }, crate]);
      g.shoot({ sling: 0, to: [1.2, 1] });
      return run(g, 1.5).body('crate')!.isActive();
    };
    expect(hit(thing('ball', 0.45))).toBe(false);
    expect(hit(thing('ball', 0.15))).toBe(true);
  });

  it('is a start like any other, with pins as well', () => {
    const g = board([sling(), thing('hen', 0.45, { y: 1.5 })], { pins: 2 });
    g.drawShape([[8, 5], [8, 7]]);
    expect(g.status).toBe('ready');
    expect(g.shoot(back(g, FULL))).toBe(true);
    expect(g.status).toBe('running');
  });
});

describe('pulling', () => {
  it('is only for show until it is let go', () => {
    const [a, b] = [0, 1].map(() => board([sling(), thing('hen', 0.45, { y: 1.6 })]));
    for (const g of [a, b]) start(g);
    a.beginPull(pouch(a));
    a.pull = back(a, 1.5);
    const out = { x: 0, y: 0, a: 0 };
    run(a, 1);
    run(b, 1);
    expect(at(a, 'hen')).toEqual(at(b, 'hen'));
    const hen = a.pieces.find((p) => p.def.id === 'hen')!;
    a.pose(hen, out);
    expect(out.x).toBeLessThan(at(a, 'hen')[0] - 0.3);
    expect(out.y).toBeLessThan(at(a, 'hen')[1] - 0.3);
    // Let go, she is seen catching up with where she is.
    a.endPull();
    run(a, 0.2);
    a.pose(hen, out);
    expect([out.x, out.y].map((v) => v.toFixed(6))).toEqual([hen.prev.x + (hen.body.getPosition().x - hen.prev.x) * a.alpha, hen.prev.y + (hen.body.getPosition().y - hen.prev.y) * a.alpha].map((v) => v.toFixed(6)));
  });

  it('takes hold of the nearest loaded pouch within reach', () => {
    const g = board([sling(), sling({ id: 'two', x: 7 }), thing('hen', 0.4, { x: 7, y: 1.45 })]);
    expect(g.beginPull([3, 1.5])).toBe(false);
    expect(g.beginPull([7.7, 1.5])).toBe(false);
    expect(g.beginPull([7.7, 1.5], 0.8)).toBe(true);
    expect(g.pull).toEqual({ sling: 1, to: pouch(g, 1) });
    g.cancelStroke();
    expect(g.pull).toBeNull();
    expect(g.beginPull([7.4, 1.5])).toBe(true);
  });
});

describe('undo and replays', () => {
  const level = byId('sling-relay');

  it('takes back a shot, and only that', () => {
    const [post, first, second] = SOLUTIONS[level.id];
    const g = new Attempt(level);
    g.drawShape(post.points);
    g.shoot({ sling: 0, to: first.pull!.to });
    run(g, 5);
    expect(g.slings!.isCalm(1)).toBe(true);
    const before = JSON.stringify(g.pieces.map((p) => p.body.getPosition()));
    g.shoot({ sling: 1, to: second.pull!.to });
    run(g, 1);
    const undone = new Rewinder().undo(g)!;
    expect(undone.inputs.map((i) => i.type)).toEqual(['shape', 'shot']);
    expect(undone.slings!.count).toBe(1);
    expect(JSON.stringify(undone.pieces.map((p) => p.body.getPosition()))).toBe(before);
    // It goes on from there as if nothing had happened.
    expect(undone.shoot({ sling: 1, to: second.pull!.to })).toBe(true);
    expect(undone.waiting).toBe(false);
    expect(run(undone, 6).status).toBe('won');
  });

  it.each(SLING_LEVELS.map((l) => [l.id, l] as const))('%s is shown again exactly, with every pull', (id, l) => {
    const g = new Attempt(l);
    const todoList = [...SOLUTIONS[id]];
    for (let i = 0; i < 3000 && g.status !== 'won'; i++) {
      const next = todoList[0];
      if (next?.pull) {
        const n = next.pull.sling ?? 0;
        if (g.slings!.isCalm(n)) {
          expect(g.shoot({ sling: n, to: next.pull.to })).toBe(true);
          todoList.shift();
        }
      } else if (next) {
        expect(g.drawShape(next.points)).toBe(true);
        for (const p of next.pins ?? []) g.tapPin(p);
        todoList.shift();
      }
      g.step();
    }
    expect(g.status).toBe('won');
    const again = new Playback(g);
    let [pulls, held] = [0, false];
    for (let i = 0; i < 20_000 && again.status !== 'won'; i++) {
      again.step();
      if (again.pull && !held) pulls++;
      held = again.pull !== null;
    }
    expect(again.status).toBe('won');
    expect(again.steps).toBe(g.steps);
    expect(pulls).toBe(SOLUTIONS[id].filter((s) => s.pull).length);
    // Nobody can meddle with it.
    expect(again.beginPull()).toBe(false);
  });

  it('leaves a mark to go by after a restart', () => {
    const g = new Attempt(level);
    g.drawShape(SOLUTIONS[level.id][0].points);
    g.shoot({ sling: 0, to: [1.4, 1] });
    const marks = marksOf(g);
    expect(marks.map((m) => Boolean(m.pull))).toEqual([false, true]);
    expect(marks[1].pull).toEqual({ from: pouch(g), to: [1.4, 1] });
    expect(ghostAfterRestart([], g)).toHaveLength(2);
    expect(ghostAfterUndo([], g)).toEqual(marks);
    expect(alike(marks[1], { ...marks[1], pull: { from: pouch(g), to: [1.5, 1.1] } })).toBe(true);
    expect(alike(marks[1], { ...marks[1], pull: { from: pouch(g), to: [2, 0.5] } })).toBe(false);
    expect(alike(marks[0], marks[1])).toBe(false);
  });
});

describe('hints', () => {
  it('say when to draw, and when to pull and where to', () => {
    const level = byId('sling-relay');
    const plan = planOf(level, SOLUTIONS[level.id]);
    const g = new Attempt(level);
    expect(todo(plan, g)).toEqual({ type: 'draw', at: 0 });
    g.drawShape(plan[0].points);
    expect(todo(plan, g)).toEqual({ type: 'pull', at: 1 });
    expect(sayWhere(level, plan, { type: 'pull', at: 1 })).toMatch(/pull/i);
    expect(WAIT_TO_PULL).toMatch(/wait/);
    g.shoot({ sling: 0, to: [2.6, 0.5] });
    // Shot somewhere else, she can't be told how to go on from there.
    expect(todo(plan, g).type).toBe('restart');
  });

  it('want everything else in place before a shot', () => {
    const level = byId('sling-relay');
    const plan = planOf(level, SOLUTIONS[level.id]);
    const g = new Attempt(level);
    g.shoot({ sling: 0, to: plan[1].pull!.to });
    expect(todo(plan, g).type).toBe('restart');
  });
});

describe('levels with a slingshot', () => {
  it('can be won without drawing, for all three stars', () => {
    const { game } = replay(byId('sling-take-flight'), SOLUTIONS['sling-take-flight']);
    expect(game.drawn).toHaveLength(0);
    expect(game.result()).toMatchObject({ stars: 3, shapes: 0 });
  });

  it.each(SLING_LEVELS.map((l) => [l.id, l] as const))('%s is not won without letting go', (id, level) => {
    expect(replay(level, SOLUTIONS[id].filter((s) => !s.pull)).game.status).not.toBe('won');
  });

  it('come out of a link as they went in, and only where a box stands still', () => {
    const level = bare([sling({ angle: 20 }), thing('hen', 0.45, { skin: 'hen' })], { id: 'my:0', win: [{ type: 'touch', a: 'hen', b: 'rightWall' }] });
    const clean = cleanLevel(level)!;
    expect(clean.pieces[0]).toMatchObject({ sling: 12, angle: 20 });
    expect(decodeLevel(encodeLevel(clean))).toMatchObject({ level: { pieces: [{ sling: 12 }, {}] } });
  });

  it('are described for those who can\u2019t see them', () => {
    expect(describeSlings(board([sling()]).slings!)).toBe('A slingshot with its pouch at 3 metres across and 1.5 up. Press on the pouch with something in it, pull back and let go.');
  });
});

describe('free play', () => {
  it('has a slingshot that works, on a board that changes meanwhile', () => {
    const level = { ...bare([sling(), thing('hen', 0.45, { y: 1.5, skin: 'hen' })]), id: 'free', free: true };
    const g = FreeGame.from({ level, lines: [] });
    g.beginPull(pouch(g));
    g.pull = back(g, FULL);
    const next = g.changed({ now: g.level, next: { ...g.level, pieces: [...g.level.pieces, box('bale', 0.9, 0.9, { x: 8, y: 0.45 })] } });
    expect(next.pull).toEqual(back(g, FULL));
    expect(next.endPull()).toBe(true);
    run(next, 0.05);
    // Still on her way out of the pouch, on the next board as well.
    const last = next.changed({ now: next.level, next: { ...next.level, pieces: next.level.pieces.slice(0, 2) } });
    const twin = next;
    run(last, 0.3);
    run(twin, 0.3);
    expect(at(last, 'hen')[0]).toBeCloseTo(at(twin, 'hen')[0], 3);
    expect(at(last, 'hen')[1]).toBeCloseTo(at(twin, 'hen')[1], 3);
    expect(last.slings!.count).toBe(1);
  });
});
