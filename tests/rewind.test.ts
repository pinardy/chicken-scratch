import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { Playback } from '../src/game/playback';
import { BACK, REACH, TRIP_TIME, describeRewinds } from '../src/game/rewind';
import { rewind } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { tumble } from './jumble';
import { stateOf } from './stateOf';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...extra });
const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });
const wall = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => box(id, x, y, w, h, { fixed: true, ...extra });
/** Down this she rolls for about a second, and then falls three and a half metres. */
const ramp = [wall('ramp', 2, 6, 3, 0.3, { angle: -15 }), hen(1.1, 6.9)];
/** Where she falls: she soon comes to rest in there. */
const pit = [wall('pitLeft', 4, 1, 0.3, 2), wall('pitRight', 7, 1.5, 0.3, 3)];
/** So long that she is rolling for five seconds. */
const long = [wall('ramp', 5, 6, 9.8, 0.3, { angle: -4 }), hen(0.6, 6.92)];

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, rewinds: 3, par: { time: 9, shapes: 1 }, ...extra,
});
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
const at = (g: Game, id = 'hen'): Vec => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
/** Everything there is to say about how it moves. */
const how = (g: Game, id = 'hen') => {
  const b = g.body(id)!;
  return [...at(g, id), b.getAngle(), b.getLinearVelocity().x, b.getLinearVelocity().y, b.getAngularVelocity()];
};
const near = ([x, y]: Vec, [u, v]: Vec, by = 0.03) => expect(Math.hypot(x - u, y - v)).toBeLessThan(by);

