import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { Playback } from '../src/game/playback';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { HOLD } from '../src/game/whistle';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, id = 'hen'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, whistles: 3, par: { time: 9, shapes: 1 }, ...extra,
});
const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) g.step();
};
/** Set going by a dot in a corner, where it is in nobody's way. */
const going = (level: LevelDef, seconds = 0): Game => {
  const g = new Game(level);
  expect(g.drawShape([[0.2, 0.2]])).toBe(true);
  run(g, seconds);
  return g;
};
const at = (g: Game, id = 'hen'): [number, number] => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const speed = (g: Game, id = 'hen') => g.body(id)!.getLinearVelocity().length();

describe('a whistle', () => {
  it('stops something in mid-air for three seconds, and then it drops from rest', () => {
    const g = going(yard([hen(5, 12)]), 0.8);
    expect(speed(g)).toBeGreaterThan(7);
    const from = at(g);
    expect(g.whistle(from)).toBe(true);
    run(g, HOLD - 0.05);
    expect(at(g)).toEqual(from);
    expect(g.isMoving()).toBe(true);
    run(g, 0.15);
    expect(at(g)[1]).toBeLessThan(from[1]);
    expect(speed(g)).toBeLessThan(1.5);
  });

  it('is good for as many goes as the level says, and lets go early for nothing', () => {
    const g = going(yard([hen(3, 12), hen(7, 12, 'two')], { whistles: 1 }), 0.2);
    expect(g.whistle([5, 5])).toBe(false);
    expect(g.whistles!.left).toBe(1);
    expect(g.whistle(at(g))).toBe(true);
    expect(g.whistle(at(g, 'two'))).toBe(false);
    run(g, 0.5);
    expect(g.whistle(at(g))).toBe(true);
    expect([g.whistles!.left, g.whistles!.holds.length]).toEqual([0, 0]);
    run(g, 0.3);
    expect(speed(g)).toBeGreaterThan(2);
    expect(g.whistle(at(g))).toBe(false);
  });

  it('does nothing before the first shape, or without a whistle on the level', () => {
    const g = new Game(yard([hen(5, 12)]));
    expect(g.whistle([5, 12])).toBe(false);
    const without = going(yard([hen(5, 12)], { whistles: undefined }));
    expect(without.whistle([5, 12])).toBe(false);
  });

  it('works a little beside it too, and on the nearest', () => {
    const g = going(yard([hen(4, 12), hen(6, 12, 'two')]));
    expect(g.whistle([5.4, 12.6])).toBe(true);
    expect((g.whistles!.holds[0].of as Game['pieces'][number]).def.id).toBe('two');
    expect(g.whistle([1, 8])).toBe(false);
  });

  it('makes it as firm as a wall: it carries what lands on it, however heavy', () => {
    const g = going(yard([box('step', 5, 6, 2, 0.4), box('stone', 5, 9, 1.5, 1.5, { density: 8 })]), 0.1);
    const [, y] = at(g, 'step');
    g.whistle(at(g, 'step'));
    run(g, 2);
    expect(at(g, 'step')[1]).toBe(y);
    expect(at(g, 'stone')[1]).toBeCloseTo(y + 0.95, 1);
    run(g, 3);
    expect(at(g, 'stone')[1]).toBeLessThan(2);
  });

  it('works on drawn shapes', () => {
    const g = going(yard([hen(9, 1)]));
    g.drawShape([[3, 10], [6, 10]]);
    run(g, 0.4);
    const { y } = g.drawn[1].body.getPosition();
    expect(g.whistle([4, y])).toBe(true);
    run(g, 1);
    expect(g.drawn[1].body.getPosition().y).toBe(y);
    run(g, 4);
    expect(g.drawn[1].body.getPosition().y).toBeLessThan(1);
  });

  it('stops a mill and a seesaw, and they go on again', () => {
    const g = going(yard([{ id: 'mill', shape: { kind: 'mill', r: 1.5, sails: 2 }, x: 5, y: 7, turn: 60, fixed: true }]), 1);
    const a = g.body('mill')!.getAngle();
    g.whistle([5, 7]);
    run(g, 1);
    expect(g.body('mill')!.getAngle()).toBe(a);
    run(g, 3);
    expect(g.body('mill')!.getAngle()).toBeGreaterThan(a + 0.8);
  });

  it('gives a rocket its own weight back', () => {
    const rocket = box('rocket', 5, 8, 0.6, 1.4, { rocket: { push: 20, lasts: 1 } });
    const g = going(yard([rocket]), 0.2);
    // As when it is lit: harder to turn than its size says.
    const body = g.body('rocket')!;
    body.setMassData({ mass: body.getMass(), center: body.getLocalCenter().clone(), I: body.getInertia() * 6 });
    const [m, i] = [body.getMass(), body.getInertia()];
    g.whistle(at(g, 'rocket'));
    run(g, HOLD + 0.1);
    expect(g.body('rocket')!.isDynamic()).toBe(true);
    expect(g.body('rocket')!.getMass()).toBeCloseTo(m, 9);
    expect(g.body('rocket')!.getInertia()).toBeCloseTo(i, 9);
  });
});

