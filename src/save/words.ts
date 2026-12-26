import type { Opened, Summary } from './code';

/** What the dialog for save codes says. Kept apart from it, so that the words can be tested without a browser. */

type Why = Extract<Opened, { ok: false }>['why'];

/** Why a code wasn't taken. Whatever the reason, nothing was changed, and it says so. */
export const WHY: Record<Why, string> = {
  none: 'That doesn\u2019t look like a code from this game. One begins with CHICKEN1. Nothing was changed.',
  cut: 'The end of this code is missing. Copy all of it and try again, or use the file. Nothing was changed.',
  damaged: 'This code got changed somewhere on the way, so it can\u2019t be read. Copy it again, or use the file. Nothing was changed.',
  newer: 'This code is from a newer version of the game. Update the game here first, then load it again. Nothing was changed.',
  big: 'That is far more than one game\u2019s worth, so it wasn\u2019t read. Nothing was changed.',
};

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : more}`;

/** "312 stars, 140 levels solved" */
export const inShort = ({ stars, solved }: Summary): string => `${many(stars, 'star')}, ${many(solved, 'level')} solved`;

/** The rows of the table that compares two games. */
export const ROWS: Array<[name: string, of: (s: Summary) => number]> = [
  ['Stars', (s) => s.stars],
  ['Levels solved', (s) => s.solved],
  ['Feathers', (s) => s.feathers],
  ['Levels you made', (s) => s.made],
  ['Daily puzzles', (s) => s.days],
];

/** "26 December 2026 at 14:05", by the clock where the player is. */
export function whenText(at: number): string {
  const d = new Date(at);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} at ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

const two = (n: number) => String(n).padStart(2, '0');
export const fileName = (at: number): string => {
  const d = new Date(at);
  return `chicken-scratch-save-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.txt`;
};

/** The file: a line for whoever finds it, then the code. A reader skips whatever is around a code. */
export const fileText = (code: string, at: number): string =>
  `Chicken Scratch save code, made on ${whenText(at)}.\nTo load it, open the game, then Settings, then "Back up or move your game".\n\n${code}\n`;

export const lettersText = (n: number): string => many(n, 'letter');
