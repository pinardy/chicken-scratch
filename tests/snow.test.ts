import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { pick } from '../src/editor/handles';
import { addPiece, addRegion, allItems, full, itemAt } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { blank } from '../src/free/toys';
import type { Game } from '../src/game/engine';
import { describeMud } from '../src/game/mud';
import { BIGGEST, describeSnow } from '../src/game/snow';
import { sfx } from '../src/game/sound';
import { bodiesOf } from '../src/game/stroke';
import type { LevelDef, PieceDef, Rect, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { bare, board, run } from './board';
import { jumble } from './jumble';
import { loop } from './shapes';

const DOT: Vec[] = [[0.3, 13]];
const PIT: Rect[] = [{ x: 2, y: 0, w: 6, h: 3 }];
const hen = (x: number, y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen' });
const ball = (x: number, y: number, r = 0.3, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'ball', shape: { kind: 'ball', r }, x, y, skin: 'snow', density: 0.5, ...more });
const ground: PieceDef = { id: 'ground', shape: { kind: 'box', w: 10, h: 0.6 }, x: 5, y: 0.3, fixed: true, coat: 'snow' };
const campfire = (x: number, y: number): PieceDef => ({ id: 'fire', shape: { kind: 'box', w: 1.2, h: 0.4 }, x, y, fixed: true, fire: true });
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const size = (g: Game) => g.snow!.balls[0].r;

/** A board that has begun, with the snowball rolling along at this speed. */
function rolling(pieces: PieceDef[], v: number, extra: Partial<LevelDef> = {}): Game {
  const g = board(pieces, extra);
  g.drawShape(DOT);
  g.body('ball')!.setAwake(true);
  g.body('ball')!.setLinearVelocity({ x: v, y: 0 });
  g.body('ball')!.setAngularVelocity(-v / 0.3);
  return g;
}
const look = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.flatMap(bodiesOf)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle(), b.getMass(), b.isActive()]);

afterEach(() => vi.restoreAllMocks());

