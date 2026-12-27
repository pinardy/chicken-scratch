import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/editor/catalog';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { GLIDE, courseOf, describeGliders } from '../src/game/glider';
import { planOf, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { GLIDE_SOLUTIONS } from '../src/game/solutions/glide';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const make = (kind: keyof typeof CATALOG, more: Partial<PieceDef>): PieceDef => ({ ...CATALOG[kind].make(), id: kind, ...more }) as PieceDef;
const glider = { ink: 'glider' } as const;
const flat = (x: number, y: number, long = 2): Vec[] => [[x, y], [x + long, y]];

const where = (g: Game, i = 0) => g.drawn[i].body.getPosition();
const flying = (g: Game, i = 0) => g.gliders!.isFlying(g.drawn[i].body);
/** A board with these lines on it. */
const start = (pieces: PieceDef[], lines: Array<Vec[] | [InkChoice, Vec[]]>, more: Partial<LevelDef> = glider): Game => {
  const g = board(pieces, more);
  for (const l of lines) {
    const [ink, points] = typeof l[0] === 'string' ? (l as [InkChoice, Vec[]]) : [undefined, l as Vec[]];
    if (ink) g.inkPick = ink;
    expect(g.drawShape(points)).toBe(true);
  }
  return g;
};
/** How far it goes across for every metre down, once it has got going. */
const ratio = (g: Game, seconds = 1.5): number => {
  run(g, 0.8);
  const { x, y } = where(g);
  run(g, seconds);
  return (where(g).x - x) / (y - where(g).y);
};
/** Runs until nothing moves, and says after how long (s) that was. */
const settle = (g: Game, most = 25): number => {
  for (let i = 0; i < most * 60; i++) {
    g.step();
    if (i > 5 && !g.isMoving()) return g.time;
  }
  return Infinity;
};

describe('the flight', () => {
  it.each([1, 2, 4])('goes as far across for every metre down however long it is: %d m', (long) => {
    expect(ratio(start([], [flat(0.5, 12, long)]))).toBeCloseTo(GLIDE, 1);
  });

  it('goes where the pen came up, and the other way just the same', () => {
    const [right, left] = [start([], [flat(4, 9)]), start([], [[[6, 9], [4, 9]]])];
    for (const g of [right, left]) run(g, 1);
    expect(where(right).x).toBeGreaterThan(6);
    expect(where(left).x).toBeCloseTo(10 - where(right).x, 3);
    expect(where(left).y).toBeCloseTo(where(right).y, 3);
  });

  it('is nothing that plain ink does', () => {
    const g = start([], [flat(1, 9)], {});
    run(g, 1);
    expect(where(g).x).toBeCloseTo(2, 5);
    expect(g.gliders).toBeNull();
  });

  it('keeps the lean it was drawn with', () => {
    const g = start([], [[[1, 9], [3, 10]]]);
    run(g, 1.5);
    expect(flying(g)).toBe(true);
    expect(g.drawn[0].body.getAngle()).toBeCloseTo(0, 1);
  });

  it.each<[string, Vec[]]>([
    ['a dot', [[3, 9]]],
    ['a steep line', [[3, 8], [3.8, 11]]],
    ['a curl', Array.from({ length: 14 }, (_, i): Vec => [3 + Math.cos(i * 0.45), 9 + Math.sin(i * 0.45)])],
  ])('is not for %s', (_, points) => {
    const [g, plain] = [start([], [points]), start([], [points], {})];
    for (const b of [g, plain]) run(b, 1);
    expect(where(g).y).toBeCloseTo(where(plain).y, 5);
    expect(where(g).x).toBeCloseTo(where(plain).x, 5);
    expect(courseOf(g, points)).toBeNull();
  });

  it('comes to rest, and stays there', () => {
    const g = start([], [flat(1, 6)]);
    expect(settle(g)).toBeLessThan(12);
    const { x, y } = where(g);
    expect(y).toBeLessThan(0.3);
    run(g, 3);
    expect(where(g).x).toBeCloseTo(x, 3);
    expect(g.gliders!.count.takeOffs).toBe(1);
  });

  it('turns round at a wall, and only pushes what is loose', () => {
    const g = start([], [flat(7, 9)]);
    run(g, 2.5);
    expect(g.gliders!.count.abouts).toBe(1);
    expect(g.gliders!.noseOf(g.drawn[0])).toBe(0);
    expect(where(g).x).toBeLessThan(8);
    const loose = start([box('stand', 7, 3, 1, 6), box('crate', 7, 6.5, 0.8, 1, { fixed: false, density: 0.2 })], [flat(2, 7.7)]);
    run(loose, 3);
    expect(loose.gliders!.count.abouts).toBe(0);
    expect(loose.body('crate')!.getPosition().x).toBeGreaterThan(7.2);
  });
});

describe('a load', () => {
  it('sits still for the ride, and brings it down sooner', () => {
    const [light, laden] = [start([], [flat(0.5, 9.5, 4)]), start([hen(2.5, 10.1)], [flat(0.5, 9.5, 4)])];
    for (const g of [light, laden]) run(g, 2);
    expect(where(laden).y).toBeLessThan(where(light).y);
    const { x, y } = laden.body('hen')!.getPosition();
    expect(y).toBeGreaterThan(where(laden).y);
    expect(x - where(laden).x).toBeCloseTo(0, 0);
    expect(x).toBeGreaterThan(4);
  });

  it('gets it further the longer it is, and far too much makes it drop', () => {
    const [short, long] = [1.2, 4.4].map((n) => {
      const g = start([hen(2.5, 10)], [flat(2.5 - n / 2, 9.4, n)]);
      run(g, 1.2);
      return g.body('hen')!.getPosition();
    });
    expect(long.y).toBeGreaterThan(short.y + 1);
    expect(long.x).toBeGreaterThan(short.x);
  });
});

describe('what it lies on', () => {
  const shelf = (more: Partial<PieceDef>) => box('shelf', 3, 8, 3, 0.3, more);
  const button = box('button', 9, 0.2, 1, 0.4, { button: { opens: 'shelf' } });

  it('keeps it down until that is gone', () => {
    const g = start([make('crate', { id: 'crate', x: 3, y: 8, fixed: true })], [flat(2, 8.7)]);
    run(g, 2);
    expect(flying(g)).toBe(false);
    expect(where(g).x).toBeCloseTo(3, 1);
  });

  it('lets it go when it drops away faster than it sinks', () => {
    const g = start([shelf({ gate: { to: [3, 3] } }), { ...button, button: { opens: 'shelf', stays: true } }], [flat(2, 8.4), [[8.7, 2], [9.3, 2], [8.7, 2.1], [9.3, 2.1]]]);
    run(g, 3.5);
    expect(g.gliders!.count.takeOffs).toBeGreaterThan(0);
    expect(where(g).x).toBeGreaterThan(5);
  });
});

describe('where it is', () => {
  it('makes the same way on the moon, in twice the time or so', () => {
    const [farm, moon] = [start([], [flat(1, 9)]), start([], [flat(1, 9)], { ...glider, moon: true })];
    expect(Math.abs(ratio(moon) - ratio(farm))).toBeLessThan(0.15);
    const [a, b] = [settle(farm), settle(moon)];
    expect(b).toBeGreaterThan(1.3 * a);
  });

  it('glides up where things fall up', () => {
    const g = start([], [flat(2, 3)], { ...glider, upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    run(g, 1.5);
    expect(where(g).y).toBeGreaterThan(4);
    expect(where(g).x).toBeGreaterThan(4.5);
  });

  it('goes round a planet, and lands on it', () => {
    const planet = make('planet', { x: 5, y: 6, shape: { kind: 'ball', r: 1 }, planet: { reach: 4.5, pull: 10 } });
    const g = start([planet], [flat(4, 9.5)]);
    expect(settle(g)).toBeLessThan(20);
    expect(Math.hypot(where(g).x - 5, where(g).y - 6)).toBeLessThan(1.6);
  });

  it('is plain ink in the water', () => {
    const g = start([], [flat(4, 1)], { ...glider, water: [{ x: 0, y: 0, w: 10, h: 3 }] });
    run(g, 1);
    expect(flying(g)).toBe(false);
    expect(where(g).x).toBeCloseTo(5, 1);
  });

  it('is lifted by wind, and has enough of that in the end', () => {
    const fan = box('fan', 5, 0.3, 0.6, 2, { angle: 90, wind: { reach: 8, push: 15 } });
    const g = start([fan], [flat(1, 5)]);
    let top = 0;
    run(g, 8, () => (top = Math.max(top, where(g).y)));
    expect(top).toBeGreaterThan(5.2);
    expect(settle(g, 40)).toBeLessThan(40);
  });
});

describe('with the rest of the farm', () => {
  const inks = { inks: ['glider', 'normal', 'rope'] as InkChoice[] };

  it('tows what is tied to it', () => {
    const g = start([hen(2, 6.65), box('cliff', 1.3, 3.1, 2.6, 6.2)], [['glider', flat(0.4, 8.8, 4.2)], ['rope', [[2, 7.25], [2.4, 8.6]]]], { ...inks, pins: 1 });
    g.start();
    run(g, 2);
    expect(flying(g)).toBe(true);
    expect(g.body('hen')!.getPosition().x).toBeGreaterThan(3.5);
  });

  it('hangs like anything else from what cannot move', () => {
    const g = start([box('post', 5, 10, 0.4, 0.4)], [['glider', flat(2, 7)], ['rope', [[4, 7.25], [5, 9.5]]]], { ...inks, pins: 1 });
    g.start();
    run(g, 0.5);
    expect(flying(g)).toBe(false);
    expect(settle(g)).toBeLessThan(20);
    expect(where(g).y).toBeGreaterThan(5);
  });

  it('stays where it is pinned', () => {
    const g = start([], [flat(1, 8)], { ...glider, pins: 1 });
    expect(g.tapPin([2, 8])).toBe('pinned');
    g.start();
    run(g, 2);
    expect(flying(g)).toBe(false);
    expect(where(g).y).toBeCloseTo(8, 1);
  });

  it('flies on in two when scissors have been at it', () => {
    const g = start([make('snips', { x: 7, y: 8, angle: -90 })], [flat(1, 9.5, 3)]);
    run(g, 2.2);
    expect(g.drawn).toHaveLength(2);
    for (const i of [0, 1]) expect(flying(g, i)).toBe(true);
  });

  it('is cut into bits that go on the way it was going, also when that was back from a wall', () => {
    const g = start([], [flat(7, 9), flat(1, 9)]);
    run(g, 2);
    const [back, other] = g.drawn;
    expect(g.gliders!.noseOf(back)).toBe(0);
    g.gliders!.parted(back.body, other.body);
    expect(g.gliders!.noseOf(other)).toBe(0);
  });

  it('is a glider no more once it has caught fire', () => {
    const g = start([make('fire', { x: 5, y: 6 })], [flat(1, 8.2)]);
    let [lit, flew, air] = [0, 0, 0];
    run(g, 3, () => {
      if (!g.fires!.fuseOf(g.drawn[0]) || where(g).y < 1 || g.drawn[0].gone) return;
      lit++;
      if (flying(g)) flew++;
      if (!g.drawn[0].body.getContactList()) air++;
    });
    expect(lit).toBeGreaterThan(10);
    expect(air).toBeGreaterThan(5);
    expect(flew).toBeLessThan(2);
  });

  it('lands a good deal more softly than plain ink, unless it drops', () => {
    const dog: PieceDef = { id: 'dog', shape: { kind: 'dog', w: 1.4 }, x: 9, y: 0.49, density: 1, naps: 4 };
    const heard = (line: Vec[], more: Partial<LevelDef> = glider) => {
      const g = start([dog], [line], more);
      let most = 0;
      run(g, 6, () => g.hush!.rings.forEach((r) => (most = Math.max(most, r.loud))));
      return most;
    };
    expect(heard(flat(0.5, 4, 1.5))).toBeLessThan(0.4 * heard(flat(0.5, 4, 1.5), {}));
    const steep: Vec[] = [[1, 2], [1.6, 5]];
    expect(heard(steep)).toBeCloseTo(heard(steep, {}), 5);
  });

  it('has a reflection that flies the other way', () => {
    const g = start([], [flat(1, 9)], { ...glider, mirror: true });
    expect(g.drawn).toHaveLength(2);
    run(g, 0.9);
    expect(where(g, 1).x).toBeCloseTo(10 - where(g).x, 2);
    expect(where(g).x).toBeGreaterThan(2.8);
  });
});

describe('the dots', () => {
  it.each<[string, PieceDef[], Vec[], Partial<LevelDef>]>([
    ['an empty board', [], flat(0.6, 8), {}],
    ['a ledge', [box('ledge', 7, 4, 4, 0.4)], flat(0.6, 8), {}],
    ['a wall', [], flat(6, 9), {}],
    ['the moon', [], flat(0.6, 7), { moon: true }],
    ['a slanting line', [], [[4, 7], [1.5, 7.8]], {}],
  ])('tell where it comes down: %s', (_, pieces, line, more) => {
    const g = board(pieces, { ...glider, ...more });
    const course = courseOf(g, line)!;
    expect(course.lands).toBe(true);
    g.drawShape(line);
    const from = { ...where(g) };
    for (let i = 0; i < 900 && !(i > 10 && !flying(g)); i++) g.step();
    expect(Math.abs(where(g).x - from.x - course.end[0])).toBeLessThan(0.45);
    expect(Math.abs(where(g).y - from.y - course.end[1])).toBeLessThan(0.35);
  });

  it('promise nothing beyond the wind, or once a loose thing is in the way', () => {
    const fan = box('fan', 5, 0.3, 0.6, 2, { angle: 90, wind: { reach: 12, push: 15 } });
    expect(courseOf(start([fan], []), flat(1, 8))!.lands).toBe(false);
    expect(courseOf(board([hen(5, 5)], glider), flat(1, 7.2, 1))!.lands).toBe(false);
  });

  it('change nothing on the board', () => {
    const [a, b] = [start([hen(5, 0.45)], [flat(1, 9)]), start([hen(5, 0.45)], [flat(1, 9)])];
    run(a, 2, () => courseOf(a, flat(3, 11)));
    run(b, 2);
    expect(where(a)).toEqual(where(b));
  });
});

describe('undo, replay and free play', () => {
  const level: LevelDef = { ...bare([hen(2.5, 10)]), id: 'x', ink: 'glider' };
  const look = (g: Game) => [...g.pieces, ...g.drawn].map(({ body: b }) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  const steps = (a: Attempt, n: number) => {
    for (let i = 0; i < n; i++) a.step();
  };

  it('take back a line while another is in the air, on its way back from a wall', () => {
    const a = new Attempt(level);
    a.drawShape(flat(6.5, 9));
    steps(a, 130);
    const before = look(a);
    expect(a.gliders!.noseOf(a.drawn[0])).toBe(0);
    a.drawShape(flat(1, 12));
    steps(a, 30);
    const back = new Rewinder().undo(a)!;
    expect(look(back)).toEqual(before);
    expect(back.gliders!.noseOf(back.drawn[0])).toBe(0);
    back.waiting = false;
    steps(back, 60);
    const straight = new Attempt(level);
    straight.drawShape(flat(6.5, 9));
    steps(straight, 190);
    expect(look(back)).toEqual(look(straight));
  });

  it('a replay is the same', () => {
    const a = new Attempt(level);
    a.drawShape(flat(0.5, 9.4, 4));
    steps(a, 200);
    a.drawShape(flat(1, 12));
    steps(a, 200);
    const again = new Playback(a);
    while (again.steps < a.steps) again.step();
    expect(look(again)).toEqual(look(a));
  });

  it('free play knows which way it was going when the board is changed under it', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [] }, lines: [] });
    g.go();
    g.inkPick = 'glider';
    g.drawShape(flat(6.5, 9));
    run(g, 2.2);
    expect(g.gliders!.noseOf(g.drawn[0])).toBe(0);
    const { x } = where(g);
    const now = g.board();
    const next = g.changed({ now, next: now });
    expect(next.gliders!.noseOf(next.drawn[0])).toBe(0);
    run(next, 0.6);
    expect(where(next).x).toBeLessThan(x - 0.5);
  });
});

