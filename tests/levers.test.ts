import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { canLever, canStop, describeLevers, readLever } from '../src/game/levers';
import { Playback } from '../src/game/playback';
import { flip } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { tumble } from './jumble';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });
const fixed = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}) => box(id, x, y, w, h, { fixed: true, ...extra });
const hen = (x: number, y: number, id = 'hen'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const iron = (x: number, y: number, id = 'iron'): PieceDef => ({ id, shape: { kind: 'ball', r: 0.3 }, x, y, metal: true });
const lever = (to: string[], more: { off?: string[]; id?: string; x?: number; y?: number } = {}): PieceDef =>
  fixed(more.id ?? 'lever', more.x ?? 9, more.y ?? 11, 0.8, 1, { lever: { to, ...(more.off && { off: more.off }) } });
const gate = (x = 5, y = 1, more: Partial<PieceDef> = {}) => fixed('gate', x, y, 0.4, 2, { gate: { to: [x, y + 2] }, ...more });

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, par: { time: 9, shapes: 1 }, ...extra,
});
const AT: [number, number] = [9, 11];
const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step();
    each?.();
  }
};
/** Set going by a dot in a corner, where it is in nobody's way. */
const going = (level: LevelDef, seconds = 0): Game => {
  const g = new Game(level);
  expect(g.drawShape([[9.8, 0.2]])).toBe(true);
  run(g, seconds);
  return g;
};
const at = (g: Game, id: string) => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};

