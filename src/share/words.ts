import type { Result } from '../game/types';

/** Where the game lives, as it is printed on pictures. */
export const ADDRESS = 'pinardy.github.io/chicken-scratch';

export interface Win {
  result: Result;
  title: string;
  /** Its place among the built-in levels. Levels made by players have none, and their titles are a stranger's words. */
  number?: number;
  /** The link to a player-made level. */
  link?: () => string;
  /** The date of a daily puzzle, in words. It has no number: that would tell which level it is made from. */
  daily?: string;
}

export const starsText = (n: number) => `${n} ${n === 1 ? 'star' : 'stars'}`;
export const shapesText = (n: number) => `${n} ${n === 1 ? 'shape' : 'shapes'}`;
export const timeText = (seconds: number) => `${seconds.toFixed(1)} s`;

/** One line of plain text: no line breaks, and nothing unseen that turns the writing around. Emoji need the two joiners. */
export const plain = (text: string) =>
  text
    .replace(/(?![\u200c\u200d])\p{Cf}/gu, '')
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim();

/** What goes along with the picture. The address is part of it, as many apps drop a separate one next to a picture. */
export function boast({ result, title, number, link, daily }: Win): string {
  const level = daily ? `the daily puzzle for ${daily}` : number === undefined ? `the level \u201c${plain(title)}\u201d` : `Level ${number}, ${plain(title)},`;
  const how = `${starsText(result.stars)}${result.star === undefined ? ` with ${shapesText(result.shapes)}` : ''} in ${timeText(result.time)}`;
  return `I solved ${level} in Chicken Scratch: ${how}. ${link?.() ?? `https://${ADDRESS}/`}`;
}

export const fileName = (number?: number, daily?: string) =>
  `chicken-scratch-${daily ? `daily-${daily.toLowerCase().replace(' ', '-')}` : number === undefined ? 'win' : `level-${number}`}.png`;

/** The width of a text at a font size. */
type Measure = (text: string, size: number) => number;

/** As much of the text as fits, with an ellipsis if that isn't all of it. */
function cut(text: string, fits: (text: string) => boolean): string {
  if (fits(text)) return text;
  // By character and not by code unit, or an emoji could be cut in half.
  const chars = [...text];
  while (chars.length && !fits(`${chars.join('').trimEnd()}\u2026`)) chars.pop();
  return `${chars.join('').trimEnd()}\u2026`;
}

/** Break a text into at most `max` lines, between words where that is possible. */
export function wrap(text: string, max: number, fits: (text: string) => boolean): string[] {
  const lines: string[] = [];
  let rest = plain(text);
  while (rest && lines.length < max - 1 && !fits(rest)) {
    let end = 0;
    for (let i = rest.indexOf(' '); i > 0; i = rest.indexOf(' ', i + 1)) {
      if (!fits(rest.slice(0, i))) break;
      end = i;
    }
    if (!end) {
      // One word that is wider than the line.
      for (const char of rest) {
        if (end && !fits(rest.slice(0, end + char.length))) break;
        end += char.length;
      }
    }
    lines.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  if (rest) lines.push(cut(rest, fits));
  return lines;
}

/** The largest of the sizes at which the text fits on one line, or else the smallest one on two. */
export function fitTitle(text: string, sizes: number[], width: number, measure: Measure): { size: number; lines: string[] } {
  const title = plain(text);
  const size = sizes.find((s) => measure(title, s) <= width);
  if (size !== undefined) return { size, lines: [title] };
  const small = sizes[sizes.length - 1];
  return { size: small, lines: wrap(title, 2, (t) => measure(t, small) <= width) };
}
