import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { SEASON_LEVELS } from '../src/game/chapters/seasons';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import { WeatherPainter } from '../src/game/render/weather';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

/** Somewhere harmless to drop a dot, just to start the clock. */
const DOT: Vec[] = [[0.3, 13]];
const shelf = (more: Partial<PieceDef> = {}): PieceDef => ({ id: 'shelf', shape: { kind: 'box', w: 8, h: 0.3 }, x: 5, y: 5, fixed: true, coat: 'ice', ...more });
const hen: PieceDef = { id: 'it', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 5.6 };
const bale: PieceDef = { id: 'it', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 5, y: 5.58 };

function yard(pieces: PieceDef[], extra: Partial<LevelDef> = {}, first = DOT): Game {
  const g = board(pieces, extra);
  expect(g.drawShape(first)).toBe(true);
  return g;
}
const at = (g: Game) => g.body('it')!.getPosition();

describe('ice', () => {
  it('lets everything slide off, down the slightest slope', () => {
    for (const thing of [hen, bale]) {
      const g = run(yard([shelf({ angle: -6 }), { ...thing, y: 5.7 }]), 5);
      expect(at(g).y, thing.shape.kind).toBeLessThan(2);
    }
    const dry = run(yard([shelf({ angle: -6, coat: undefined }), { ...bale, y: 5.7 }]), 5);
    expect(at(dry).x).toBeCloseTo(5, 0);
  });

  it('is as slippery to what the player draws, and on slopes of any shape', () => {
    const roof: PieceDef = { id: 'roof', shape: { kind: 'poly', points: [[-3, -0.5], [3, -0.5], [-3, 0.5]] }, x: 5, y: 5, fixed: true, coat: 'ice' };
    const line: Vec[] = [[3, 5.6], [5, 5.25]];
    const g = run(yard([roof], {}, line), 5);
    expect(g.drawn[0].body.getWorldCenter().y).toBeLessThan(2);
    const dry = run(yard([{ ...roof, coat: undefined }], {}, line), 5);
    expect(dry.drawn[0].body.getWorldCenter().y).toBeGreaterThan(4);
  });

  it('takes the turning out of a hen, who slides instead of rolling', () => {
    const g = run(yard([shelf({ angle: -6 }), { ...hen, y: 5.7 }]), 1);
    expect(at(g).x).toBeGreaterThan(5.4);
    expect(Math.abs(g.body('it')!.getAngle())).toBeLessThan(0.5);
  });

  it('covers whatever the piece is made of', () => {
    const g = run(yard([shelf({ angle: -6, friction: 1 }), { ...bale, y: 5.7 }]), 5);
    expect(at(g).y).toBeLessThan(2);
  });

  it('comes to rest: a push on level ice wears off', () => {
    const g = yard([shelf(), bale]);
    g.step();
    g.body('it')!.setLinearVelocity({ x: 0.5, y: 0 });
    run(g, 8);
    expect(at(g).x).toBeGreaterThan(5.4);
    expect(g.isMoving()).toBe(false);
  });

  it('gives a chick no foothold', () => {
    const chick: PieceDef = { id: 'it', shape: { kind: 'ball', r: 0.35 }, x: 3, y: 5.5, skin: 'chick', follows: 1.2 };
    const far = (coat: PieceDef['coat']) => at(run(yard([shelf({ coat }), chick, { ...hen, id: 'hen', x: 8 }]), 2)).x;
    expect(far(undefined)).toBeGreaterThan(4.5);
    expect(far('ice')).toBeLessThan(3.6);
  });

  it('doesn’t hold honey', () => {
    const stuck = (coat: PieceDef['coat']) => {
      const g = yard([shelf({ coat, angle: -12 })], { ink: 'honey' }, [[4, 5.5], [5, 5.32]]);
      return run(g, 5).drawn[0].body.getWorldCenter().x < 5;
    };
    expect(stuck(undefined)).toBe(true);
    expect(stuck('ice')).toBe(false);
  });

  it('is for things that are nailed down, and goes along in a link with the season', () => {
    const level = cleanLevel({ ...bare([shelf(), { ...bale, coat: 'ice' }]), title: 'Icy', win: [{ type: 'above', a: 'it', y: 3 }], season: 'winter' })!;
    expect(level.pieces.map((p) => p.coat)).toEqual(['ice', undefined]);
    const link = decodeLevel(encodeLevel(level));
    if (!link.ok) throw new Error('no link');
    const back = link.level;
    expect(back.season).toBe('winter');
    expect(back.pieces[0].coat).toBe('ice');
  });
});

