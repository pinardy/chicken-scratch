import { Vec2 } from 'planck';
import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { PENS_LEVELS } from '../src/game/chapters/pens';
import type { Game } from '../src/game/engine';
import { costOf } from '../src/fair/gauntlet/draw';
import { pathLength } from '../src/game/geometry';
import { describe as describeStep, planOf, sayWhere, todo } from '../src/game/hints';
import { LAG } from '../src/game/echo';
import { PEN_DOT, PEN_IDS, PEN_W, describePens, dotInk, inkRate, penFor } from '../src/game/nibs';
import { SNAP } from '../src/game/pens';
import { Playback } from '../src/game/playback';
import { weightOf } from '../src/game/scales';
import { LEAST } from '../src/game/snips';
import { PENS_SOLUTIONS } from '../src/game/solutions/pens';
import { DOT_R, STROKE_W, bodiesOf, inkCost } from '../src/game/stroke';
import type { LevelDef, PenId, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { tumble } from './jumble';
import { replay } from './replay';
import { stopwatch } from './stopwatch';

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, ...more });
const fixed = { fixed: true };
const hen = (x: number, y: number, r = 0.45, id = 'hen'): PieceDef => ({ id, shape: { kind: 'ball', r }, x, y });
/** Two posts, and what is drawn lies across them. */
const POSTS = [box('a', 1.5, 2, 2, 4, fixed), box('b', 8.5, 2, 2, 4, fixed)];
const PLANK: Vec[] = [[1, 4.2], [9, 4.2]];
const ALL: PenId[] = ['normal', 'thin', 'thick'];
const massOf = (g: Game, i = 0) => bodiesOf(g.drawn[i]).reduce((n, b) => n + b.getMass(), 0);
/** A board with the posts, a line of that pen across them, and a hen so far above it. */
function drop(pen: PenId, from: number, more: PieceDef[] = [], extra: Partial<LevelDef> = {}): Game {
  const g = board([...POSTS, hen(5, 4.2 + 0.16 + 0.45 + from), ...more], { pens: ALL, ...extra });
  g.penPick = pen;
  expect(g.drawShape(PLANK)).toBe(true);
  return g;
}
const henY = (g: Game, id = 'hen') => g.body(id)!.getPosition().y;

