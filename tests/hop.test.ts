import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { planOf, todo } from '../src/game/hints';
import { GRACE, HOP_HEIGHT, HOP_SPEED, REST, isHopper } from '../src/game/hop';
import { marksOf } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { hop } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { tumble } from './jumble';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, id = 'hen', extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...extra });
const box = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...extra });

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, hops: 3, par: { time: 9, shapes: 1 }, ...extra,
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
  expect(g.drawShape([[0.2, 0.2]])).toBe(true);
  run(g, seconds);
  return g;
};
const at = (g: Game, id = 'hen'): [number, number] => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
const vel = (g: Game, id = 'hen'): [number, number] => {
  const { x, y } = g.body(id)!.getLinearVelocity();
  return [x, y];
};
/** How high she gets above where she is now, and where she is by then. */
const top = (g: Game, seconds = 3, id = 'hen'): number => {
  const from = at(g, id)[1];
  let most = from;
  run(g, seconds, () => (most = Math.max(most, at(g, id)[1])));
  return most - from;
};

describe('a hop', () => {
  it('takes a hen who stands still 1.6 m up, and back to where she was', () => {
    const g = going(yard([hen(5, 0.45)]), 0.5);
    expect(g.hop(at(g))).toBe(true);
    expect(vel(g)[1]).toBeCloseTo(HOP_SPEED, 6);
    expect(top(g)).toBeGreaterThan(HOP_HEIGHT - 0.1);
    expect(top(g)).toBeLessThan(0.01);
    expect(at(g)[0]).toBeCloseTo(5, 3);
    expect(g.hops!.left).toBe(2);
  });

  it('lets her keep the speed she has sideways, so that she clears a gap', () => {
    const level = yard([box('near', 2, 2, 4, 0.3, { fixed: true }), box('far', 8, 2, 4, 0.3, { fixed: true }), hen(1, 2.6)]);
    const roll = (hops: boolean) => {
      const g = going(level);
      g.body('hen')!.setLinearVelocity({ x: 4.5, y: 0 });
      let sideways: number | null = null;
      run(g, 3, () => {
        if (hops && sideways === null && at(g)[0] > 3.4) {
          sideways = vel(g)[0];
          expect(sideways).toBeGreaterThan(1.5);
          expect(g.hop(at(g))).toBe(true);
        }
        if (sideways !== null && at(g)[1] > 3) expect(vel(g)[0]).toBeCloseTo(sideways, 6);
      });
      return at(g);
    };
    expect(roll(false)[1]).toBeLessThan(1);
    expect(roll(true)[1]).toBeGreaterThan(2.5);
    expect(roll(true)[0]).toBeGreaterThan(6);
  });

  it('needs something under her feet: none in mid-air, and no second one on the way up', () => {
    const g = going(yard([hen(5, 6)]), 0.3);
    expect(g.hop(at(g))).toBe(false);
    expect(g.hops!.left).toBe(3);
    run(g, 2);
    expect(g.hop(at(g))).toBe(true);
    run(g, 0.1);
    expect(g.hop(at(g))).toBe(false);
    run(g, REST);
    expect(g.hop(at(g))).toBe(false);
    run(g, 1.5);
    expect(g.hop(at(g))).toBe(true);
    expect(g.hops!.left).toBe(1);
  });

  it('still works a moment after she has left the ground, but not much later', () => {
    const after = (seconds: number) => {
      const g = going(yard([box('shelf', 3, 6, 4, 0.3, { fixed: true }), hen(3, 6.6)]), 0.3);
      // The ground is gone from under her.
      g.body('shelf')!.setActive(false);
      run(g, seconds);
      expect(at(g)[1]).toBeLessThan(6.6);
      return g.hop(at(g));
    };
    expect(after(GRACE - 0.02)).toBe(true);
    expect(after(GRACE + 0.05)).toBe(false);
  });

  it('takes her up just as fast whichever way she was going, and is not there for one who rises faster already', () => {
    for (const [was, hops] of [[-2, true], [0, true], [3, true], [7, false]] as const) {
      const g = going(yard([hen(5, 0.45)]), 0.5);
      g.body('hen')!.setLinearVelocity({ x: 1.5, y: was });
      expect(g.hop(at(g)), `at ${was} m/s`).toBe(hops);
      expect(vel(g)).toEqual([1.5, hops ? HOP_SPEED : was]);
      expect(g.hops!.left).toBe(hops ? 2 : 3);
    }
  });

  it('is not a push off a wall', () => {
    const g = going(yard([box('wall', 5, 5, 0.4, 10, { fixed: true }), hen(3, 6)]));
    g.body('hen')!.setLinearVelocity({ x: 8, y: 6 });
    let touched = false;
    run(g, 0.6, () => {
      if (touched || at(g)[0] < 4.3) return;
      touched = true;
      expect(g.hop(at(g))).toBe(false);
    });
    expect(touched).toBe(true);
  });

  it('is for hens only, and for the nearest one within reach', () => {
    const egg: PieceDef = { id: 'egg', shape: { kind: 'ball', r: 0.3 }, x: 2, y: 0.3, skin: 'egg' };
    const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.25 }, x: 3.5, y: 0.25, skin: 'chick' };
    const g = going(yard([egg, chick, hen(6, 0.45), hen(8, 0.45, 'two'), hen(9.3, 0.45, 'nailed', { fixed: true }), box('crate', 0.8, 0.5, 1, 1)]), 0.5);
    for (const id of ['egg', 'chick', 'nailed', 'crate']) expect(g.hop(at(g, id)), id).toBe(false);
    expect(g.hop([7.2, 1])).toBe(true);
    expect([vel(g)[1], vel(g, 'two')[1]]).toEqual([0, HOP_SPEED]);
    expect(g.hop([5, 0.45])).toBe(true);
    expect(g.hop([6, 3])).toBe(false);
    expect(isHopper(hen(1, 1, 'rooster', { rival: { speed: 1, to: 'corn' } }))).toBe(false);
  });

  it('is used up after as many as the level has, and is not there without `hops`', () => {
    const g = going(yard([hen(2, 0.45), hen(5, 0.45, 'two'), hen(8, 0.45, 'three')], { hops: 2 }), 0.5);
    expect(g.hop(at(g))).toBe(true);
    expect(g.hop(at(g, 'two'))).toBe(true);
    expect(g.hop(at(g, 'three'))).toBe(false);
    expect(g.hops!.left).toBe(0);
    const none = going(yard([hen(2, 0.45)], { hops: undefined }), 0.5);
    expect(none.hop(at(none))).toBe(false);
    expect(none.hops).toBeNull();
  });

  it('sets everything going if it is the first thing that happens', () => {
    const g = new Game(yard([hen(5, 0.45), box('crate', 2, 6, 1, 1)]));
    run(g, 0.5);
    expect(at(g, 'crate')[1]).toBe(6);
    expect(g.hop([5, 0.45])).toBe(true);
    expect(g.status).toBe('running');
    run(g, 0.5);
    expect(at(g, 'crate')[1]).toBeLessThan(5.5);
    expect(at(g)[1]).toBeGreaterThan(1.5);
  });

  it('waits for Let go where the board is held for the player', () => {
    const pins = new Game(yard([hen(5, 0.45)], { pins: 1 }));
    expect(pins.hop([5, 0.45])).toBe(false);
    expect(pins.drawShape([[1, 3], [2, 3]])).toBe(true);
    expect(pins.hop([5, 0.45])).toBe(false);
    expect(pins.start()).toBe(true);
    expect(pins.hop([5, 0.45])).toBe(true);
    const placing = new Game(yard([hen(5, 0.45), box('crate', 2, 1, 1, 1)], { placing: { piece: 'crate', x: 0, y: 0, w: 10, h: 5 } }));
    expect(placing.hop([5, 0.45])).toBe(false);
    expect(placing.status).toBe('ready');
    expect(placing.start()).toBe(true);
    expect(placing.hop([5, 0.45])).toBe(true);
  });

  it('is over when the level is', () => {
    const g = going(yard([hen(5, 0.45)], { win: [{ type: 'above', a: 'hen', y: 0.1 }], hold: 0.1 }), 0.5);
    expect(g.status).toBe('won');
    expect(g.hop(at(g))).toBe(false);
  });
});

