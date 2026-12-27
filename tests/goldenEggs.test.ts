import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanBasket } from '../src/game/eggBasket';
import { Game } from '../src/game/engine';
import { ITEMS, isEarned } from '../src/game/flock';
import { EGG_R } from '../src/game/golden';
import { GOLDEN_EGGS, hideEgg } from '../src/game/goldenEggs';
import { LEVELS, SECTIONS, sectionOf, type SectionId } from '../src/game/levels';
import { Playback } from '../src/game/playback';
import { fingerprintOf } from '../src/game/race/runs';
import type { LevelDef, Vec } from '../src/game/types';
import { Attempt, Rewinder } from '../src/game/undo';
import { BONUS_SOLUTIONS } from './bonusSolutions';
import { GOLDEN_SOLUTIONS } from './goldenSolutions';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

/** Chapters whose egg has yet to be hidden. `npx tsx scripts/eggs.ts <chapter>` helps with that. */
const TO_COME: SectionId[] = [];

const LONG = 24;
const nests = LEVELS.filter((l) => GOLDEN_EGGS[l.id]);

describe('every chapter', () => {
  it('has one golden egg, in a level that there is', () => {
    expect(Object.keys(GOLDEN_EGGS).filter((id) => !nests.some((l) => l.id === id))).toEqual([]);
    const count = (id: SectionId) => nests.filter((l) => sectionOf(l) === id).length;
    expect(SECTIONS.filter((s) => count(s.id) === 0 && !TO_COME.includes(s.id)).map((s) => s.id)).toEqual([]);
    expect(SECTIONS.filter((s) => count(s.id) > 1).map((s) => s.id)).toEqual([]);
    expect(TO_COME.filter((id) => count(id))).toEqual([]);
  });

  it('has a known way to it and no more than that', () => {
    expect(Object.keys(GOLDEN_SOLUTIONS).sort()).toEqual(Object.keys(GOLDEN_EGGS).sort());
  });
});

describe.each(nests.map((l) => [l.id, hideEgg(l)] as const))('the egg in %s', (id, level) => {
  it('is found on the way to a win, and not by the usual solutions', () => {
    const { game, drawable } = replay(level, GOLDEN_SOLUTIONS[id], LONG);
    expect(drawable).toBe(true);
    expect(game.status).toBe('won');
    expect(game.result().golden).toBe(true);
    const plain = replay(level, SOLUTIONS[id], LONG).game;
    expect(plain.status).toBe('won');
    expect(plain.result().golden).toBe(false);
    expect(replay(level, BONUS_SOLUTIONS[id], LONG).game.result().golden).toBe(false);
  });

  it('is in full view, and not on top of anything to begin with', () => {
    const [x, y] = GOLDEN_EGGS[id];
    expect(Math.min(x, 10 - x, y, (level.tall ?? 14) - y)).toBeGreaterThanOrEqual(EGG_R);
    const game = new Game(level);
    for (let i = 0; i < 24; i++) {
      const at: Vec = [x + 0.9 * EGG_R * Math.cos((i / 24) * 2 * Math.PI), y + 0.9 * EGG_R * Math.sin((i / 24) * 2 * Math.PI)];
      for (const { def, body } of game.pieces) {
        for (let f = body.getFixtureList(); f; f = f.getNext()) expect(!f.isSensor() && f.testPoint({ x: at[0], y: at[1] }), def.id).toBe(false);
      }
    }
  });
});

/** A hen on a shelf, a bale beside her, and room for an egg below. */
const yard = (at: Vec, secret = false): LevelDef => ({
  id: 'test-yard',
  title: 'Yard',
  difficulty: 'easy',
  goal: '',
  hint: '',
  pieces: [
    { id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 3, y: 6, skin: 'hen' },
    { id: 'post', shape: { kind: 'box', w: 0.4, h: 4 }, x: 7, y: 2, fixed: true },
  ],
  win: [{ type: 'touch', a: 'hen', b: 'floor' }],
  hold: 0.5,
  par: { time: 9, shapes: 1 },
  golden: { at, secret },
});
const DOT = [{ at: 0, points: [[9, 1] as Vec] }];

