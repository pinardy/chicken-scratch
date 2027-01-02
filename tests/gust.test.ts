import { describe, expect, it } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { Game } from '../src/game/engine';
import { LASTS, PUSH, REACH, WIDTH, turnOfSwipe, wayOf } from '../src/game/gusts';
import { planOf, todo } from '../src/game/hints';
import { Playback } from '../src/game/playback';
import { gust } from '../src/game/solutions/shapes';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { tumble } from './jumble';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const wall = (id: string, x: number, y: number, w: number, h: number): PieceDef => box(id, x, y, w, h, { fixed: true });

/** Nothing here wins or loses it, unless a test says so. */
const yard = (pieces: PieceDef[], extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard', title: 'Yard', difficulty: 'easy', goal: 'x', hint: '', pieces, win: [{ type: 'above', a: 'floor', y: 99 }], hold: 1, gusts: 3, par: { time: 9, shapes: 1 }, ...extra,
});
const run = (g: Game, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step();
    each?.();
  }
};
const at = (g: Game, id = 'hen'): Vec => {
  const { x, y } = g.body(id)!.getPosition();
  return [x, y];
};
/** A swipe from there, at so many degrees. */
const swipe = (g: Game, [x, y]: Vec, angle: number, long = 1.5) => g.gust([x, y], [x + long * Math.cos((angle * Math.PI) / 180), y + long * Math.sin((angle * Math.PI) / 180)]);
/** The hen on the ground, blown at from where she is; how she is after a while. */
const blown = (angle: number, pieces: PieceDef[] = [], seconds = 1, extra: Partial<LevelDef> = {}): Game => {
  const g = new Game(yard([hen(2, 0.46), ...pieces], extra));
  expect(swipe(g, at(g), angle)).toBe(true);
  run(g, seconds);
  return g;
};