describe('where down is somewhere else', () => {
  it('takes her four times as high on the moon', () => {
    const g = going(yard([hen(5, 0.45)], { moon: true }), 0.5);
    expect(g.hop(at(g))).toBe(true);
    const high = top(g, 6);
    expect(high).toBeGreaterThan(4 * HOP_HEIGHT - 0.2);
    expect(high).toBeLessThan(4 * HOP_HEIGHT + 0.1);
  });

  it('goes down from the ceiling where things fall up', () => {
    const g = going(yard([box('roof', 5, 8, 10, 0.4, { fixed: true }), hen(5, 7)], { upside: [{ x: 0, y: 3, w: 10, h: 5 }] }), 1);
    expect(at(g)[1]).toBeCloseTo(7.35, 1);
    expect(g.hop(at(g))).toBe(true);
    expect(vel(g)[1]).toBeCloseTo(-HOP_SPEED, 6);
    let low = 99;
    run(g, 3, () => (low = Math.min(low, at(g)[1])));
    expect(low).toBeLessThan(7.35 - HOP_HEIGHT + 0.15);
    expect(low).toBeGreaterThan(7.35 - HOP_HEIGHT - 0.1);
    // And she is back under the roof.
    expect(at(g)[1]).toBeCloseTo(7.35, 1);
  });

  it('is away from a little planet, from wherever she stands on it', () => {
    const planet: PieceDef = { id: 'planet', shape: { kind: 'ball', r: 1 }, x: 5, y: 7, fixed: true, planet: { reach: 4, pull: 10 } };
    const g = going(yard([planet, hen(6.45, 7)]), 0.5);
    expect(at(g)[0]).toBeCloseTo(6.45, 1);
    expect(g.hop(at(g))).toBe(true);
    const [vx, vy] = vel(g);
    expect(vx).toBeGreaterThan(HOP_SPEED - 0.5);
    expect(Math.abs(vy)).toBeLessThan(0.5);
  });

  it('is along with a board that is tipped', () => {
    const g = going(yard([box('tray', 5, 2, 3, 0.3, { fixed: true }), box('l', 3.6, 2.6, 0.2, 1.5, { fixed: true }), box('r', 6.4, 2.6, 0.2, 1.5, { fixed: true }), hen(5, 2.6)], { tilt: 20 }));
    g.tip(20);
    run(g, 2);
    const { x, y } = g.world.getGravity();
    expect(Math.abs(x)).toBeGreaterThan(1);
    expect(g.hop(at(g))).toBe(true);
    const size = Math.hypot(x, y);
    const [vx, vy] = vel(g);
    expect((vx * -x + vy * -y) / size).toBeCloseTo(HOP_SPEED, 1);
  });
});

