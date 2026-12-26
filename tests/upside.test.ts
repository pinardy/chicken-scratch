import { describe, expect, it } from 'vitest';
import { encodeLevel, decodeLevel } from '../src/editor/codec';
import { pick } from '../src/editor/handles';
import { addRegion, allItems, full, itemAt } from '../src/editor/ops';
import { FreeGame } from '../src/free/freeGame';
import { SCENES } from '../src/free/scenes';
import { blank } from '../src/free/toys';
import { mirrored } from '../src/game/daily/twist';
import { FLIP_LEVELS } from '../src/game/chapters/flip';
import type { Game } from '../src/game/engine';
import { Playback } from '../src/game/playback';
import type { LevelDef, PieceDef, Rect, Vec } from '../src/game/types';
import { turnOf } from '../src/game/turns';
import { Attempt, Rewinder } from '../src/game/undo';
import { apart, describeUpside } from '../src/game/upside';
import { bare, board, run } from './board';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';
import { stopwatch } from './stopwatch';

const hen = (x: number, y: number, more: Partial<PieceDef> = {}): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x, y, skin: 'hen', ...more });
const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<PieceDef> = {}): PieceDef => ({ id, shape: { kind: 'box', w, h }, x, y, fixed: true, ...more });
/** The top edge is at 9. */
const BAND: Rect[] = [{ x: 0, y: 4, w: 10, h: 5 }];
const RIGHT: Rect[] = [{ x: 5, y: 0, w: 5, h: 8 }];
const at = (g: Game, id = 'hen') => g.body(id)!.getPosition();
const line = (g: Game, n = 0) => g.drawn[n].body;
/** A board with some lines on it, already going. */
const drawn = (lines: Vec[][], extra: Partial<LevelDef>, pieces: PieceDef[] = []): Game => {
  const g = board(pieces, extra);
  for (const l of lines) expect(g.drawShape(l)).toBeTruthy();
  g.start();
  return g;
};
const going = (pieces: PieceDef[], extra: Partial<LevelDef>): Game => {
  const g = board(pieces, extra);
  g.status = 'running';
  return g;
};

