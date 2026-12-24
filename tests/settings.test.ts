import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let saved: Record<string, string>;
beforeEach(() => {
  saved = {};
  vi.resetModules();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved[k] ?? null,
    setItem: (k: string, v: string) => void (saved[k] = v),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** The game as it starts up with whatever is saved. */
const visit = async () => {
  vi.resetModules();
  return { ...(await import('../src/game/sound')), ...(await import('../src/game/music')), ...(await import('../src/game/motion')) };
};

describe('vibration', () => {
  it('is on to begin with', async () => {
    expect((await visit()).isVibrationOn()).toBe(true);
  });

  it('starts off for those who had the sound off, and stays off when they turn that on', async () => {
    saved['chicken-scratch.sound.v1'] = 'off';
    const first = await visit();
    expect(first.isVibrationOn()).toBe(false);
    first.setSoundOn(true);
    expect(first.isVibrationOn()).toBe(false);
    const second = await visit();
    expect([second.isSoundOn(), second.isVibrationOn()]).toEqual([true, false]);
  });

  it('is left alone, like the music, by turning the sound off', async () => {
    (await visit()).setSoundOn(false);
    const next = await visit();
    expect([next.isSoundOn(), next.isVibrationOn(), next.isMusicOn()]).toEqual([false, true, true]);
  });

  it('buzzes by its own setting', async () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    const game = await visit();
    game.setSoundOn(false);
    game.sfx.pin();
    expect(vibrate).toHaveBeenCalledTimes(1);
    game.setVibrationOn(false);
    game.sfx.pin();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

describe('less movement', () => {
  it('is remembered, and shrugs off rubbish', async () => {
    const game = await visit();
    const told = vi.fn();
    game.subscribeMotion(told);
    game.setLessMotion(true);
    expect(told).toHaveBeenCalledTimes(1);
    expect((await visit()).lessMotion()).toBe(true);
    saved['chicken-scratch.motion.v1'] = '{"?';
    expect((await visit()).lessMotion()).toBe(false);
  });
});
