import { describe, expect, it } from 'vitest';
import { aboutParts } from '../src/components/partNotes';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { starter } from '../src/editor/ops';
import { cleanLevel } from '../src/editor/validate';
import { MAGNETINK_LEVELS } from '../src/game/chapters/magnetink';
import { Game } from '../src/game/engine';
import { fieldAt } from '../src/game/magnets';
import { MOST, PER_METRE, REACH, isIron, liftsTo, pullOf } from '../src/game/magnetInk';
import { bodiesOf } from '../src/game/stroke';
import type { InkChoice, LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const DT = 1 / 60;
const INKS: InkChoice[] = ['normal', 'magnet'];

const ball = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'iron', shape: { kind: 'ball', r: 0.3 }, x, y, metal: true, ...extra });
const weight = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'iron', shape: { kind: 'box', w: 0.6, h: 0.6 }, x, y, metal: true, ...extra });
const key = (x: number, y: number, extra: Partial<PieceDef> = {}): PieceDef => ({ id: 'key', shape: { kind: 'ball', r: 0.42 }, x, y, key: 1, ...extra });
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const wood = (id: string, x0: number, x1: number, y0: number, y1: number, extra: Partial<PieceDef> = {}): PieceDef => ({
  id, shape: { kind: 'box', w: +(x1 - x0).toFixed(2), h: +(y1 - y0).toFixed(2) }, x: (x0 + x1) / 2, y: (y0 + y1) / 2, fixed: true, ...extra,
});
/** A line of magnet ink that is nailed up at both ends: a magnet where it was put. */
const nailed = (...lines: Vec[][]): Partial<LevelDef> => ({ sketch: lines.map((points) => ({ points, ink: 'magnet' as const, held: 'ends' as const })) });

/** A yard that nothing can win, with magnet ink in the pen. */
function yard(pieces: PieceDef[], extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, { inks: INKS, ...extra });
  g.inkPick = 'magnet';
  return g;
}
const draw = (g: Game, points: Vec[], ink: InkChoice = 'magnet') => {
  g.inkPick = ink;
  expect(g.drawShape(points)).toBe(true);
  return g.drawn[g.drawn.length - 1];
};
const at = (g: Game, id = 'iron') => g.body(id)!.getPosition();
const speed = (g: Game, id = 'iron') => g.body(id)!.getLinearVelocity();
/** What something in the air is pulled with besides its weight (m/s^2), from its speed after one step from rest. */
function pullOn(g: Game, id = 'iron'): { x: number; y: number } {
  g.step();
  const v = speed(g, id);
  return { x: v.x / DT, y: v.y / DT + 10 };
}
/** Seconds until the board has been still for a second, or Infinity. */
function rest(g: Game, within = 20): number {
  for (let i = 0; i < within * 60; i++) {
    g.step();
    if (g.settledFor > 1) return g.time - 1;
  }
  return Infinity;
}
const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.filter((d) => !d.gone).flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);

