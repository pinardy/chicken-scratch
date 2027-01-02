import { describe, expect, it } from 'vitest';
import { nextChoice, sayChoice, type Choice } from '../src/components/pickByKeys';
import { nameOf } from '../src/editor/catalog';
import { calledLoose } from '../src/game/called';
import { SIDES } from '../src/game/clones';
import { Game } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import type { Thing } from '../src/game/rewind';
import { middleOf, reachOf } from '../src/game/swap';
import type { Vec } from '../src/game/types';

const choice = (key: string, x: number, y: number, name = 'hen'): Choice => ({ key, name, at: [x, y], r: 0.45 });
const ALL = [choice('b', 5, 2), choice('a', 1, 9, 'hay bale'), choice('c', 8, 9), choice('d', 5, 6, 'hay bale')];

const walk = (from: string | null, arrow: Parameters<typeof nextChoice>[2], steps: number) => {
  const seen: unknown[] = [];
  let key: unknown = from;
  for (let i = 0; i < steps; i++) seen.push((key = nextChoice(ALL, key, arrow)?.key));
  return seen.join('');
};

describe('picking a thing with the arrow keys', () => {
  it('goes through all of them from side to side, and from top to bottom', () => {
    expect(walk(null, 'ArrowRight', 5)).toBe('abdca');
    expect(walk(null, 'ArrowLeft', 5)).toBe('cdbac');
    expect(walk(null, 'ArrowUp', 5)).toBe('bdacb');
    expect(walk(null, 'ArrowDown', 5)).toBe('cadbc');
  });

  it('goes back the way it came', () => {
    expect(walk('a', 'ArrowRight', 1)).toBe('b');
    expect(walk('b', 'ArrowLeft', 1)).toBe('a');
  });

  it('goes by where things are now, and starts again when its thing has gone', () => {
    const moved = ALL.map((c) => (c.key === 'a' ? { ...c, at: [9, 1] as Vec } : c));
    expect(nextChoice(moved, 'c', 'ArrowRight')?.key).toBe('a');
    expect(nextChoice(ALL.filter((c) => c.key !== 'c'), 'c', 'ArrowLeft')?.key).toBe('d');
    expect(nextChoice([], null, 'ArrowLeft')).toBeNull();
  });

  it('says what it is, which of them, and where', () => {
    expect(sayChoice(ALL, ALL[3])).toBe('Hay bale, 2 of 2, 5 across and 6 up.');
    expect(sayChoice([ALL[0]], ALL[0])).toBe('Hen, 5 across and 2 up.');
  });
});

describe('what the tools have to pick from', () => {
  it('has words for every loose thing of every level, the same as the editor', () => {
    for (const level of LEVELS) {
      for (const def of level.pieces) {
        if (def.fixed || def.shape.kind === 'star') continue;
        // A slope that lies about loose is only a block.
        if (def.shape.kind === 'poly') continue;
        expect(`${level.id} ${def.id}: ${calledLoose(def)}`).toBe(`${level.id} ${def.id}: ${nameOf({ ...level, pieces: [def] }, def)}`);
      }
    }
  });

  it('a tap where a choice says is for that one and no other', () => {
    for (const level of LEVELS.filter((l) => l.swaps)) {
      const { swaps } = new Game(level);
      const all = [...swaps!.candidates()];
      expect(all.length, level.id).toBeGreaterThan(1);
      for (const p of all) {
        expect(swaps!.aim(swaps!.spotOn(p)), level.id).toBe(p);
        expect(reachOf(p.body)).toBeGreaterThan(0.2);
        expect(middleOf(p.body).every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('a tap where a choice of the double or the rewind says is for that one, and for that side', () => {
    for (const level of LEVELS.filter((l) => l.clones || l.rewinds)) {
      const game = new Game(level);
      for (const thing of game.clones?.candidates() ?? []) {
        for (const side of SIDES) {
          const at = game.clones!.spotFor(thing, side);
          if (at && game.clones!.plan(thing, side).at) expect(game.clones!.sideOf(thing, [at[0] - middleOf(thing.body)[0], at[1] - middleOf(thing.body)[1]]), level.id).toBe(side);
        }
      }
      if (!game.rewinds) continue;
      game.status = 'running';
      for (let i = 0; i < 90; i++) game.step();
      for (const { body } of game.rewinds.candidates()) expect(game.rewinds.aim(game.rewinds.spotOn({ body } as Thing), 0.05)?.body, level.id).toBe(body);
    }
  });

  it('a whole game by keys: each swap of a level that needs no drawing is between two that can be got to', () => {
    const game = new Game(LEVELS.find((l) => l.id === 'swap-first')!);
    const swaps = game.swaps!;
    const choices = (): Choice[] => [...swaps.candidates()].map((p) => ({ key: p, name: calledLoose(p.def), at: swaps.spotOn(p), mid: middleOf(p.body), r: reachOf(p.body) }));
    const hen = nextChoice(choices(), null, 'ArrowRight')!;
    const low = nextChoice(choices(), hen.key, 'ArrowRight')!;
    expect([hen.name, low.name]).toEqual(['hen', 'hay bale']);
    expect(game.swap(hen.at, low.at)).toBe(true);
    for (let i = 0; i < 300 && game.status === 'running'; i++) game.step();
    expect(game.status).toBe('won');
  });
});