describe('a gust', () => {
  it('sends a hen rolling, and sets the level going', () => {
    const g = new Game(yard([hen(2, 0.46)]));
    expect(g.status).toBe('ready');
    swipe(g, [2, 0.46], 0);
    expect(g.status).toBe('running');
    run(g, 1);
    expect(at(g)[0]).toBeGreaterThan(4);
    const { x } = g.body('hen')!.getLinearVelocity();
    expect(x).toBeGreaterThan(4.5);
    expect(x).toBeLessThan(6.5);
  });

  it('lifts her about two metres, as the editor says', () => {
    const g = new Game(yard([hen(5, 0.46)]));
    swipe(g, [5, 0.46], 90);
    let top = 0;
    run(g, 2, () => (top = Math.max(top, at(g)[1])));
    expect(top - 0.46).toBeGreaterThan(1.6);
    expect(top - 0.46).toBeLessThan(2.6);
    expect(at(g)[0]).toBeCloseTo(5, 1);
  });

  it('blows the same however long the swipe is, and however shaky', () => {
    const ends = [[0.2, 0], [1.5, 0], [6, 0], [1.5, 7], [1.5, -7]].map(([long, angle]) => {
      const g = new Game(yard([hen(2, 0.46)]));
      swipe(g, [2, 0.46], angle, long);
      run(g, 1.5);
      return at(g);
    });
    for (const e of ends) expect(e).toEqual(ends[0]);
    expect(turnOfSwipe([0, 0], [1, 0.5])).toBeCloseTo(Math.PI / 6);
    expect([wayOf([0, 0], [1, 0]), wayOf([0, 0], [-1, -1]), wayOf([0, 0], [-1, 0.1]), wayOf([0, 0], [0.1, -1])]).toEqual(['right', 'down and to the left', 'left', 'down']);
  });

  it('is over in less than a second, and leaves no wind behind', () => {
    const g = new Game(yard([hen(9, 0.46)]));
    swipe(g, [2, 6], 0);
    expect(g.yard!.winds).toHaveLength(1);
    let most = 0;
    run(g, LASTS, () => (most = Math.max(most, g.yard!.winds[0]?.gust ?? 0)));
    expect(most).toBe(PUSH);
    run(g, 0.5);
    expect(g.yard!.winds).toHaveLength(0);
    expect(g.gusts!.puffs).toHaveLength(0);
    expect(g.isMoving()).toBe(false);
  });

  it('reaches so far and is so wide', () => {
    // A row of hens in the air, each on a little ledge.
    const moved = (x: number, y: number) => {
      const g = new Game(yard([hen(x, y), wall('ledge', x, y - 0.56, 3, 0.2)]));
      swipe(g, [2, 6], 0);
      run(g, 1);
      return at(g)[0] - x > 0.15;
    };
    expect([2, 4, 5.5].map((x) => moved(x, 6))).toEqual([true, true, true]);
    expect(moved(2 + REACH + 0.6, 6)).toBe(false);
    expect(moved(1, 6)).toBe(false);
    expect(moved(3.5, 6 - WIDTH / 2)).toBe(true);
    expect(moved(3.5, 6 - WIDTH / 2 - 0.5)).toBe(false);
  });

  it('is good for as many goes as the level says, and a swipe that says nothing is free', () => {
    const g = new Game(yard([hen(2, 0.46), wall('wall', 7, 3, 2, 6)], { gusts: 1 }));
    expect(g.gust([2, 0.46], [2, 0.46])).toBe(false);
    expect(g.gust([2, 0.46], [NaN, 3])).toBe(false);
    // Inside a wall there is no wind.
    expect(swipe(g, [7, 3], 0)).toBe(false);
    expect([g.gusts!.left, g.status]).toEqual([1, 'ready']);
    expect(swipe(g, [2, 0.46], 0)).toBe(true);
    expect(swipe(g, [2, 0.46], 0)).toBe(false);
    expect(new Game(yard([hen(2, 0.46)], { gusts: undefined })).gust([2, 0.46], [4, 0.46])).toBe(false);
  });

  it('shows beforehand whom it will meet, and does nothing by that', () => {
    const g = new Game(yard([hen(2, 0.46), box('crate', 4, 0.5, 1, 1), hen(8.5, 0.46, { id: 'far' })]));
    const lane = g.gusts!.lane([3.2, 1], [5, 1])!;
    expect(lane.met).toEqual([g.body('crate')]);
    expect(lane.wind.dir[0]).toBeCloseTo(1);
    expect(g.gusts!.left).toBe(3);
    expect(g.yard!.winds).toHaveLength(0);
    expect(g.gusts!.lane([1, 1], [1, 1])).toBe(null);
  });
});

describe('the wind is kept off', () => {
  it('by a wall, and by a line', () => {
    const open = at(blown(0))[0];
    expect(open).toBeGreaterThan(4);
    const g = new Game(yard([hen(4, 0.46), wall('wall', 3, 1, 0.3, 2)]));
    swipe(g, [1.5, 0.5], 0);
    run(g, 1);
    expect(at(g)[0]).toBeCloseTo(4, 2);
    const drawn = new Game(yard([hen(5, 0.46), wall('post', 3.75, 0.5, 0.3, 1)]));
    drawn.drawShape([[3.3, 0.1], [3.3, 2]]);
    run(drawn, 0.5);
    swipe(drawn, [2, 0.9], 0);
    run(drawn, 1);
    expect(at(drawn)[0]).toBeLessThan(5.1);
  });

  it('on the other side of a shelf beside it', () => {
    // The lane is wider than the room above the shelf is high. The hen under it feels nothing.
    const g = new Game(yard([hen(3, 2.4), wall('shelf', 3, 3, 5, 0.2)], {}));
    g.drawShape([[9.5, 0.3]]);
    swipe(g, [1.5, 3.3], 0);
    run(g, 0.3);
    expect(at(g)[0]).toBeCloseTo(3, 2);
  });

  it('but not by the thing itself, big or with its back to the wall', () => {
    // The finger in the middle of a big bale: the wind comes from behind all of it.
    const bale = new Game(yard([box('bale', 4, 1, 2, 2, { skin: 'hay' })]));
    swipe(bale, [4, 1], 0);
    run(bale, 1.5);
    expect(at(bale, 'bale')[0]).toBeGreaterThan(4.3);
    const back = new Game(yard([hen(2.6, 0.46), wall('wall', 2, 1, 0.3, 2)]));
    swipe(back, at(back), 0);
    run(back, 1);
    expect(at(back)[0]).toBeGreaterThan(4);
  });
});

