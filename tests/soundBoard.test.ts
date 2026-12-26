import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STEPS_PER_BAR, frequency, notesAt } from '../src/game/tune';

/**
 * As much of the Web Audio API as the game uses, with nothing to hear: it notes what is asked of it, and turns down
 * what a browser turns down, which the game would swallow without a word.
 */
const heard = { made: 0, started: 0, refused: [] as string[], pitches: [] as number[], loudest: 0, targets: [] as number[] };

class Param {
  value = 0;
  constructor(private what: string) {}
  private at(t: number, call: string) {
    if (!(t >= 0) || !Number.isFinite(t)) this.refuse(`${call} at ${t}`);
  }
  private refuse(why: string): never {
    heard.refused.push(`${this.what}: ${why}`);
    throw new RangeError(why);
  }
  setValueAtTime(v: number, t: number) {
    this.at(t, 'set');
    if (!Number.isFinite(v)) this.refuse(`set to ${v}`);
    if (this.what === 'frequency') heard.pitches.push(v);
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.at(t, 'ramp');
    // It can't get to nothing, nor to the other side of it.
    if (!(v > 0) || !Number.isFinite(v)) this.refuse(`ramp to ${v}`);
    if (this.what === 'gain') heard.loudest = Math.max(heard.loudest, v);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.at(t, 'ramp');
    if (this.what === 'gain') heard.loudest = Math.max(heard.loudest, v);
  }
  setTargetAtTime(v: number, t: number) {
    this.at(t, 'target');
    heard.targets.push(v);
  }
  cancelScheduledValues() {}
}

class Node {
  type = '';
  buffer: unknown = null;
  context = { currentTime: 0 };
  frequency = new Param('frequency');
  gain = new Param('gain');
  Q = new Param('Q');
  playbackRate = new Param('rate');
  connect<T>(to: T): T {
    return to;
  }
  disconnect() {}
  start(t = 0) {
    if (!(t >= 0)) throw new RangeError('start');
    heard.started++;
  }
  stop() {}
}

class Audio {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = new Node();
  createGain = () => new Node();
  createBiquadFilter = () => new Node();
  createOscillator = () => (heard.made++, new Node());
  createBufferSource = () => (heard.made++, new Node());
  createBuffer(_channels: number, length: number) {
    if (!(length > 0)) throw new RangeError('an empty buffer');
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  resume = () => Promise.resolve();
}

let saved: Record<string, string>;
const vibrate = vi.fn();
beforeEach(() => {
  saved = {};
  Object.assign(heard, { made: 0, started: 0, refused: [], pitches: [], loudest: 0, targets: [] });
  vibrate.mockClear();
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved[k] ?? null, setItem: (k: string, v: string) => void (saved[k] = v) });
  vi.stubGlobal('AudioContext', Audio);
  vi.stubGlobal('navigator', { vibrate });
  vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {} });
});
afterEach(() => vi.unstubAllGlobals());

/** The game as it starts up with whatever is saved. */
const visit = async () => ({ ...(await import('../src/game/soundBoard')), ...(await import('../src/game/sound')), ...(await import('../src/game/music')) });