describe('mud', () => {
  it('lets a hen sink slowly, and holds on to her', () => {
    const g = board([hen(5, 5)], { mud: PIT });
    g.drawShape(DOT);
    run(g, 2);
    expect(at(g).y).toBeGreaterThan(1);
    expect(g.body('hen')!.getLinearVelocity().length()).toBeLessThan(1);
    run(g, 8);
    expect(at(g).y).toBeCloseTo(0.45, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('is a soft landing', () => {
    const egg: PieceDef = { ...hen(5, 11), id: 'egg', skin: 'egg', fragile: 4 };
    const drop = (mud?: Rect[]) => {
      const g = board([egg], { mud });
      g.drawShape(DOT);
      return run(g, 5).eggs!.isBroken(g.body('egg')!);
    };
    expect(drop()).toBe(true);
    expect(drop(PIT)).toBe(false);
  });

  it('bears a line that lies flat, and a hen on it if it is long enough', () => {
    const height = (length: number, pieces: PieceDef[] = []) => {
      const g = board(pieces, { mud: PIT });
      g.drawShape([[5 - length / 2, 3.3], [5 + length / 2, 3.3]]);
      run(g, 30);
      expect(g.isMoving(), 'comes to rest').toBe(false);
      return pieces.length ? at(g).y - 0.55 : g.drawn[0].body.getPosition().y;
    };
    expect(height(1)).toBeGreaterThan(2.7);
    expect(height(2.8, [hen(5, 4.2)])).toBeGreaterThan(2.7);
    expect(height(0.5, [hen(5, 4.2)])).toBeLessThan(2);
  });

  it('stops what rolls in', () => {
    const roll = (mud?: Rect[]) => {
      const g = board([hen(1, 0.45)], { mud });
      g.drawShape(DOT);
      g.body('hen')!.setAwake(true);
      g.body('hen')!.setLinearVelocity({ x: 6, y: 0 });
      return at(run(g, 6)).x;
    };
    expect(roll([{ x: 3, y: 0, w: 5, h: 0.6 }])).toBeLessThan(4.5);
    expect(roll()).toBeGreaterThan(5);
  });

  it('lets go of what is pulled out, and of what is rubbed out', () => {
    const g = board([hen(6, 1)], { mud: PIT, erasers: 1 });
    g.drawShape([[2.2, 3.3], [4.2, 3.3]]);
    run(g, 3);
    const joints = () => g.world.getJointCount();
    expect(joints()).toBe(2);
    const b = g.body('hen')!;
    for (let i = 0; i < 240 && at(g).y < 5; i++) {
      b.applyForceToCenter({ x: 0, y: 25 }, true);
      g.step();
    }
    expect(at(g).y).toBeGreaterThan(5);
    expect(joints()).toBe(1);
    expect(g.rubOut(g.drawn[0])).toBe(true);
    run(g, 0.1);
    expect(g.isMoving()).toBe(true);
    expect(at(run(g, 3)).y).toBeLessThan(3.5);
  });

  it('goes together with rope and with water', () => {
    const g = board([hen(5, 6)], { mud: [{ x: 0, y: 0, w: 10, h: 1.5 }], water: [{ x: 0, y: 0, w: 10, h: 4 }], inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    g.drawShape([[4, 8], [6, 8]]);
    g.inkPick = 'normal';
    g.drawShape(loop(2, 6, 0.7));
    run(g, 15);
    for (const [x, y] of look(g) as number[][]) expect(x > 0 && x < 10 && y > 0 && y < 5).toBe(true);
    expect(g.isMoving()).toBe(false);
  });
});

describe('snowballs', () => {
  it('get bigger and heavier along snow, by how far they go and up to a limit', () => {
    const g = rolling([ground, ball(1, 0.9)], 4);
    const m = g.body('ball')!.getMass();
    while (at(g, 'ball').x < 4) g.step();
    expect(size(g)).toBeCloseTo(0.6, 1);
    expect(g.body('ball')!.getMass()).toBeCloseTo((m * size(g) ** 2) / 0.09, 5);
    run(g, 6);
    expect(size(g)).toBe(BIGGEST);
    expect(at(g, 'ball').y).toBeCloseTo(0.6 + BIGGEST, 1);
  });

  it('stay as they are on anything else, on a line over the snow, and when they lie still', () => {
    expect(size(run(rolling([{ ...ground, coat: undefined }, ball(1, 0.9)], 4), 3))).toBe(0.3);
    const over = board([ground, ball(1, 1.4)]);
    over.drawShape([[0.5, 0.75], [9.5, 0.75]]);
    run(over, 1);
    over.body('ball')!.setLinearVelocity({ x: 3, y: 0 });
    run(over, 2);
    expect(at(over, 'ball').x).toBeGreaterThan(3);
    expect(size(over)).toBeCloseTo(0.3, 2);
    const still = board([ground, ball(5, 0.9)]);
    still.drawShape(DOT);
    expect(size(run(still, 3))).toBe(0.3);
  });

  it('grow no further where they are stuck', () => {
    const roof: PieceDef = { id: 'roof', shape: { kind: 'box', w: 6, h: 0.3 }, x: 6, y: 1.75, fixed: true };
    const g = rolling([ground, roof, ball(1, 0.9)], 6);
    let deepest = 0;
    run(g, 6, () => (deepest = Math.max(deepest, size(g) + 0.6 - at(g, 'ball').y)));
    expect(deepest).toBeLessThan(0.02);
  });

  it('push their neighbours along without a jolt', () => {
    const g = rolling([ground, ball(1, 0.9), hen(3, 1.05)], 4);
    let fastest = 0;
    run(g, 5, () => (fastest = Math.max(fastest, g.body('hen')!.getLinearVelocity().length())));
    expect(fastest).toBeLessThan(5);
  });

  it('melt at a fire, and nothing is true of them after that', () => {
    const g = board([campfire(5, 0.8), ball(5, 1.6, 0.5)], { win: [{ type: 'not', cond: { type: 'touch', a: 'ball', b: 'fire' } }, { type: 'above', a: 'ball', y: 0 }], hold: 0 });
    g.drawShape(DOT);
    run(g, 1);
    expect(size(g)).toBeLessThan(0.4);
    expect(g.snow!.melting).toBe(true);
    expect(g.isMoving()).toBe(true);
    run(g, 3);
    expect(g.snow!.isMelted(g.body('ball')!)).toBe(true);
    expect(g.body('ball')!.isActive()).toBe(false);
    expect(g.check({ type: 'above', a: 'ball', y: 0 })).toBe(false);
    expect(g.isMoving()).toBe(false);
  });

  it('float, and press buttons, by the size they are', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 8.9, y: 0.25, fixed: true, button: { load: 5 } };
    const low = { ...ground, shape: { kind: 'box', w: 7.6, h: 0.6 }, x: 3.8 } as PieceDef;
    const pressed = (snow: boolean) => run(rolling([{ ...low, coat: snow ? 'snow' : undefined }, button, ball(0.6, 0.9)], 5), 8).gates!.count.press > 0;
    expect(pressed(true)).toBe(true);
    expect(pressed(false)).toBe(false);
    const g = rolling([ground, ball(1, 0.9)], 4, { water: [{ x: 0, y: 0, w: 10, h: 5 }] });
    g.body('ball')!.setLinearVelocity({ x: 0, y: 0 });
    run(g, 8);
    // Half the weight of water: half of it is under.
    expect(at(g, 'ball').y).toBeCloseTo(5, 0);
  });
});

describe('mud and snow together', () => {
  const level = bare(
    [{ ...ground, id: 'hill', angle: -12, y: 5, shape: { kind: 'box', w: 8, h: 0.4 } }, ball(1.6, 6.4), hen(6.5, 3.4), campfire(9, 0.2)],
    { mud: [{ x: 5, y: 0, w: 3, h: 2 }], inks: ['normal', 'rope'] },
  );
  const play = (g: Attempt) => {
    g.drawShape([[5.2, 2.4], [7.6, 2.4]]);
    run(g, 2);
    g.inkPick = 'rope';
    g.drawShape([[6, 8], [8, 9]]);
    run(g, 3);
    return g;
  };

  it('comes out the same when it is undone and played again', () => {
    const g = play(new Attempt(level));
    expect(size(g)).toBeGreaterThan(0.5);
    expect(look(play(new Attempt(level)))).toEqual(look(g));
    const before = look(g);
    g.drawShape([[1, 9], [2, 9]]);
    run(g, 0.5);
    const back = new Rewinder().undo(g)!;
    expect(back.drawn).toHaveLength(2);
    expect(size(back as unknown as Game)).toBeGreaterThan(0.5);
    expect(look(back).length).toBe(before.length);
  });

  it('survives everything else at once, the same every time', () => {
    const tumble = (seed: number) => {
      const { level: l, pieces, shapes } = jumble(seed);
      const g = board(pieces.map((p) => (p.fixed && p.shape.kind === 'box' ? { ...p, coat: 'snow' as const } : p)), { ...l, mud: [{ x: 1, y: 0, w: 5, h: 3 }] });
      for (let i = 0; i < 6 * 60; i++) {
        for (const s of shapes) {
          if (i !== Math.round(s.at * 60)) continue;
          g.inkPick = s.ink;
          g.drawShape(s.points);
        }
        g.step();
      }
      return look(g);
    };
    for (let seed = 1; seed <= 12; seed++) {
      const all = tumble(seed);
      expect(all.flat().every((v) => typeof v === 'boolean' || Number.isFinite(v)), `seed ${seed}`).toBe(true);
      if (seed < 5) expect(tumble(seed)).toEqual(all);
    }
  });

  it('can be heard, and read out', () => {
    const heard: string[] = [];
    for (const name of Object.keys(sfx) as Array<keyof typeof sfx>) vi.spyOn(sfx as unknown as Record<string, () => void>, name).mockImplementation(() => void heard.push(name));
    const g = rolling([ground, ball(1, 0.9), hen(8, 6)], 4, { mud: [{ x: 7, y: 0, w: 3, h: 2 }] });
    run(g, 3, gameSounds(g));
    expect(heard).toContain('splat');
    expect(heard).toContain('crunch');
    expect(describeMud()).toMatch(/^There is mud/);
    expect(describeSnow(g.snow!)).toMatch(/^There is a snowball/);
  });
});

describe('mud and snow in the editor and in free play', () => {
  it('has mud as an area that can be added, picked and shared', () => {
    let level: LevelDef = bare([hen(5, 5)], { win: [{ type: 'above', a: 'hen', y: 3 }] });
    level = addRegion(level, 'mud')!.level;
    expect(level.mud).toHaveLength(1);
    const { x, y, w, h } = level.mud![0];
    expect(itemAt(level, 'mud:0')).toEqual({ type: 'mud', i: 0, rect: { x, y, w, h } });
    expect(allItems(level)).toContain('mud:0');
    expect(pick(level, [x + w / 2, y + h / 2], 0)).toContain('mud:0');
    while (!full(level, 'mud')) level = addRegion(level, 'mud')!.level;
    expect(addRegion(level, 'mud')).toBeNull();
    level = addPiece(level, 'snowball')!.level;
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok && back.level.mud).toEqual(level.mud);
    expect(back.ok && back.level.pieces.at(-1)).toMatchObject({ skin: 'snow', density: 0.5 });
  });

  it('lets a snowball grow on the bare ground of free play, and keeps its size when something changes', () => {
    const game = FreeGame.from({ level: { ...blank(1), pieces: [ball(1, 0.3)], mud: [{ x: 6, y: 0, w: 4, h: 1.5 }] }, lines: [] });
    game.go();
    run(game, 0.2);
    game.body('ball')!.setLinearVelocity({ x: 3, y: 0 });
    run(game, 1);
    const r = size(game);
    expect(r).toBeGreaterThan(0.4);
    const now = game.board();
    expect(now.pieces[0].shape).toEqual({ kind: 'ball', r });
    const next = game.changed({ now, next: { ...now, pieces: [...now.pieces, hen(8, 6)] } });
    expect(size(next)).toBe(r);
    expect(next.board().mud).toEqual(now.mud);
    expect(next.body('ball')!.getMass()).toBeCloseTo(game.body('ball')!.getMass(), 9);
    run(next, 4);
    expect(at(next).y).toBeGreaterThan(0.4);
    expect(next.mud!.splatCount).toBeGreaterThan(0);
  });
});
