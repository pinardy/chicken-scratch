import { afterEach, describe, expect, it, vi } from 'vitest';
import { BonusTracker, bonusText, isCircle, isStraight } from '../src/game/bonus';
import { BONUSES } from '../src/game/bonuses';
import { Game } from '../src/game/engine';
import { countFeathers } from '../src/game/feathers';
import { LEVELS } from '../src/game/levels';
import type { Bonus, Cond, LevelDef, Vec } from '../src/game/types';
import { BONUS_SOLUTIONS } from './bonusSolutions';
import { replay } from './replay';
import { loop, zigzag } from './shapes';
import { SOLUTIONS } from './solutions';

/** Chapters still being built: their levels may go without a challenge until it has been chosen. */
const NOT_YET: Array<string | undefined> = ['rope', 'magnets', 'gates', 'crates', 'barnyard'];
const withBonus = LEVELS.filter((l) => l.bonus);

describe('the challenge of each level', () => {
  it('is there for every level', () => {
    const lacking = LEVELS.filter((l) => !l.bonus);
    const later = lacking.filter((l) => NOT_YET.includes(l.chapter)).map((l) => l.id);
    if (later.length) console.warn(`No challenge yet (src/game/bonuses.ts): ${later.join(', ')}`);
    expect(lacking.map((l) => l.id).filter((id) => !later.includes(id)), 'levels without a challenge').toEqual([]);
  });

  it('belongs to a level that exists, and so does every solution', () => {
    const ids = LEVELS.map((l) => l.id);
    expect(Object.keys(BONUSES).filter((id) => !ids.includes(id))).toEqual([]);
    expect(Object.keys(BONUS_SOLUTIONS).filter((id) => !BONUSES[id])).toEqual([]);
  });

  it('varies: no kind on more than a third of the levels', () => {
    const kinds = new Map<string, number>();
    for (const { bonus } of withBonus) kinds.set(bonus!.type, (kinds.get(bonus!.type) ?? 0) + 1);
    for (const [kind, n] of kinds) expect(n, kind).toBeLessThanOrEqual(withBonus.length / 3);
  });

  it('is short enough for the strip under the goal, and reads as a sentence', () => {
    for (const { id, bonus } of withBonus) {
      expect(bonusText(bonus!), id).toMatch(/^[A-Z].*\.$/);
      expect(bonusText(bonus!).length, id).toBeLessThanOrEqual(50);
    }
  });

  it.each(withBonus.map((l) => [l.id, l] as const))('%s can be done, but not the usual way', (id, level) => {
    expect(BONUS_SOLUTIONS[id], `no script for ${id} in tests/bonusSolutions.ts`).toBeDefined();
    const { game, drawable } = replay(level, BONUS_SOLUTIONS[id]);
    expect(drawable).toBe(true);
    expect(game.status).toBe('won');
    expect(game.bonusMet, bonusText(level.bonus!)).toBe(true);
    expect(game.result().bonus).toBe(true);

    const usual = replay(level, SOLUTIONS[id]).game;
    expect(usual.status).toBe('won');
    expect(usual.bonusMet, 'the solution in tests/solutions.ts meets it too').toBe(false);
  });

  it.each(withBonus.map((l) => [l.id, l] as const))('%s survives a shaky hand', (id, level) => {
    // The same nudges as `npm run robust -- --bonus`, but only a few of them.
    let seed = 4242;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    let met = 0;
    for (let run = 0; run < 4; run++) {
      const [dx, dy] = [(rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12];
      const nudge = ([x, y]: Vec): Vec => [x + dx + (rnd() - 0.5) * 0.03, y + dy + (rnd() - 0.5) * 0.03];
      const script = BONUS_SOLUTIONS[id].map((s) => ({ ...s, points: s.points.map(nudge), pins: s.pins?.map(nudge) }));
      if (replay(level, script, 14).game.bonusMet) met++;
    }
    expect(met).toBeGreaterThanOrEqual(2);
  });
});

describe('the tracker', () => {
  const tick = (over: Partial<{ time: number; now: Cond[] }> = {}) => ({
    time: over.time ?? 1,
    check: (c: Cond) => over.now?.includes(c) ?? false,
  });
  const dot: Vec[] = [[1, 1]];
  const line: Vec[] = [[1, 1], [4, 1]];
  const judge = (bonus: Bonus, ...lines: Vec[][]) => {
    const t = new BonusTracker(bonus);
    for (const l of lines) t.drew(l, l.length > 1 ? 3 : 0.33, 'normal');
    return t.met;
  };

  it('judges what was drawn', () => {
    expect(judge({ type: 'dots' }, dot, dot)).toBe(true);
    expect(judge({ type: 'dots' }, dot, line)).toBe(false);
    expect(judge({ type: 'ink', max: 6 }, line, line)).toBe(true);
    expect(judge({ type: 'ink', max: 6 }, line, line, dot)).toBe(false);
    expect(judge({ type: 'shapes', max: 1 }, line)).toBe(true);
    expect(judge({ type: 'shapes', max: 1 }, line, dot)).toBe(false);
    expect(judge({ type: 'without', ink: 'bouncy' }, line)).toBe(true);
    expect(judge({ type: 'without', ink: 'normal' }, line)).toBe(false);
    const left: Bonus = { type: 'area', rect: { x: 0, y: 0, w: 3, h: 14 }, text: '' };
    expect(judge(left, dot)).toBe(true);
    expect(judge(left, line)).toBe(false);
  });

  it('counts every pin put in, so taking one out again does not help', () => {
    const t = new BonusTracker({ type: 'pins', max: 1 });
    t.pinned();
    expect(t.met).toBe(true);
    t.pinned();
    expect(t.met).toBe(false);
  });

  it('judges what happened, and a miss is for good', () => {
    const a: Cond = { type: 'touch', a: 'hen', b: 'floor' };
    const b: Cond = { type: 'touch', a: 'hen', b: 'leftWall' };
    const avoid = new BonusTracker({ type: 'avoid', cond: [a, b], text: '' });
    avoid.step(tick());
    expect(avoid.met).toBe(true);
    avoid.step(tick({ now: [b] }));
    avoid.step(tick());
    expect(avoid.met).toBe(false);

    const also = new BonusTracker({ type: 'also', cond: [a, b], text: '' });
    also.step(tick({ now: [a] }));
    also.step(tick({ now: [b] }));
    expect(also.met).toBe(false);
    also.step(tick({ now: [a, b] }));
    also.step(tick());
    expect(also.met).toBe(true);

    const time = new BonusTracker({ type: 'time', max: 2 });
    time.step(tick({ time: 2 }));
    expect(time.met).toBe(true);
    time.step(tick({ time: 2.02 }));
    expect(time.met).toBe(false);
  });

  it('is generous about straight lines and circles drawn by hand', () => {
    const wobbly: Vec[] = Array.from({ length: 30 }, (_, i) => [1 + i * 0.2, 5 + Math.sin(i) * 0.08]);
    expect(isStraight(wobbly)).toBe(true);
    expect(isStraight(dot)).toBe(true);
    expect(isStraight(zigzag(1, 3, 1, 2, 4))).toBe(false);
    expect(isStraight([[1, 1], [3, 1], [3, 3]])).toBe(false);
    expect(isStraight([[1, 1], [6, 1], [1, 1.05]])).toBe(false);

    const lumpy: Vec[] = loop(5, 5, 1).map(([x, y], i) => [x + (i % 2) * 0.12, y - (i % 3) * 0.08]);
    expect(isCircle(lumpy)).toBe(true);
    expect(isCircle(loop(5, 5, 1).slice(0, -1))).toBe(true); // a small gap left open
    expect(isCircle(loop(5, 5, 1).slice(0, 8))).toBe(false);
    expect(isCircle([[1, 1], [6, 1], [6, 1.1], [1, 1.1], [1, 1]])).toBe(false);
    expect(isCircle(line)).toBe(false);
    expect(isCircle(dot)).toBe(false);
    expect(isCircle([[3, 3], [6, 3], [6, 3.7], [3, 3.7], [3, 3]])).toBe(false);
  });

  it('phrases the counted kinds itself', () => {
    expect(bonusText({ type: 'ink', max: 2 })).toBe('Use at most 2 m of ink.');
    expect(bonusText({ type: 'pins', max: 0 })).toBe('Do it without any pins.');
    expect(bonusText({ type: 'pins', max: 1 })).toBe('Use only one pin.');
    expect(bonusText({ type: 'without', ink: 'normal' })).toBe('Do it without plain ink.');
  });
});

describe('in the game', () => {
  const level = LEVELS.find((l) => l.id === 'first-drop')!;
  const { bonus: _, ...plain } = level;

  it('comes out the same when the inputs are replayed, and changes nothing about the physics', () => {
    const script = SOLUTIONS[level.id];
    const runs = [level, level, plain as LevelDef].map((l) => replay(l, script).game);
    expect(runs[1].bonus!.ink).toBe(runs[0].bonus!.ink);
    expect(runs[1].bonus!.missed).toBe(runs[0].bonus!.missed);
    expect(runs[2].time).toBe(runs[0].time);
    expect(runs[2].bonus).toBeNull();
    expect(runs[2].bonusMet).toBe(false);
    expect(runs[2].result().bonus).toBe(false);
  });

  it('is not met before the win', () => {
    const game = new Game(level);
    expect(game.bonus!.met).toBe(true);
    expect(game.bonusMet).toBe(false);
  });

  it('counts the ink of the line in hand', () => {
    const game = new Game(level);
    game.beginStroke([1, 8]);
    game.extendStroke([3, 8]);
    expect(game.inkSpent).toBeCloseTo(2, 1);
    expect(game.bonus!.ink).toBe(0);
    game.endStroke();
    expect(game.inkSpent).toBeCloseTo(2, 1);
    expect(game.bonus!.ink).toBeCloseTo(2, 1);
  });
});

describe('saved feathers', () => {
  const KEY = 'chicken-scratch.feathers.v1';
  async function open(saved?: string) {
    const store = new Map(saved === undefined ? [] : [[KEY, saved]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    return { ...(await import('../src/game/feathers')), store };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('come back as they were, under a key of their own', async () => {
    const { loadFeathers, saveFeathers, store } = await open();
    expect(loadFeathers().size).toBe(0);
    saveFeathers(new Set(['nudge', 'roof']));
    expect([...loadFeathers()]).toEqual(['nudge', 'roof']);
    expect([...store.keys()]).toEqual([KEY]);
  });

  it('shrug off anything damaged', async () => {
    for (const junk of ['{', 'null', '7', '{"nudge":true}']) expect((await open(junk)).loadFeathers().size).toBe(0);
    expect([...(await open('["nudge",4,null]')).loadFeathers()]).toEqual(['nudge']);
  });

  it('do without storage', async () => {
    const { loadFeathers, saveFeathers } = await open();
    vi.stubGlobal('localStorage', undefined);
    expect(loadFeathers().size).toBe(0);
    expect(() => saveFeathers(new Set(['nudge']))).not.toThrow();
  });

  it('count only for levels that exist and have a challenge', () => {
    const some = [{ ...LEVELS[0], id: 'a' }, { ...LEVELS[0], id: 'b' }, { ...LEVELS[0], id: 'c', bonus: undefined }];
    expect(countFeathers(new Set(['a', 'c', 'gone']), some)).toBe(1);
  });
});