describe('the pull of magnet ink', () => {
  it('goes by the numbers in the rules', () => {
    expect([REACH, PER_METRE, MOST]).toEqual([4, 10, 30]);
    expect([0.5, 1, 2, 3, 8].map(pullOf)).toEqual([5, 10, 20, 30, 30]);
    // A metre of line never holds up what falls at 10, two do from 2 m, and three or more from a little under 2.5.
    expect(liftsTo(pullOf(1), 10)).toBe(0);
    expect(liftsTo(pullOf(2), 10)).toBeCloseTo(2, 2);
    expect(liftsTo(pullOf(3), 10)).toBeCloseTo(2.45, 1);
    expect(liftsTo(pullOf(9), 10)).toBe(liftsTo(pullOf(3), 10));
    // On the moon a metre is plenty.
    expect(liftsTo(pullOf(1), 2.5)).toBeGreaterThan(2.5);
  });

  it('is what a magnet of that strength would pull with, from as far', () => {
    for (const d of [0.8, 1.5, 2, 3, 3.9]) {
      const g = yard([ball(5, 6 - d)], nailed([[3.5, 6], [6.5, 6]]));
      draw(g, [[0.3, 13]], 'normal');
      const pull = pullOn(g);
      expect(pull.y).toBeCloseTo(30 * fieldAt(d, REACH), 1);
      expect(pull.x).toBeCloseTo(0, 3);
    }
    expect(fieldAt(2, REACH)).toBe(0.5);
    const far = yard([ball(5, 1.9)], nailed([[3.5, 6], [6.5, 6]]));
    draw(far, [[0.3, 13]], 'normal');
    expect(pullOn(far).y).toBeCloseTo(0, 6);
  });

  it.each([[0.5, 5], [1, 10], [2, 20], [3, 30], [5, 30]])('of %d m of line is %d at the line', (metres, most) => {
    const g = yard([ball(5, 4.5)], nailed([[5 - metres / 2, 6], [5 + metres / 2, 6]]));
    draw(g, [[0.3, 13]], 'normal');
    expect(pullOn(g).y).toBeCloseTo(most * fieldAt(1.5, REACH), 1);
  });

  it('comes from the nearest point of the line, not from its middle', () => {
    // Off the end of a line that lies level: straight along it, towards that end.
    const g = yard([ball(8.5, 6)], nailed([[2, 6], [7, 6]]));
    draw(g, [[0.3, 13]], 'normal');
    const pull = pullOn(g);
    expect(pull.x).toBeCloseTo(-30 * fieldAt(1.5, REACH), 1);
    expect(pull.y).toBeCloseTo(0, 2);
    // Under any part of it: straight up, however far that is from its middle.
    const under = yard([ball(2.5, 4.5)], nailed([[2, 6], [7, 6]]));
    draw(under, [[0.3, 13]], 'normal');
    const up = pullOn(under);
    expect(up.x).toBeCloseTo(0, 2);
    expect(up.y).toBeCloseTo(30 * fieldAt(1.5, REACH), 1);
  });

  it('is on iron only: weights, cannonballs, buckets and keys, loose or not', () => {
    expect(isIron(ball(0, 0))).toBe(true);
    expect(isIron(key(0, 0))).toBe(true);
    expect(isIron(weight(0, 0, { fixed: true }))).toBe(true);
    expect(isIron({ id: 'cup', shape: { kind: 'cup', w: 1.6, h: 1.3, t: 0.15 }, x: 0, y: 0, metal: true })).toBe(true);
    expect(isIron(hen(0, 0))).toBe(false);
    expect(isIron(wood('cage', 0, 1, 0, 1, { cage: 1 }))).toBe(false);
    expect(isIron(wood('door', 0, 1, 0, 1, { locked: 1 }))).toBe(false);
    const g = yard([hen(3.5, 0.45), key(6.6, 0.42)], nailed([[4.6, 0.3], [5.4, 0.3]]));
    draw(g, [[0.3, 13]], 'normal');
    run(g, 1.5);
    expect(at(g, 'hen').x).toBeCloseTo(3.5, 2);
    expect(at(g, 'key').x).toBeLessThan(6.1);
  });

  it('goes through walls and the bars of a cage', () => {
    const g = yard([wood('wall', 4.9, 5.1, 0, 3), key(6.5, 0.42), wood('cage', 5.5, 7.5, 0, 2, { cage: 2 })], nailed([[2, 0.5], [4.5, 0.5]]));
    draw(g, [[0.3, 13]], 'normal');
    run(g, 2);
    // It has rolled up against the bars on the side of the line.
    expect(at(g, 'key').x).toBeLessThan(6.2);
  });

  it('takes no notice of a magnet, nor a magnet of it, and two lines leave each other alone', () => {
    const g = yard([{ id: 'magnet', shape: { kind: 'box', w: 1, h: 1 }, x: 5, y: 8, fixed: true, magnet: { reach: 6, pull: 25 } }]);
    const one = draw(g, [[3, 6], [5, 6]]);
    const other = draw(g, [[5.5, 6.5], [7.5, 6.5]]);
    run(g, 0.3);
    for (const line of [one, other]) {
      expect(line.body.getLinearVelocity().x).toBeCloseTo(0, 6);
      expect(line.body.getLinearVelocity().y).toBeCloseTo(-3, 1);
    }
  });

  it('is the same where things fall upwards, and stronger than the weight of things on the moon', () => {
    const up = yard([ball(5, 4.5)], { ...nailed([[3.5, 6], [6.5, 6]]), upside: [{ x: 0, y: 0, w: 10, h: 14 }] });
    draw(up, [[0.3, 13]], 'normal');
    up.step();
    expect(speed(up).y / DT - 10).toBeCloseTo(30 * fieldAt(1.5, REACH), 1);
    // A metre of line on a shelf: on the farm the ball stays down, on the moon it comes up.
    const shelf = [wood('shelf', 3, 7, 1.6, 1.7), ball(5, 0.3)];
    const farm = yard(shelf);
    draw(farm, [[4.5, 1.9], [5.5, 1.9]]);
    run(farm, 2);
    expect(at(farm).y).toBeLessThan(0.35);
    const moon = yard(shelf, { moon: true });
    draw(moon, [[4.5, 1.9], [5.5, 1.9]]);
    run(moon, 3);
    expect(at(moon).y).toBeGreaterThan(1.2);
  });
});