describe('three pens', () => {
  it('draw half as wide and twice as wide, and weigh as much as there is of them', () => {
    expect(PEN_W).toEqual({ normal: STROKE_W, thin: STROKE_W / 2, thick: STROKE_W * 2 });
    expect(PEN_DOT.normal).toBe(DOT_R);
    const mass = ALL.map((pen) => {
      const g = board([], { pens: ALL });
      g.penPick = pen;
      g.drawShape([[2, 5], [6, 5]]);
      expect(g.drawn[0].pen).toBe(pen === 'normal' ? undefined : pen);
      return massOf(g);
    });
    expect(mass[1] / mass[0]).toBeCloseTo(0.5, 1);
    expect(mass[2] / mass[0]).toBeCloseTo(2, 1);
    // And what the scales say of a line while it is being drawn is the same story.
    expect(weightOf([[0, 0], [2, 0]], 'normal', 'thin')).toBeCloseTo(1, 6);
    expect(weightOf([[0, 0], [2, 0]], 'normal', 'thick')).toBeCloseTo(4, 6);
    expect(weightOf([[0, 0], [2, 0]], 'normal')).toBeCloseTo(2, 6);
  });

  it('make a small dot and a big one, half and twice as heavy near enough', () => {
    const mass = ALL.map((pen) => {
      const g = board([], { pens: ALL });
      g.penPick = pen;
      g.drawShape([[5, 5]]);
      return massOf(g);
    });
    expect(mass[1] / mass[0]).toBeGreaterThan(0.4);
    expect(mass[1] / mass[0]).toBeLessThan(0.6);
    expect(mass[2] / mass[0]).toBeGreaterThan(1.8);
    expect(mass[2] / mass[0]).toBeLessThan(2.2);
    expect(dotInk('thin')).toBeLessThan(dotInk('normal'));
  });

  it('cost ink by weight: the thin one goes twice as far, the thick one half', () => {
    expect([inkRate('thin'), inkRate('normal'), inkRate('thick')]).toEqual([0.5, 1, 2]);
    const line: Vec[] = [[1, 6], [5, 6]];
    expect(inkCost(line, 'thin')).toBeCloseTo(2, 6);
    expect(inkCost(line, 'thick')).toBeCloseTo(8, 6);
    expect(inkCost(line)).toBeCloseTo(4, 6);
    const left = ALL.map((pen) => {
      const g = board([], { pens: ALL, inkLimit: 10 });
      g.penPick = pen;
      g.drawShape(line);
      return g.inkLeft;
    });
    expect(left[0]).toBeCloseTo(6, 1);
    expect(left[1]).toBeCloseTo(8, 1);
    expect(left[2]).toBeCloseTo(2, 1);
    // A pot that is too small stops the thick pen after half the way, and lets the thin one go all of it.
    const long = (pen: PenId) => {
      const g = board([], { pens: ALL, inkLimit: 4 });
      g.penPick = pen;
      g.beginStroke([1, 6]);
      for (let x = 1.2; x <= 7.01; x += 0.2) g.extendStroke([x, 6]);
      g.endStroke();
      const [a, b] = [g.drawn[0].points[0], g.drawn[0].points.at(-1)!];
      return Math.abs(b[0] - a[0]);
    };
    expect(long('thick')).toBeCloseTo(2, 0);
    expect(long('normal')).toBeCloseTo(4, 0);
    expect(long('thin')).toBeCloseTo(6, 0);
  });

  it('are only there on levels that offer them, and only those that are offered', () => {
    const g = board([]);
    g.penPick = 'thick';
    expect(g.penPick).toBe('normal');
    g.drawShape([[2, 5], [6, 5]]);
    expect(g.drawn[0].pen).toBeUndefined();
    expect(g.pens).toBeNull();
    const h = board([], { pens: ['normal', 'thin'] });
    h.penPick = 'thick';
    expect(h.penPick).toBe('normal');
    h.penPick = 'thin';
    expect(h.penPick).toBe('thin');
    // One pen alone is what everything is drawn with.
    const k = board([], { pens: ['thick'] });
    k.drawShape([[2, 5], [6, 5]]);
    expect(k.drawn[0].pen).toBe('thick');
  });

  it('need room for their whole width: a thick line is turned down where the usual one fits', () => {
    const roofed = [box('floor', 5, 3, 8, 0.4, fixed), box('roof', 5, 3.2 + 0.28 + 0.2, 8, 0.4, fixed)];
    const fits = (pen: PenId) => {
      const g = board(roofed, { pens: ALL });
      g.penPick = pen;
      return g.drawShape([[2, 3.34], [8, 3.34]]);
    };
    expect(fits('thin')).toBe(true);
    expect(fits('normal')).toBe(true);
    expect(fits('thick')).toBe(false);
  });

  it('slip through a slot, or do not: a thin stick goes where the usual one stays', () => {
    const slot = [box('l', 2.435, 5, 5, 0.4, fixed), box('r', 7.565, 5, 5, 0.4, fixed)];
    const falls = (pen: PenId) => {
      const g = board(slot, { pens: ALL });
      g.penPick = pen;
      g.drawShape([[5, 7.2], [5, 6]]);
      run(g, 3);
      return g.drawn[0].body.getWorldCenter().y;
    };
    expect(falls('thin')).toBeLessThan(2);
    expect(falls('normal')).toBeGreaterThan(5);
    expect(falls('thick')).toBeGreaterThan(5);
  });

  it('mean nothing to a rope, which is as thick as ever', () => {
    expect(penFor('rope', 'thick')).toBe('normal');
    expect(penFor('elastic', 'thin')).toBe('normal');
    expect(penFor('bouncy', 'thin')).toBe('thin');
    const g = board([box('beam', 5, 12, 6, 0.3, fixed), hen(6, 6, 0.4)], { inks: ['rope', 'normal'], pens: ALL });
    g.penPick = 'thick';
    g.drawShape([[4, 11.85], [6, 6.4]]);
    expect(g.drawn).toHaveLength(1);
    expect(g.drawn[0].pen).toBeUndefined();
    const h = board([box('beam', 5, 12, 6, 0.3, fixed), hen(6, 6, 0.4)], { inks: ['rope', 'normal'] });
    h.drawShape([[4, 11.85], [6, 6.4]]);
    run(g, 2);
    run(h, 2);
    expect(g.body('hen')!.getPosition()).toEqual(h.body('hen')!.getPosition());
  });
});