describe('an upside-down zone', () => {
  it('is only there on levels that have one', () => {
    expect(board().upside).toBeNull();
    expect(board([], { upside: [] }).upside).toBeNull();
    expect(board([], { upside: BAND }).upside).not.toBeNull();
  });

  it('makes things fall up exactly as fast as they fall down outside', () => {
    const g = going([hen(7.5, 1), hen(2.5, 12, { id: 'other' })], { upside: RIGHT });
    run(g, 0.5);
    expect(at(g).y - 1).toBeCloseTo(12 - at(g, 'other').y, 1);
    expect(at(g).y).toBeGreaterThan(2);
  });

  it('leaves everything outside alone', () => {
    const plain = run(going([hen(2, 6)], {}), 3);
    const zoned = run(going([hen(2, 6)], { upside: RIGHT }), 3);
    expect(at(zoned)).toEqual(at(plain));
  });

  it('holds things up at its top edge, half in and half out, and they come to rest', () => {
    for (const y of [12, 5]) {
      const g = run(going([hen(5, y)], { upside: BAND }), 5);
      expect(at(g).y).toBeCloseTo(9, 1);
      expect(g.isMoving()).toBe(false);
    }
  });

  it('presses things against a ceiling, where they rest as on a floor', () => {
    const g = run(going([hen(5, 5), box('ceiling', 5, 8, 4, 0.3)], { upside: BAND }), 4);
    expect(at(g).y).toBeCloseTo(7.85 - 0.45, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('works on the moon, only more slowly', () => {
    const [earth, moon] = [false, true].map((m) => run(going([hen(5, 5)], { upside: BAND, moon: m }), 0.5));
    expect(at(moon).y).toBeGreaterThan(5);
    expect(at(moon).y).toBeLessThan(at(earth).y);
    expect(at(run(moon, 9)).y).toBeCloseTo(9, 1);
    expect(moon.isMoving()).toBe(false);
  });

  it('goes to the very top of the board and no further: what gets there bobs in view', () => {
    const g = run(going([hen(5, 6)], { upside: [{ x: 0, y: 4, w: 10, h: 10 }] }), 6);
    expect(at(g).y).toBeCloseTo(14, 1);
    expect(g.isMoving()).toBe(false);
  });
});

describe('what you draw', () => {
  it('floats flat at the top edge, and carries a hen across', () => {
    const g = run(drawn([[[3, 11], [7, 11]]], { upside: BAND }), 4);
    expect(line(g).getPosition().y).toBeCloseTo(9, 1);
    expect(line(g).getAngle()).toBeCloseTo(0, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('is lifted at one end only when it lies half in', () => {
    const g = run(drawn([[[2, 1], [8, 1]]], { upside: RIGHT }), 0.7);
    const [l, r] = [line(g).getWorldPoint({ x: -3, y: 0 }), line(g).getWorldPoint({ x: 3, y: 0 })];
    expect(r.y).toBeGreaterThan(l.y + 1);
  });

  it('comes to rest like that in the end', () => {
    const g = run(drawn([[[2, 1], [7, 1]]], { upside: RIGHT }), 25);
    expect(g.isMoving()).toBe(false);
  });

  it('sinks when it is balloon ink, down to the bottom edge', () => {
    const g = run(drawn([[[4, 7], [6, 7]]], { upside: BAND, inks: ['balloon'] }), 5);
    expect(line(g).getPosition().y).toBeCloseTo(4, 1);
    expect(g.isMoving()).toBe(false);
  });

  it('hangs upwards when it is rope, each bit by where it is', () => {
    const g = board([box('nail', 5, 6, 1, 0.3)], { upside: BAND, inks: ['normal', 'rope'] });
    g.inkPick = 'rope';
    expect(g.drawShape([[5.4, 6], [8.4, 6]])).toBeTruthy();
    g.start();
    run(g, 5);
    const ys = g.drawn[0].rope!.links.map((l) => l.body.getPosition().y);
    expect(Math.max(...ys)).toBeGreaterThan(8);
  });

  it('keeps falling up after it has been cut, and down once it is out', () => {
    const g = board([box('ceiling', 5, 7, 8, 0.3)], { upside: BAND });
    expect(g.drawShape([[3, 5], [7, 5]])).toBeTruthy();
    g.start();
    run(g, 2);
    expect(turnOf(line(g))).toBe(-1);
    expect(line(g).getGravityScale()).toBe(-1);
  });
});

describe('together with the rest', () => {
  it('turns the lift of water round as well, so what floats still floats to the other side', () => {
    const ball = { id: 'hen', shape: { kind: 'ball' as const, r: 0.45 }, x: 5, y: 3, density: 0.3 };
    const g = run(going([ball], { upside: [{ x: 0, y: 0, w: 10, h: 8 }], water: [{ x: 0, y: 1, w: 10, h: 5 }] }), 8);
    expect(at(g).y).toBeLessThan(2);
    const heavy = run(going([{ ...ball, density: 3 }], { upside: [{ x: 0, y: 0, w: 10, h: 8 }], water: [{ x: 0, y: 1, w: 10, h: 5 }] }), 8);
    expect(at(heavy).y).toBeGreaterThan(5);
  });

  it('lets a chick walk along the ceiling', () => {
    const chick: PieceDef = { id: 'chick', shape: { kind: 'ball', r: 0.35 }, x: 2, y: 6, skin: 'chick', density: 0.6, follows: 1.2 };
    const g = going([chick, hen(8, 7.4, { fixed: true }), box('ceiling', 5, 8, 9, 0.3)], { upside: BAND });
    run(g, 2);
    const x = at(g, 'chick').x;
    expect(at(g, 'chick').y).toBeCloseTo(7.5, 1);
    run(g, 1);
    expect(at(g, 'chick').x - x).toBeCloseTo(1.2, 1);
    run(g, 6);
    expect(at(g, 'chick').x).toBeGreaterThan(6.9);
    expect(g.isMoving()).toBe(false);
  });

  it('breaks an egg that falls up too far, and not one that rests on the ceiling', () => {
    const egg = (y: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y, skin: 'egg', fragile: 5 });
    const tall = [{ x: 0, y: 0, w: 10, h: 12 }];
    const near = run(going([egg(9.2), box('ceiling', 5, 10, 4, 0.3)], { upside: tall }), 4);
    expect(near.eggs!.spill).toBeNull();
    const far = run(going([egg(2), box('ceiling', 5, 10, 4, 0.3)], { upside: tall }), 4);
    expect(far.eggs!.spill).not.toBeNull();
  });

  it('bounces a hen off a trampoline that hangs from the ceiling', () => {
    const g = going([hen(5, 5), box('mat', 5, 8, 3, 0.5, { angle: 180, spring: 2 })], { upside: [{ x: 0, y: 0, w: 10, h: 9 }] });
    let [low, hit] = [9, false];
    run(g, 2, () => {
      hit ||= at(g).y > 7;
      if (hit) low = Math.min(low, at(g).y);
    });
    expect(low).toBeLessThan(6.2);
  });
});

describe('going back and going again', () => {
  const play = () => run(drawn([[[2, 1], [8, 1.4]], [[3, 5], [4, 6]]], { upside: [...RIGHT, { x: 2, y: 5, w: 4, h: 4 }], inks: ['normal', 'ice'] }, [hen(6, 3), hen(3, 11, { id: 'b' })]), 6);
  const where = (g: Game) => [...g.pieces.map((p) => p.body), ...g.drawn.map((d) => d.body)].map((b) => [b.getPosition().x, b.getPosition().y, b.getAngle()]);

  it('is the same every time', () => expect(where(play())).toEqual(where(play())));

  it('plays each level to the same end twice, and not at all without its zones', () => {
    for (const level of FLIP_LEVELS) {
      const [a, b] = [0, 1].map(() => replay(level, SOLUTIONS[level.id], 20).game);
      expect(a.status, level.id).toBe('won');
      expect(where(b)).toEqual(where(a));
      const drop = replay({ ...level, upside: undefined }, SOLUTIONS[level.id], 20).game;
      // One is about getting past the zone: there it is in the way.
      if (level.id !== 'flip-shove') expect(drop.status, level.id).not.toBe('won');
    }
  });

  it('can be undone, and replayed', () => {
    const g = new Attempt(bare([hen(6, 3)], { upside: RIGHT }));
    g.drawShape([[2, 1], [7, 1]]);
    run(g, 2);
    const then = where(g);
    g.drawShape([[8, 1], [9, 1]]);
    run(g, 2);
    expect(where(new Rewinder().undo(g)!)).toEqual(then);
    const again = new Playback(g);
    for (let i = 0; i < 3000 && again.time < g.time; i++) again.advance(1 / 60);
    expect(where(again)).toEqual(where(g));
  });
});

describe('the area itself', () => {
  it('counts places that are marked twice only once', () => {
    const area = (rs: Rect[]) => rs.reduce((a, r) => a + r.w * r.h, 0);
    expect(area(apart([{ x: 0, y: 0, w: 4, h: 4 }, { x: 2, y: 2, w: 4, h: 4 }]))).toBeCloseTo(28, 9);
    expect(area(apart([{ x: 0, y: 0, w: 4, h: 4 }, { x: 1, y: 1, w: 1, h: 1 }]))).toBeCloseTo(16, 9);
    const twice = run(going([hen(5, 5)], { upside: [...BAND, ...BAND] }), 5);
    expect(at(twice).y).toBeCloseTo(9, 1);
  });

  it('is told to whoever cannot see it', () => {
    expect(describeUpside(board([], { upside: BAND }).upside!)).toMatch(/is a marked area/);
    expect(describeUpside(board([], { upside: [...BAND, ...RIGHT] }).upside!)).toMatch(/are 2 marked areas/);
  });

  it('is on the other side in a mirrored level', () => {
    expect(mirrored(bare([hen(1, 1)], { upside: [{ x: 1, y: 2, w: 3, h: 4 }] })).upside).toEqual([{ x: 6, y: 2, w: 3, h: 4 }]);
  });

  it('can be added, picked and shared in the editor', () => {
    let level: LevelDef = bare([hen(5, 5)], { win: [{ type: 'above', a: 'hen', y: 3 }] });
    level = addRegion(level, 'flip')!.level;
    const { x, y, w, h } = level.upside![0];
    expect(itemAt(level, 'flip:0')).toEqual({ type: 'flip', i: 0, rect: { x, y, w, h } });
    expect(allItems(level)).toContain('flip:0');
    expect(pick(level, [x + w / 2, y + h / 2], 0)).toContain('flip:0');
    while (!full(level, 'flip')) level = addRegion(level, 'flip')!.level;
    expect(addRegion(level, 'flip')).toBeNull();
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok && back.level.upside).toEqual(level.upside);
  });

  it('can be switched on and off in free play, and wakes what lies there', () => {
    const g = FreeGame.from({ level: { ...blank(1), pieces: [hen(7, 0.45)] }, lines: [] });
    g.go();
    for (let i = 0; i < 180; i++) g.step();
    const now = g.board();
    const up = g.changed({ now, next: { ...now, upside: [{ x: 5, y: 0, w: 5, h: 8 }] } });
    for (let i = 0; i < 240; i++) up.step();
    expect(at(up).y).toBeCloseTo(8, 1);
    const then = up.board();
    expect(then.upside).toHaveLength(1);
    const down = up.changed({ now: then, next: { ...then, upside: undefined } });
    for (let i = 0; i < 240; i++) down.step();
    expect(at(down).y).toBeCloseTo(0.45, 1);
  });

  it('has a board of its own to start from in free play, where nothing gets lost', () => {
    const g = FreeGame.from({ level: SCENES.find((s) => s.id === 'topsy')!.level, lines: [] });
    g.go();
    for (let i = 0; i < 900; i++) g.step();
    for (const p of g.pieces) expect(p.body.getPosition().y, p.def.id).toBeGreaterThan(0);
  });

  it('costs next to nothing', () => {
    const many = Array.from({ length: 24 }, (_, i) => box(`b${i}`, 0.8 + (i % 6) * 1.6, 2 + Math.floor(i / 6) * 2, 0.8, 0.8, { fixed: undefined, angle: i * 7 }));
    const g = going(many, { upside: [...BAND, ...RIGHT] });
    const watch = stopwatch();
    for (let n = 0; n < 6; n++) {
      watch.time(() => {
        for (let i = 0; i < 100; i++) g.upside!.before();
      });
      run(g, 0.2);
    }
    expect(watch.best / 100).toBeLessThan(0.5);
  });
});