describe('a loose line of magnet ink', () => {
  it('is pulled to the iron as hard as the iron to it', () => {
    const g = yard([weight(6.5, 6)]);
    const line = draw(g, [[3, 6], [5, 6]]);
    g.step();
    const [vi, vl] = [speed(g), line.body.getLinearVelocity()];
    const [mi, ml] = [g.body('iron')!.getMass(), line.body.getMass()];
    expect(vi.x).toBeLessThan(0);
    expect(vl.x).toBeGreaterThan(0);
    expect(mi * vi.x + ml * vl.x).toBeCloseTo(0, 6);
    expect(mi * (vi.y + 10 * DT) + ml * (vl.y + 10 * DT)).toBeCloseTo(0, 6);
    // Ink is light: it is the line that does the moving.
    expect(vl.x).toBeGreaterThan(-3 * vi.x);
  });

  it('flies to a weight, clamps on and lies still', () => {
    const g = yard([weight(6.5, 0.3)]);
    const line = draw(g, [[3, 0.6], [5, 0.6]]);
    const took = rest(g);
    expect(took).toBeLessThan(5);
    // The weight has hardly moved, and the line has come all the way.
    expect(at(g).x).toBeGreaterThan(6.2);
    const end = line.body.getWorldPoint(line.body.getLocalCenter()).x + 1;
    expect(end).toBeGreaterThan(at(g).x - 0.45);
    // And there it stays: nothing creeps or trembles.
    const was = look(g);
    run(g, 4);
    look(g).forEach((p, i) => p.forEach((v, k) => expect(v).toBeCloseTo(was[i][k], 3)));
    expect(g.isMoving()).toBe(false);
  });

  it('hangs on to iron that is nailed down', () => {
    const g = yard([weight(5, 6, { fixed: true, density: 10 })]);
    const line = draw(g, [[4, 4.8], [6, 4.8]]);
    expect(rest(g)).toBeLessThan(5);
    // Right under it, a few millimetres off, with all its weight.
    expect(line.body.getWorldCenter().y).toBeGreaterThan(5.55);
    expect(line.body.getWorldCenter().y).toBeLessThan(5.7);
    // The bigger the iron, the harder it is pulled there: a little bit of it lets a long line go.
    const small = yard([weight(5, 6, { fixed: true, shape: { kind: 'box', w: 0.1, h: 0.1 } })]);
    const long = draw(small, [[3.5, 5.3], [6.5, 5.3]]);
    run(small, 2);
    expect(long.body.getWorldCenter().y).toBeLessThan(1);
  });

  it('holds itself up between two plates of iron, and carries a hen across', () => {
    const level = MAGNETINK_LEVELS.find((l) => l.id === 'magnetink-bridge')!;
    const { game } = replay(level, SOLUTIONS[level.id]);
    expect(game.status).toBe('won');
    // The same line of plain ink drops into the gap.
    const plain = replay({ ...level, ink: undefined }, SOLUTIONS[level.id], 8).game;
    expect(plain.status).toBe('running');
    expect(plain.drawn[0].body.getWorldCenter().y).toBeLessThan(1);
  });

  it('pulls a key up to it through a shelf, if it is long enough', () => {
    const lifted = (metres: number) => {
      const g = yard([wood('shelf', 2, 8, 1.8, 1.9), key(5, 0.42)]);
      draw(g, [[5 - metres / 2, 2.1], [5 + metres / 2, 2.1]]);
      run(g, 3);
      return at(g, 'key').y;
    };
    expect(lifted(1)).toBeLessThan(0.5);
    expect(lifted(2.5)).toBeGreaterThan(1.3);
  });

  it('clanks when iron meets it fast, and not when it lies against it', () => {
    const g = yard([wood('shelf', 2, 8, 2.4, 2.5), ball(5, 0.3)]);
    draw(g, [[3.5, 2.7], [6.5, 2.7]]);
    run(g, 0.2);
    expect(g.magnetInk!.count.inkClanks).toBe(0);
    const soft = yard([weight(6.5, 0.3)]);
    draw(soft, [[5.2, 0.1], [6.1, 0.1]]);
    run(soft, 3);
    expect(soft.magnetInk!.count.inkClanks).toBe(0);
    const hard = yard([ball(5, 0.3)]);
    draw(hard, [[3.5, 2.7], [6.5, 2.7]]);
    run(hard, 2);
    expect(hard.magnetInk!.count.inkClanks).toBe(1);
    expect(hard.magnetInk!.clankSize).toBeGreaterThan(0);
  });
});