describe('finding it', () => {
  it('takes something loose of the level, and a win', () => {
    const { game } = replay(yard([3, 3]), DOT);
    expect(game.status).toBe('won');
    expect(game.result().golden).toBe(true);
    const short = replay(yard([3, 3]), DOT, 0.95).game;
    expect(short.golden!.foundAt).not.toBeNull();
    expect(short.result().golden).toBe(false);
  });

  it('is no matter of what the player draws, or of what is fixed', () => {
    const over = replay(yard([5, 0.5]), [{ at: 0, points: [[4, 2], [6, 2]] }]).game;
    const p = over.drawn[0].body.getPosition();
    expect(p.y).toBeLessThan(0.5);
    expect(over.golden!.foundAt).toBeNull();
    expect(replay(yard([7, 3]), DOT).game.golden!.foundAt).toBeNull();
  });

  it('goes by where things touch, to the centimetre', () => {
    expect(replay(yard([3 + 0.45 + EGG_R - 0.02, 3]), DOT).game.golden!.foundAt).not.toBeNull();
    expect(replay(yard([3 + 0.45 + EGG_R + 0.02, 3]), DOT).game.golden!.foundAt).toBeNull();
  });

  it('says nothing about it where there is none', () => {
    const { golden: _, ...plain } = yard([3, 3]);
    const { game } = replay(plain, DOT);
    expect(game.golden).toBeNull();
    expect('golden' in game.result()).toBe(false);
  });

  it('follows from the attempt: undo goes back before it, and a replay finds it again', () => {
    const game = new Attempt(yard([3, 3]));
    game.drawShape([[9, 1]]);
    game.step();
    game.drawShape([[8.5, 1]]);
    for (let i = 0; i < 50; i++) game.step();
    expect(game.golden!.foundAt).not.toBeNull();
    const back = new Rewinder().undo(game)!;
    expect(back.golden!.foundAt).toBeNull();
    while (game.status === 'running') game.step();
    const again = new Playback(game);
    for (let i = 0; i < 2000 && again.status !== 'won'; i++) again.step();
    expect(again.golden!.foundAt).toBe(game.golden!.foundAt);
    expect(again.result().golden).toBe(true);
  });

  it('changes nothing about how a level plays, nor about the best run of it', () => {
    const level = LEVELS.find((l) => l.id === 'catch')!;
    const withOne: LevelDef = { ...level, golden: { at: [6, 5], secret: false } };
    const runs = [level, withOne].map((l) => replay(l, SOLUTIONS.catch).game);
    expect(runs[1].time).toBe(runs[0].time);
    expect(runs[1].pieces.map((p) => p.body.getPosition().x)).toEqual(runs[0].pieces.map((p) => p.body.getPosition().x));
    expect(fingerprintOf(withOne)).toBe(fingerprintOf(level));
  });
});

describe('the basket', () => {
  const KEY = 'chicken-scratch.eggs.v1';
  async function open(saved?: string) {
    const store = new Map(saved === undefined ? [] : [[KEY, saved]]);
    vi.resetModules();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    return { ...(await import('../src/game/eggBasket')), flock: await import('../src/game/flock'), store };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('comes back as it was, and shrugs off anything damaged', async () => {
    const { loadBasket, saveBasket, store } = await open();
    expect(loadBasket().size).toBe(0);
    saveBasket(new Set(['catch', 'roof']));
    expect(store.get(KEY)).toBe('["catch","roof"]');
    expect([...loadBasket()]).toEqual(['catch', 'roof']);
    for (const junk of ['{', 'null', '7', '{"catch":true}']) expect((await open(junk)).loadBasket().size).toBe(0);
    expect(cleanBasket(['catch', 4, null, 'catch', 'NO WAY'])).toEqual(['catch']);
  });

  it('only counts eggs that there are', async () => {
    const { countEggs } = await open();
    expect(countEggs(new Set([nests[0].id, 'gone', 'first-level-of-none']))).toBe(1);
  });

  it('buys what costs eggs, for good, and leaves the rest alone', async () => {
    const { flock } = await open();
    const nest = ITEMS.find((i) => i.id === 'nest')!;
    expect(isEarned(nest, 1e6)).toBe(false);
    expect(flock.keepEgged(nest.eggs! - 1)).toEqual([]);
    expect(flock.keepEgged(nest.eggs!).map((i) => i.id)).toEqual(['nest']);
    expect(flock.keepEgged(nest.eggs!)).toEqual([]);
    expect(flock.isEarned(nest, 0)).toBe(true);
  });

  it('can buy them all', () => {
    for (const { name, eggs } of ITEMS) if (eggs) expect(eggs, name).toBeLessThanOrEqual(nests.length + TO_COME.length);
  });
});
