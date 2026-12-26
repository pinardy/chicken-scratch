import { getAudio, pauseAudio, savedSwitch } from './audio';
import { BPM, STEPS_PER_BAR, notesAt, type Note } from './tune';

/**
 * Background music, synthesised like the sound effects: nothing to download or cache.
 * A slow timer queues notes a little ahead on the audio clock, so playback stays steady
 * however busy the page is.
 */

/** Length of one eighth-note step, in seconds. */
const STEP = 60 / BPM / 2;
/** Off-beat steps land this much late (fraction of a step), for a gentle bounce. */
const SWING = 0.22;
const LOOKAHEAD = 0.4;
const TICK_MS = 120;
/** Overall level. Kept under the sound effects, which carry information. */
const VOLUME = 0.35;

// Players who had already muted the game don't get music sprung on them.
const setting = savedSwitch('chicken-scratch.music.v1', 'chicken-scratch.sound.v1', 'sketchfall.sound.v1');
export const isMusicOn = setting.isOn;
export const subscribeMusic = setting.subscribe;

export function setMusicOn(value: boolean): void {
  setting.set(value);
  if (value) play();
  else stop();
}

let drums = false;

/** Drums under the tune, for the levels that call for them. */
export function setDrums(on: boolean): void {
  drums = on;
}

let playing: { out: GainNode; timer: number } | null = null;

/** Call once at startup. Music begins with the player's first tap, click or key press. */
export function initMusic(): void {
  // Left in place on purpose: phones can stop the audio at any time, and need another gesture to resume.
  const wake = () => {
    if (isMusicOn()) play();
  };
  for (const type of ['pointerup', 'keydown']) window.addEventListener(type, wake, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseAudio();
    else if (playing) getAudio();
  });
}

function play(): void {
  const ctx = getAudio();
  if (!ctx || playing) return;
  const out = ctx.createGain();
  out.gain.value = hushed ? 0 : VOLUME;
  out.connect(ctx.destination);

  let step = 0;
  let next = ctx.currentTime + 0.1;
  const queue = () => {
    // If the timer was held up, carry on from now instead of rushing to catch up.
    next = Math.max(next, ctx.currentTime);
    while (next < ctx.currentTime + LOOKAHEAD) {
      playStep(ctx, out, step, next);
      step++;
      next += STEP;
    }
  };
  queue();
  playing = { out, timer: window.setInterval(queue, TICK_MS) };
}

function stop(): void {
  if (!playing) return;
  const { out, timer } = playing;
  playing = null;
  window.clearInterval(timer);
  out.gain.setTargetAtTime(0, out.context.currentTime, 0.05);
  // Notes already queued play out in silence, then the whole chain can be collected.
  window.setTimeout(() => out.disconnect(), 1000);
}

/** The sound board has the floor: the music waits outside for as long as that is open. */
let hushed = false;

export function hushMusic(on: boolean): void {
  hushed = on;
  if (!playing) return;
  const { gain, context } = playing.out;
  gain.cancelScheduledValues(context.currentTime);
  gain.setTargetAtTime(on ? 0 : VOLUME, context.currentTime, on ? 0.05 : 0.35);
}

/** The bars the sound board is playing, if any. */
let taste: GainNode | null = null;

/**
 * A few bars for the sound board, whatever the setting says. They are all queued at once. Returns how many seconds
 * they take, or 0 where there is no sound to be had.
 */
export function playBars(first: number, bars: number, withDrums = false): number {
  const ctx = getAudio();
  if (!ctx) return 0;
  stopBars();
  const out = ctx.createGain();
  out.gain.value = VOLUME;
  out.connect(ctx.destination);
  const start = ctx.currentTime + 0.1;
  const steps = bars * STEPS_PER_BAR;
  const usual = drums;
  drums = withDrums;
  for (let i = 0; i < steps; i++) playStep(ctx, out, first * STEPS_PER_BAR + i, start + i * STEP);
  drums = usual;
  taste = out;
  // The last notes ring on a little.
  return 0.1 + steps * STEP + 0.5;
}

/** Cut them short, if they are still going. */
export function stopBars(): void {
  if (!taste) return;
  const out = taste;
  taste = null;
  out.gain.setTargetAtTime(0, out.context.currentTime, 0.05);
  window.setTimeout(() => out.disconnect(), 1000);
}

/** Dip the music for a moment so a win or loss sound stands out. */
export function duckMusic(): void {
  if (!playing || hushed) return;
  const { gain, context } = playing.out;
  const t = context.currentTime;
  gain.cancelScheduledValues(t);
  gain.setTargetAtTime(VOLUME * 0.25, t, 0.03);
  gain.setTargetAtTime(VOLUME, t + 0.9, 0.35);
}