describe('a lever', () => {
  it('sends a gate to its other end, and back', () => {
    const g = going(yard([gate(), lever(['gate'])]), 1);
    expect(at(g, 'gate')[1]).toBeCloseTo(1);
    expect(g.flip(AT)).toBe(true);
    run(g, 2);
    expect(at(g, 'gate')[1]).toBeCloseTo(3);
    g.flip(AT);
    run(g, 2);
    expect(at(g, 'gate')[1]).toBeCloseTo(1);
  });

  it('opens one gate as it shuts the other', () => {
    const g = going(yard([gate(), fixed('door', 2, 4, 0.4, 2, { gate: { to: [2, 2] } }), lever(['gate', 'door'])]));
    g.flip(AT);
    run(g, 2);
    expect([at(g, 'gate')[1], at(g, 'door')[1]]).toEqual([expect.closeTo(3), expect.closeTo(2)]);
  });

  it('turns a belt round', () => {
    const g = going(yard([fixed('belt', 5, 1, 9, 0.5, { belt: 1 }), hen(5, 1.7), lever(['belt'])]), 1);
    const there = at(g, 'hen')[0];
    expect(there).toBeGreaterThan(5.5);
    g.flip(AT);
    run(g, 2);
    expect(at(g, 'hen')[0]).toBeLessThan(there - 0.8);
  });

  const blown = (off: boolean, flips: number) => {
    const g = going(yard([fixed('fan', 0.5, 0.8, 0.7, 1.6, { wind: { reach: 9, push: 14 } }), hen(3, 0.45), lever(['fan'], off ? { off: ['fan'] } : {})]));
    for (let i = 0; i < flips; i++) g.flip(AT);
    run(g, 1.5);
    return at(g, 'hen')[0] - 3;
  };
  it('stops a fan, and starts one that stood still', () => {
    expect(blown(false, 0)).toBeGreaterThan(1);
    expect(blown(false, 1)).toBeLessThan(0.1);
    expect(blown(true, 0)).toBeLessThan(0.1);
    expect(blown(true, 1)).toBeGreaterThan(1);
    expect(blown(false, 2)).toBeGreaterThan(1);
  });

  it('wakes what lay still when a fan or a magnet comes on', () => {
    for (const [it, what] of [
      [fixed('it', 0.5, 0.8, 0.7, 1.6, { wind: { reach: 9, push: 14 } }), hen(3, 0.45, 'loose')],
      [fixed('it', 0.6, 0.5, 1, 1, { magnet: { reach: 5, pull: 30 } }), iron(3, 0.3, 'loose')],
    ] as const) {
      const g = going(yard([it, what, lever(['it'], { off: ['it'] })]), 6);
      expect(Math.abs(at(g, 'loose')[0] - 3)).toBeLessThan(0.01);
      g.flip(AT);
      run(g, 1);
      expect(Math.abs(at(g, 'loose')[0] - 3)).toBeGreaterThan(0.3);
    }
  });

  it('holds a pair of lifts where it is, and lets go of it', () => {
    const pair = [box('a', 2.5, 6, 2, 0.25, { density: 0.5, lift: { top: 11, to: 'b' } }), box('b', 7, 6, 2, 0.25, { density: 0.5, lift: { top: 11, to: 'a' } }), { ...iron(2.5, 6.5), density: 3 }];
    const g = going(yard([...pair, lever(['a'], { off: ['a'] })]), 3);
    expect(at(g, 'a')[1]).toBeCloseTo(6, 1);
    g.flip(AT);
    run(g, 2);
    expect(at(g, 'a')[1]).toBeLessThan(5);
    expect(at(g, 'b')[1]).toBeGreaterThan(7);
    g.flip(AT);
    run(g, 0.3);
    const [, held] = at(g, 'b');
    run(g, 2);
    expect(at(g, 'b')[1]).toBeCloseTo(held, 1);
  });

  it('stops a windmill and a motor, and shuts a silo', () => {
    const turns = (p: PieceDef, off: boolean) => {
      const g = going(yard([p, lever([p.id], off ? { off: [p.id] } : {})]), 2);
      return Math.abs(g.body(p.id)!.getAngle());
    };
    const mill: PieceDef = { id: 'm', shape: { kind: 'mill', r: 1.2, sails: 4 }, x: 5, y: 7, turn: 60 };
    expect([turns(mill, false) > 1, turns(mill, true) < 0.05]).toEqual([true, true]);
    const grains = (off: boolean) => {
      const g = going(yard([fixed('s', 5, 8, 1.4, 1.6, { silo: { grains: 20, every: 0.15 } }), lever(['s'], off ? { off: ['s'] } : {})]), 2);
      return g.silos!.grains.length;
    };
    expect([grains(false) > 3, grains(true)]).toEqual([true, 0]);
  });

  it('needs power as well for what is wired: neither is enough by itself', () => {
    const fan = fixed('fan', 0.5, 0.8, 0.7, 1.6, { wind: { reach: 9, push: 14 }, wired: true });
    const pushed = (power: boolean, flips: number) => {
      const g = going(yard([fan, hen(3, 0.45), fixed('battery', 0.5, power ? 1.96 : 9, 0.7, 0.7, { battery: true }), lever(['fan'], { off: ['fan'] })]), 0.5);
      for (let i = 0; i < flips; i++) g.flip(AT);
      run(g, 1.5);
      expect(g.check({ type: 'powered', a: 'fan' })).toBe(power);
      return at(g, 'hen')[0] > 3.5;
    };
    expect([pushed(true, 0), pushed(true, 1), pushed(false, 1), pushed(true, 2)]).toEqual([false, true, false, false]);
  });

  it('makes what a button does the other way round', () => {
    const pieces = [gate(), fixed('button', 2, 0.15, 1.4, 0.3, { button: { opens: 'gate', load: 0.5 } }), { ...iron(2, 0.7), density: 3 }, lever(['gate'])];
    const g = going(yard(pieces), 3);
    expect(at(g, 'gate')[1]).toBeCloseTo(3);
    g.flip(AT);
    run(g, 2);
    expect(at(g, 'gate')[1]).toBeCloseTo(1);
  });

  it('is cancelled by another for the same thing', () => {
    const g = going(yard([gate(), lever(['gate']), lever(['gate'], { id: 'other', x: 7 })]));
    g.flip(AT);
    run(g, 2);
    expect(at(g, 'gate')[1]).toBeCloseTo(3);
    expect(g.flip([7, 11])).toBe(true);
    run(g, 2);
    expect(at(g, 'gate')[1]).toBeCloseTo(1);
  });

  it('doesn\u2019t let a gate crush somebody', () => {
    const g = going(yard([fixed('gate', 5, 3.5, 1.4, 1, { gate: { to: [5, 0.7] } }), hen(5, 0.45), lever(['gate'])]));
    g.flip(AT);
    run(g, 2);
    expect(at(g, 'gate')[1]).toBeGreaterThan(1.3);
    expect(at(g, 'hen')[1]).toBeCloseTo(0.45, 1);
  });

  it('is flipped by nothing but the player', () => {
    const g = going(yard([gate(), { ...iron(9, 13), density: 5 }, hen(8.2, 12.5), lever(['gate'])]), 4);
    expect([at(g, 'gate')[1], g.levers!.count.leverFlips]).toEqual([expect.closeTo(1), 0]);
  });
});