describe('iron on magnet ink', () => {
  it('doesn\u2019t spring off it, however springy it is and however hard it lands', () => {
    const g = yard([ball(5, 4, { bounce: 0.8 })]);
    draw(g, [[3.5, 0.1], [6.5, 0.1]]);
    let met = false;
    let up = 0;
    for (let i = 0; i < 240; i++) {
      const before = speed(g).y;
      g.step();
      // They have met once it is stopped short in its fall.
      if (before < -3 && speed(g).y > before + 2) met = true;
      if (met) up = Math.max(up, speed(g).y);
    }
    expect(met).toBe(true);
    expect(up).toBeLessThan(0.5);
    expect(at(g).y).toBeLessThan(0.6);
  });
});

describe('magnet ink and the tools', () => {
  it('a line that is nailed up or whistled at pulls from where it is, and iron that is whistled at stays', () => {
    const g = yard([key(2.5, 0.42)], { whistles: 2 });
    const line = draw(g, [[5, 2], [7.5, 2]]);
    expect(g.whistle([6, 2])).toBe(true);
    run(g, 1.5);
    // The line has not come down, and the key has come to it.
    expect(line.body.getWorldCenter().y).toBeCloseTo(2, 2);
    expect(at(g, 'key').x).toBeGreaterThan(3.5);
    const held = yard([key(3.2, 0.42)], { ...nailed([[5, 0.4], [7.5, 0.4]]), whistles: 1 });
    draw(held, [[0.3, 13]], 'normal');
    expect(held.whistle([3.2, 0.42])).toBe(true);
    run(held, 2);
    expect(at(held, 'key').x).toBeCloseTo(3.2, 2);
    run(held, 2.5);
    expect(at(held, 'key').x).toBeGreaterThan(4);
  });

  it('a knife leaves two lines that pull half as hard each', () => {
    const g = yard([], { knives: 1 });
    draw(g, [[3, 0.2], [6, 0.2]]);
    run(g, 0.5);
    expect(g.magnetInk!.fields().map((f) => f.pull)).toEqual([30]);
    expect(g.cut([4.5, 1], [4.5, 0])).toBe(true);
    run(g, 1);
    const halves = g.magnetInk!.fields();
    expect(halves).toHaveLength(2);
    // A little of the line is lost where the knife went.
    for (const half of halves) {
      expect(half.pull).toBeGreaterThan(13);
      expect(half.pull).toBeLessThanOrEqual(15);
    }
  });

  it('rubbed out, it lets go', () => {
    const g = yard([wood('shelf', 2, 8, 1.8, 1.9), ball(5, 0.3)], { erasers: 1 });
    const line = draw(g, [[3.5, 2.1], [6.5, 2.1]]);
    expect(rest(g)).toBeLessThan(6);
    expect(at(g).y).toBeGreaterThan(1.3);
    expect(g.rubOut(line)).toBe(true);
    run(g, 2);
    expect(at(g).y).toBeLessThan(0.35);
    expect(g.magnetInk!.fields()).toHaveLength(0);
  });

  it('wakes iron that sleeps when a line is drawn by it', () => {
    const g = yard([key(3, 0.42)]);
    draw(g, [[0.3, 13]], 'normal');
    rest(g);
    expect(g.body('key')!.isAwake()).toBe(false);
    draw(g, [[5, 0.2], [7, 0.2]]);
    run(g, 1);
    expect(at(g, 'key').x).toBeGreaterThan(3.2);
  });

  it('weighs a pan down by what clings to the weight in it', () => {
    const level = MAGNETINK_LEVELS.find((l) => l.id === 'magnetink-scale')!;
    const g = board(level.pieces, { ...level, win: bare().win });
    g.inkPick = 'magnet';
    g.drawShape(SOLUTIONS[level.id][0].points);
    run(g, 4);
    const [left, right] = g.scales!.scales[0].pans;
    expect(right.body.getPosition().y).toBeLessThan(left.body.getPosition().y - 0.5);
  });

  it('pulls as hard on a level with rope, where a step is three', () => {
    const one = yard([ball(5, 4.5)], nailed([[3.5, 6], [6.5, 6]]));
    const three = yard([ball(5, 4.5)], { ...nailed([[3.5, 6], [6.5, 6]]), inks: [...INKS, 'rope'] });
    for (const g of [one, three]) draw(g, [[0.3, 13]], 'normal');
    draw(three, [[0.5, 9], [1.5, 9]], 'rope');
    draw(one, [[0.5, 9], [1.5, 9]], 'normal');
    run(one, 0.1);
    run(three, 0.1);
    expect(speed(three).y).toBeCloseTo(speed(one).y, 2);
  });
});

