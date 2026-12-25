import { ADDRESS } from '../../share/words';
import { COURSE_NAMES, against, inkText, parOf, parTo, sum, termOf, type CourseId, type Term } from './score';

const SIGNS: Record<Term, string> = { ace: '\u{1F31F}', eagle: '\u{1F985}', birdie: '\u{1F424}', par: '\u{1F7E2}', bogey: '\u{1F7E0}', double: '\u{1F534}' };

/** A round as a message to a friend, with a sign for each hole. */
export function cardText(course: CourseId, scores: readonly number[]): string {
  const total = sum(scores);
  const name = COURSE_NAMES[course].replace('The ', '');
  const signs = scores.map((score, hole) => SIGNS[termOf(score, parOf(course, hole))]).join('');
  return `Ink golf, ${name}: ${inkText(total)}, ${against(total, parTo(course))}.\n${signs}\nChicken Scratch, https://${ADDRESS}/`;
}