describe('a rewind', () => {
  it('sends a thing three seconds back: to where it was, turned as it was and as fast as it was', () => {
    const g = going(yard(long));
    run(g, 1.6);
    const then = how(g);
    run(g, BACK);
    expect(at(g)[0] - then[0]).toBeGreaterThan(1);
    expect(g.rewind(at(g))).toBe(true);
    how(g).forEach((v, i) => expect(v).toBeCloseTo(then[i], 9));
    expect([g.rewinds!.left, g.rewinds!.count.sentBack]).toEqual([2, 1]);
  });

  it('does not touch anything else', () => {
    const g = going(yard([...long, box('bale', 3, 12, 1, 0.6)]), 1);
    let bale = how(g, 'bale');
    run(g, 1);
    bale = how(g, 'bale');
    expect(g.rewind(at(g))).toBe(true);
    expect(how(g, 'bale')).toEqual(bale);
  });

  it('has it do the same again, unless something has changed', () => {
    const g = going(yard(ramp));
    const first: number[][] = [];
    run(g, 2.5, () => first.push(how(g)));
    expect(g.rewind(at(g))).toBe(true);
    const second: number[][] = [];
    run(g, 2.5, () => second.push(how(g)));
    near(second[140] as unknown as Vec, first[140] as unknown as Vec, 0.02);
    // With something in the way it doesn't.
    expect(g.rewind(at(g))).toBe(true);
    expect(g.drawShape([[1.85, 6.5], [1.85, 7.4]])).toBe(true);
    run(g, 2.5);
    expect(Math.hypot(at(g)[0] - first[149][0], at(g)[1] - first[149][1])).toBeGreaterThan(0.3);
  });

  it('goes back to where it began if it has not been on its way for that long', () => {
    const g = going(yard(ramp), 1.2);
    expect(at(g)[0]).toBeGreaterThan(2);
    expect(g.rewind(at(g))).toBe(true);
    near(at(g), [1.1, 6.9], 1e-9);
    expect(g.body('hen')!.getLinearVelocity().length()).toBe(0);
  });

  it('leaves out the time that it lay still, so there is no hurry', () => {
    const level = yard([...ramp, ...pit]);
    const [soon, late] = [going(level, 7), going(level, 40)];
    for (const g of [soon, late]) expect(g.rewind(at(g))).toBe(true);
    near(at(late), at(soon), 0.05);
    expect(at(late)[1]).toBeGreaterThan(5.5);
  });

  it('goes on from there the second time, further back', () => {
    const g = going(yard(long));
    run(g, 1.6);
    const early = at(g);
    run(g, BACK);
    expect(g.rewind(at(g))).toBe(true);
    near(at(g), early, 1e-6);
    expect(g.rewind(at(g))).toBe(true);
    near(at(g), [0.6, 6.92], 1e-6);
  });

  it('works for what was drawn too, back to where it was drawn', () => {
    const g = new Game(yard([hen(8, 0.45)]));
    expect(g.drawShape([[2, 9], [3.5, 9.2]])).toBe(true);
    const line = g.drawn[0].body;
    const { x, y } = line.getPosition();
    run(g, 2);
    const c = line.getWorldCenter();
    expect(c.y).toBeLessThan(1);
    expect(g.rewind([c.x, c.y])).toBe(true);
    near([line.getPosition().x, line.getPosition().y], [x, y], 1e-9);
    expect(line.getAngle()).toBe(0);
  });

  it('leaves what has become of it: she stays small', () => {
    const g = going(yard([...ramp, wall('patch', 4.6, 0.4, 3, 0.8, { mushroom: 'shrink' })]), 3);
    const r = () => g.body('hen')!.getFixtureList()!.getShape().getRadius();
    expect(r()).toBeLessThan(0.3);
    expect(g.rewind(at(g))).toBe(true);
    expect(at(g)[1]).toBeGreaterThan(6);
    expect(r()).toBeLessThan(0.3);
  });

  it('is good for as many goes as the level says, and needs something that has moved', () => {
    const g = new Game(yard(ramp, { rewinds: 1 }));
    expect(g.rewind([1.1, 6.9])).toBe(false);
    g.drawShape([[9.8, 0.2]]);
    expect(g.rewind([1.1, 6.9])).toBe(false);
    run(g, 1);
    expect(g.rewind([8, 12])).toBe(false);
    expect(g.rewind(at(g))).toBe(true);
    run(g, 1);
    expect(g.rewind(at(g))).toBe(false);
    expect(new Game(yard(ramp, { rewinds: undefined })).rewinds).toBe(null);
  });

  it('does nothing to what only settled where it stood', () => {
    const g = going(yard([hen(3, 0.46), ...[0, 1].map((i) => box(`b${i}`, 6, 0.36 + i * 0.72, 1.2, 0.7))]), 3);
    expect([...g.rewinds!.candidates()].map((t) => ('def' in t ? t.def.id : 'line'))).toEqual([]);
    expect(g.rewind(at(g))).toBe(false);
    expect(g.rewinds!.left).toBe(3);
  });

  it('forgives a tap a little beside it, and takes the nearest', () => {
    const g = going(yard([...ramp, box('bale', 6, 9, 1, 0.6)]), 1.1);
    const [x, y] = at(g, 'bale');
    expect(g.rewind([x + 0.5 + REACH + 0.1, y])).toBe(false);
    expect(g.rewind([x + 0.5 + REACH - 0.05, y])).toBe(true);
    near(at(g, 'bale'), [6, 9], 1e-9);
  });
});

describe('where its old place is taken', () => {
  it('it goes right beside that, and not into it', () => {
    const g = going(yard(ramp), 2);
    expect(g.drawShape([[1.05, 6.6], [1.05, 7]])).toBe(true);
    run(g, 0.05);
    expect(g.rewind(at(g))).toBe(true);
    const gap = Math.hypot(at(g)[0] - 1.1, at(g)[1] - 6.9);
    expect(gap).toBeGreaterThan(0.1);
    expect(gap).toBeLessThan(0.55);
    let most = 0;
    run(g, 0.2, () => (most = Math.max(most, g.body('hen')!.getLinearVelocity().length())));
    expect(most).toBeLessThan(3);
  });

  it('nothing happens if there is no room near it, and the rewind is not used up', () => {
    const slot = [wall('l', 1.3, 6, 0.3, 4), wall('r', 2.7, 6, 0.3, 4)];
    const plug = [wall('button', 2, 0.2, 2, 0.4, { button: { opens: 'plug', load: 2.5, stays: true } }), wall('plug', 5, 6, 1, 3, { gate: { to: [2, 6] } })];
    const a = new Attempt(yard([...slot, ...plug, hen(2, 6)]));
    a.drawShape([[9.8, 0.2]]);
    run(a, 5);
    near(at(a, 'plug'), [2, 6]);
    const before = stateOf(a);
    expect(a.rewinds!.aim(at(a))).not.toBe(null);
    expect(a.rewind(at(a))).toBe(false);
    expect(stateOf(a)).toEqual(before);
    expect(a.inputs.length).toBe(1);
    expect(a.rewinds!.left).toBe(3);
  });
});