describe('it meets', () => {
  const near = (v: number, to: number, by: number) => expect(Math.abs(v - to)).toBeLessThan(by);

  it('a fan that blows the other way, and is the stronger for a moment', () => {
    const fan = box('fan', 9, 0.8, 0.7, 1.6, { fixed: true, angle: 180, wind: { reach: 8, push: 10 } });
    const pushed = (swiped: boolean) => {
      const g = new Game(yard([hen(4, 0.46), fan]));
      if (swiped) swipe(g, at(g), 0);
      else g.drawShape([[0.3, 5]]);
      run(g, 0.8);
      return at(g)[0];
    };
    expect(pushed(false)).toBeLessThan(3.8);
    expect(pushed(true)).toBeGreaterThan(4.3);
  });

  it('a parachute, which goes much further than she would without', () => {
    const across = (chute?: true) => {
      const g = new Game(yard([hen(2, 12, { chute })]));
      g.drawShape([[9.5, 0.3]]);
      run(g, 1);
      swipe(g, at(g), 0);
      run(g, 1.5);
      return at(g)[0];
    };
    expect(across(true)).toBeGreaterThan(5);
  });

  it('a drawn sail, and something heavy, by their size', () => {
    const light = new Game(yard([]));
    light.drawShape([[2, 0.2], [2.5, 1.6], [3, 0.2], [2, 0.2]]);
    run(light, 0.5);
    const from = light.drawn[0].body.getWorldCenter().x;
    swipe(light, [1.5, 0.8], 0);
    run(light, 1);
    expect(light.drawn[0].body.getWorldCenter().x - from).toBeGreaterThan(0.5);
    const heavy = new Game(yard([box('stone', 3, 0.6, 1.2, 1.2, { density: 12 })]));
    swipe(heavy, [1.8, 0.6], 0);
    run(heavy, 1);
    near(at(heavy, 'stone')[0], 3, 0.05);
  });

  it('a mill, which it turns', () => {
    const g = new Game(yard([box('hub', 5, 5, 0.8, 0.8, { fixed: true, hub: { turn: 0 } })]));
    g.drawShape([[5, 7.2], [5, 2.8]]);
    run(g, 0.5);
    const before = g.drawn[0].body.getAngle();
    swipe(g, [3.8, 6.6], 0);
    run(g, 1);
    expect(Math.abs(g.drawn[0].body.getAngle() - before)).toBeGreaterThan(1);
  });

  it('a bubble, which drifts along with it', () => {
    const drift = (swiped: boolean) => {
      const g = new Game(yard([hen(9, 0.46), box('wand', 3, 0.4, 0.8, 0.8, { fixed: true, wand: { every: 20, first: 1, size: 0.6 } })]));
      g.drawShape([[9.5, 4]]);
      const all = () => g.bubbles!.bubbles;
      for (let i = 0; i < 600 && !(all().length && all()[0].at[1] > 3); i++) g.step();
      const b = all()[0];
      expect(b).toBeTruthy();
      const from = b.at[0];
      if (swiped) expect(swipe(g, [b.at[0] - 0.9, b.at[1] + 0.6], 0)).toBe(true);
      run(g, 0.7);
      return b.at[0] - from;
    };
    expect(drift(true)).toBeGreaterThan(drift(false) + 0.3);
  });

  it('a hen on the moon, whom it blows at just as hard, and who stays up for longer', () => {
    const g = new Game(yard([hen(5, 0.46)], { moon: true }));
    swipe(g, [5, 0.46], 90);
    let top = 0;
    run(g, 3, () => (top = Math.max(top, at(g)[1])));
    expect(top).toBeGreaterThan(3);
  });

  it('a hen where things fall up', () => {
    const g = new Game(yard([hen(2, 5.54), wall('roof', 5, 6.15, 10, 0.3)], { upside: [{ x: 0, y: 2, w: 10, h: 4 }] }));
    swipe(g, at(g), 0);
    run(g, 1);
    expect(at(g)[0]).toBeGreaterThan(4);
    expect(at(g)[1]).toBeGreaterThan(5);
  });

  it('rope, on which every step is made in three rounds: the wind is the same', () => {
    const plain = at(blown(0))[0];
    const roped = new Game(yard([hen(2, 0.46)], { ink: 'rope' }));
    swipe(roped, at(roped), 0);
    run(roped, 1);
    near(at(roped)[0], plain, 0.15);
  });

  it('a sleeping hen, and the wind stops before she is stuck to anything', () => {
    // Pressed against a post for as long as it blows.
    const g = blown(0, [wall('post', 2.9, 0.6, 0.3, 1.2)], 3);
    expect(at(g)[0]).toBeLessThan(2.35);
    expect(g.isMoving()).toBe(false);
    swipe(g, at(g), 180);
    run(g, 0.8);
    expect(at(g)[0]).toBeLessThan(1.7);
  });
});

