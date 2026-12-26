import { dayOf } from '../../game/daily/calendar';
import { loadProgress } from '../../game/storage';
import { beatenIn } from './draw';
import { OPENS_AT, beaten, bossesText, isOver, medalOf, slipsOf, timeText, type Run, type Score } from './run';
import { loadBook, type RushBook } from './store';

/** Whether there is something to go on with: a run that has got somewhere, and that is not of a day gone by. */
export const waits = (run: Run | undefined, today: number): run is Run =>
  run !== undefined && !isOver(run) && (beaten(run) > 0 || slipsOf(run) > 0 || run.trying) && (run.day === null || run.day === today);

/** "9:41.3, silver" */
export function resultText(score: Score): string {
  const medal = medalOf(score);
  return `${timeText(score.time)}${medal ? `, ${medal}` : ''}`;
}
/** "12 bosses in 9:41.3, silver" */
export const scoreText = (score: Score): string => `${bossesText(score.bosses)} in ${resultText(score)}`;

/** The run to boast of: a full rush if there has been one, as that is the bigger thing. */
export const topOf = ({ best }: RushBook): Score | undefined => best.full ?? best.short;

/**
 * What the hub says about this booth: how to open it, the best there, and whether a run is waiting. Null before anyone has
 * played. Kept free of the engine, as the hub loads it.
 */
export function rushBest(today = dayOf(new Date())): string | null {
  const book = loadBook();
  const top = topOf(book);
  const waiting = Object.values(book.runs).some((run) => waits(run, today));
  if (top) return `Best: ${scoreText(top)}${waiting ? '. A run is waiting' : ''}`;
  if (waiting) return 'A run is waiting';
  const mine = beatenIn(loadProgress()).length;
  return mine < OPENS_AT ? `Opens with ${OPENS_AT} bosses beaten in the barn. You have ${mine || 'none'}` : null;
}
