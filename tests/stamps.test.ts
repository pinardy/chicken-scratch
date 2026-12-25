import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel } from '../src/editor/codec';
import { cleanLevel } from '../src/editor/validate';
import { winsByItself } from '../src/components/editor/winsByItself';
import { Game } from '../src/game/engine';
import { planOf, sayWhere, todo } from '../src/game/hints';
import { LEVELS } from '../src/game/levels';
import { marksOf } from '../src/game/marks';
import { Playback } from '../src/game/playback';
import { STAMP_IDS, describeStamps, onBoard, readStamp, stampLine, stampReach, trayText, turnText, type StampPose } from '../src/game/stamps';
import type { LevelDef, StampId, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { BONUS_SOLUTIONS } from './bonusSolutions';
import { stamp } from './shapes';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const yard = (stamps: StampId[] | undefined, extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'yard',
  title: 'Yard',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces: [{ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y: 6, skin: 'hen' }],
  win: [{ type: 'above', a: 'hen', y: 99 }],
  hold: 1,
  par: { time: 9, shapes: 1 },
  ...(stamps && { stamps }),
  ...extra,
});
const STAMPED = LEVELS.filter((l) => l.stamps);
const run = (g: Game, steps: number) => {
  for (let i = 0; i < steps; i++) g.step();
};
const spots = (g: Game) => [...g.pieces, ...g.drawn].map(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle()]);