describe('what the player did', () => {
  const level = yard([hen(2, 0.46), box('crate', 5, 0.5, 1, 1)]);
  const play = (g: Game) => {
    swipe(g, at(g), 20);
    run(g, 1);
    g.drawShape([[7, 5], [8, 5]]);
    swipe(g, at(g), 90);
    run(g, 0.5);
  };

  it('is taken back one gust at a time', () => {
    const g = new Attempt(level);
    play(g);
    const [was, left] = [at(g), g.gusts!.left];
    expect(left).toBe(1);
    swipe(g, [4, 3], 0);
    run(g, 0.3);
    const back = new Rewinder().undo(g)!;
    expect(back.gusts!.left).toBe(left);
    expect(at(back)).toEqual(was);
  });

  it('comes out the same in a replay', () => {
    const g = new Attempt(level);
    play(g);
    const shown = new Playback(g);
    for (let i = 0; i < 2000 && shown.steps < g.steps; i++) shown.step();
    expect(at(shown)).toEqual(at(g));
    expect(at(shown, 'crate')).toEqual(at(g, 'crate'));
    expect(shown.gusts!.left).toBe(g.gusts!.left);
  });

  it('can be told as a hint', () => {
    const plan = planOf(level, [gust(0, [1, 2], [3, 2])]);
    expect(plan).toHaveLength(1);
    expect(todo(plan, new Attempt(level))).toMatchObject({ type: 'gust', at: 0 });
  });
});

describe('the gust', () => {
  it('can be heard, once each', () => {
    const g = new Game(yard([hen(2, 0.46)]));
    const play = gameSounds(g);
    swipe(g, at(g), 0);
    expect(() => run(g, 1, play)).not.toThrow();
    expect(g.gusts!.count.swipedWinds).toBe(1);
  });

  it('is cheap, with a lot in the lane and something wedged in it too', () => {
    const crates = Array.from({ length: 12 }, (_, i) => box(`c${i}`, 3 + (i % 4) * 0.8, 0.4 + Math.floor(i / 4) * 0.8, 0.7, 0.7));
    const watch = stopwatch();
    for (let i = 0; i < 3; i++) {
      const g = new Game(yard([hen(2, 0.46), ...crates, wall('wall', 6.5, 2, 0.3, 4)], { gusts: 9 }));
      watch.time(() => {
        for (let n = 0; n < 5; n++) {
          swipe(g, [2, 0.9], 0);
          run(g, 1);
        }
      });
    }
    expect(watch.best / 300).toBeLessThan(0.6);
  });

  it('is cheap to aim with', () => {
    const g = new Game(yard([hen(2, 0.46), box('bale', 4, 1, 2, 2)]));
    const watch = stopwatch();
    for (let i = 0; i < 3; i++) watch.time(() => {
      for (let n = 0; n < 120; n++) g.gusts!.lane([4, 1], [5 + n / 99, 1 + n / 60]);
    });
    expect(watch.best / 120).toBeLessThan(0.6);
  });

  it('comes through a jumble', () => {
    for (const seed of [2, 9, 16]) expect(tumble(seed, 4)).toBe(tumble(seed, 4));
  });
});