describe('what cannot be sent back', () => {
  const ids = (g: Game) => [...g.rewinds!.candidates()].map((t) => ('def' in t ? t.def.id : 'line'));

  it('is nailed down, hinged, or goes where it likes', () => {
    const g = going(yard([wall('shelf', 2, 3, 2, 0.3), box('plank', 5, 3, 3, 0.2, { pivot: [5.3, 3] }), hen(2, 8, { walks: 1 }), box('bale', 8, 6, 1, 0.6)]), 1);
    expect(ids(g)).toEqual(['bale']);
  });

  it('is a rope, and a line with a pin', () => {
    const g = new Game(yard([hen(8, 6)], { inks: ['rope', 'normal'] }));
    g.inkPick = 'rope';
    expect(g.drawShape([[2, 9], [4, 9.5]])).toBe(true);
    run(g, 1.5);
    expect(ids(g)).toEqual(['hen']);
  });

  it('is held by a whistle, until that lets go', () => {
    const g = going(yard([hen(3, 9)], { whistles: 1 }), 0.8);
    expect(g.whistle(at(g))).toBe(true);
    run(g, 0.3);
    expect(ids(g)).toEqual([]);
    expect(g.rewind(at(g))).toBe(false);
    run(g, 6);
    expect(g.rewind(at(g))).toBe(true);
  });
});

describe('what goes by where things are', () => {
  it('a button comes up again when the weight on it goes back, and is pressed once more', () => {
    const button = wall('button', 4.6, 0.2, 3, 0.4, { button: { opens: 'gate', load: 2.5 } });
    const g = going(yard([...ramp, wall('stop', 6.3, 0.9, 0.3, 1.8), wall('stop2', 2.9, 0.9, 0.3, 1.8), button, wall('gate', 9, 3, 0.3, 2, { gate: { to: [9, 6] } })]), 6);
    const gate = () => at(g, 'gate')[1];
    expect(gate()).toBeCloseTo(6, 1);
    expect(g.rewind(at(g))).toBe(true);
    let low = Infinity;
    run(g, 6, () => (low = Math.min(low, gate())));
    expect(low).toBeLessThan(5.8);
    expect(gate()).toBeCloseTo(6, 1);
  });

  it('a goal that was met a moment ago is not met any more', () => {
    const g = going(yard(ramp, { win: [{ type: 'below', a: 'hen', y: 2 }], hold: 1 }), 2.9);
    expect(g.status).toBe('running');
    expect(at(g)[1]).toBeLessThan(2);
    expect(g.rewind(at(g))).toBe(true);
    run(g, 1);
    expect(g.status).toBe('running');
    run(g, 4);
    expect(g.status).toBe('won');
  });
});

describe('among the other parts', () => {
  it('goes back as far on a board with rope, where a step is made in three rounds', () => {
    const g = going(yard(long, { inks: ['normal', 'rope'] }), 1.6);
    const then = how(g);
    run(g, BACK);
    expect(g.rewind(at(g))).toBe(true);
    how(g).forEach((v, i) => expect(v).toBeCloseTo(then[i], 9));
  });

  it('brings back what has gone through a burrow', () => {
    const g = going(yard([...ramp, wall('hole', 5.9, 0.8, 3.4, 1.6, { burrow: { to: 'out' } }), wall('out', 8.5, 4, 1.8, 0.7, { burrow: {} })]), 4);
    const [x, y] = at(g);
    expect(x).toBeGreaterThan(7);
    expect(g.rewind([x, y])).toBe(true);
    expect(at(g)[0]).toBeLessThan(4);
    expect(at(g)[1]).toBeGreaterThan(5.5);
  });
});