describe('undo, replay and cost', () => {
  const level: LevelDef = { ...bare([key(3, 0.42), weight(7.5, 0.3), wood('shelf', 4, 8, 2, 2.1)]), id: 'x', inks: INKS };
  const steps = (a: Attempt, seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) a.step();
  };

  it('takes a line back, and its pull with it', () => {
    const a = new Attempt(level);
    a.inkPick = 'magnet';
    a.drawShape([[4.5, 2.3], [7, 2.3]]);
    steps(a, 0.7);
    const before = look(a);
    expect(a.drawShape([[8.6, 4], [9.6, 4]])).toBe(true);
    steps(a, 0.5);
    const back = new Rewinder().undo(a)!;
    expect(back.shapes).toHaveLength(1);
    expect(look(back)).toEqual(before);
    back.waiting = false;
    const again = new Attempt(level);
    again.inkPick = 'magnet';
    again.drawShape([[4.5, 2.3], [7, 2.3]]);
    steps(again, 0.7 + 2);
    steps(back, 2);
    expect(look(back)).toEqual(look(again));
  });

  it('plays the same every time', () => {
    const play = () => {
      const a = new Attempt(level);
      a.inkPick = 'magnet';
      a.drawShape([[4.5, 2.3], [7, 2.3]]);
      steps(a, 1.1);
      a.drawShape([[4, 0.6], [5.5, 0.2]]);
      steps(a, 5);
      return look(a);
    };
    expect(play()).toEqual(play());
  });

  it('costs next to nothing, with a lot of lines and a lot of iron', () => {
    const iron = Array.from({ length: 14 }, (_, i) => (i % 2 ? ball : weight)(0.7 + (i % 7) * 1.4, 0.4 + Math.floor(i / 7) * 5, { id: `iron${i}` }));
    const lines = Array.from({ length: 10 }, (_, i): Vec[] => [[0.5 + (i % 5) * 1.9, 2 + Math.floor(i / 5) * 5 + (i % 3) * 0.5], [1.9 + (i % 5) * 1.9, 2.4 + Math.floor(i / 5) * 5]]);
    const busy = (ink: InkChoice) => {
      const watch = stopwatch();
      for (let n = 0; n < 4; n++) {
        const g = yard(iron);
        for (const points of lines) draw(g, points, ink);
        watch.time(() => run(g, 3));
      }
      return watch.best / 180;
    };
    // The whole step, and what the ink adds to one with as many plain lines.
    const [magnet, plain] = [busy('magnet'), busy('normal')];
    expect(magnet).toBeLessThan(1);
    expect(magnet - plain).toBeLessThan(0.4);
    // A board that has come to rest is not looked at again.
    const g = yard(iron);
    for (const points of lines) draw(g, points);
    rest(g, 40);
    const idle = stopwatch();
    for (let n = 0; n < 4; n++) idle.time(() => run(g, 3));
    expect(idle.best / 180).toBeLessThan(0.15);
    expect(g.isMoving()).toBe(false);
  });
});

