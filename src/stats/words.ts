import { dateText } from '../game/daily/calendar';
import type { DayPlayed, Figures } from './figures';
import type { Cause } from './store';

/* The figures in words. */

export const numberText = (n: number): string => Math.floor(n).toLocaleString('en-GB');

/** "1 try", "12 tries" */
export const times = (n: number, one: string, more = `${one}s`): string => `${numberText(n)} ${n === 1 ? one : more}`;

/** "under a minute", "24 minutes", "3 h 24 min" */
export function timeText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return times(minutes, 'minute');
  return minutes % 60 && minutes < 6000 ? `${Math.floor(minutes / 60)}\u00a0h ${minutes % 60}\u00a0min` : times(Math.floor(minutes / 60), 'hour');
}

/** "26 December", with the year once that could be misread. `now` is some moment today. */
export function sinceText(day: number, today: number, now: Date): string {
  if (today - day < 300) return dateText(day);
  return `${dateText(day)} ${new Date(now.getFullYear(), now.getMonth(), now.getDate() - (today - day)).getFullYear()}`;
}

/** A hen, in metres, as she is on the board; from the barn to the pond, which is three boards away; and once round the whole farm. */
const HEN = 0.8;
export const TO_THE_POND = 30;
const ROUND_THE_FARM = 1500;

/** How long that much ink is, as something to picture. */
export function inkText(metres: number): string {
  const hens = Math.round(metres / HEN);
  if (hens < 2) return 'As long as one hen.';
  if (metres < 2 * TO_THE_POND) return `As long as ${hens} hens in a row, beak to tail.`;
  const [n, way] = metres < 2 * ROUND_THE_FARM ? [Math.floor(metres / (2 * TO_THE_POND)), 'From the barn to the pond and back'] : [Math.floor(metres / ROUND_THE_FARM), 'Round the whole farm'];
  return `${way}${n === 1 ? '' : n === 2 ? ' twice' : ` ${numberText(n)} times`}.`;
}

/** One day of the chart. */
export function dayText({ day, seconds, wins }: DayPlayed, today: number): string {
  const name = day === today ? 'Today' : day === today - 1 ? 'Yesterday' : dateText(day);
  if (seconds === null) return `${name}: not counted yet`;
  if (!seconds && !wins) return `${name}: ${day === today ? 'nothing so far' : 'a day off'}`;
  return `${name}: ${timeText(seconds)}, ${times(wins, 'win')}`;
}

export const CAUSE_TEXT: Record<Cause, string> = {
  fox: 'The fox got there first',
  egg: 'An egg cracked',
  storm: 'Lightning struck',
  fire: 'It got too hot',
  water: 'Under water',
  pig: 'The pig ate the corn',
  dog: 'The dog woke up',
  other: 'Something else',
};

/** A word to go with it all. */
export function greeting({ stars, solved, bosses }: Pick<Figures, 'stars' | 'solved' | 'bosses'>): string {
  if (stars.now === stars.of) return 'Every star in the barn is yours. The hens have run out of things to say.';
  if (solved.now === solved.of) return 'Every level solved! A few stars are still up in the rafters.';
  if (solved.now === 0) return 'The pen is out. The rest will follow.';
  if (solved.now < 10) return 'A fine start. The hens are watching you closely.';
  if (solved.now * 2 < solved.of) return `${times(bosses.now, 'boss', 'bosses')} beaten, and plenty of barn still to go.`;
  return 'More than half the barn behind you. The hens tell each other about it.';
}
