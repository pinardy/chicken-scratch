import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameSounds } from '../src/components/gameSounds';
import { sfx } from '../src/game/sound';
import type { LevelDef, PieceDef, Vec } from '../src/game/types';
import { board, run } from './board';

/** Every sound the board makes while a test runs, in order. */
function listen(): string[] {
  const heard: string[] = [];
  for (const name of Object.keys(sfx) as Array<keyof typeof sfx>) vi.spyOn(sfx as unknown as Record<string, () => void>, name).mockImplementation(() => void heard.push(name));
  return heard;
}
afterEach(() => vi.restoreAllMocks());

const hen = (y: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: 0.45 }, x: 5, y });
const DOT: Vec[] = [[0.3, 13]];

function play(pieces: PieceDef[], extra: Partial<LevelDef> = {}, seconds = 4): string[] {
  const heard = listen();
  const g = board(pieces, extra);
  const sounds = gameSounds(g);
  g.drawShape(DOT);
  run(g, seconds, sounds);
  return heard;
}

describe('what the board sounds like', () => {
  it('splashes', () => {
    expect(play([hen(6)], { water: [{ x: 2, y: 0, w: 8, h: 2 }] })).toContain('splash');
  });

  it('smashes a crate, without splitting it first when one blow does it', () => {
    const crate: PieceDef = { id: 'crate', shape: { kind: 'box', w: 1.4, h: 1 }, x: 5, y: 2, breaks: 4, fixed: true };
    expect(play([hen(8), crate])).toEqual(['smash']);
  });

  it('presses a button and opens its gate', () => {
    const button: PieceDef = { id: 'button', shape: { kind: 'box', w: 1.4, h: 0.5 }, x: 5, y: 0.25, fixed: true, button: { opens: 'gate', load: 1 } };
    const gate: PieceDef = { id: 'gate', shape: { kind: 'box', w: 0.4, h: 2 }, x: 8, y: 1, fixed: true, gate: { to: [8, 4] } };
    expect(play([hen(1.2), button, gate]).slice(0, 2)).toEqual(['press', 'gate']);
  });

  it('cracks when an egg breaks, and plays the losing tune for any other loss, once', () => {
    const egg = (fragile?: number): PieceDef => ({ id: 'egg', shape: { kind: 'ball', r: 0.35 }, x: 5, y: 8, skin: 'egg', fragile });
    expect(play([egg(5)])).toEqual(['crack']);
    vi.restoreAllMocks();
    expect(play([egg()], { lose: [{ type: 'touch', a: 'egg', b: 'floor' }] })).toEqual(['lose']);
  });

  it('lights, crackles and goes out', () => {
    const fire: PieceDef = { id: 'fire', shape: { kind: 'box', w: 1, h: 0.4 }, x: 3, y: 0.2, fixed: true, fire: true };
    const hay: PieceDef = { id: 'hay', shape: { kind: 'box', w: 0.8, h: 0.8 }, x: 3.95, y: 0.4, skin: 'hay', burns: 2 };
    const heard = play([fire, hay]);
    expect(heard[0]).toBe('ignite');
    // Now and then, and not once it is quiet again.
    expect(heard.filter((x) => x === 'crackle')).toHaveLength(3);
    vi.restoreAllMocks();
    const coal: PieceDef = { id: 'coal', shape: { kind: 'ball', r: 0.3 }, x: 5, y: 3, fire: true };
    expect(play([coal], { water: [{ x: 2, y: 0, w: 8, h: 1 }] }).filter((x) => x === 'hiss')).toHaveLength(1);
    vi.restoreAllMocks();
    expect(play([{ ...fire, x: 5 }, hen(4)])).toEqual(['singe']);
  });

  it('says nothing about what had already happened, as after an undo', () => {
    const g = board([hen(6)], { water: [{ x: 2, y: 0, w: 8, h: 2 }] });
    g.drawShape(DOT);
    run(g, 4);
    expect(g.pond!.splashCount).toBeGreaterThan(0);
    const heard = listen();
    gameSounds(g)();
    expect(heard).toEqual([]);
  });
});
