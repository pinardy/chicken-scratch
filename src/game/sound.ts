import { getAudio, savedSwitch } from './audio';
import { duckMusic } from './music';
import { frequency } from './tune';

/**
 * Tiny synthesised sound effects and haptics. No audio files: every sound is one or two
 * oscillator notes or a breath of noise, so there is nothing to download or cache. Every call is best-effort.
 */
const setting = savedSwitch('chicken-scratch.sound.v1', 'sketchfall.sound.v1');
export const isSoundOn = setting.isOn;
export const subscribeSound = setting.subscribe;

// It used to be part of the sound setting: whoever had that off doesn't get vibration sprung on them.
const vibration = savedSwitch('chicken-scratch.vibration.v1', 'chicken-scratch.sound.v1', 'sketchfall.sound.v1');
export const isVibrationOn = vibration.isOn;
export const subscribeVibration = vibration.subscribe;
/** Desktop browsers know the call too, but only things held in the hand can shake. */
export const canVibrate =
  typeof window !== 'undefined' && 'vibrate' in navigator && window.matchMedia?.('(any-pointer: coarse)').matches === true;

export function setSoundOn(value: boolean): void {
  setting.set(value);
  if (value) sfx.draw();
}

export function setVibrationOn(value: boolean): void {
  vibration.set(value);
  if (value) buzz(20);
}

/**
 * Set while the sound board plays one of these to be listened to: then the setting doesn't count, nothing buzzes, and
 * how long it all takes is noted.
 */
let audition: { ends: number } | null = null;

/** Play something from `sfx` whether or not the sound is on, as the sound board does. Returns how many seconds it runs. */
export function listenTo(play: () => void): number {
  const mine = (audition = { ends: 0 });
  try {
    play();
  } finally {
    audition = null;
  }
  return mine.ends;
}

function note(freq: number, at: number, length: number, type: OscillatorType, peak: number, slideTo?: number): void {
  if (audition) audition.ends = Math.max(audition.ends, at + length);
  else if (!isSoundOn()) return;
  try {
    const audio = getAudio();
    if (!audio) return;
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

/**
 * A breath of filtered noise, for what has no pitch: a hiss, a crackle, rubbing. `tone` is where in the spectrum it sits
 * (Hz), `swell` how long it takes to get loud (s).
 */
function hush(at: number, length: number, tone: number, peak: number, narrow = 1, swell = Math.min(0.02, length / 4)): void {
  if (audition) audition.ends = Math.max(audition.ends, at + length);
  else if (!isSoundOn()) return;
  try {
    const audio = getAudio();
    if (!audio) return;
    const t = audio.currentTime + at;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = tone;
    filter.Q.value = narrow;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + swell);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(t);
  } catch {
    /* no audio here */
  }
}

function buzz(pattern: number | number[]): void {
  if (!isVibrationOn() || audition) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no haptics here */
  }
}

/** The notes of the bells: an octave in the key of the background music, up where the tune of that is. */
const BELLS = ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'].map(frequency);

/** The steps of a major scale, for a row of dominoes to climb. After so many it stays where it is, or only dogs would hear the end. */
const SCALE = [0, 2, 4, 5, 7, 9, 11];
const TOP_CLACK = 24;

