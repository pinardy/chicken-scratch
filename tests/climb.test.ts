import { afterEach, describe, expect, it, vi } from 'vitest';
import { climbBest, loadClimb, saveClimb } from '../src/fair/climb/best';
import { ClimbGame, HOP, INK, ONE_NAIL, PATIENCE, POT, creep } from '../src/fair/climb/climbGame';
import { ASIDE, Course, FROM, HEN_R, ROUND, ROW, room, type Stretch } from '../src/fair/climb/course';
import type { PieceDef, Vec } from '../src/game/types';
import { GOOD, SHARP, climb } from './climbBot';

const run = (game: ClimbGame, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) game.step();
  return game;
};
const at = (game: ClimbGame) => game.hen.body.getPosition();
/** Until she has just taken off again. */
const nextHop = (game: ClimbGame) => {
  const { hops } = game.count;
  for (let i = 0; i < 400 && game.count.hops === hops; i++) game.step();
  return game;
};

describe('the way up', () => {
  const stretches = (seed: number, height: number): Stretch[] => {
    const course = new Course(seed);
    const all: Stretch[] = [];
    while (course.top < height) all.push(course.next());
    return all;
  };
  /** Half its width and height, for what is solid and stays there. */
  const half = (p: PieceDef): Vec | null => (p.shape.kind === 'box' && !p.breaks ? [p.shape.w / 2, p.shape.h / 2] : null);
  const SEEDS = Array.from({ length: 60 }, (_, i) => i * 977 + 1);

  it('is the same for the same seed, and another one for another', () => {
    expect(stretches(7, 300)).toEqual(stretches(7, 300));
    expect(stretches(7, 300)).not.toEqual(stretches(8, 300));
  });

  it('can always be climbed: the route is never too wide a step and never blocked', () => {
    // How near the middle of it comes to the walls, to what is solid, and to the fox.
    let [side, solid, fox] = [Infinity, Infinity, Infinity];
    for (const seed of SEEDS) {
      const all = stretches(seed, 700);
      const pieces = all.flatMap((s) => s.pieces);
      const route: Vec[] = [[5, 0.45], ...all.flatMap((s) => s.route)];
      for (let i = 1; i < route.length; i++) {
        const [[ax, ay], [bx, by]] = [route[i - 1], route[i]];
        expect(by).toBeGreaterThan(ay);
        expect(by - ay).toBeLessThanOrEqual(ROW + 1e-9);
        expect(Math.abs(bx - ax)).toBeLessThanOrEqual(ASIDE);
        const near = pieces.filter((p) => Math.abs(p.y - ay) < 5);
        for (let t = 0; t <= 1; t += 0.1) {
          const [x, y] = [ax + (bx - ax) * t, ay + (by - ay) * t];
          side = Math.min(side, x, 10 - x);
          for (const p of near) {
            const h = half(p);
            if (h) solid = Math.min(solid, Math.hypot(Math.max(0, Math.abs(p.x - x) - h[0]), Math.max(0, Math.abs(p.y - y) - h[1])));
            // Wherever he is on his round.
            const to = p.patrol?.to ?? p.x;
            if (p.shape.kind === 'fox') fox = Math.min(fox, Math.max(Math.min(p.x, to) - x, x - Math.max(p.x, to), Math.abs(p.y - y) - 0.42) - 0.625);
          }
        }
      }
    }
    expect(side).toBeGreaterThan(HEN_R + 0.1);
    expect(solid).toBeGreaterThan(HEN_R + 0.1);
    expect(fox).toBeGreaterThan(HEN_R);
  });

  it('keeps everything on the board and brings in one new thing at a time', () => {
    for (const seed of SEEDS) {
      const all = stretches(seed, 200);
      for (const p of all.flatMap((s) => s.pieces)) {
        const w = p.shape.kind === 'box' || p.shape.kind === 'fox' ? p.shape.w / 2 : 0;
        for (const x of [p.x, p.patrol?.to ?? p.x]) {
          expect(x - w).toBeGreaterThan(-0.01);
          expect(x + w).toBeLessThan(10.01);
        }
      }
      expect(all[0].kind).toBe('open');
      for (const kind of Object.keys(FROM) as Array<keyof typeof FROM>) {
        const first = all.find((s) => s.kind === kind)!;
        expect(first.from).toBeGreaterThanOrEqual(FROM[kind]);
        expect(first.from).toBeLessThan(FROM[kind] + 30);
      }
      // The first rows of crates can be got round, on one side at least.
      for (const s of all.filter((q) => q.kind === 'crates' && q.from <= ROUND)) {
        const edges = s.pieces.flatMap((p) => (p.shape.kind === 'box' ? [p.x - p.shape.w / 2, p.x + p.shape.w / 2] : []));
        expect(Math.max(Math.min(...edges), 10 - Math.max(...edges))).toBeGreaterThan(4 * HEN_R);
      }
      // A trampoline never throws her into something.
      all.forEach((s, i) => s.kind === 'spring' && all[i + 1] && expect(all[i + 1].kind).toBe('open'));
    }
    expect(room(0)).toBeGreaterThan(room(300));
    expect(room(1e6)).toBeGreaterThan(4 * HEN_R);
  });
});

