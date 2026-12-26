import { STICKERS } from './list';
import { loadSaved, type Saved } from './saved';
import { addTallies, earnStickers, setStickerJudge, stickerLog, tellStickers, type Tallies } from './store';

/*
 * Which stickers are due. A sticker is due if its rule holds for what is saved, for the running totals, or for what the
 * player has just done; whatever is due and not in the book yet goes in.
 */

/** Every sticker that these are good for. */
export function dueFor(saved: Saved, tallies: Tallies, feats: readonly string[] = []): string[] {
  return STICKERS.filter((s) => (s.proof ? s.proof(saved) : s.tally ? tallies[s.tally[0]] >= s.tally[1] : feats.includes(s.id))).map((s) => s.id);
}

let caughtUp = false;

/**
 * For the first time the game is opened after stickers came to it, and every time after: whoever has the progress for a
 * sticker gets it quietly. It is in the book, marked as new, and nothing pops up.
 */
export function backdate(): string[] {
  caughtUp = true;
  return earnStickers(dueFor(loadSaved(), stickerLog().tallies));
}

/**
 * Take note of what the player has just done, and of whatever else has been saved since the last look. Returns the
 * stickers that are new, in the order of the book. Showing them is up to whoever asked.
 */
export function award(feats: readonly string[] = [], more: Partial<Tallies> = {}): string[] {
  // Whatever was there before this visit is not news, however early in it something is done.
  if (!caughtUp) backdate();
  const tallies = addTallies(more);
  const { earned } = stickerLog();
  // Only a rule that is still open is worth reading the other stores for.
  if (STICKERS.every((s) => earned.includes(s.id))) return [];
  return earnStickers(dueFor(loadSaved(), tallies, feats));
}

// What other parts of the game report is shown at the top of the screen, as they have no card for it.
setStickerJudge((feats) => {
  // Said again and again by something that is saved often: nothing new in that.
  if (feats.length && feats.every((id) => stickerLog().earned.includes(id))) return;
  tellStickers(award(feats));
});
