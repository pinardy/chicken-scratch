/**
 * How long each note of a tune is held when it is played back. A `tune` is only an order, which is all that counts on the board, so the
 * ones that everybody knows are looked up here. In beats, by the notes in a row. All of them are old enough to belong to everybody.
 */
const KNOWN: Record<string, { name: string; beats: number[] }> = {
  '31': { name: 'a doorbell', beats: [1.5, 2] },
  '321': { name: 'Three blind mice', beats: [1, 1, 2] },
  '321321': { name: 'Hot cross buns', beats: [1, 1, 2, 1, 1, 2] },
  '1155665': { name: 'Twinkle, twinkle, little star', beats: [1, 1, 1, 1, 1, 1, 2] },
  '12311231': { name: 'Frère Jacques', beats: [1, 1, 1, 1, 1, 1, 1, 1] },
  '345345': { name: 'Frère Jacques, the second line', beats: [1, 1, 2, 1, 1, 2] },
  '3212333': { name: 'Mary had a little lamb', beats: [1.5, 0.5, 1, 1, 1, 1, 2] },
  '334554321123': { name: 'Ode to Joy', beats: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2] },
  '8556578': { name: 'Shave and a haircut', beats: [1, 0.5, 0.5, 1, 2, 1, 2] },
  '6541': { name: 'the clock at a quarter past', beats: [1, 1, 1, 2.5] },
  '46514564': { name: 'the clock at half past', beats: [1, 1, 1, 2.5, 1, 1, 1, 2.5] },
  '12345678': { name: 'a scale', beats: [1, 1, 1, 1, 1, 1, 1, 2] },
};

/** What this is, if it is one of those. */
export const nameOfTune = (notes: readonly number[]): string | undefined => KNOWN[notes.join('')]?.name;

/** Beats for each note. A tune that isn't known goes evenly, with a rest on the last one. */
export const beatsOf = (notes: readonly number[]): number[] => KNOWN[notes.join('')]?.beats ?? notes.map((_, i) => (i === notes.length - 1 ? 2 : 1));

/** When each note starts (s), and at the end when the last one is over. */
export function startsOf(notes: readonly number[], beat = 0.36): number[] {
  let at = 0;
  return [0, ...beatsOf(notes).map((b) => (at += b * beat))];
}