describe('the hen on her way up', () => {
  it('hops on the ground by herself, always as high, and is safe there', () => {
    const game = run(new ClimbGame(1), 30);
    expect(game.status).toBe('running');
    expect(game.count.hops).toBeGreaterThan(14);
    expect(game.reached).toBeGreaterThan(HOP - 0.15);
    expect(game.reached).toBeLessThan(HOP + 0.01);
    expect(game.low).toBe(0);
    expect(at(game).x).toBeCloseTo(5, 5);
  });

  it('goes up through a line, lands on it, and comes down on the ground again when it has given way', () => {
    const game = nextHop(new ClimbGame(1));
    expect(game.drawShape([[4, 2.2], [6, 2.2]])).toBe(true);
    nextHop(game);
    expect(at(game).y).toBeGreaterThan(2.6);
    const line = game.hanging(game.drawn[0]);
    expect(line).toMatchObject({ nails: 1, loose: false });
    nextHop(game);
    expect(line).toMatchObject({ nails: 0, loose: true });
    nextHop(game);
    expect(at(game).y).toBeLessThan(0.7);
  });

  it('goes the way a line slopes', () => {
    for (const way of [-1, 1]) {
      const game = nextHop(new ClimbGame(1));
      game.drawShape([[4.2, 2 + way * 0.25], [5.8, 2 - way * 0.25]]);
      nextHop(game);
      expect(Math.sign(game.hen.body.getLinearVelocity().x)).toBe(way);
      run(game, 0.8);
      expect((at(game).x - 5) * way).toBeGreaterThan(0.8);
    }
  });

  it('has lines drawn across her and across each other', () => {
    const game = nextHop(new ClimbGame(1));
    const { x, y } = at(game);
    expect(game.drawShape([[x - 1, y], [x + 1, y]])).toBe(true);
    expect(game.drawShape([[x, y - 0.3], [x, y + 0.3]])).toBe(true);
    // But a ledge is in the way as ever.
    let tried = 0;
    climb(3, SHARP, 60, (g) => {
      const ledge = g.pieces.find((p) => p.def.id.startsWith('ledge') && p.def.y > g.low + 1 && p.def.y < g.low + 13);
      if (!ledge || g.stroke) return;
      expect(g.beginStroke([ledge.def.x, ledge.def.y])).toBe(false);
      tried++;
    });
    expect(tried).toBeGreaterThan(0);
  });

  it('is thrown higher by a trampoline, and stopped by the fox', () => {
    const over = (kind: string) => {
      const game = new ClimbGame(5);
      while (!game.pieces.some((p) => p.def.id.startsWith(kind))) {
        game.low += 5;
        (game as unknown as { makeMore: () => void }).makeMore();
      }
      const { body, def } = game.pieces.find((p) => p.def.id.startsWith(kind))!;
      const { x, y } = body.getPosition();
      game.low = y - 3;
      game.reached = y;
      game.hen.body.setTransform({ x, y: y + 2 }, 0);
      return { game, def };
    };
    const { game, def } = over('spring');
    run(game, 1.5);
    expect(game.count.springs).toBe(1);
    const { y } = at(run(game, 0.6));
    expect(y - def.y).toBeGreaterThan(HOP + 1.5);
    const fox = run(over('fox').game, 1);
    expect(fox.status).toBe('lost');
    expect(fox.lostMessage).toBe('The fox got the hen.');
  });

  it('knocks a crate out of her way from below', () => {
    let smashed = 0;
    for (let seed = 1; seed < 6 && !smashed; seed++) smashed = climb(seed, SHARP, 120).crates!.smashed;
    expect(smashed).toBeGreaterThan(0);
  });
});