export const sfx = {
  /** A shape has been drawn and dropped. */
  draw(): void {
    note(520, 0, 0.09, 'triangle', 0.12, 340);
  },
  /** A ready-made shape comes out of the tray: a light wooden click. */
  lift(): void {
    note(430, 0, 0.05, 'triangle', 0.1, 640);
    buzz(5);
  },
  /** It turns a step. */
  notch(): void {
    note(760, 0, 0.025, 'triangle', 0.045, 600);
    buzz(3);
  },
  /** And it goes on the board: the thump of a rubber stamp. */
  stamp(): void {
    note(210, 0, 0.12, 'triangle', 0.2, 90);
    hush(0, 0.07, 700, 0.12, 0.9);
    buzz(12);
  },
  /** And its reflection with it: a small, glassy echo. */
  reflect(): void {
    note(1560, 0.07, 0.16, 'sine', 0.035, 1180);
  },
  /** Taken back: the sound of drawing, the other way round. */
  undo(): void {
    note(340, 0, 0.12, 'triangle', 0.11, 560);
  },
  /** Rubbed out: back and forth over the paper, quick and light. */
  rub(): void {
    [1500, 2100, 1600, 2300].forEach((f, i) => hush(i * 0.065, 0.085, f, 0.3, 1.4, 0.034));
    buzz([6, 40, 6]);
  },
  /** Two fingers in the mouth: a short whistle that swoops up, and everything stops. */
  toot(): void {
    note(1500, 0, 0.09, 'sine', 0.07, 2500);
    note(2500, 0.075, 0.2, 'sine', 0.11, 2250);
    hush(0, 0.24, 2600, 0.05, 2);
    buzz(14);
  },
  /** And it goes on: the same, down again and much softer. */
  tootOff(): void {
    note(2100, 0, 0.13, 'sine', 0.05, 1050);
  },
  /** A rope is tied on: two tugs, the second tighter. */
  tie(): void {
    note(300, 0, 0.09, 'triangle', 0.13, 420);
    note(400, 0.08, 0.1, 'triangle', 0.12, 620);
    buzz(8);
  },
  /** A flag goes up its pole: two quick steps and a bright one. */
  flag(): void {
    note(523.25, 0, 0.1, 'triangle', 0.14);
    note(659.25, 0.1, 0.1, 'triangle', 0.14);
    note(1046.5, 0.2, 0.28, 'triangle', 0.16);
    buzz([10, 30, 10]);
  },
  /** Honey takes hold: a soft, wet smack. */
  stick(): void {
    note(210, 0, 0.13, 'sine', 0.16, 95);
    note(330, 0.07, 0.09, 'sine', 0.07, 560);
    buzz(6);
  },
  /** Elastic lets go: a plucked rubber band, higher and louder the further it was stretched (0.4 and up). */
  boing(by: number): void {
    const far = Math.min(1, by / 1.6);
    note(150 + 90 * far, 0, 0.3, 'sawtooth', 0.03 + 0.05 * far, 95 + 40 * far);
    note(300 + 180 * far, 0.015, 0.16, 'triangle', 0.05 + 0.07 * far, 190 + 80 * far);
    buzz(Math.round(5 + 9 * far));
  },
  /** Tried to draw somewhere that isn't allowed. */
  deny(): void {
    note(150, 0, 0.12, 'square', 0.05);
    buzz(12);
  },
  /** Fog comes in over the board: a long soft breath, and a horn far off. */
  fogIn(): void {
    hush(0, 1.1, 420, 0.05, 0.7, 0.45);
    note(98, 0.15, 0.7, 'sine', 0.06, 92);
  },
  /** A pin goes in: a tap of the hammer. */
  pin(): void {
    note(880, 0, 0.05, 'triangle', 0.14, 620);
    note(1320, 0.045, 0.1, 'triangle', 0.07);
    buzz(10);
  },
  /** A pin comes out: the same tap, the other way up. */
  unpin(): void {
    note(620, 0, 0.09, 'triangle', 0.11, 930);
  },
  /** Everything held on the board is let go. */
  letGo(): void {
    note(660, 0, 0.2, 'triangle', 0.12, 220);
  },
  /** Something falls in the pond: a plop, deeper and louder for something bigger. `size` is 0..1. */
  splash(size: number): void {
    note(420 - 160 * size, 0, 0.14, 'sine', 0.05 + 0.08 * size, 760 - 260 * size);
    note(190, 0.03, 0.2, 'sine', 0.04 + 0.06 * size, 80);
  },
  /** The water will be coming soon: one drip for every second. */
  countDown(): void {
    note(880, 0, 0.09, 'sine', 0.07, 1480);
  },
  /** It is coming up: a soft swell, with a bubble or two in it. */
  gurgle(): void {
    hush(0, 1.3, 420, 0.07, 0.6, 0.55);
    note(210, 0.35, 0.13, 'sine', 0.035, 330);
    note(260, 0.62, 0.11, 'sine', 0.03, 400);
  },
  /** A bird goes under: three bubbles on their way up. */
  gulp(): void {
    [300, 380, 480].forEach((f, i) => note(f, i * 0.09, 0.09, 'sine', 0.08, f * 1.6));
    buzz(12);
  },
  /** Something goes into the mud: like a splash, but lower and shorter, with a smack to it. `size` is 0..1. */
  splat(size: number): void {
    hush(0, 0.12, 520, 0.12 + 0.16 * size, 0.7);
    note(170, 0.01, 0.16, 'sine', 0.06 + 0.08 * size, 60);
  },
  /** Something lands on jelly: a round, soft blup that bends down and back up. `size` is 0..1. */
  plop(size: number): void {
    note(230 - 70 * size, 0, 0.11, 'sine', 0.06 + 0.09 * size, 95);
    note(120, 0.07, 0.16, 'sine', 0.04 + 0.05 * size, 250 - 60 * size);
  },
  /** A snowball rolls on and gets bigger: a short crunch underneath it. */
  crunch(): void {
    hush(0, 0.09, 2300, 0.05, 1.2);
    hush(0.05, 0.08, 1700, 0.04, 1.2);
  },
  /** A line in vanishing ink goes: a breath of air, and a small note that slips away upwards. */
  vanish(): void {
    hush(0, 0.24, 2400, 0.08, 0.7);
    note(620, 0, 0.18, 'sine', 0.07, 1500);
    note(1560, 0.13, 0.12, 'sine', 0.025, 2300);
  },
  /** What was drawn in echo ink comes a second time: the sound of drawing, then fainter, and fainter still. */
  echo(): void {
    note(520, 0, 0.1, 'triangle', 0.1, 340);
    note(780, 0.13, 0.12, 'sine', 0.045, 520);
    note(780, 0.27, 0.14, 'sine', 0.018, 520);
  },
  /** Metal reaches a magnet: a soft clank, two notes that don't quite agree. `size` is 0..1. */
  clank(size: number): void {
    note(980, 0, 0.09, 'triangle', 0.03 + 0.05 * size, 900);
    note(1530, 0.004, 0.16 + 0.1 * size, 'sine', 0.02 + 0.03 * size, 1480);
  },
  /** Something flies into the ring of a little planet: a soft low hum that bends down and comes to rest. `size` is 0..1. */
  pullIn(size: number): void {
    note(294, 0, 0.42, 'sine', 0.05 + 0.05 * size, 196);
    note(441, 0.03, 0.34, 'sine', 0.018 + 0.02 * size, 294);
  },
  /** A pane of glass goes: a crack, and then the bits of it, high and all over the place. */
  shatter(): void {
    hush(0, 0.13, 5200, 0.3, 0.6);
    [2637, 3520, 2093, 4186, 2960, 3729, 2349].forEach((f, i) => note(f, 0.015 + i * 0.043 + (i % 2) * 0.017, 0.16, 'sine', 0.075 - i * 0.007, f * 0.97));
    buzz([14, 20, 8]);
  },
  /** It has a crack in it, and no more than that. */
  chink(): void {
    note(3136, 0, 0.12, 'sine', 0.07, 2960);
    hush(0, 0.03, 4800, 0.12, 0.9);
  },
  /** A thin plank breaks: one dry snap, and a creak after it. */
  snapPlank(): void {
    hush(0, 0.05, 1900, 0.42, 0.7);
    note(330, 0, 0.09, 'square', 0.08, 110);
    note(170, 0.06, 0.14, 'triangle', 0.12, 90);
    buzz([22, 16, 10]);
  },
  /** One drop off a block of ice. */
  drip(): void {
    note(1050, 0, 0.07, 'sine', 0.07, 1700);
  },
  /** A drop of ink goes in the pot: a round plop, and the pot filling up after it. */
  topUp(): void {
    note(420, 0, 0.08, 'sine', 0.2, 900);
    [523, 659, 880].forEach((f, i) => note(f, 0.08 + i * 0.06, 0.12, 'sine', 0.1, f * 1.25));
    buzz([8, 24, 12]);
  },
  /** The last of it goes: a few drops at once. */
  meltedAway(): void {
    [880, 1180, 780].forEach((f, i) => note(f, i * 0.075, 0.1, 'sine', 0.1, f * 1.6));
    hush(0.02, 0.22, 1400, 0.07, 0.8);
  },
  /** A button goes down: a solid clunk. */
  press(): void {
    note(240, 0, 0.09, 'triangle', 0.16, 130);
    note(980, 0, 0.03, 'triangle', 0.06);
    buzz(12);
  },
  /** And comes up again: a lighter click. */
  release(): void {
    note(170, 0, 0.07, 'triangle', 0.09, 260);
  },
  /** A gate sets off: the rope runs over the pulley, up the scale to open and down it to close. */
  gate(opens: boolean): void {
    const steps = opens ? [294, 370, 440, 587] : [587, 440, 370, 294];
    steps.forEach((f, i) => note(f, 0.08 + i * 0.09, 0.1, 'triangle', 0.06, f * (opens ? 1.08 : 0.92)));
  },
  /** A gate drops back into its place. */
  shut(): void {
    note(150, 0, 0.14, 'triangle', 0.14, 70);
  },
  /** Something is under power: a spark, and a hum on its way up. */
  powerUp(): void {
    hush(0, 0.05, 6200, 0.09, 1.4);
    note(110, 0.02, 0.26, 'sawtooth', 0.03, 220);
    note(880, 0.06, 0.16, 'triangle', 0.07, 1320);
    buzz(8);
  },
  /** And no longer: the hum runs down. */
  powerDown(): void {
    note(220, 0, 0.3, 'sawtooth', 0.028, 70);
    note(740, 0, 0.12, 'triangle', 0.045, 370);
  },
  /** Water has got at a wire: it spits and sizzles. */
  shortOut(): void {
    [0, 0.07, 0.12].forEach((t) => hush(t, 0.045, 5200, 0.12, 1.3));
    hush(0.16, 0.4, 3400, 0.06, 0.8);
    note(160, 0, 0.14, 'sawtooth', 0.045, 60);
  },
  /** A conveyor belt changes its mind: the motor winds down, and up again. */
  turnRound(): void {
    note(196, 0.06, 0.16, 'sawtooth', 0.035, 82);
    note(92, 0.22, 0.24, 'sawtooth', 0.035, 220);
    [0.08, 0.17, 0.3, 0.38, 0.45].forEach((t) => note(700, t, 0.02, 'triangle', 0.035, 520));
  },
  /** A chick sets off after the hen: one small, asking peep. */
  peep(): void {
    note(2100, 0, 0.07, 'sine', 0.045, 2900);
  },
  /** From inside an egg that is getting warm: a tap on the shell. */
  pip(): void {
    note(1500, 0, 0.03, 'triangle', 0.05, 1050);
    note(1700, 0.08, 0.03, 'triangle', 0.035, 1200);
  },
  /** Out it comes: the shell gives way, and the first peeps of its life. */
  hatch(): void {
    hush(0, 0.09, 3200, 0.13, 1.1);
    note(900, 0, 0.05, 'triangle', 0.08, 420);
    [0.14, 0.26, 0.36].forEach((t, i) => note(2100 + i * 260, t, 0.08, 'sine', 0.055, 2900 + i * 200));
    buzz([12, 40, 12]);
  },
  /** Kernels in the heat: a faint sizzle. */
  sizzle(): void {
    hush(0, 0.3, 5200, 0.022, 1.2, 0.08);
    note(1900 + Math.random() * 500, 0.1, 0.02, 'triangle', 0.02, 1400);
  },
  /** One pops: round, dry and soft. Each a little higher or lower than the last, as there can be a dozen in a row. */
  popCorn(): void {
    const f = 300 + Math.random() * 170;
    note(f, 0, 0.08, 'sine', 0.15, f * 2.3);
    hush(0, 0.045, 2300, 0.09, 0.9, 0.004);
    buzz(6);
  },
  /** It has caught up with her: two, and the second settles down. */
  peepHome(): void {
    note(2500, 0, 0.06, 'sine', 0.045, 3000);
    note(2700, 0.1, 0.11, 'sine', 0.045, 2200);
  },
  /** She bumps into something, turns round and doesn't wake up: a drowsy cluck, through the nose. */
  mumble(): void {
    note(330, 0, 0.13, 'triangle', 0.05, 280);
    note(300, 0.16, 0.26, 'triangle', 0.045, 205);
  },
  /** A sail comes round: a breath of wind and a creak of the axle, barely there. */
  sweep(): void {
    note(210, 0, 0.34, 'sine', 0.016, 120);
    note(610, 0.05, 0.07, 'triangle', 0.007, 690);
  },
  /** A mill is held up: a low groan of wood. */
  jam(): void {
    note(130, 0, 0.3, 'triangle', 0.07, 92);
    note(205, 0.04, 0.24, 'triangle', 0.03, 150);
  },
  /** The engine of a tractor catches: three coughs, each a little surer than the last. */
  crank(): void {
    note(62, 0, 0.09, 'triangle', 0.03, 48);
    note(70, 0.13, 0.09, 'triangle', 0.04, 52);
    note(80, 0.24, 0.12, 'triangle', 0.05, 58);
  },
  /** And one putt of it as it drives: low and soft, with a little tick of the valve on top. */
  putter(): void {
    note(78, 0, 0.08, 'triangle', 0.04, 54);
    note(190, 0.005, 0.03, 'square', 0.004, 150);
  },
  /** And it cuts out: two putts that sink, and no third. */
  conk(): void {
    note(70, 0, 0.1, 'triangle', 0.04, 46);
    note(54, 0.16, 0.16, 'triangle', 0.035, 34);
  },
  /** An axle that could do with a drop of oil: two thin squeaks, up and down, barely there. */
  axle(): void {
    note(1240, 0, 0.09, 'triangle', 0.014, 1480);
    note(1390, 0.12, 0.07, 'triangle', 0.01, 1180);
  },
  /** The wheel of a lift as the rope runs over it: soft wood on wood, barely there. */
  creak(): void {
    note(330, 0, 0.11, 'triangle', 0.016, 375);
    note(290, 0.09, 0.13, 'triangle', 0.012, 250);
  },
  /** The beam of a pair of scales goes over: brass on its pin, low and slow, barely there. */
  sway(): void {
    note(245, 0, 0.16, 'triangle', 0.016, 205);
    note(520, 0.03, 0.09, 'sine', 0.006, 470);
  },
  /** And comes to hang level: the little bell on the post, once and clear. */
  trueUp(): void {
    note(1568, 0, 0.5, 'sine', 0.06, 1560);
    note(3136, 0, 0.22, 'sine', 0.016, 3130);
    note(2349, 0.01, 0.3, 'triangle', 0.012, 2340);
  },
  /** The whole board goes over to one side: the planks groan, and the cowbell on it says so. */
  tipBoard(): void {
    note(165, 0, 0.2, 'triangle', 0.05, 122);
    note(740, 0.09, 0.16, 'triangle', 0.022, 722);
    note(1130, 0.095, 0.12, 'sine', 0.014, 1110);
  },
  /** A tooth of a turnstile's wheel slips past its catch: a dry wooden click. */
  ratchet(): void {
    note(1050, 0, 0.03, 'triangle', 0.045, 520);
    hush(0, 0.025, 2600, 0.03, 1.2, 0.004);
  },
  /** A shape goes on its hub: a nut is turned tight. */
  mountUp(): void {
    note(300, 0, 0.05, 'triangle', 0.09, 420);
    note(460, 0.07, 0.05, 'triangle', 0.07, 560);
    hush(0.13, 0.03, 1900, 0.03, 1.1, 0.004);
  },
  /** A wheel takes hold of another: two teeth knock together. */
  meshUp(): void {
    note(300, 0, 0.05, 'triangle', 0.09, 420);
    [0.08, 0.14, 0.2].forEach((at, i) => note(700 - i * 90, at, 0.035, 'triangle', 0.07 - i * 0.014, 380));
  },
  /** A hub winds up a gate: a pawl drops behind one tooth after another. */
  windUp(): void {
    note(760, 0, 0.03, 'triangle', 0.035, 430);
    hush(0, 0.02, 2200, 0.018, 1.2, 0.004);
  },
  /** Something has got through a one-way platform: its laths fall shut again. */
  slipThrough(): void {
    [0, 0.05, 0.09].forEach((at, i) => note(420 - i * 70, at, 0.05, 'triangle', 0.04 - i * 0.01, 260));
  },
  /** Its rope gives way: a dull twang. */
  part(): void {
    note(420, 0, 0.16, 'triangle', 0.09, 140);
    hush(0, 0.06, 1800, 0.08, 1, 0.03);
  },
  /** Lightning is a second away: a faint crackle in the air. */
  brew(): void {
    for (const [at, tone] of [[0, 5200], [0.13, 6100], [0.31, 4700], [0.4, 6600], [0.62, 5600], [0.7, 5000]]) hush(at, 0.035, tone, 0.05, 1.6);
  },
  /** And there it is: a dry crack, and a rumble that rolls away over the hills. */
  thunder(): void {
    hush(0, 0.16, 2600, 0.3, 0.5, 0.004);
    hush(0.03, 0.9, 190, 0.5, 0.7, 0.05);
    hush(0.5, 1.3, 95, 0.4, 0.8, 0.35);
    note(74, 0.02, 0.7, 'triangle', 0.18, 38);
    buzz([35, 40, 60]);
  },
  /** Night falls: two crickets, one further away than the other. */
  crickets(): void {
    for (const [at, freq, peak] of [[0, 4300, 0.035], [0.34, 3900, 0.018], [0.68, 4300, 0.03]]) {
      for (let i = 0; i < 4; i++) note(freq, at + i * 0.045, 0.034, 'triangle', peak);
    }
  },
  /** The sun comes up, and somewhere behind the barn the cock knows it first. */
  cockcrow(): void {
    note(520, 0, 0.12, 'sawtooth', 0.028, 660);
    note(700, 0.15, 0.11, 'sawtooth', 0.03, 780);
    note(790, 0.29, 0.2, 'sawtooth', 0.034, 990);
    note(990, 0.48, 0.42, 'sawtooth', 0.03, 610);
    hush(0.29, 0.5, 1900, 0.012, 2);
  },
  /** Scissors are about to snap: two tiny ticks, for those who listen for them. */
  tick(): void {
    note(1900, 0, 0.025, 'triangle', 0.02, 1500);
    note(1900, 0.14, 0.025, 'triangle', 0.02, 1500);
  },
  /** They close on nothing: blade over blade, not loud, as it goes on and on. */
  snip(): void {
    hush(0, 0.07, 5200, 0.07, 1.2, 0.03);
    note(2600, 0.055, 0.035, 'triangle', 0.028, 1900);
  },
  /** They cut a line: a crisp snip, and the snap of what was in between. */
  cut(): void {
    hush(0, 0.09, 4300, 0.2, 1, 0.045);
    note(2300, 0.07, 0.05, 'triangle', 0.09, 1300);
    note(620, 0.075, 0.09, 'triangle', 0.1, 250);
    buzz(12);
  },
  win(stars: number): void {
    if (isSoundOn()) duckMusic();
    const scale = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i <= stars; i++) note(scale[i], i * 0.11, 0.28, 'triangle', 0.14);
    // All three: the last note rings on in a chord.
    if (stars === 3) [659.25, 783.99, 1318.51].forEach((f, i) => note(f, 0.44 + i * 0.03, 0.6, 'triangle', 0.06));
    buzz([18, 50, 18]);
  },
  /** A feather, drifting down once the win has rung out. */
  feather(): void {
    const drift = [2093, 1760, 1975.53, 1567.98, 2637.02];
    drift.forEach((f, i) => note(f, 0.55 + i * 0.09, 0.22, 'sine', 0.06));
  },
  /** A golden egg is found: a tap on something hollow, and then it rings. */
  goldenEgg(): void {
    note(880, 0, 0.05, 'triangle', 0.1, 1174.66);
    [1174.66, 1480, 1760, 2349.32].forEach((f, i) => note(f, 0.06 + i * 0.07, 0.3 + i * 0.08, 'sine', 0.07));
    note(1174.66, 0.32, 0.6, 'triangle', 0.045);
    buzz([12, 40, 12]);
  },
  /** A sticker for the book, `at` seconds from now: peeled off its sheet, pressed down, and a glint to go with it. */
  sticker(at = 0): void {
    hush(at, 0.11, 2600, 0.05, 1.2, 0.07);
    note(240, at + 0.13, 0.09, 'sine', 0.1, 130);
    note(1318.51, at + 0.2, 0.12, 'triangle', 0.05);
    note(1760, at + 0.29, 0.2, 'sine', 0.045);
  },
  /** A level is made a favourite: two soft beats. */
  heart(): void {
    note(294, 0, 0.09, 'sine', 0.13, 262);
    note(392, 0.13, 0.17, 'sine', 0.12, 349);
  },
  /** Something else has been set off in a chain reaction: higher the further down the chain it is, from 1 to 10. */
  link(n: number): void {
    // A scale without a wrong note in it, as they come in any order and on top of each other.
    const freq = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(10, n) - 1] / 12);
    note(freq, 0, 0.14, 'triangle', 0.08);
    note(freq * 2, 0.02, 0.09, 'sine', 0.025);
  },
  /** An egg took a knock that left a mark. */
  chip(): void {
    note(1900, 0, 0.04, 'triangle', 0.07, 1300);
    note(2500, 0.05, 0.03, 'triangle', 0.045);
    buzz(8);
  },
  /** An egg broke: two snaps of shell, then the splat. */
  crack(): void {
    if (isSoundOn()) duckMusic();
    note(1700, 0, 0.05, 'square', 0.05, 700);
    note(2300, 0.055, 0.05, 'triangle', 0.1, 900);
    note(300, 0.16, 0.26, 'triangle', 0.16, 70);
    buzz([14, 40, 40]);
  },
  /** A hen has something to say about it: buk-buk-bukaaw, never quite the same twice. */
  cluck(): void {
    const f = 560 + Math.random() * 160;
    note(f, 0, 0.05, 'sawtooth', 0.035, f * 0.72);
    note(f * 1.05, 0.08, 0.05, 'sawtooth', 0.035, f * 0.75);
    note(f * 1.1, 0.16, 0.16, 'sawtooth', 0.045, f * 1.55);
  },
  /** Corn, eaten: three quick pecks. */
  peck(): void {
    [0, 0.07, 0.14].forEach((at, i) => note(900 + i * 140, at, 0.04, 'triangle', 0.12, 500));
    buzz(10);
  },
  /** A crate took a knock that split a board: a dry snap. */
  split(): void {
    note(520, 0, 0.05, 'square', 0.05, 210);
    note(1250, 0.012, 0.04, 'triangle', 0.08, 480);
    buzz(10);
  },
  /** A crate smashed: a deep thump, and boards snapping one after another as they go. */
  smash(): void {
    note(170, 0, 0.2, 'triangle', 0.2, 48);
    note(700, 0, 0.06, 'square', 0.06, 190);
    note(1400, 0.035, 0.05, 'sawtooth', 0.045, 380);
    note(520, 0.075, 0.06, 'square', 0.045, 150);
    note(980, 0.12, 0.05, 'sawtooth', 0.03, 260);
    note(380, 0.17, 0.08, 'square', 0.025, 120);
    buzz([20, 25, 12]);
  },
  /** Down a hole and up out of another: a muffled drop, then a pop like a cork. `size` is 0..1, for how fast. */
  burrow(size: number): void {
    note(300, 0, 0.07, 'sine', 0.1, 120);
    note(230 + 60 * size, 0.055, 0.075, 'sine', 0.14 + 0.06 * size, 820 + 380 * size);
    note(1500, 0.12, 0.03, 'triangle', 0.03);
    buzz(10);
  },
  /** Something catches fire: a soft whoof. */
  ignite(): void {
    hush(0, 0.32, 420, 0.16, 0.7);
    note(150, 0, 0.22, 'sine', 0.07, 320);
  },
  /** It goes on burning: a few small snaps, never quite the same twice. */
  crackle(): void {
    for (let i = 0, at = 0; i < 3; i++, at += 0.04 + Math.random() * 0.12) hush(at, 0.03, 1400 + Math.random() * 1800, 0.05 + Math.random() * 0.05, 2);
  },
  /** Water puts it out. */
  hiss(): void {
    hush(0, 0.55, 5200, 0.09, 0.6);
  },
  /** A balloon meets a flame. */
  pop(): void {
    hush(0, 0.07, 1100, 0.4, 0.5);
    note(620, 0, 0.09, 'triangle', 0.14, 140);
    buzz(14);
  },
  /** A hot-air balloon fills: a long breath of warm air, with the cloth pulling taut at the end of it. */
  fillCloth(): void {
    hush(0, 0.9, 360, 0.2, 0.6, 0.3);
    hush(0.2, 0.7, 900, 0.08, 0.7, 0.3);
    note(98, 0.05, 0.8, 'sine', 0.09, 165);
    note(330, 0.75, 0.12, 'triangle', 0.04, 440);
  },
  /** It has gone cold, and sags with a sigh. */
  airSigh(): void {
    hush(0, 0.6, 700, 0.09, 0.7, 0.08);
    note(262, 0, 0.5, 'sine', 0.045, 147);
  },
  /** The fuse of a rocket: a fizz that gets brighter. */
  fizz(): void {
    [0, 0.14, 0.28, 0.42, 0.56].forEach((at, i) => hush(at, 0.17, 3600 + i * 650, 0.05 + i * 0.012, 1.1, 0.04));
  },
  /** Off it goes: a rush of air with a rising whistle in it. */
  whoosh(): void {
    hush(0, 0.75, 900, 0.3, 0.6, 0.09);
    hush(0.05, 0.6, 2600, 0.1, 0.8, 0.12);
    note(420, 0.02, 0.6, 'sine', 0.05, 1500);
    buzz([10, 15, 25]);
  },
  /** The bang at the end, a small one, and the crackle of stars. */
  bang(): void {
    hush(0, 0.12, 700, 0.42, 0.5);
    note(210, 0, 0.2, 'triangle', 0.17, 60);
    [0.12, 0.17, 0.25, 0.31, 0.4].forEach((at, i) => note([1568, 2093, 1760, 2637, 2349][i], at, 0.09, 'sine', 0.035));
    buzz([24, 30, 8]);
  },
  /** Something slides down the barrel of a cannon: a hollow clunk. */
  ram(): void {
    note(240, 0, 0.09, 'triangle', 0.12, 120);
    note(130, 0.07, 0.14, 'sine', 0.14, 88);
    buzz(8);
  },
  /** The cannon goes off: round and deep, with a soft cough of smoke after it. */
  boom(): void {
    note(135, 0, 0.42, 'sine', 0.34, 40);
    note(230, 0, 0.12, 'triangle', 0.16, 70);
    hush(0, 0.2, 420, 0.4, 0.5);
    hush(0.1, 0.55, 900, 0.1, 0.5, 0.12);
    buzz([30, 20, 14]);
  },
  /** A bird came too close: a quick hiss and an indignant cluck. */
  singe(): void {
    if (isSoundOn()) duckMusic();
    hush(0, 0.3, 3600, 0.09, 0.8);
    note(520, 0.12, 0.08, 'square', 0.05, 760);
    note(640, 0.24, 0.16, 'square', 0.05, 380);
    buzz([12, 30, 20]);
  },
  /** Mushrooms make something big: it puffs itself up, lower and lower, in three goes. */
  swell(): void {
    [330, 262, 196].forEach((f, i) => note(f, i * 0.07, 0.13, 'triangle', 0.09 + 0.03 * i, f * 1.35));
    hush(0, 0.26, 500, 0.1, 0.7, 0.05);
    buzz([6, 24, 14]);
  },
  /** Or small: a slide whistle upwards with a squeak at the end. */
  shrink(): void {
    note(520, 0, 0.2, 'sine', 0.1, 1560);
    note(1760, 0.2, 0.06, 'sine', 0.06, 2100);
    hush(0, 0.14, 3400, 0.05, 1.2);
    buzz(8);
  },
  /** The hen on the endless climb takes off again: a light boing, heard so often that it has to be a small one. */
  hop(): void {
    note(250, 0, 0.13, 'sine', 0.055, 430);
  },
  /** And off a trampoline: a big one. */
  spring(): void {
    note(190, 0, 0.34, 'sine', 0.15, 760);
    note(380, 0.03, 0.26, 'triangle', 0.05, 1180);
    buzz(12);
  },
  /** The bands of a slingshot being pulled: a creak that gets higher. `far` is 0..1. */
  stretch(far: number): void {
    note(120 + 130 * far, 0, 0.05, 'sawtooth', 0.018, 150 + 170 * far);
    hush(0, 0.05, 900 + 900 * far, 0.05, 3);
    buzz(4);
  },
  /** And let go: a twang, and something going past fast. */
  twang(power: number): void {
    note(190 + 90 * power, 0, 0.3, 'triangle', 0.13 + 0.08 * power, 95);
    note(382 + 180 * power, 0.01, 0.16, 'square', 0.022, 190);
    hush(0.02, 0.24, 1500 + 1400 * power, 0.07 + 0.09 * power, 0.8);
    buzz([14, 20, 8]);
  },
  /** The fox hops over something: a light spring upwards. */
  leap(): void {
    note(260, 0, 0.14, 'sine', 0.09, 620);
    hush(0.02, 0.12, 900, 0.05, 0.8);
  },
  /** The goat lowers his horns: a short, wavering bleat. */
  bleat(): void {
    [0, 0.065, 0.13, 0.195, 0.26].forEach((at, i) => note(400 - 14 * i, at, 0.075, 'sawtooth', 0.034 - 0.004 * i, 355 - 14 * i));
  },
  /** And butts: horns on whatever it is. */
  butt(): void {
    note(170, 0, 0.13, 'triangle', 0.2, 60);
    hush(0, 0.05, 1300, 0.12, 1.2);
    buzz([14, 20, 10]);
  },
  /** The crow takes off, and says so twice. */
  caw(): void {
    for (const at of [0, 0.24]) {
      note(610, at, 0.17, 'sawtooth', 0.03, 430);
      hush(at, 0.16, 1500, 0.035, 2.2, 0.03);
    }
  },
  /** Wings, as he picks something up or lets go of it. */
  flap(): void {
    [0, 0.12].forEach((at) => hush(at, 0.11, 520, 0.09, 0.8, 0.04));
  },
  /** Bees pouring out of their hive: a hum that goes up. */
  swarm(): void {
    note(150, 0, 0.4, 'sawtooth', 0.022, 235);
    hush(0, 0.45, 480, 0.07, 4, 0.2);
  },
  /** And as long as they are about: low, soft and never quite the same. Each runs on into the next. */
  hum(): void {
    const f = 205 + 25 * Math.random();
    hush(0, 0.75, f, 0.2, 14, 0.3);
    hush(0, 0.75, 2 * f, 0.09, 14, 0.3);
    hush(0, 0.75, 3 * f, 0.04, 14, 0.3);
  },
  /**
   * A bell, 1 being the lowest: a round tone with an octave under it that hums on, and a bright edge that is gone at once. `hard` is
   * 0..1. The music steps back for it, as what is played on the bells may be a tune of its own. After a wrong note comes a dull knock.
   */
  bell(n: number, hard: number, at = 0, wrong = false): void {
    if (isSoundOn()) duckMusic();
    const f = BELLS[n - 1];
    const loud = 0.55 + 0.45 * hard;
    note(f, at, 1.7, 'sine', 0.1 * loud);
    note(f / 2, at, 2.1, 'sine', 0.04 * loud);
    note(f * 2, at, 0.95, 'sine', 0.036 * loud);
    note(f * 3, at, 0.45, 'sine', 0.018 * loud);
    note(f * 4.2, at, 0.12, 'sine', 0.02 * hard);
    if (wrong) {
      note(165, at + 0.13, 0.16, 'triangle', 0.14, 110);
      note(147, at + 0.3, 0.2, 'triangle', 0.12, 92);
    }
    buzz(wrong ? [10, 60, 22] : 8);
  },
  /** The so-manyth domino of a row goes over: a click of wood on wood, a step up the scale from the one before. */
  clack(n: number, at = 0): void {
    const k = Math.min(TOP_CLACK, Math.max(1, n)) - 1;
    const f = frequency('C4') * 2 ** (Math.floor(k / 7) + SCALE[k % 7] / 12);
    // High notes carry further, so they are played more softly.
    const loud = 1 / (1 + k / 14);
    note(f, at, 0.17, 'triangle', 0.13 * loud);
    note(f * 3.9, at, 0.035, 'sine', 0.045 * loud);
    hush(at, 0.03, 2300, 0.16, 1.1, 0.004);
    buzz(3);
  },
  /** The earth trembles before the mole comes: a low grumble that swells. */
  tremble(): void {
    [0, 0.12, 0.24, 0.36, 0.48].forEach((at, i) => note(66 + 4 * i, at, 0.11, 'triangle', 0.05 + 0.02 * i, 54));
    hush(0, 0.6, 240, 0.09, 0.8, 0.5);
  },
  /** Up he comes, with a puff of earth, and a boing if there was something on top of him. */
  moleUp(heaves: boolean): void {
    hush(0, 0.12, 700, 0.14, 0.8);
    note(210, 0, 0.16, 'triangle', heaves ? 0.2 : 0.08, heaves ? 620 : 420);
    if (heaves) buzz([16, 20, 8]);
  },
  /** He bumps his head on something he can't lift. */
  moleBonk(): void {
    note(150, 0, 0.14, 'triangle', 0.22, 80);
    note(480, 0.1, 0.12, 'triangle', 0.05, 330);
    buzz(14);
  },
  /** Down in a geyser it begins to boil: a deep gurgle, and bubbles that come faster and faster. */
  rumble(): void {
    hush(0, 1, 260, 0.13, 0.9, 0.8);
    [0, 0.26, 0.46, 0.62, 0.75, 0.86].forEach((at, i) => note(120 + 22 * i, at, 0.09, 'sine', 0.05 + 0.012 * i, 190 + 34 * i));
  },
  /** And there it comes: a thump, and a rush of water and steam. */
  spout(): void {
    note(95, 0, 0.18, 'triangle', 0.2, 48);
    hush(0, 1.1, 1300, 0.24, 0.5, 0.06);
    hush(0.04, 0.9, 4200, 0.07, 0.7, 0.1);
    buzz([18, 20, 10]);
  },
  /** A soft breath, and a round note that goes up. */
  blowBubble(): void {
    hush(0, 0.32, 900, 0.05, 0.8, 0.12);
    note(260, 0.12, 0.26, 'sine', 0.07, 470);
  },
  /** Somebody goes inside: two notes under water. */
  fillBubble(): void {
    note(330, 0, 0.12, 'sine', 0.1, 520);
    note(494, 0.09, 0.2, 'sine', 0.09, 740);
  },
  /** Thin and wet, and much smaller than a balloon: a tick, and a drop or two. */
  burstBubble(): void {
    hush(0, 0.035, 5200, 0.1, 0.9);
    note(1250, 0, 0.05, 'sine', 0.1, 520);
    note(1580, 0.07, 0.05, 'sine', 0.04, 2100);
  },
  /** A whirlwind picks something up: a breath that rises. Soft, as it does so again and again. */
  whirlUp(): void {
    hush(0, 0.4, 700, 0.07, 1.1, 0.16);
    hush(0.12, 0.34, 1700, 0.045, 1.3, 0.14);
    note(280, 0.04, 0.3, 'sine', 0.05, 560);
  },
  /** It lets go: the same the other way round. */
  whirlDown(): void {
    hush(0, 0.34, 1300, 0.055, 1.1, 0.04);
    note(500, 0, 0.24, 'sine', 0.045, 250);
  },
  /** It comes up against something too heavy for it, and turns round. */
  whirlBump(): void {
    hush(0, 0.2, 420, 0.1, 0.9, 0.02);
    note(170, 0, 0.12, 'triangle', 0.09, 105);
  },
  /** Something heavy comes down on the bellows: a creak of the board, and all the air at once. */
  gust(): void {
    note(130, 0, 0.12, 'triangle', 0.1, 78);
    hush(0, 1, 950, 0.2, 0.7, 0.08);
    hush(0.05, 0.75, 2600, 0.07, 0.9, 0.12);
    buzz(14);
  },
  /** They are only leant on: a sigh. */
  sigh(): void {
    hush(0, 0.6, 620, 0.1, 0.8, 0.16);
    note(300, 0.05, 0.4, 'sine', 0.03, 190);
  },
  /** They are full again: a last little breath in, and the leather is taut. */
  breatheIn(): void {
    hush(0, 0.22, 1500, 0.035, 1.2, 0.16);
    note(190, 0.18, 0.07, 'triangle', 0.045, 230);
  },
  /** The pig has smelled corn: two grunts through the nose. */
  oink(): void {
    [0, 0.17].forEach((at, i) => {
      note(150 + 30 * i, at, 0.12, 'sawtooth', 0.05, 95 + 25 * i);
      hush(at, 0.11, 620, 0.06, 1.8, 0.02);
    });
  },
  /** He has his snout in it. */
  munch(): void {
    [0, 0.14, 0.28, 0.42].forEach((at, i) => hush(at, 0.07, 1500 - 180 * (i % 2), 0.11, 1.3, 0.01));
  },
  /** That was good. */
  snort(): void {
    note(190, 0, 0.2, 'sawtooth', 0.045, 110);
    hush(0, 0.2, 480, 0.07, 1.6, 0.05);
  },
  /** The sheepdog has heard it: one bark. */
  bark(): void {
    note(330, 0, 0.09, 'sawtooth', 0.06, 560);
    note(520, 0.05, 0.1, 'triangle', 0.12, 170);
    hush(0.01, 0.1, 1100, 0.09, 1.1, 0.01);
  },
  /** Something knocks where a dog is asleep. `loud` is 0..1. */
  knock(loud: number): void {
    note(190 - 60 * loud, 0, 0.1 + 0.08 * loud, 'triangle', 0.05 + 0.17 * loud, 70);
    hush(0, 0.05, 900 - 300 * loud, 0.03 + 0.12 * loud, 0.9);
    if (loud > 0.4) buzz(12);
  },
  /** He snores: a rasp on the way in, and a soft whistle on the way out. */
  snore(): void {
    hush(0, 0.85, 210, 0.09, 2.5, 0.6);
    hush(0.05, 0.75, 95, 0.1, 3, 0.55);
    note(560, 1.05, 0.6, 'sine', 0.012, 430);
  },
  /** Something has disturbed him: he sniffs, and smacks his lips. */
  stir(): void {
    [0.05, 0.2].forEach((at) => hush(at, 0.09, 1500, 0.07, 1.6, 0.05));
    note(170, 0.36, 0.2, 'triangle', 0.06, 215);
  },
  /** A sheep takes fright: lower and longer than the goat, and through its nose. */
  baa(): void {
    [0, 0.08, 0.16, 0.24, 0.32, 0.4].forEach((at, i) => {
      note(285 - 8 * i, at, 0.085, 'sawtooth', 0.03 - 0.003 * i, 245 - 8 * i);
      hush(at, 0.07, 900, 0.018, 2, 0.02);
    });
  },
  /** Water out of a watering can. It comes again and again for as long as that pours. */
  pour(): void {
    hush(0, 0.3, 2300, 0.045, 0.7, 0.1);
    note(720 + 380 * Math.random(), 0.05, 0.06, 'sine', 0.03, 1300);
  },
  /** A gondola on its wire. It comes again and again for as long as that rolls. */
  whirr(): void {
    hush(0, 0.34, 2900, 0.022, 3, 0.12);
    note(196, 0, 0.32, 'sine', 0.03, 215);
  },
  /** Its wheel takes hold of a line. */
  hookOn(): void {
    note(1250, 0, 0.05, 'triangle', 0.08, 900);
    note(840, 0.05, 0.09, 'triangle', 0.07, 760);
  },
  /** It runs into the stop at the post. */
  buffer(): void {
    note(150, 0, 0.16, 'triangle', 0.17, 70);
    note(930, 0.01, 0.2, 'sine', 0.03, 910);
    buzz(12);
  },
  /** Grain on the move: a dry hiss with a few ticks in it, louder the more there is. It comes again and again for as long as it runs. */
  grainRun(size: number): void {
    hush(0, 0.26, 4200, 0.02 + 0.04 * size, 0.5, 0.09);
    for (let i = 0; i < 2 + 2 * size; i++) hush(0.24 * Math.random(), 0.018, 2600 + 2400 * Math.random(), 0.03 + 0.03 * size, 3, 0.002);
  },
  /** Something gets a coat of paint: a soft, wet slap. */
  daub(): void {
    hush(0, 0.13, 1150, 0.12, 0.9, 0.01);
    note(300, 0, 0.12, 'sine', 0.1, 150);
    note(560, 0.07, 0.07, 'sine', 0.05, 820);
  },
  /** And the water takes it off again: two swishes. */
  rinse(): void {
    hush(0, 0.16, 1900, 0.08, 0.7, 0.05);
    hush(0.15, 0.22, 2700, 0.06, 0.7, 0.08);
  },
  /** A nest that wants another colour keeps its lid shut: two knocks on wicker, going down. */
  lidShut(): void {
    [0, 0.12].forEach((at, i) => {
      note(270 - 60 * i, at, 0.09, 'triangle', 0.17, 200 - 50 * i);
      hush(at, 0.05, 900, 0.07, 1.4, 0.005);
    });
    buzz([10, 30, 10]);
  },
  /** The right key: it turns with a click, and the door swings off with a creak. */
  unlock(): void {
    note(1250, 0, 0.03, 'square', 0.05);
    hush(0, 0.03, 3200, 0.12, 1.4, 0.003);
    note(1700, 0.09, 0.05, 'triangle', 0.14);
    hush(0.09, 0.04, 2400, 0.16, 1.2, 0.003);
    note(230, 0.16, 0.26, 'sawtooth', 0.035, 330);
    buzz([8, 60, 14]);
  },
  /** The same for a cage, whose bars spring up one after the other. */
  springCage(): void {
    note(1700, 0, 0.05, 'triangle', 0.14);
    hush(0, 0.04, 2400, 0.16, 1.2, 0.003);
    [0, 1, 2, 3].forEach((i) => note(620 + 130 * i, 0.07 + 0.045 * i, 0.16, 'triangle', 0.09, 700 + 150 * i));
    buzz([10, 40, 18]);
  },
  /** The wrong one: the lock rattles, and stays as it is. */
  rattle(): void {
    [0, 0.07, 0.15].forEach((at, i) => {
      note(900 - 130 * i, at, 0.035, 'square', 0.035);
      hush(at, 0.035, 1900 - 200 * i, 0.12, 1.6, 0.003);
    });
    buzz([8, 30, 8]);
  },
  /** A seed wakes up: something small pushes its way out. */
  sprout(): void {
    note(260, 0, 0.12, 'sine', 0.1, 520);
    note(520, 0.12, 0.14, 'triangle', 0.07, 780);
  },
  /** A paper glider takes to the air: a long soft breath. */
  glide(): void {
    hush(0, 0.55, 1500, 0.09, 0.7, 0.16);
    hush(0.12, 0.5, 2700, 0.045, 0.9, 0.18);
  },
  /** Its nose hits something and it turns round: a flick of paper. */
  about(): void {
    hush(0, 0.05, 2600, 0.12, 0.9, 0.004);
    hush(0.07, 0.24, 1900, 0.06, 0.8, 0.08);
  },
  /** A leaf unfolds. */
  rustle(): void {
    hush(0, 0.1, 3400, 0.03, 0.9, 0.04);
    note(610, 0.02, 0.05, 'triangle', 0.02, 740);
  },
  /** The vine is fully grown, and its flower opens. */
  bloom(): void {
    [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.07, 0.24, 'triangle', 0.07));
  },
  /** A green stem is cut through. */
  snapStem(): void {
    hush(0, 0.07, 1900, 0.12, 1.4);
    note(330, 0, 0.08, 'triangle', 0.08, 170);
  },
  /** Light falls on a bud: a soft glitter, high up. */
  shimmer(): void {
    [1568, 2093, 1760, 2637].forEach((f, i) => note(f, i * 0.055, 0.2, 'sine', 0.026));
    hush(0, 0.3, 6200, 0.012, 1.6, 0.12);
  },
  /** The hen brushes past the star that hangs in her way. */
  starOnTheWay(): void {
    [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) => note(f, i * 0.07, 0.24, 'triangle', 0.07));
    note(3136, 0.3, 0.3, 'sine', 0.03);
  },
  /** And before that she is put down where she is to start: a soft pat on the straw. */
  setDown(): void {
    note(260, 0, 0.08, 'triangle', 0.14, 150);
    hush(0, 0.09, 2400, 0.035, 0.8);
    buzz(6);
  },
  /** The bud has had its light: the sunflower opens, wide and warm. */
  sunflower(): void {
    hush(0, 0.22, 2600, 0.03, 0.8, 0.08);
    [392, 494, 587, 784, 988].forEach((f, i) => note(f, 0.05 + i * 0.06, 0.34, 'triangle', 0.06));
    note(1976, 0.36, 0.3, 'sine', 0.03);
  },
  /** The big fox took a hit: a thump and a yelp. When it was the last he can take, he whines his way off. */
  yelp(last: boolean): void {
    note(130, 0, 0.16, 'triangle', 0.2, 45);
    note(620, 0.05, 0.1, 'sawtooth', 0.05, 1050);
    note(1050, 0.15, 0.16, 'sawtooth', 0.045, 480);
    if (last) [0.36, 0.5, 0.62, 0.72].forEach((at, i) => note(900 - i * 90, at, 0.09, 'sawtooth', 0.04 - i * 0.007, 560 - i * 60));
    buzz(last ? [30, 30, 20, 30, 12] : [30, 20, 12]);
  },
  // The sounds of the parts that came in together: each has a place of its own here, under its name.
  // ---- hop
  /** A hen is told to hop: she pushes off with a cluck that goes up, and her wings beat twice. */
  henHop(): void {
    note(330, 0, 0.11, 'triangle', 0.1, 700);
    note(660, 0.015, 0.08, 'square', 0.018, 990);
    hush(0.05, 0.07, 1700, 0.055, 1.4);
    hush(0.15, 0.07, 2000, 0.04, 1.4);
    buzz(10);
  },

  // ---- swap
  /** Two things change places: one note goes up as the other comes down, and a soft pop where they land. */
  swap(): void {
    note(494, 0, 0.15, 'sine', 0.09, 988);
    note(988, 0, 0.15, 'triangle', 0.06, 494);
    hush(0, 0.17, 3200, 0.035, 1.2);
    note(740, 0.14, 0.11, 'triangle', 0.08, 700);
    buzz([8, 30, 8]);
  },
  /** The first of the two is picked: a small tick that asks for another. */
  swapPick(): void {
    note(660, 0, 0.07, 'triangle', 0.08, 880);
    buzz(6);
  },

  // ---- frost
  /** A pond freezes over: ice creaking as it sets, from low to high, and a few crystals on top. */
  freeze(): void {
    hush(0, 0.32, 5200, 0.05, 2.2, 0.2);
    [0, 0.06, 0.1, 0.17, 0.22].forEach((at, i) => note(1300 + i * 420, at, 0.05, 'triangle', 0.045, 1900 + i * 480));
    [2637, 3520, 4186].forEach((f, i) => note(f, 0.24 + i * 0.05, 0.22, 'sine', 0.03));
    buzz([8, 30, 8]);
  },
  /** And it thaws: one crack across the ice, and the water is back. */
  thaw(): void {
    hush(0, 0.05, 3600, 0.16, 0.8);
    note(520, 0, 0.09, 'triangle', 0.08, 180);
    hush(0.06, 0.3, 900, 0.06, 0.8, 0.08);
    note(392, 0.1, 0.18, 'sine', 0.04, 294);
    buzz(12);
  },

  // ---- scarecrow
  /** A scarecrow is put down: its foot on the ground, and the straw settling. */
  scarecrow(): void {
    note(190, 0, 0.09, 'triangle', 0.13, 120);
    hush(0.03, 0.16, 3000, 0.045, 0.9, 0.05);
    hush(0.14, 0.1, 3600, 0.025, 0.9, 0.04);
    buzz(8);
  },
  /** One has been knocked over: a rustle all the way down, and a soft thump. */
  strawFall(): void {
    hush(0, 0.3, 2800, 0.05, 0.8, 0.1);
    note(150, 0.24, 0.12, 'sine', 0.1, 90);
  },

  // ---- magnet ink

  // ---- growing ink
  /** A bud sets out: a small push, upwards. */
  shootUp(): void {
    note(300, 0, 0.1, 'sine', 0.07, 520);
  },
  /** And goes on its way: a quiet tick of green wood, a little higher each time. `n` is how many there have been. */
  growOn(n: number): void {
    const step = Math.min(14, n % 15);
    note(380 + 28 * step, 0, 0.045, 'triangle', 0.032, 430 + 28 * step);
  },
  /** It has done growing, and its bud opens: two soft leaves. */
  leafOut(): void {
    note(660, 0, 0.09, 'sine', 0.06, 880);
    note(880, 0.09, 0.13, 'sine', 0.05, 1175);
  },

  // ---- pens
  /** A thin line gives way: a dry tick, higher and lighter than a plank, and never louder than the knock that did it. */
  snapLine(): void {
    hush(0, 0.035, 3400, 0.26, 0.8);
    note(880, 0, 0.06, 'square', 0.045, 330);
    note(520, 0.03, 0.08, 'triangle', 0.055, 300);
    buzz([14, 10]);
  },
  /** It took a knock and held, but it shows. */
  crackLine(): void {
    hush(0, 0.02, 4200, 0.1, 0.9);
    note(1320, 0, 0.05, 'triangle', 0.035, 990);
  },

  // ---- triplets
  /** The same line lands on the other small boards: a tick for each of them, one after the other. */
  copied(others = 1): void {
    for (let i = 0; i < others; i++) note(700 + 180 * i, 0.06 + 0.07 * i, 0.06, 'triangle', 0.06, 980 + 180 * i);
  },

  // ---- rival rooster
  /** The rooster sets off: two clucks from lower down than any hen's, and sure of themselves. */
  strut(): void {
    note(300, 0, 0.07, 'sawtooth', 0.04, 210);
    note(340, 0.13, 0.09, 'sawtooth', 0.045, 200);
    buzz(10);
  },
  /** He got there first, and lets everybody know: a short, brassy crow. */
  gloat(): void {
    note(430, 0, 0.1, 'sawtooth', 0.04, 560);
    note(600, 0.12, 0.09, 'sawtooth', 0.042, 690);
    note(720, 0.23, 0.34, 'sawtooth', 0.045, 430);
    hush(0.23, 0.3, 1500, 0.014, 2);
  },
  /** A fox has him: one squawk that breaks off, and feathers. */
  squawk(): void {
    note(880, 0, 0.09, 'sawtooth', 0.05, 1250);
    note(1250, 0.09, 0.16, 'sawtooth', 0.045, 520);
    hush(0.12, 0.32, 3200, 0.03, 1.5);
    buzz([20, 30, 20]);
  },

  // ---- parachute
  /** The canopy fills: cloth that snaps taut, and the air under it. */
  chuteOpen(): void {
    hush(0, 0.16, 2200, 0.07, 1.1, 0.1);
    note(150, 0.12, 0.16, 'triangle', 0.1, 70);
    hush(0.13, 0.45, 520, 0.09, 0.8, 0.03);
  },
  /** It comes down: a flutter of cloth. */
  chuteFold(): void {
    [0, 0.07, 0.15].forEach((at, i) => hush(at, 0.09, 1500 - 320 * i, 0.05 - 0.01 * i, 1.4, 0.02));
  },

  // ---- portal ink
  /** Two lines find each other: two soft notes, a fifth apart, that lean towards one another. */
  portalPair(): void {
    note(440, 0, 0.22, 'sine', 0.05, 520);
    note(660, 0.07, 0.26, 'sine', 0.05, 580);
  },
  /** In here and out there: a breath that is drawn in, and let go again. Higher the faster it was, 0..1. */
  portalPass(size = 0.5): void {
    hush(0, 0.07, 900 + 900 * size, 0.06 + 0.05 * size, 1.4, 0.05);
    note(260 + 160 * size, 0, 0.08, 'sine', 0.07, 620 + 320 * size);
    note(620 + 320 * size, 0.08, 0.16, 'sine', 0.06, 340 + 120 * size);
  },

  // ---- clay ink
  /** A line has dried: fine cracks run through it, and then it knocks like a flowerpot. */
  clayHard(): void {
    [0, 0.035, 0.06, 0.1].forEach((at, i) => hush(at, 0.022, 3000 - 420 * i, 0.13 - 0.02 * i, 2));
    note(520, 0.12, 0.09, 'triangle', 0.1, 430);
    note(1180, 0.12, 0.05, 'sine', 0.035);
    buzz([8]);
  },
  /** Fire has baked it: a hiss, and the flowerpot rings. */
  clayBaked(): void {
    hush(0, 0.22, 2600, 0.12, 0.7, 0.02);
    note(700, 0.14, 0.16, 'triangle', 0.1, 640);
    note(1560, 0.14, 0.12, 'sine', 0.045);
    buzz([12]);
  },

  // ---- motor ink
  /** A motor has come round by half a turn: a soft putt, a little lower every other time. Kept so quiet that a whole row of them is a purr. */
  motorPurr(n: number): void {
    note(n % 2 ? 98 : 110, 0, 0.07, 'triangle', 0.035, 74);
    hush(0, 0.05, 420, 0.012, 1.2);
  },
  /** Something holds it up: it strains and gives in. */
  motorStall(): void {
    note(104, 0, 0.26, 'triangle', 0.055, 62);
    hush(0.02, 0.18, 300, 0.02, 1.6);
  },

  // ---- rewind
  /** Something is sent back: a tape that chatters backwards, faster and faster, and stops with a click. */
  tapeBack(): void {
    for (let i = 0, at = 0; i < 9; i++, at += 0.055 - i * 0.004) note(i % 2 ? 1180 + i * 70 : 820 + i * 60, at, 0.035, 'square', 0.022, i % 2 ? 900 : 1150);
    hush(0, 0.34, 2600, 0.05, 2.4, 0.28);
    note(240, 0.36, 0.05, 'triangle', 0.12, 150);
    buzz([6, 24, 6, 24, 10]);
  },

  // ---- gust
  /** The player has the wind blow: it comes up out of nowhere, rushes by, and whistles a little as it goes. */
  rushBy(): void {
    hush(0, 0.75, 700, 0.17, 0.8, 0.14);
    hush(0.08, 0.6, 1900, 0.09, 1, 0.18);
    note(520, 0.06, 0.5, 'sine', 0.028, 760);
    buzz(12);
  },

  // ---- lever
  /** A handle goes over: a ratchet, and the clack of iron on iron at the end of it. */
  lever(): void {
    hush(0, 0.03, 2600, 0.06, 3);
    hush(0.05, 0.03, 2100, 0.06, 3);
    hush(0.1, 0.07, 900, 0.2, 1.6);
    note(190, 0.1, 0.1, 'square', 0.07, 95);
    note(1250, 0.1, 0.14, 'triangle', 0.04, 1120);
    buzz(14);
  },

  // ---- double
  /** There are two of it: a cork out of a bottle, and the same again a little higher. */
  doublePop(): void {
    note(420, 0, 0.08, 'sine', 0.16, 940);
    hush(0, 0.04, 2600, 0.05);
    note(560, 0.11, 0.1, 'sine', 0.16, 1260);
    hush(0.11, 0.04, 3400, 0.05);
    buzz([8, 40, 8]);
  },

  // ---- yoked hens
  /** The string runs out with somebody on it: wool pulled tight, and a small thump in two bellies. */
  yokeTug(): void {
    hush(0, 0.07, 900, 0.07, 1.2, 0.01);
    note(190, 0.01, 0.13, 'triangle', 0.09, 120);
    note(310, 0.02, 0.07, 'triangle', 0.035, 240);
  },
  /** It gives way: a soft snap, and each end flies back to its own. */
  yokePart(): void {
    hush(0, 0.05, 2600, 0.14, 1);
    note(540, 0, 0.08, 'triangle', 0.07, 880);
    note(540, 0.05, 0.12, 'triangle', 0.05, 250);
    buzz(12);
  },

  // ---- talents
  /** Honey boots take hold: a smack, and it stretches. */
  bootCling(): void {
    note(190, 0, 0.07, 'triangle', 0.12, 120);
    hush(0, 0.07, 900, 0.07, 1.6);
    note(240, 0.06, 0.16, 'sine', 0.05, 330);
  },
  /** And let go: a pop off the floor. */
  bootPop(): void {
    note(260, 0, 0.07, 'sine', 0.1, 620);
    hush(0.05, 0.05, 2400, 0.04, 1.4);
  },
  /** The heavy hen comes down: a dull thud, and the plates on her bar that jingle. */
  heavyThud(): void {
    note(74, 0, 0.26, 'sine', 0.24, 38);
    hush(0, 0.12, 260, 0.14, 0.9);
    note(1180, 0.04, 0.12, 'triangle', 0.025, 1150);
    note(1570, 0.1, 0.1, 'triangle', 0.018, 1540);
    buzz(30);
  },

  lose(): void {
    if (isSoundOn()) duckMusic();
    note(220, 0, 0.3, 'sawtooth', 0.06, 110);
    buzz(40);
  },
};