it('stays cheap, with the dots and all', () => {
  const watch = stopwatch();
  for (let n = 0; n < 3; n++) {
    const g = board([hen(3, 11), box('a', 5, 4, 2, 0.3)], glider);
    for (let i = 0; i < 8; i++) g.drawShape(flat(0.5 + (i % 4), 5 + i, 3));
    watch.time(() => run(g, 8));
    const dots = stopwatch();
    dots.time(() => {
      for (let i = 0; i < 100; i++) courseOf(g, flat(1, 12.5, 3));
    });
    expect(dots.best / 100).toBeLessThan(6);
  }
  expect(watch.best / 480).toBeLessThan(1);
});

describe('the levels', () => {
  const levels = LEVELS.filter((l) => l.chapter === 'glide');

  it('say in words what the ink does, as it is', () => {
    expect(levels).toHaveLength(6);
    expect(levels[0].intro).toContain('two metres across for every metre down');
    expect(GLIDE).toBe(2);
    expect(describeGliders()).toContain('2 metres across');
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s needs the ink', (id, l) => {
    const script = GLIDE_SOLUTIONS[id].map((s) => ({ ...s, ink: s.ink === 'rope' ? ('rope' as const) : ('normal' as const) }));
    expect(replay({ ...l, ink: undefined, inks: l.inks ? ['normal', 'rope'] : undefined }, script, 25).game.status).not.toBe('won');
  });

  it.each(levels.map((l) => [l.id, l] as const))('%s does not solve itself, and can be sent as a link', (_, l) => {
    const g = new Attempt(l);
    g.start();
    run(g, 20);
    expect(g.status).not.toBe('won');
    const back = decodeLevel(encodeLevel(l));
    expect(back.ok && [back.level.ink, back.level.inks]).toEqual([l.ink, l.inks]);
    expect(cleanLevel(l)).not.toBeNull();
  });

  it('hints show which end is the nose, and a line drawn from the other end is another line', () => {
    const l = levels[5];
    const plan = planOf(l, GLIDE_SOLUTIONS[l.id]);
    expect(plan[0].ends).toBeDefined();
    const after = (points: Vec[]) => {
      const a = new Attempt(l);
      expect(a.drawShape(points)).toBe(true);
      return todo(plan, a);
    };
    expect(after(plan[0].points)).toMatchObject({ type: 'draw', at: 1 });
    expect(after([...plan[0].points].reverse())).toEqual({ type: 'restart' });
  });
});