describe('a thin line', () => {
  it(`snaps under a hen that falls far enough, and not under one that does not: ${SNAP} m/s is the line`, () => {
    const soft = drop('thin', 0.3);
    run(soft, 3);
    expect(soft.pens!.count.lineSnaps).toBe(0);
    expect(soft.pens!.count.lineCracks).toBeGreaterThan(0);
    expect(soft.drawn).toHaveLength(1);
    expect(henY(soft)).toBeGreaterThan(4);
    expect(soft.pens!.wearOf(soft.drawn[0])!.worst).toBeLessThan(1);

    const hard = drop('thin', 1.5);
    run(hard, 3);
    expect(hard.pens!.count.lineSnaps).toBe(1);
    expect(hard.drawn).toHaveLength(2);
    // Two halves, one shape, as under the knife.
    expect(hard.shapes).toHaveLength(1);
    expect(hard.drawn.every((d) => d.pen === 'thin')).toBe(true);
    expect(henY(hard)).toBeLessThan(1);
    expect(massOf(hard, 0) + massOf(hard, 1)).toBeCloseTo(massOf(soft), 1);
    run(hard, 6);
    expect(hard.isMoving()).toBe(false);
  });

  it('is the only one that does: the usual line and the thick one take the same fall', () => {
    for (const pen of ['normal', 'thick'] as const) {
      const g = drop(pen, 3);
      run(g, 3);
      expect(g.pens!.count).toEqual({ lineCracks: 0, lineSnaps: 0 });
      expect(g.drawn).toHaveLength(1);
      expect(henY(g)).toBeGreaterThan(4);
    }
  });

  it('holds any weight that is set down on it, or rolls on to it', () => {
    const g = board([...POSTS, hen(5, 4.58), hen(4, 4.58, 0.45, 'b'), hen(6, 4.58, 0.45, 'c'), box('load', 5, 5.46, 2.4, 0.8, { density: 3 })], { pens: ALL });
    g.penPick = 'thin';
    g.drawShape([[1, 4.06], [9, 4.06]]);
    run(g, 5);
    expect(g.pens!.count.lineSnaps).toBe(0);
    expect(henY(g)).toBeGreaterThan(4);
    // Off a slope and on to it, with no drop to speak of.
    const roll = board([box('a', 1.5, 2, 2, 4, fixed), box('b', 8.5, 2, 2, 4, fixed), box('ramp', 1.2, 4.6, 2.4, 0.3, { ...fixed, angle: -12 }), hen(0.6, 5.5)], { pens: ALL });
    roll.penPick = 'thin';
    expect(roll.drawShape([[2.5, 4.12], [9, 4.08]])).toBe(true);
    run(roll, 6);
    expect(roll.pens!.count.lineSnaps).toBe(0);
    expect(roll.body('hen')!.getPosition().x).toBeGreaterThan(5);
  });

  it('breaks once: neither half goes again, and a short line or a dot never does', () => {
    const g = drop('thin', 1.5, [box('late', 3.2, 12, 0.8, 0.8, { density: 2 })], { water: undefined });
    run(g, 6);
    expect(g.pens!.count.lineSnaps).toBe(1);
    expect(g.drawn).toHaveLength(2);
    const short = board([box('a', 4.7, 2, 0.3, 4, fixed), box('b', 5.2, 2, 0.3, 4, fixed), hen(4.95, 7.5)], { pens: ALL });
    short.penPick = 'thin';
    expect(LEAST).toBeGreaterThan(0.55);
    short.drawShape([[4.7, 4.2], [5.22, 4.2]]);
    short.drawShape([[4.95, 4.5]]);
    run(short, 3);
    expect(short.pens!.count.lineSnaps).toBe(0);
    expect(short.drawn).toHaveLength(2);
  });

  it('breaks where it was hit, and never leaves a crumb at the end', () => {
    for (const x of [2.8, 5, 7.3]) {
      const g = board([...POSTS, hen(x, 6.5)], { pens: ALL });
      g.penPick = 'thin';
      g.drawShape(PLANK);
      run(g, 2);
      expect(g.drawn).toHaveLength(2);
      expect(Math.abs(g.pens!.breaks[0].at[0] - x)).toBeLessThan(0.25);
      for (const d of g.drawn) expect(pathLength(d.points)).toBeGreaterThan(0.25);
    }
  });

  it('lets what broke it go on down, with most of its speed', () => {
    const g = drop('thin', 2);
    let least = 0;
    run(g, 1.2, () => (least = Math.min(least, g.body('hen')!.getLinearVelocity().y)));
    const free = board([hen(5, 4.2 + 0.16 + 0.45 + 2)]);
    free.drawShape([[0.5, 13], [0.8, 13]]);
    let open = 0;
    run(free, 1.2, () => (open = Math.min(open, free.body('hen')!.getLinearVelocity().y)));
    expect(henY(g)).toBeLessThan(2);
    expect(least).toBeLessThan(0.75 * open);
  });

  it('costs next to nothing on a board full of them', () => {
    const g = board([box('floor', 5, 0.2, 10, 0.4, fixed)], { pens: ['thin'] });
    for (let i = 0; i < 24; i++) g.drawShape([[0.4 + (i % 6) * 1.55, 1 + Math.floor(i / 6) * 0.5], [1.6 + (i % 6) * 1.55, 1.1 + Math.floor(i / 6) * 0.5]]);
    run(g, 1);
    const plain = board([box('floor', 5, 0.2, 10, 0.4, fixed)]);
    for (let i = 0; i < 24; i++) plain.drawShape([[0.4 + (i % 6) * 1.55, 1 + Math.floor(i / 6) * 0.5], [1.6 + (i % 6) * 1.55, 1.1 + Math.floor(i / 6) * 0.5]]);
    run(plain, 1);
    const [thin, usual] = [stopwatch(), stopwatch()];
    for (let k = 0; k < 4; k++) {
      thin.time(() => run(g, 1));
      usual.time(() => run(plain, 1));
    }
    expect(thin.best / 60).toBeLessThan(1);
    expect((thin.best - usual.best) / 60).toBeLessThan(0.25);
  });
});