describe('magnet ink in words, and in the editor', () => {
  it('is described for a screen reader', () => {
    const g = yard([key(3, 0.42), weight(7, 0.3, { fixed: true })]);
    expect(aboutParts(g).join(' ')).toMatch(/Magnet ink pulls iron from up to 4 metres away.*2 things here are iron, 1 of them loose\./);
    expect(aboutParts(yard([hen(3, 0.45)])).join(' ')).toMatch(/Nothing here is iron\./);
  });

  it('lets iron be nailed down, for a line to hold on to', () => {
    const level = cleanLevel({
      ...starter(3),
      ink: 'magnet',
      pieces: [...starter(3).pieces, { id: 'plate', shape: { kind: 'box', w: 0.6, h: 0.2 }, x: 5, y: 6, fixed: true, metal: true, density: 10 }, { id: 'bolt', shape: { kind: 'ball', r: 0.2 }, x: 2, y: 6, fixed: true, metal: true }],
    });
    expect(level?.pieces.find((p) => p.id === 'plate')).toMatchObject({ fixed: true, metal: true, density: 10 });
    expect(level?.pieces.find((p) => p.id === 'bolt')).toMatchObject({ fixed: true, metal: true });
    // And the link says so: it plays as it was made.
    const link = decodeLevel(encodeLevel(level!));
    const back = link.ok ? link.level : level!;
    expect(link.ok).toBe(true);
    expect(back.pieces.filter((p) => p.metal && p.fixed)).toHaveLength(2);
    const g = new Game(back);
    g.drawShape([[4, 5], [6, 5]]);
    run(g, 2);
    expect(g.drawn[0].body.getWorldCenter().y).toBeGreaterThan(5.6);
  });
});
