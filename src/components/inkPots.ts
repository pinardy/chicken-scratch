import type { InkChoice } from '../game/types';

/** No pot is narrower than this, in CSS pixels: the least a finger can be asked to hit. */
export const POT = 44;

/**
 * How the pots of ink are laid out in the room there is:
 * - `row`: side by side, every one a tap away.
 * - `rows`: the same in a grid with so many columns, where there is height to spare (beside the board).
 * - `strip`: one row that scrolls sideways, each pot so many pixels wide. Under the board a second row would
 *   cost the board a tenth of its size, and anything that opens over it hides where the hen has to go.
 */
export type PotLayout = { kind: 'row' } | { kind: 'rows'; columns: number } | { kind: 'strip'; pot: number };

const fits = (count: number, width: number, gap: number) => count * POT + (count - 1) * gap <= width + 0.5;

/**
 * The layout for `count` pots in `width` pixels with `gap` between them, where there is room for up to `rows` rows.
 * Whichever it is, no pot comes out narrower than POT.
 */
export function potLayout(count: number, width: number, gap: number, rows = 1): PotLayout {
  // Not on the page yet, or hidden: nothing to go by.
  if (count < 2 || width <= 0 || fits(count, width, gap)) return { kind: 'row' };
  for (let r = 2; r <= rows; r++) {
    const columns = Math.ceil(count / r);
    if (fits(columns, width, gap)) return { kind: 'rows', columns };
  }
  // As many whole pots as there is room for and half of the next, cut off by the edge: the sign that there are more.
  const whole = Math.max(1, Math.floor((width - POT / 2) / (POT + gap)));
  return { kind: 'strip', pot: Math.max(POT, (width - whole * gap) / (whole + 0.5)) };
}

/** Where a strip is scrolled to, all in pixels from its left end. */
export interface StripView {
  /** How far it is scrolled. */
  left: number;
  /** How much of it shows. */
  width: number;
  /** How long it is. */
  total: number;
}

/**
 * How far to scroll a strip so that the pot from `left` to `left + width` is in full view, with `peek` pixels of its
 * neighbour showing too. A pot that is in view already stays where it is.
 */
export function scrollToPot(pot: { left: number; width: number }, view: StripView, peek: number): number {
  const most = Math.max(0, view.total - view.width);
  let to = view.left;
  if (pot.left - peek < to) to = pot.left - peek;
  else if (pot.left + pot.width + peek > to + view.width) to = pot.left + pot.width + peek - view.width;
  return Math.min(most, Math.max(0, to));
}

/** Which ends of a strip have pots out of sight. */
export function moreAt(view: StripView): { start: boolean; end: boolean } {
  return { start: view.left > 1, end: view.left + view.width < view.total - 1 };
}

/** The keys for the pots, in their order. On most keyboards they are next to each other. */
const KEYS = '1234567890-=`[]\\';
/** What is written on that pot. */
export const potKey = (i: number): string => KEYS[i] ?? '';

/** The ink that a key picks, if it picks one: `1` is the first pot, `0` the tenth, `-` the eleventh, `=` the twelfth, the key left of `1` the thirteenth, and `[`, `]` and `\` the last three. */
export function inkForKey(key: string, inks: readonly InkChoice[]): InkChoice | undefined {
  return key.length === 1 ? inks[KEYS.indexOf(key)] : undefined;
}