describe('undo, replay and hints', () => {
  const play = (): Attempt => {
    const a = new Attempt(yard(long));
    a.drawShape([[9.8, 0.2]]);
    run(a, 4);
    expect(a.rewind(at(a))).toBe(true);
    run(a, 1);
    expect(a.rewind([8, 12])).toBe(false);
    expect(a.rewind(at(a))).toBe(true);
    run(a, 1);
    return a;
  };

  it('repeats them in a replay, to the last digit', () => {
    const a = play();
    expect(a.inputs.map((i) => i.type)).toEqual(['shape', 'rewind', 'rewind']);
    const b = new Playback(a);
    for (let i = 0; i < 3000 && b.steps < a.steps; i++) b.step();
    expect(b.inputs).toEqual(a.inputs);
    expect(how(b)).toEqual(how(a));
    expect(b.rewind()).toBe(false);
    expect(b.rewinds!.left).toBe(1);
  });

  it('takes one back, which is something else', () => {
    const a = play();
    const back = new Rewinder().undo(a)!;
    expect(back.inputs.map((i) => i.type)).toEqual(['shape', 'rewind']);
    expect(back.rewinds!.left).toBe(2);
  });

  it('names it in a hint as the next thing to do', () => {
    const level = yard(ramp);
    const plan = planOf(level, [{ at: 0, points: [[9.8, 0.2]] }, rewind(1, 2, 6.5)]);
    const a = new Attempt(level);
    a.drawShape([[9.8, 0.2]]);
    expect(todo(plan, a)).toMatchObject({ type: 'rewind', at: 1 });
  });
});

describe('the board', () => {
  it('comes to rest again, and nothing goes on moving for show', () => {
    const g = going(yard([...ramp, ...pit]), 2);
    expect(g.rewind(at(g))).toBe(true);
    expect(g.rewinds!.stirring).toBe(true);
    run(g, TRIP_TIME + 0.05);
    expect(g.rewinds!.stirring).toBe(false);
    run(g, 20);
    expect(g.isMoving()).toBe(false);
  });

  it('plays the same with someone looking at what could go back', () => {
    const play = (look: boolean) => {
      const g = going(yard([...ramp, box('bale', 6, 9, 1, 0.6)]));
      run(g, 3, () => {
        if (!look) return;
        g.rewinds!.inHand = true;
        for (const t of g.rewinds!.candidates()) {
          g.rewinds!.plan(t);
          g.rewinds!.wayOf(t.body, 6);
          g.rewinds!.spotOn(t);
        }
      });
      g.rewinds!.inHand = false;
      return stateOf(g);
    };
    expect(play(true)).toEqual(play(false));
  });

  it('stays in one piece whatever is sent back', () => {
    for (const seed of [3, 8, 13, 18, 23]) expect(tumble(seed, 6)).toBe(tumble(seed, 6));
  });

  it('keeps the past of forty things for next to nothing', () => {
    const pile = Array.from({ length: 40 }, (_, i) => box(`b${i}`, 1 + (i % 8), 2 + Math.floor(i / 8) * 1.2, 0.5, 0.5));
    const watch = stopwatch();
    const plain = stopwatch();
    for (let n = 0; n < 3; n++) {
      const [g, without] = [going(yard(pile, { rewinds: 9 })), going(yard(pile, { rewinds: undefined }))];
      watch.time(() => run(g, 3));
      plain.time(() => run(without, 3));
    }
    // Over 180 steps.
    expect(watch.best - plain.best).toBeLessThan(18);
  });

  it('says how it works', () => {
    expect(describeRewinds(1)).toContain('once');
    expect(describeRewinds(2)).toContain('2 times');
  });
});