describe('ready-made shapes', () => {
  it.each(STAMP_IDS)('knows the %s again, whatever way it is turned', (id) => {
    for (let turn = 0; turn < 360; turn += 35) {
      const line = stampLine({ id, at: [4, 7], turn });
      const pose = readStamp(line, STAMP_IDS)!;
      expect(pose.id).toBe(id);
      stampLine(pose).forEach((p, i) => expect(Math.hypot(p[0] - line[i][0], p[1] - line[i][1])).toBeLessThan(1e-9));
      // A share link and a saved run keep two or three decimals.
      const rounded = line.map((p): Vec => [+p[0].toFixed(2), +p[1].toFixed(2)]);
      expect(readStamp(rounded, STAMP_IDS)?.id).toBe(id);
      expect(line.every(([x, y]) => Math.hypot(x - 4, y - 7) <= stampReach(id))).toBe(true);
    }
  });

  it.each(STAMP_IDS)('puts the %s on the board just as it looks', (id) => {
    const g = new Game(yard([id]));
    const line = stampLine({ id, at: [3, 11], turn: 20 });
    expect(g.drawShape(line)).toBe(true);
    // Nothing was smoothed away.
    expect(g.shapes[0].points).toHaveLength(line.length);
    expect(g.stamps!.left).toEqual([]);
  });

  it('are the only thing that can be drawn', () => {
    const g = new Game(yard(['stick', 'bowl']));
    expect(g.beginStroke([2, 2])).toBe(false);
    for (const line of [[[2, 2]], [[2, 2], [4.4, 2]], [[2, 2], [3, 2], [4, 2]], stampLine({ id: 'hook', at: [2, 3], turn: 0 })] as Vec[][]) expect(g.drawShape(line)).toBe(false);
    expect(g.shapes).toHaveLength(0);
    expect(g.status).toBe('ready');
    expect(g.stamps!.left).toEqual(['stick', 'bowl']);
  });

  it('can each be used once, and two of a kind twice', () => {
    const g = new Game(yard(['stick', 'bowl', 'stick']));
    const place = (id: StampId, y: number) => g.placeStamp({ id, at: [2, y], turn: 0 });
    expect(place('stick', 2)).toBe(true);
    expect(g.stamps!.left).toEqual(['bowl', 'stick']);
    expect(place('stick', 4)).toBe(true);
    expect(place('stick', 6)).toBe(false);
    expect(place('bowl', 8)).toBe(true);
    expect(g.stamps!.left).toEqual([]);
    expect(place('bowl', 11)).toBe(false);
    expect(g.shapes).toHaveLength(3);
  });

  it('need room', () => {
    const g = new Game(yard(['stick', 'dot'], { noDraw: [{ x: 0, y: 9, w: 3, h: 2 }] }));
    const stick = (x: number, y: number, turn = 0): StampPose => ({ id: 'stick', at: [x, y], turn });
    // Across the hen, against her, over the edge, and in or across the chicken wire.
    for (const [x, y] of [[5, 6], [5, 6.5], [0.5, 3], [2, 10], [3.5, 10]]) expect(g.stamps!.fits(stick(x, y)), `${x},${y}`).toBe(false);
    expect(g.stamps!.fits(stick(3.5, 12, 90))).toBe(true);
    expect(g.stamps!.fits(stick(5, 6.6))).toBe(true);
    expect(g.placeStamp(stick(5, 6))).toBe(false);
    expect(g.stamps!.left).toEqual(['stick', 'dot']);
  });

  it('move aside a little for whatever is only just in the way', () => {
    const { stamps } = new Game(yard(['stick']));
    const settled = stamps!.settle({ id: 'stick', at: [5, 6.42], turn: 0 })!;
    expect(settled.at[1]).toBeGreaterThan(6.42);
    expect(Math.hypot(settled.at[0] - 5, settled.at[1] - 6.42)).toBeLessThan(0.3);
    expect(stamps!.fits(settled)).toBe(true);
    expect(stamps!.settle({ id: 'stick', at: [5, 6], turn: 0 })).toBeNull();
    // And over the edge they are pushed back in.
    for (const at of [[-1, 3], [11, 15], [0, 0]] as Vec[]) for (const id of STAMP_IDS) expect(stamps!.fits(onBoard({ id, at, turn: 40 }, 14)), id).toBe(true);
  });

  it('leave the board frozen until the first one lands, and asking whether it fits changes nothing', () => {
    const [a, b] = [new Game(yard(['stick', 'ring'])), new Game(yard(['stick', 'ring']))];
    run(a, 60);
    expect(a.time).toBe(0);
    for (const g of [a, b]) expect(g.placeStamp({ id: 'stick', at: [2, 3], turn: 30 })).toBe(true);
    for (let i = 0; i < 120; i++) {
      a.stamps!.settle({ id: 'ring', at: [5, i / 10], turn: i });
      a.step();
      b.step();
    }
    expect(spots(a)).toEqual(spots(b));
  });

  it('are there only on levels that have them', () => {
    const g = new Game(yard(undefined));
    expect(g.stamps).toBeNull();
    expect(g.placeStamp({ id: 'stick', at: [2, 3], turn: 0 })).toBe(false);
    expect(g.drawShape([[2, 3], [4, 3]])).toBe(true);
  });

  it('come back with undo', () => {
    const rewinder = new Rewinder();
    let g = new Attempt(yard(['stick', 'hook']));
    g.placeStamp({ id: 'hook', at: [2, 4], turn: 75 });
    run(g, 30);
    const at = spots(g);
    g.placeStamp({ id: 'stick', at: [8, 4], turn: -30 });
    expect(g.inputs.map((i) => i.type === 'shape' && i.stamp)).toEqual(['hook', 'stick']);
    run(g, 40);
    g = rewinder.undo(g)!;
    expect(g.stamps!.left).toEqual(['stick']);
    expect(spots(g)).toEqual(at);
    g = rewinder.undo(g)!;
    expect(g.stamps!.left).toEqual(['stick', 'hook']);
    expect(g.status).toBe('ready');
  });

  it('are put into words', () => {
    expect(trayText(['stick', 'bowl', 'stick', 'hook'])).toBe('two sticks, a hook and a bowl');
    expect(turnText('hook', -90)).toBe('turned 90 degrees to the right');
    expect(turnText('stick', 180)).toBe('not turned');
    expect(turnText('ring', 45)).toBe('');
    expect(describeStamps(new Game(yard(['dot'])).stamps!)).toContain('a dot');
  });
});