describe('a hop and what else is about', () => {
  it('is for a hen in the water only once she stands on the bottom', () => {
    const g = going(yard([hen(5, 3.4)], { water: [{ x: 0, y: 0, w: 10, h: 4 }] }), 0.4);
    // On her way down.
    expect(at(g)[1]).toBeGreaterThan(1);
    expect(g.hop(at(g))).toBe(false);
    expect(g.hops!.left).toBe(3);
    run(g, 4);
    expect(at(g)[1]).toBeCloseTo(0.45, 1);
    expect(g.hop(at(g))).toBe(true);
    expect(vel(g)[1]).toBeCloseTo(HOP_SPEED, 6);
  });

  it('has a sleepwalker walk on where she lands', () => {
    const g = going(yard([hen(3, 0.45, 'hen', { walks: 0.8 })]), 1);
    const from = at(g)[0];
    expect(from).toBeGreaterThan(3.3);
    expect(g.hop(at(g))).toBe(true);
    expect(top(g, 2)).toBeGreaterThan(HOP_HEIGHT - 0.15);
    run(g, 1);
    expect(at(g)[0]).toBeGreaterThan(from + 1);
    expect(at(g)[1]).toBeCloseTo(0.45, 1);
  });

  it('is not for a hen who stands still for the whistle, and is again when she is let go', () => {
    const g = going(yard([hen(5, 0.45)], { whistles: 2 }), 0.5);
    expect(g.whistle(at(g))).toBe(true);
    run(g, 0.2);
    expect(g.hop(at(g))).toBe(false);
    expect(g.whistle(at(g))).toBe(true);
    run(g, 0.3);
    expect(g.hop(at(g))).toBe(true);
  });

  it('leaves what she stands on alone, and comes down on it like anything that falls that far', () => {
    const level = (breaks: number) => yard([box('post', 5, 0.5, 0.4, 1, { fixed: true }), box('lid', 5, 1.1, 1.6, 0.2, { fixed: true, breaks }), hen(5, 1.65)]);
    const after = (breaks: number) => {
      const g = going(level(breaks), 0.5);
      expect(g.hop(at(g))).toBe(true);
      run(g, 0.1);
      // Taking off is no kick.
      expect(g.crates!.isBroken(g.body('lid')!)).toBe(false);
      run(g, 2);
      return g.crates!.isBroken(g.body('lid')!);
    };
    // A fall of 1.6 m ends at 5.66 m/s.
    expect([after(5.3), after(6.2)]).toEqual([true, false]);
  });

  it('takes her off a cart that rolls, and the cart rolls on as it was', () => {
    const level = yard([{ id: 'cart', shape: { kind: 'cart', w: 2.4, h: 1 }, x: 2, y: 0.51 }, hen(2, 0.75)]);
    const g = going(level, 0.5);
    g.body('cart')!.setLinearVelocity({ x: 2, y: 0 });
    g.body('hen')!.setLinearVelocity({ x: 2, y: 0 });
    run(g, 0.1);
    const before = g.body('cart')!.getLinearVelocity().x;
    expect(g.hop(at(g))).toBe(true);
    g.step();
    expect(g.body('cart')!.getLinearVelocity().x).toBeCloseTo(before, 1);
    expect(vel(g)[0]).toBeGreaterThan(1.5);
    expect(vel(g)[1]).toBeGreaterThan(HOP_SPEED - 0.5);
  });

  it('comes through a jumble of everything else', () => {
    for (const seed of [11, 18, 32, 39]) expect(tumble(seed, 6), `seed ${seed}`).toBe(tumble(seed, 6));
  });
});

