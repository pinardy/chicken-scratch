/**
 * Tiny synthesised sound effects and haptics. No audio files: every sound is one or two
 * oscillator notes, so there is nothing to download or cache.
 *
 * Browsers only allow audio after a user gesture, and some embedded contexts refuse it
 * entirely, so every call is best-effort and failures are swallowed.
 */
const KEY = 'chicken-scratch.sound.v1';
const LEGACY_KEY = 'sketchfall.sound.v1';
const listeners = new Set<() => void>();

let on = true;
try {
  on = (localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY)) !== 'off';
} catch {
  /* default on */
}

let audio: AudioContext | null = null;

export function isSoundOn(): boolean {
  return on;
}

export function setSoundOn(value: boolean): void {
  on = value;
  try {
    localStorage.setItem(KEY, value ? 'on' : 'off');
  } catch {
    /* setting just won't persist */
  }
  listeners.forEach((fn) => fn());
  if (value) sfx.draw();
}

export function subscribeSound(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function note(freq: number, at: number, length: number, type: OscillatorType, peak: number, slideTo?: number): void {
  if (!on) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const t = audio.currentTime + at;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  } catch {
    /* no audio here */
  }
}

function buzz(pattern: number | number[]): void {
  if (!on) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no haptics here */
  }
}

export const sfx = {
  /** A shape has been drawn and dropped. */
  draw(): void {
    note(520, 0, 0.09, 'triangle', 0.12, 340);
  },
  /** Tried to draw somewhere that isn't allowed. */
  deny(): void {
    note(150, 0, 0.12, 'square', 0.05);
    buzz(12);
  },
  win(stars: number): void {
    const scale = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i <= stars; i++) note(scale[i], i * 0.11, 0.28, 'triangle', 0.14);
    buzz([18, 50, 18]);
  },
  lose(): void {
    note(220, 0, 0.3, 'sawtooth', 0.06, 110);
    buzz(40);
  },
};