describe('a flip', () => {
  const level = yard([gate(), lever(['gate'])], { flips: 2 });

  it('can be made as often as the level says, all levers together, or without end', () => {
    const g = going(level);
    expect([g.flip(AT), g.flip(AT), g.flip(AT), g.levers!.left]).toEqual([true, true, false, 0]);
    const free = going({ ...level, flips: undefined });
    for (let i = 0; i < 50; i++) expect(free.flip(AT)).toBe(true);
    const two = going(yard([gate(), lever(['gate']), lever(['gate'], { id: 'b', x: 7 })], { flips: 1 }));
    expect([two.flip([7, 11]), two.flip(AT)]).toEqual([true, false]);
  });

  it('has to be at a lever, and costs nothing if it is not', () => {
    const g = going(level);
    expect([g.flip([5, 5]), g.flip([9, 9.8]), g.levers!.left]).toEqual([false, false, 2]);
    expect(g.flip([9.4, 11.6])).toBe(true);
  });

  it('can be made before the first shape: it starts nothing, and a gate is at its other end at once', () => {
    const g = new Game(level);
    expect(g.flip(AT)).toBe(true);
    expect([g.status, at(g, 'gate')[1]]).toEqual(['ready', expect.closeTo(3)]);
    run(g, 1);
    expect([g.status, g.time]).toEqual(['ready', 0]);
    g.flip(AT);
    expect(at(g, 'gate')[1]).toBeCloseTo(1);
  });

  it('leaves a gate where it is until the start if somebody is on it or in its way', () => {
    for (const [from, to, y] of [[3, 1, 1.5], [1, 3, 1.95], [3, 1, 3.95]]) {
      const g = new Game(yard([fixed('gate', 5, from, 2, 1, { gate: { to: [5, to] } }), hen(5, y), lever(['gate'])]));
      g.flip(AT);
      expect(at(g, 'gate')[1], `${from}`).toBeCloseTo(from);
    }
  });

  it('comes to nothing once it is over', () => {
    const g = going({ ...level, win: [{ type: 'below', a: 'lever', y: 99 }], hold: 0 }, 1);
    expect([g.status, g.flip(AT)]).toEqual(['won', false]);
  });

  it('keeps the board from being called still right after it', () => {
    const g = going(yard([gate(), fixed('fan', 0.5, 5, 0.7, 1, { wind: { reach: 3, push: 9 } }), lever(['fan'])]), 4);
    expect(g.levers!.busy).toBe(false);
    g.flip(AT);
    expect(g.levers!.busy).toBe(true);
    run(g, 0.3);
    expect(g.levers!.busy).toBe(false);
  });

  const played = () => {
    const g = new Attempt(yard([gate(3), fixed('belt', 5, 5, 6, 0.5, { belt: 1 }), hen(5, 5.7), lever(['gate', 'belt'])], { flips: 4 }));
    g.flip(AT);
    g.drawShape([[1, 9], [2, 9]]);
    run(g, 0.7);
    g.flip(AT);
    run(g, 0.9);
    return g;
  };
  const state = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

  it('can be taken back', () => {
    const g = played();
    const one = new Rewinder().undo(g)!;
    expect([one.levers!.left, one.inputs.map((i) => i.type), one.levers!.levers[0].over]).toEqual([3, ['flip', 'shape'], true]);
    const none = new Rewinder().undo(new Rewinder().undo(one)!)!;
    expect([none.levers!.left, none.status, at(none, 'gate')[1]]).toEqual([4, 'ready', 1]);
  });

  it('is played again just as it was', () => {
    const g = played();
    const heard: string[] = [];
    const p = new Playback(g, (what) => heard.push(what));
    for (let i = 0; i < 400 && p.steps < g.steps; i++) p.step();
    expect(state(p)).toEqual(state(g));
    expect(heard.filter((w) => w === 'flip')).toHaveLength(2);
  });

  it('can be written in a solution', () => {
    const l = yard([gate(5, 1), hen(3, 0.45), lever(['gate'])], { win: [{ type: 'above', a: 'gate', y: 2.9 }], hold: 0 });
    expect(replay(l, [{ at: 0, points: [[9.8, 0.2]] }, flip(1, ...AT)], 5).game.status).toBe('won');
    expect(replay(l, [{ at: 0, points: [[9.8, 0.2]] }], 5).game.status).toBe('running');
  });
});