/** Queue everything that starts on one step. */
function playStep(ctx: BaseAudioContext, out: AudioNode, step: number, at: number): void {
  const t = at + (step % 2 === 1 ? STEP * SWING : 0);
  if (drums && DRUM_BEAT[step % DRUM_BEAT.length]) drum(ctx, out, t, DRUM_BEAT[step % DRUM_BEAT.length]);
  notesAt(step).forEach((n, i) => {
    switch (n.voice) {
      case 'pluck':
        return pluck(ctx, out, n.freq, t, 0.3);
      case 'strum':
        // Spread the chord slightly, like a thumb crossing the strings.
        return pluck(ctx, out, n.freq, t + i * 0.012, 0.09);
      case 'whistle':
        return whistle(ctx, out, n, t);
      case 'bass':
        return bass(ctx, out, n, t);
      case 'shaker':
        return shaker(ctx, out, t);
    }
  });
}

// ----------------------------------------------------------------- voices

/** Rendered samples, kept per audio context: one short string sample per pitch, plus the shaker. */
const samples = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

function sample(ctx: BaseAudioContext, key: number, seconds: number, fill: (data: Float32Array) => void): AudioBuffer {
  let bank = samples.get(ctx);
  if (!bank) samples.set(ctx, (bank = new Map()));
  let buffer = bank.get(key);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
    fill(buffer.getChannelData(0));
    bank.set(key, buffer);
  }
  return buffer;
}

function playSample(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, t: number, level: number, rate = 1): void {
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  gain.gain.value = level;
  src.connect(gain).connect(out);
  src.start(t);
}

/** A plucked string (Karplus-Strong): a burst of noise circulating in a loop one period long, softening as it goes. */
function pluck(ctx: BaseAudioContext, out: AudioNode, freq: number, t: number, level: number): void {
  // The loop is a whole number of samples, so the exact pitch is made up with the playback rate.
  const period = Math.round(ctx.sampleRate / freq - 0.5);
  const buffer = sample(ctx, period, 0.9, (d) => {
    let soft = 0;
    let mean = 0;
    for (let i = 0; i < period; i++) {
      soft += (Math.random() * 2 - 1 - soft) * 0.45;
      d[i] = soft;
      mean += soft / period;
    }
    let peak = 0;
    for (let i = 0; i < period; i++) peak = Math.max(peak, Math.abs((d[i] -= mean)));
    for (let i = 0; i < period; i++) d[i] /= peak;
    const decay = 0.001 ** (1 / (0.8 * freq));
    for (let i = period; i < d.length; i++) {
      d[i] = decay * 0.5 * (d[i - period] + (i > period ? d[i - period - 1] : 0));
    }
    // Fade the tail so the sample never ends on a click.
    const tail = Math.floor(d.length * 0.2);
    for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail;
  });
  playSample(ctx, out, buffer, t, level, (freq * (period + 0.5)) / ctx.sampleRate);
}

function shaker(ctx: BaseAudioContext, out: AudioNode, t: number): void {
  const buffer = sample(ctx, 0, 0.05, (d) => {
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const n = Math.random() * 2 - 1;
      d[i] = (n - last) * 0.5 * (1 - i / d.length) ** 2;
      last = n;
    }
  });
  playSample(ctx, out, buffer, t, 0.05);
}

/** How hard each step of two bars is hit: a march, with a roll into the next. */
const DRUM_BEAT = [1, 0, 0, 0.5, 0.8, 0, 0.45, 0, 1, 0, 0, 0.5, 0.8, 0.45, 0.6, 0.75];

/** A big soft drum: a low note that drops as it dies. */
function drum(ctx: BaseAudioContext, out: AudioNode, t: number, hard: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(58, t + 0.12);
  gain.gain.setValueAtTime(0.34 * hard, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + 0.28);
}

function tone(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, n: Note, t: number, level: number, attack: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const end = t + n.steps * STEP * 0.95;
  osc.type = type;
  osc.frequency.value = n.freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + attack);
  gain.gain.linearRampToValueAtTime(level * 0.6, end - 0.06);
  gain.gain.linearRampToValueAtTime(0, end);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(end);
  return { osc, end };
}

function bass(ctx: BaseAudioContext, out: AudioNode, n: Note, t: number): void {
  tone(ctx, out, 'triangle', n, t, 0.16, 0.015);
}

function whistle(ctx: BaseAudioContext, out: AudioNode, n: Note, t: number): void {
  const { osc, end } = tone(ctx, out, 'sine', n, t, 0.09, 0.05);
  // Slide up into the note, then a little vibrato.
  osc.frequency.setValueAtTime(n.freq * 0.96, t);
  osc.frequency.exponentialRampToValueAtTime(n.freq, t + 0.07);
  const wobble = ctx.createOscillator();
  const depth = ctx.createGain();
  wobble.frequency.value = 5.5;
  depth.gain.value = n.freq * 0.006;
  wobble.connect(depth).connect(osc.frequency);
  wobble.start(t + 0.12);
  wobble.stop(end);
}
