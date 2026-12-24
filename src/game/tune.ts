/**
 * The background tune, as plain data: 32 bars in C major, in the form A A' B A'.
 * Each bar is a chord and eight eighth-notes of melody ('.' lets the last note ring).
 */
export const BPM = 112;
export const STEPS_PER_BAR = 8;

type Chord = 'C' | 'F' | 'G' | 'Am' | 'Dm';
type Bar = [Chord, string];

/** Bass root, bass fifth, then the three notes strummed on the off-beats. */
const CHORDS: Record<Chord, { bass: [string, string]; strum: string[] }> = {
  C: { bass: ['C3', 'G2'], strum: ['G4', 'C5', 'E5'] },
  F: { bass: ['F2', 'C3'], strum: ['A4', 'C5', 'F5'] },
  G: { bass: ['G2', 'D3'], strum: ['G4', 'B4', 'D5'] },
  Am: { bass: ['A2', 'E3'], strum: ['A4', 'C5', 'E5'] },
  Dm: { bass: ['D3', 'A2'], strum: ['A4', 'D5', 'F5'] },
};

const OPENING: Bar[] = [
  ['C', 'E5 . G5 . E5 D5 C5 .'],
  ['C', 'E5 . G5 . A5 . G5 .'],
  ['F', 'A5 . C6 . A5 G5 F5 .'],
  ['C', 'G5 . E5 . . . . .'],
];
const A: Bar[] = [
  ...OPENING,
  ['C', 'E5 . G5 . E5 D5 C5 .'],
  ['Am', 'C5 . E5 . A5 . E5 .'],
  ['Dm', 'F5 . D5 . F5 E5 D5 .'],
  ['G', 'D5 . . G4 B4 . D5 .'],
];
const A2: Bar[] = [
  ...OPENING,
  ['F', 'A5 . A5 G5 F5 . A5 .'],
  ['C', 'G5 . E5 . C5 . E5 .'],
  ['G', 'D5 . D5 E5 D5 . B4 .'],
  ['C', 'C5 . . . C5 . . .'],
];
const B: Bar[] = [
  ['F', 'F5 . . A5 . . C6 .'],
  ['F', 'A5 . . F5 . . . .'],
  ['C', 'E5 . . G5 . . C6 .'],
  ['C', 'G5 . . E5 . . . .'],
  ['F', 'F5 . A5 . F5 . A5 .'],
  ['Dm', 'F5 . E5 . D5 . F5 .'],
  ['G', 'G5 . F5 . D5 . B4 .'],
  ['G', 'D5 . . . G4 . . .'],
];

/** The middle section is whistled; everything else is plucked. */
const BARS = [
  ...A.map((bar) => ({ bar, whistled: false })),
  ...A2.map((bar) => ({ bar, whistled: false })),
  ...B.map((bar) => ({ bar, whistled: true })),
  ...A2.map((bar) => ({ bar, whistled: false })),
];

export const TUNE_STEPS = BARS.length * STEPS_PER_BAR;

export interface Note {
  voice: 'pluck' | 'whistle' | 'strum' | 'bass' | 'shaker';
  /** Hz. Unused by the shaker. */
  freq: number;
  /** Length in steps. */
  steps: number;
}

const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'A4' -> 440. The tune uses no sharps or flats. */
export function frequency(name: string): number {
  const semitones = SEMITONE[name[0]] - 9 + (Number(name[1]) - 4) * 12;
  return 440 * 2 ** (semitones / 12);
}

/** Every note that starts on a step. Steps past the end wrap round to the start of the tune. */
export function notesAt(step: number): Note[] {
  const at = step % TUNE_STEPS;
  const { bar, whistled } = BARS[Math.floor(at / STEPS_PER_BAR)];
  const beat = at % STEPS_PER_BAR;
  const chord = CHORDS[bar[0]];
  const melody = bar[1].split(' ');
  const notes: Note[] = [];

  if (melody[beat] !== '.') {
    let steps = 1;
    while (melody[beat + steps] === '.') steps++;
    notes.push({ voice: whistled ? 'whistle' : 'pluck', freq: frequency(melody[beat]), steps });
  }
  if (beat === 0 || beat === 4) notes.push({ voice: 'bass', freq: frequency(chord.bass[beat / 4]), steps: 3 });
  if (beat === 2 || beat === 6) {
    for (const n of chord.strum) notes.push({ voice: 'strum', freq: frequency(n), steps: 2 });
  }
  if (beat % 2 === 1) notes.push({ voice: 'shaker', freq: 0, steps: 1 });
  return notes;
}