describe('pens and the rest of the yard', () => {
  it('a knife leaves two halves of the same pen, and the mirror draws its twin with it', () => {
    const g = board(POSTS, { pens: ALL, knives: 1 });
    g.penPick = 'thick';
    g.drawShape(PLANK);
    const whole = massOf(g);
    run(g, 1);
    expect(g.cut([5, 3], [5, 5.5])).toBe(true);
    expect(g.drawn).toHaveLength(2);
    expect(g.drawn.map((d) => d.pen)).toEqual(['thick', 'thick']);
    expect(massOf(g, 0) + massOf(g, 1)).toBeGreaterThan(0.85 * whole);
    expect(massOf(g, 0) + massOf(g, 1)).toBeLessThan(whole);

    const m = board([box('floor', 5, 0.2, 10, 0.4, fixed)], { pens: ALL, mirror: true });
    m.penPick = 'thin';
    m.drawShape([[1, 3], [3.5, 3.4]]);
    expect(m.drawn).toHaveLength(2);
    expect(m.drawn.map((d) => d.pen)).toEqual(['thin', 'thin']);
    expect(massOf(m, 1)).toBeCloseTo(massOf(m, 0), 6);
    // The thick pen keeps further from the glass.
    const edge = (pen: PenId) => {
      const k = board([], { pens: ALL, mirror: true });
      k.penPick = pen;
      k.drawShape([[2, 5], [4.99, 5]]);
      return Math.max(...k.drawn[0].points.map((p) => k.drawn[0].body.getWorldPoint(new Vec2(p[0], p[1])).x));
    };
    expect(edge('thick')).toBeLessThan(edge('normal') - 0.05);
    expect(edge('thin')).toBeGreaterThan(edge('normal') + 0.02);
  });

  it('an echo comes in the pen of the line it echoes', () => {
    const g = board([box('floor', 5, 0.2, 10, 0.4, fixed)], { ink: 'echo', pens: ALL });
    g.penPick = 'thick';
    g.drawShape([[2, 6], [5, 6]]);
    g.penPick = 'thin';
    run(g, LAG + 0.5);
    expect(g.drawn).toHaveLength(2);
    expect(g.drawn[1].pen).toBe('thick');
    expect(massOf(g, 1)).toBeCloseTo(massOf(g, 0), 6);
  });

  it('a thin line burns like any other, and a thick one takes as long by the metre', () => {
    const burn = (pen: PenId) => {
      const g = board([{ id: 'fire', shape: { kind: 'box', w: 1, h: 0.4 }, x: 1, y: 3, fixed: true, fire: true }, box('b', 5.2, 1.6, 6.8, 3.2, fixed)], { pens: ALL });
      g.penPick = pen;
      expect(g.drawShape([[1, 3.2 + PEN_W[pen] / 2 + 0.05], [8.4, 3.2 + PEN_W[pen] / 2 + 0.05]])).toBe(true);
      for (let i = 0; i < 30 * 60 && !g.drawn.every((d) => d.gone); i++) g.step();
      return g.time;
    };
    const [usual, thin, thick] = [burn('normal'), burn('thin'), burn('thick')];
    expect(usual).toBeLessThan(25);
    expect(Math.abs(thin - usual)).toBeLessThan(1.5);
    expect(Math.abs(thick - usual)).toBeLessThan(1.5);
  });

  it('comes through a jumble, twice the same', () => {
    for (const seed of [2, 8, 14, 20]) expect(tumble(seed, 5), `seed ${seed}`).toBe(tumble(seed, 5));
  });
});