describe('the seasons', () => {
  it('go round the year, three levels each, and end in a boss', () => {
    expect(SEASON_LEVELS.map((l) => l.season)).toEqual(['spring', 'summer', 'autumn', 'winter'].flatMap((s) => [s, s, s]));
    expect(SEASON_LEVELS.filter((l) => l.boss).map((l) => l.id)).toEqual(['season-boss']);
  });

  it('are only for show', () => {
    for (const level of SEASON_LEVELS) {
      const plain = replay({ ...level, season: undefined }, SOLUTIONS[level.id]).game;
      expect(plain.time, level.id).toBe(replay(level, SOLUTIONS[level.id]).game.time);
    }
  });

  it('need their ice', () => {
    for (const level of SEASON_LEVELS.filter((l) => l.pieces.some((p) => p.coat) && l.id !== 'season-carpet')) {
      const dry = { ...level, pieces: level.pieces.map((p) => ({ ...p, coat: undefined })) };
      expect(replay(dry, SOLUTIONS[level.id]).game.status, level.id).not.toBe('won');
    }
  });

  it('are undone and replayed, ice, boat and all', () => {
    const level = SEASON_LEVELS.find((l) => l.boss)!;
    const [boat, sleigh] = SOLUTIONS[level.id];
    const g = new Attempt(level);
    g.drawShape(boat.points);
    while (g.time < sleigh.at) g.step();
    g.drawShape(sleigh.points);
    while (g.status === 'running') g.step();
    expect(g.status).toBe('won');
    const film = new Playback(g);
    for (let i = 0; i < 60 * 20 && film.status !== 'won'; i++) film.advance(1 / 60);
    expect(film.status).toBe('won');
    expect(film.time).toBe(g.time);
    const lost = new Attempt(level);
    lost.drawShape(boat.points);
    while (lost.time < 1) lost.step();
    lost.drawShape(sleigh.points);
    while (lost.time < 2) lost.step();
    expect(new Rewinder().undo(lost)?.drawn).toHaveLength(1);
  });
});

describe('the weather', () => {
  /** Where it paints. Enough of a canvas for that. */
  function flakes(painter: WeatherPainter, g: Game, still = false): string {
    const spots: number[] = [];
    const ctx = { beginPath() {}, fill() {}, moveTo: (x: number, y: number) => spots.push(x, y), ellipse() {}, quadraticCurveTo() {} };
    painter.paint(ctx as unknown as CanvasRenderingContext2D, g, still, 14);
    return spots.join();
  }

  it('holds still until something is drawn, and again once the board has come to rest', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const g = new Attempt(bare([shelf({ coat: undefined }), hen], { season }));
      const p = new WeatherPainter();
      const before = flakes(p, g);
      expect(before).not.toBe('');
      expect(flakes(p, g)).toBe(before);
      g.drawShape([[5, 9], [6, 9]]);
      for (let i = 0; i < 30; i++) g.step();
      const falling = flakes(p, g);
      expect(falling).not.toBe(before);
      // For people who prefer less movement it never moves.
      for (let i = 0; i < 5; i++) g.step();
      expect(flakes(p, g, true)).toBe(falling);
      while (g.settledFor < 1.3) g.step();
      const calm = flakes(p, g);
      for (let i = 0; i < 60; i++) g.step();
      expect(flakes(p, g)).toBe(calm);
    }
  });

  it('is nowhere on a usual day', () => {
    expect(flakes(new WeatherPainter(), board([hen]))).toBe('');
  });
});