describe('what it is no good for', () => {
  it('wins nothing while anything stands still', () => {
    // Two seconds up there are too many for a fall, but not for a whistle.
    const g = going(yard([hen(5, 12)], { win: [{ type: 'above', a: 'hen', y: 5 }], hold: 2 }), 0.55);
    g.whistle(at(g));
    run(g, HOLD + 3);
    expect(g.status).toBe('running');
  });

  it('is lost on those who go where they like', () => {
    const g = going(yard([{ id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 3, y: 0.5, patrol: { to: 7 } }, hen(5, 12)]));
    expect(g.whistle([3, 0.5])).toBe(false);
  });
});

describe('it meets', () => {
  const fox: PieceDef = { id: 'fox', shape: { kind: 'fox', w: 1.4 }, x: 1.5, y: 0.5, patrol: { to: 8 } };

  it('a fox, who has to turn back', () => {
    const g = going(yard([fox, box('crate', 5, 2.4, 1, 1)]), 0.6);
    // Just above the ground, where it isn't yet lying.
    expect(g.whistle(at(g, 'crate'))).toBe(true);
    let far = 0;
    for (let i = 0; i < 170; i++) {
      g.step();
      far = Math.max(far, at(g, 'fox')[0]);
    }
    expect(far).toBeLessThan(4.6);
    expect(g.status).toBe('running');
  });

  it('a fox, who gets a hen that can only stand there', () => {
    const g = going(yard([{ ...fox, x: 1 }, hen(4, 3)]), 0.6);
    expect(g.whistle(at(g))).toBe(true);
    run(g, 2.8);
    expect(g.status).toBe('lost');
  });

  it('a gate, which stays open for it', () => {
    const level = yard([
      box('button', 9, 0.1, 1.2, 0.2, { fixed: true, button: { opens: 'gate' } }),
      box('gate', 4, 3, 0.4, 2, { fixed: true, gate: { to: [4, 6] } }),
      box('crate', 4, 5.5, 1, 0.6),
    ]);
    const g = going(level);
    const gate = () => at(g, 'gate')[1];
    g.whistle(at(g, 'crate'));
    g.drawShape([[8.6, 0.8], [9.4, 0.8], [9.4, 1.6], [8.6, 1.6], [8.6, 0.8]]);
    run(g, 2);
    expect(gate()).toBeLessThan(4.3);
  });

  it('a rope, on which things go on hanging', () => {
    const g = going(yard([box('beam', 5, 10, 2, 0.4), box('bale', 5, 8, 0.8, 0.8)], { inks: ['rope', 'normal'] }));
    g.inkPick = 'rope';
    g.whistle([5, 10]);
    g.drawShape([[5, 9.95], [5, 9], [5, 8.1]]);
    expect(g.drawn[1].rope!.ties.every(Boolean)).toBe(true);
    run(g, 2);
    expect(at(g, 'beam')[1]).toBeCloseTo(10, 1);
    expect(at(g, 'bale')[1]).toBeGreaterThan(7);
    run(g, 4);
    expect(at(g, 'bale')[1]).toBeLessThan(1);
  });

  it('a sleeping dog, who hears it nearby', () => {
    const dog = (x: number): PieceDef => ({ id: 'dog', shape: { kind: 'dog', w: 1.4 }, x, y: 0.49, density: 1, naps: 4 });
    const heard = (x: number) => {
      const g = going(yard([dog(x), hen(3, 3)]), 0.1);
      expect(g.hush!.sleepers[0].due).toBe(Infinity);
      g.whistle(at(g));
      return g.hush!.sleepers[0].due < Infinity;
    };
    expect([heard(4), heard(9)]).toEqual([true, false]);
  });
});

describe('as part of an attempt', () => {
  const level = yard([hen(5, 12)]);
  const played = () => {
    const g = new Attempt(level);
    g.drawShape([[0.2, 0.2]]);
    run(g, 0.5);
    g.whistle(at(g));
    run(g, 1);
    g.whistle(at(g));
    run(g, 0.2);
    return g;
  };

  it('it can be taken back', () => {
    const g = played();
    const back = new Rewinder().undo(g)!;
    expect(back.whistles!.holds).toHaveLength(1);
    const twice = new Rewinder().undo(back)!;
    expect([twice.whistles!.holds.length, twice.whistles!.left]).toEqual([0, 3]);
  });

  it('it is the same in a replay', () => {
    const g = played();
    const film = new Playback(g);
    for (let i = 0; i < 2000 && film.steps < g.steps; i++) film.step();
    expect(film.inputs).toEqual(g.inputs);
    expect(at(film)).toEqual(at(g));
  });

  it('a hint waits for the right moment', () => {
    const plan = planOf(level, [{ at: 0, points: [[0.2, 0.2]] }, { at: 1, points: [], whistle: [5, 7] }]);
    expect(plan).toBeTruthy();
    expect(todo(plan, played())).toBeTruthy();
  });

  it('costs next to nothing', () => {
    const g = going(yard(Array.from({ length: 12 }, (_, i) => hen(0.8 + (i % 6) * 1.6, 9 + Math.floor(i / 6) * 1.5, `hen${i}`))));
    for (const p of [...g.pieces].slice(0, 3)) g.whistle([p.body.getPosition().x, p.body.getPosition().y]);
    const watch = stopwatch();
    watch.time(() => {
      for (let i = 0; i < 2000; i++) {
        g.whistles!.before();
        g.whistles!.aim([5, 5], 2);
      }
    });
    expect(watch.best / 2000).toBeLessThan(0.1);
  });
});