describe('undo, replays, hints and links', () => {
  const level: LevelDef = bare([...POSTS, hen(5, 6.5)], { pens: ALL });
  const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);
  function play(): Attempt {
    const a = new Attempt(level);
    a.penPick = 'thick';
    a.drawShape([[4, 0.3], [6, 0.3]]);
    run(a, 0.1);
    return a;
  }

  it('goes back to before a line that has snapped since, exactly, with the pen that was picked then', () => {
    const a = play();
    const then = look(a);
    a.penPick = 'thin';
    a.drawShape(PLANK);
    expect(a.inputs.at(-1)).toMatchObject({ pen: 'thin' });
    expect(a.inputs[0]).toMatchObject({ pen: 'thick' });
    run(a, 2);
    expect(a.pens!.count.lineSnaps).toBe(1);
    expect(a.drawn).toHaveLength(3);
    const back = new Rewinder().undo(a)!;
    expect(look(back)).toEqual(then);
    expect(back.drawn).toHaveLength(1);
    expect(back.pens!.count.lineSnaps).toBe(0);
    // The pen stays the one in hand, so the same again gives the same again.
    expect(back.penPick).toBe('thin');
    back.drawShape(PLANK);
    run(back, 2);
    expect(look(back)).toEqual(look(a));
  });

  it('plays again just as it was, snap and all', () => {
    const a = play();
    a.penPick = 'thin';
    a.drawShape(PLANK);
    run(a, 2.5);
    const again = new Playback(a);
    for (let i = 0; i < 4000 && again.steps < a.steps; i++) again.step();
    expect(look(again)).toEqual(look(a));
    expect(again.pens!.count.lineSnaps).toBe(1);
    expect(again.drawn.map((d) => d.pen)).toEqual(a.drawn.map((d) => d.pen));
  });

  it('hints say which pen, and a script keeps the one it took', () => {
    const plan = planOf(level, [{ at: 0, pen: 'thin', points: PLANK }, { at: 1, points: [[1, 8], [3, 8]] }, { at: 2, pen: 'normal', points: [[6, 8], [8, 8]] }]);
    expect(plan.map((p) => p.pen)).toEqual(['thin', 'thin', 'normal']);
    const a = new Attempt(level);
    const first = todo(plan, a);
    expect(sayWhere(level, plan, first)).toMatch(/^Take the thin pen, then /);
    expect(describeStep(plan, first)).toMatch(/^With the thin pen: /);
    // Where there is nothing to pick, nothing is said about picking.
    const one = bare([], { pens: ['thin'] });
    expect(sayWhere(one, planOf(one, [{ at: 0, points: PLANK }]), { type: 'draw', at: 0 } as never)).not.toMatch(/pen/);
    expect(describePens(['normal', 'thin'])).toContain('snaps');
    expect(describePens(['normal', 'thick'])).toContain('room');
    expect(describePens(['normal'])).toBe('');
  });

  it('fit in a link, in the order they are offered in', () => {
    const clean = cleanLevel({ ...level, title: 'Pens', goal: 'x', pens: ['thin', 'thick'] })!;
    expect(clean.pens).toEqual(['thin', 'thick']);
    const back = decodeLevel(encodeLevel(clean));
    if (!back.ok) throw new Error(back.why);
    expect(back.level.pens).toEqual(['thin', 'thick']);
    expect(cleanLevel({ ...level, title: 'Pens', goal: 'x', pens: ['thin', 'thin'] as PenId[] })).toBeNull();
    expect(PEN_IDS).toEqual(['normal', 'thin', 'thick']);
  });
});

describe('the levels', () => {
  it('each need the pen their way takes: with the usual pen alone it does not work', () => {
    for (const level of PENS_LEVELS) {
      const way = PENS_SOLUTIONS[level.id];
      expect(way.some((s) => s.pen && s.pen !== 'normal'), level.id).toBe(true);
      const plain = { ...level, pens: ['normal'] as PenId[] };
      const { game } = replay(plain, way.map(({ pen: _, ...s }) => s), level.par.time * 2);
      expect(game.status, level.id).not.toBe('won');
    }
  });

  it('cost the gauntlet what their pens cost', () => {
    const thick = PENS_LEVELS.find((l) => l.id === 'pens-draught')!;
    const thin = PENS_LEVELS.find((l) => l.id === 'pens-slot')!;
    expect(costOf(thick)).toBeGreaterThan(45);
    expect(costOf(thin)).toBeLessThan(10);
  });
});
