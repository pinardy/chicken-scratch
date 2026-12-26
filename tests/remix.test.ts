import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXT } from '../src/editor/limits';
import { remix, remixOf } from '../src/editor/remix';
import { myLevel, myLevels } from '../src/editor/store';
import type { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { LevelDef } from '../src/game/types';
import { replay } from './replay';
import { SOLUTIONS } from './solutions';

const byId = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;

/** Where everything is and how fast it goes, number for number. */
const stateOf = (g: Game) => [
  g.status,
  g.time,
  g.shapes.length,
  ...[...g.pieces, ...g.drawn].flatMap(({ body }) => [body.getPosition().x, body.getPosition().y, body.getAngle(), body.getLinearVelocity().x, body.getLinearVelocity().y]),
];

const COPIES = LEVELS.map((level) => ({ level, copy: remixOf(level) }));

describe('which levels can be remixed', () => {
  it('is every one but the tall boards, which the editor has no room for', () => {
    const not = COPIES.filter((c) => !c.copy).map((c) => c.level.id);
    // A new level that turns up here has something the editor can't hold, or holds less exactly.
    expect(not).toEqual(LEVELS.filter((l) => l.tall).map((l) => l.id));
    console.log(`${COPIES.length - not.length} of ${LEVELS.length} levels can be remixed, all but ${not.join(', ')}`);
  });

  it('copes with a piece that is called what a wall is called', () => {
    const level = byId('hatch-boss');
    expect(level.pieces.some((p) => p.id === 'floor')).toBe(true);
    expect(remixOf(level)).not.toBeNull();
    // But not where a goal could mean either of the two.
    expect(remixOf({ ...level, lose: [{ type: 'touch', a: 'hen', b: 'floor' }] })).toBeNull();
  });

  it('turns down what would not be the same puzzle', () => {
    const level = byId('first-drop');
    expect(remixOf(level)).not.toBeNull();
    expect(remixOf({ ...level, tall: 20 })).toBeNull();
    expect(remixOf({ ...level, dots: true })).toBeNull();
    expect(remixOf({ ...level, hole: 3 })).toBeNull();
    // Kept to the millimetre and no finer.
    const [first, ...rest] = level.pieces;
    expect(remixOf({ ...level, pieces: [{ ...first, x: first.x + 0.0004 }, ...rest] })).toBeNull();
    expect(remixOf({ ...level, pieces: [{ ...first, density: 40 }, ...rest] })).toBeNull();
    expect(remixOf({ ...level, zones: [{ id: 'spot', x: 1, y: 1, w: 1, h: 1, hidden: true }] })).toBeNull();
  });
});

describe('a remix', () => {
  it('is the level without what belongs to the game: its challenge, its place in the barn and its dashed line', () => {
    const level = byId('first-drop');
    const copy = remixOf(level)!;
    expect(level.guide && level.bonus).toBeTruthy();
    expect(copy).not.toHaveProperty('bonus');
    expect(copy).not.toHaveProperty('guide');
    expect(copy).not.toHaveProperty('chapter');
    expect(copy.id).toMatch(/^my:\d+$/);
    expect(copy.title).toBe(`Remix of ${level.title}`);
    expect([copy.goal, copy.hint, copy.par]).toEqual([level.goal, level.hint, level.par]);
    // The same scenery every time.
    expect(remixOf(level)!.id).toBe(copy.id);
  });

  it('has a title that fits', () => {
    for (const { copy, level } of COPIES) {
      if (!copy) continue;
      expect(copy.title.length).toBeLessThanOrEqual(TEXT.title);
      expect(copy.title.startsWith('Remix of ')).toBe(true);
      if (!copy.title.endsWith('\u2026')) expect(copy.title).toBe(`Remix of ${level.title}`);
    }
    expect(remixOf({ ...byId('first-drop'), title: 'A title that goes on for a good while longer' })!.title).toBe('Remix of A title that goes on for a goo\u2026');
  });

  it.each(COPIES.filter((c) => c.copy).map((c) => [c.level.id, c] as const))('of %s plays the built-in solution to the very same win', (id, { level, copy }) => {
    const played = replay(copy!, SOLUTIONS[id]);
    expect(played.drawable).toBe(true);
    expect(played.game.status).toBe('won');
    expect(stateOf(played.game)).toEqual(stateOf(replay(level, SOLUTIONS[id]).game));
  });
});

describe('keeping it', () => {
  let saved: Record<string, string>;
  let room = true;
  beforeEach(() => {
    saved = {};
    room = true;
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => saved[k] ?? null,
      setItem: (k: string, v: string) => {
        if (!room) throw new Error('full');
        saved[k] = v;
      },
    });
    return () => vi.unstubAllGlobals();
  });

  it('adds a draft to the player’s own levels, as often as it is asked for', () => {
    const level = byId('gates-open-sesame');
    const id = remix(level);
    expect(myLevel(id)!.level).toEqual(remixOf(level));
    expect(myLevel(id)!.solved).toBeUndefined();
    expect(remix(level)).not.toBe(id);
    expect(myLevels()).toHaveLength(2);
  });

  it('loses nothing when there is no more room, and says so', () => {
    remix(byId('first-drop'));
    const before = { ...saved };
    room = false;
    expect(remix(byId('gates-open-sesame'))).toBe('full');
    expect(saved).toEqual(before);
    expect(myLevels()).toHaveLength(1);
  });

  it('makes nothing of a level that can’t be copied', () => {
    expect(remix(LEVELS.find((l) => l.tall)!)).toBe('no');
    expect(saved).toEqual({});
  });
});