describe('ink', () => {
  it('runs out, comes back with time, and never gets to be more than the pot holds', () => {
    const game = new ClimbGame(1);
    game.drawShape([[0.5, 5], [9.5, 5]]);
    expect(game.inkOut).toBe(true);
    const left = game.inkLeft;
    const { reached } = game;
    run(game, 2);
    expect(game.inkLeft - left).toBeCloseTo(2 * INK.second + (game.reached - reached) * INK.metre, 1);
    run(game, 60);
    expect(game.inkLeft).toBe(POT);
  });

  it('hangs a dot on one nail, and high up every line', () => {
    const game = new ClimbGame(1);
    game.drawShape([[2, 5]]);
    game.drawShape([[2, 7], [4, 7]]);
    game.reached = ONE_NAIL;
    game.drawShape([[6, 7], [8, 7]]);
    expect(game.drawn.map((d) => game.hanging(d).nails)).toEqual([1, 2, 1]);
  });
});

describe('the view', () => {
  it('never goes down, and waits while a line is being drawn', () => {
    let low = 0;
    climb(2, GOOD, 120, (g) => {
      expect(g.low).toBeGreaterThanOrEqual(low);
      if (g.stroke) expect(g.low).toBe(low);
      low = g.low;
    });
    expect(low).toBeGreaterThan(10);
  });

  it('does not wait for ever: a finger that holds still ends its line', () => {
    const game = new ClimbGame(1);
    game.beginStroke([3, 4]);
    game.extendStroke([5, 4]);
    run(game, PATIENCE - 0.1);
    expect(game.stroke).not.toBeNull();
    run(game, 0.2);
    expect(game.stroke).toBeNull();
    expect(game.drawn).toHaveLength(1);
    // What the finger does after that is nothing to do with it.
    game.extendStroke([8, 4]);
    expect(game.endStroke()).toBe(false);
  });

  it('goes on without her higher up, and she is lost once she is out of it', () => {
    expect(creep(5)).toBe(0);
    expect(creep(300)).toBeGreaterThan(creep(50));
    const game = climb(4, SHARP, 20);
    expect(game.reached).toBeGreaterThan(5);
    run(game, 15);
    expect(game.status).toBe('lost');
    expect(game.lostMessage).toBe('She missed her step.');
    const { metres } = game;
    run(game, 5);
    expect(game.metres).toBe(metres);
  });
});

describe('a long climb', () => {
  it('goes on for ten minutes without the board filling up, and most get far', () => {
    let steps = 0;
    let most = 0;
    const heights: number[] = [];
    for (let seed = 1; steps < 10 * 60 * 60; seed++) {
      const game = climb(seed, SHARP, 600, (g) => {
        most = Math.max(most, g.world.getBodyCount());
      });
      steps += game.steps;
      heights.push(game.metres);
      expect(game.pieces.length).toBeLessThan(60);
      expect(game.stretches.length).toBeLessThan(8);
      expect(game.lines.size).toBe(game.drawn.length);
    }
    expect(most).toBeLessThan(80);
    heights.sort((a, b) => a - b);
    expect(heights[heights.length >> 1]).toBeGreaterThan(150);
  }, 30_000);

  it('turns out the same with the same seed and the same lines', () => {
    const [a, b] = [climb(11, GOOD, 60), climb(11, GOOD, 60)];
    expect(at(a)).toEqual(at(b));
    expect([a.steps, a.reached, a.low, a.corn, a.inkLeft]).toEqual([b.steps, b.reached, b.low, b.corn, b.inkLeft]);
  });
});

describe('the best height', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  afterEach(() => store.clear());

  it('is kept, and only ever gets better', () => {
    expect(climbBest()).toBeNull();
    saveClimb(37, 4);
    saveClimb(20, 6);
    expect(loadClimb()).toEqual({ height: 37, corn: 6 });
    expect(climbBest()).toBe('Best climb: 37 m');
  });

  it('is not taken at its word', () => {
    for (const bad of ['', 'nonsense', '7', 'null', '[]', '{"height":"9"}', '{"height":-3}', '{"height":null,"corn":{}}']) {
      store.set('chicken-scratch.climb.v1', bad);
      expect(loadClimb()).toEqual({ height: 0, corn: 0 });
    }
    store.set('chicken-scratch.climb.v1', '{"height":12.7,"corn":1e300}');
    expect(loadClimb()).toEqual({ height: 12, corn: 99_999 });
  });
});