describe('as part of an attempt', () => {
  const level = yard([box('near', 2, 2, 4, 0.3, { fixed: true }), hen(1, 2.6), hen(7, 0.45, 'other')]);
  const played = () => {
    const g = new Attempt(level);
    expect(g.hop([7, 0.45])).toBe(true);
    run(g, 1.5);
    expect(g.hop(at(g))).toBe(true);
    run(g, 0.3);
    return g;
  };

  it('is noted at the step it was made, the first one before anything has moved', () => {
    expect(played().inputs).toMatchObject([{ type: 'hop', step: 0, at: [7, 0.45] }, { type: 'hop', step: 90 }]);
  });

  it('can be taken back, one at a time', () => {
    const g = played();
    const back = new Rewinder().undo(g)!;
    expect([back.hops!.left, back.steps]).toEqual([2, 90]);
    // As it was at that moment, exactly: the other hen is on her way down, and this one has not left the plank.
    const again = new Attempt(level);
    again.hop([7, 0.45]);
    run(again, 1.5);
    expect(at(back, 'other')).toEqual(at(again, 'other'));
    expect(vel(back)).toEqual(vel(again));
    // And it goes on from there the same way.
    back.waiting = false;
    expect(back.hop(at(back))).toBe(true);
    run(back, 0.3);
    expect(at(back)).toEqual(at(g));
    const twice = new Rewinder().undo(new Rewinder().undo(g)!)!;
    expect([twice.hops!.left, twice.status]).toEqual([3, 'ready']);
  });

  it('is the same in a replay', () => {
    const g = played();
    const film = new Playback(g);
    for (let i = 0; i < 2000 && film.steps < g.steps; i++) film.step();
    expect(film.inputs).toEqual(g.inputs);
    expect(at(film)).toEqual(at(g));
    expect(at(film, 'other')).toEqual(at(g, 'other'));
    expect(film.hops!.left).toBe(1);
    // Nobody hops in a film.
    expect(film.hop()).toBe(false);
  });

  it('a hint says whom and when', () => {
    const script = [hop(0, 7, 0.45), hop(1.5, 1, 2.6)];
    const plan = planOf(level, script);
    const g = new Attempt(level);
    expect(todo(plan, g)).toEqual({ type: 'hop', at: 0 });
    g.hop([7, 0.45]);
    expect(todo(plan, g)).toEqual({ type: 'hop', at: 1, due: 90 });
    run(g, 1.5);
    const where = at(g);
    g.hop(where);
    expect(marksOf(g).map((m) => m.hop)).toEqual([[7, 0.45], where]);
  });

  it('costs next to nothing', () => {
    const g = going(yard(Array.from({ length: 12 }, (_, i) => hen(0.8 + (i % 6) * 1.6, 0.45 + Math.floor(i / 6) * 3, `hen${i}`)), { hops: 9 }), 1);
    const watch = stopwatch();
    watch.time(() => {
      for (let i = 0; i < 2000; i++) {
        g.hops!.after(0, true);
        g.hops!.aim([5, 5], 2);
      }
    });
    expect(watch.best / 2000).toBeLessThan(0.05);
  });
});
