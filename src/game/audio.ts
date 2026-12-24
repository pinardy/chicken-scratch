/**
 * What the sound effects and the music share: one audio context and the saved on/off switches.
 *
 * Browsers only allow audio after a user gesture, and some embedded contexts refuse it
 * entirely, so callers treat a missing context as "stay silent".
 */
let audio: AudioContext | null = null;

/** The shared context, created on first use and woken if it was suspended. Null where audio is unavailable. */
export function getAudio(): AudioContext | null {
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume().catch(() => {});
    return audio;
  } catch {
    return null;
  }
}

/** Go quiet while the page is in the background. Freezes the audio clock, so everything picks up where it left off. */
export function pauseAudio(): void {
  audio?.suspend().catch(() => {});
}

export interface Switch {
  isOn: () => boolean;
  set: (value: boolean) => void;
  subscribe: (fn: () => void) => () => void;
}

/**
 * An on/off setting saved between visits. The first key that holds a value wins; new values go to the first key.
 * With several keys the outcome is noted at once, so that whatever the later keys stand for (another setting, say)
 * decides how this one begins and nothing more.
 */
export function savedSwitch(...keys: string[]): Switch {
  const listeners = new Set<() => void>();
  let on = true;
  try {
    const saved = keys.map((k) => localStorage.getItem(k)).find((v) => v !== null);
    on = saved !== 'off';
    if (keys.length > 1) localStorage.setItem(keys[0], on ? 'on' : 'off');
  } catch {
    /* default on */
  }
  return {
    isOn: () => on,
    set(value) {
      on = value;
      try {
        localStorage.setItem(keys[0], value ? 'on' : 'off');
      } catch {
        /* setting just won't persist */
      }
      listeners.forEach((fn) => fn());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