describe('replays, hints and links', () => {
  it.each(STAMPED.map((l) => [l.id, l] as const))('%s plays back as it was won', (id, level) => {
    const game = new Attempt(level);
    const script = [...SOLUTIONS[id]];
    for (let i = 0; i < 30 * 60 && game.status !== 'won'; i++) {
      while (script.length && game.time >= script[0].at) {
        game.inkPick = script[0].ink ?? game.inkPick;
        expect(game.drawShape(script.shift()!.points)).toBe(true);
      }
      game.step();
    }
    expect(game.status).toBe('won');
    const again = new Playback(game);
    for (let i = 0; i < 90 * 60 && again.status !== 'won'; i++) again.step();
    expect(again.status).toBe('won');
    expect(spots(again)).toEqual(spots(game));
    expect(marksOf(game).map((m) => m.stamp)).toEqual(SOLUTIONS[id].map((s) => readStamp(s.points, STAMP_IDS)!.id));
  });

  it('say which shape goes where, and notice when it is there', () => {
    const level = STAMPED.find((l) => l.id === 'stamp-long-short')!;
    const plan = planOf(level, SOLUTIONS[level.id]);
    const attempt = new Attempt(level);
    expect(todo(plan, attempt)).toMatchObject({ type: 'draw', at: 0 });
    expect(sayWhere(level, plan, { type: 'draw', at: 0 })).toMatch(/^Put the stick/);
    attempt.drawShape(plan[0].points);
    expect(todo(plan, attempt)).toMatchObject({ type: 'draw', at: 1, due: 90 });
    expect(sayWhere(level, plan, { type: 'draw', at: 1 })).toMatch(/^Put the pole/);
  });

  it('travel in a link, and leave the limited ink behind', () => {
    const tray: StampId[] = ['dot', 'stick', 'stick', 'pole', 'vee', 'hook', 'bowl', 'zigzag'];
    const level = cleanLevel({ ...yard(tray), inkLimit: 5 })!;
    expect(level.stamps).toEqual(tray);
    expect(level.inkLimit).toBeUndefined();
    const back = decodeLevel(encodeLevel(level));
    expect(back.ok && back.level.stamps).toEqual(tray);
    expect(cleanLevel(yard([...tray, 'ring']))?.stamps?.length ?? 0).toBeLessThanOrEqual(8);
  });

  it('are what the editor tries when it looks whether a level wins itself', () => {
    const falls = { ...yard(['bowl']), win: [{ type: 'touch', a: 'hen', b: 'floor' }], hold: 0.5 } as LevelDef;
    expect(winsByItself(falls)).toBe(true);
    expect(winsByItself(yard(['bowl']))).toBe(false);
  });
});

describe('the chapter', () => {
  it.each(STAMPED.map((l) => [l.id, l] as const))('%s needs every shape of its solution', (id, level) => {
    SOLUTIONS[id].forEach((_, k) => {
      const rest = SOLUTIONS[id].filter((_, i) => i !== k);
      if (!rest.length) return;
      const first = Math.min(...rest.map((s) => s.at));
      expect(replay(level, rest.map((s) => ({ ...s, at: s.at - first })), 25).game.status).not.toBe('won');
    });
  });

  it('has no challenge that makes no sense with ready-made shapes', () => {
    for (const { bonus, id } of STAMPED) {
      expect(['time', 'shapes', 'avoid', 'also', 'without', 'pins'], id).toContain(bonus?.type);
      expect(BONUS_SOLUTIONS[id], id).toBeDefined();
    }
  });

  it('gives no room for the pole at the top to lie across the bottom as well', () => {
    const level = STAMPED.find((l) => l.id === 'stamp-long-short')!;
    // The other way round: the pole on top, and the stick in the wide gap.
    expect(replay(level, [stamp('pole', 4.3, 11.05, -12), stamp('stick', 5.3, 6.4, 9)], 20).game.status).not.toBe('won');
  });
});