describe('the sound board', () => {
  it('has every sound the game can make', async () => {
    const { SOUND_BOARD, sfx } = await visit();
    const on = new Set<string>(SOUND_BOARD.flatMap((g) => g.sounds.map((s) => s.from)));
    // A new sound needs a line in src/game/soundBoard.ts, under a name that a player would know it by.
    expect(Object.keys(sfx).filter((name) => !on.has(name))).toEqual([]);
  });

  it('has nothing that the game hasn’t, and no name twice', async () => {
    const { SOUND_BOARD, sfx } = await visit();
    const all = SOUND_BOARD.flatMap((g) => g.sounds);
    for (const s of all) expect(s.from === 'music' || typeof (sfx as Record<string, unknown>)[s.from] === 'function', s.name).toBe(true);
    expect(new Set(all.map((s) => s.name)).size).toBe(all.length);
    expect(new Set(SOUND_BOARD.map((g) => g.heading)).size).toBe(SOUND_BOARD.length);
    for (const g of SOUND_BOARD) expect(g.sounds.length, g.heading).toBeGreaterThan(0);
    // Plain names: a capital to begin with, and no full stop.
    for (const s of all) expect(s.name).toMatch(/^[A-Z].*[^.]$/);
  });

  it('plays every one of them, and the browser has no complaint about any', async () => {
    const { SOUND_BOARD } = await visit();
    for (const sound of SOUND_BOARD.flatMap((g) => g.sounds)) {
      Object.assign(heard, { made: 0, started: 0, refused: [], loudest: 0 });
      const seconds = sound.play();
      expect(heard.refused, sound.name).toEqual([]);
      expect(heard.made, sound.name).toBeGreaterThan(0);
      // Everything that was made was also set going.
      expect(heard.started, sound.name).toBe(heard.made);
      // Loud enough to be heard at all, and no one voice loud enough to distort.
      expect(heard.loudest, sound.name).toBeGreaterThan(0.01);
      expect(heard.loudest, sound.name).toBeLessThanOrEqual(0.5);
      // An effect is over in a moment. The music gets a few bars.
      expect(seconds, sound.name).toBeGreaterThan(0.02);
      expect(seconds, sound.name).toBeLessThan(sound.from === 'music' ? 12 : 2.5);
    }
  });

  it('can be heard with the sound switched off, which stays off', async () => {
    saved['chicken-scratch.sound.v1'] = 'off';
    saved['chicken-scratch.music.v1'] = 'off';
    const { SOUND_BOARD, sfx, isSoundOn, isMusicOn } = await visit();
    sfx.draw();
    sfx.bell(1, 1);
    expect(heard.started).toBe(0);
    for (const sound of SOUND_BOARD.flatMap((g) => g.sounds)) {
      heard.started = 0;
      sound.play();
      expect(heard.started, sound.name).toBeGreaterThan(0);
    }
    heard.started = 0;
    sfx.draw();
    expect(heard.started).toBe(0);
    expect([isSoundOn(), isMusicOn()]).toEqual([false, false]);
    expect(saved['chicken-scratch.sound.v1']).toBe('off');
  });

  it('never buzzes, and leaves the game as it was if a sound should fail', async () => {
    const { SOUND_BOARD, sfx, listenTo } = await visit();
    for (const sound of SOUND_BOARD.flatMap((g) => g.sounds)) sound.play();
    expect(vibrate).not.toHaveBeenCalled();
    expect(() => listenTo(() => {
      throw new Error('broken');
    })).toThrow('broken');
    sfx.pin();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('says how long each takes, for playing them one after the other', async () => {
    const { listenTo, sfx } = await visit();
    expect(listenTo(() => sfx.draw())).toBeCloseTo(0.09);
    expect(listenTo(() => sfx.win(3))).toBeCloseTo(0.44 + 0.06 + 0.6);
    expect(listenTo(() => {})).toBe(0);
  });

  it('rings all eight bells', async () => {
    const { SOUND_BOARD } = await visit();
    for (const sound of SOUND_BOARD.find((g) => g.heading === 'Bells')!.sounds) sound.play();
    for (const note of ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6']) expect(heard.pitches).toContain(frequency(note));
  });

  it('lets every instrument of the music be heard', async () => {
    const { SOUND_BOARD } = await visit();
    const bars = SOUND_BOARD.flatMap((g) => g.sounds).flatMap((s) => s.bars ?? []);
    const voices = new Set(bars.flatMap(({ first, count }) => Array.from({ length: count * STEPS_PER_BAR }, (_, i) => notesAt(first * STEPS_PER_BAR + i)).flat()).map((n) => n.voice));
    expect([...voices].sort()).toEqual(['bass', 'pluck', 'shaker', 'strum', 'whistle']);
    expect(bars.some((b) => b.drums) && bars.some((b) => !b.drums)).toBe(true);
  });
});

describe('a few bars of the music', () => {
  it('play whatever the setting says, and can be cut short', async () => {
    saved['chicken-scratch.music.v1'] = 'off';
    const { playBars, stopBars, isMusicOn } = await visit();
    expect(playBars(0, 4)).toBeCloseTo(0.1 + (32 * 60) / 112 / 2 + 0.5);
    expect(heard.started).toBeGreaterThan(32);
    expect(heard.refused).toEqual([]);
    const plain = heard.started;
    heard.started = 0;
    // The drums come on top, and are gone again for the game.
    playBars(0, 4, true);
    expect(heard.started).toBeGreaterThan(plain);
    heard.started = 0;
    playBars(0, 4);
    expect(heard.started).toBe(plain);
    stopBars();
    stopBars();
    expect(isMusicOn()).toBe(false);
  });

  it('have the floor to themselves: the music waits for as long as the board is open', async () => {
    const { setMusicOn, hushMusic, duckMusic, sfx } = await visit();
    setMusicOn(true);
    hushMusic(true);
    expect(heard.targets).toEqual([0]);
    // What would bring it back for a moment in the game doesn't here.
    duckMusic();
    sfx.win(3);
    expect(heard.targets).toEqual([0]);
    hushMusic(false);
    expect(heard.targets).toEqual([0, 0.35]);
    duckMusic();
    expect(heard.targets).toHaveLength(4);
  });

  it('are nothing where there is no sound to be had', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { playBars, SOUND_BOARD } = await visit();
    expect(playBars(0, 4)).toBe(0);
    // The effects still say how long they would have taken.
    expect(() => SOUND_BOARD.flatMap((g) => g.sounds).forEach((s) => s.play())).not.toThrow();
  });
});