describe('levers', () => {
  it('can move these', () => {
    const gear: Partial<PieceDef> = { hub: { turn: 30 } };
    expect([gate(), box('a', 1, 1, 1, 1, { belt: 1 }), box('a', 1, 1, 1, 1, { wind: { reach: 1, push: 1 } }), box('a', 1, 1, 1, 1, { lift: { top: 9, to: 'b' } }), box('a', 1, 1, 1, 1, gear), hen(1, 1)].map((p) => [canLever(p), canStop(p)])).toEqual([
      [true, false], [true, false], [true, true], [true, true], [true, true], [false, false],
    ]);
  });

  it('are told about', () => {
    const g = new Game(yard([gate(), fixed('fan', 0.5, 5, 0.7, 1, { wind: { reach: 3, push: 9 } }), lever(['gate', 'fan'])]));
    expect(describeLevers(g.levers!)).toContain('a lever for a gate and a fan');
    g.flip(AT);
    expect(readLever(g.levers!, g.levers!.levers[0].piece)).toBe('The gate goes to its other end, the fan stops.');
  });

  it('change nothing as long as they are left alone, apart from being in the way', () => {
    const pieces = [gate(3), fixed('belt', 5, 5, 6, 0.5, { belt: 1 }), hen(5, 5.7), fixed('fan', 0.5, 0.8, 0.7, 1.6, { wind: { reach: 9, push: 9 } }), iron(6, 1)];
    const end = (more: PieceDef[]) => {
      const g = going(yard([...pieces, ...more]), 4);
      return pieces.map((p) => at(g, p.id));
    };
    expect(end([lever(['gate', 'belt', 'fan'])])).toEqual(end([fixed('post', 9, 11, 0.8, 1)]));
  });

  it('get along with everything else, the same every time', () => {
    for (const seed of [3, 8, 23]) expect(tumble(seed, 5)).toBe(tumble(seed, 5));
  });

  it('cost next to nothing', () => {
    const many = Array.from({ length: 6 }, (_, i) => fixed(`g${i}`, 1 + i, 3, 0.3, 1, { gate: { to: [1 + i, 5] } }));
    const g = going(yard([...many, ...[0, 1, 2, 3].map((i) => lever(many.map((m) => m.id), { id: `l${i}`, x: 1.5 + 2 * i }))]));
    const watch = stopwatch();
    let n = 0;
    for (let go = 0; go < 5; go++) watch.time(() => run(g, 20, () => void (n++ % 120 === 0 && g.flip([1.5, 11]))));
    expect(watch.best).toBeLessThan(120);
  });
});
