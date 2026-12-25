import { loadBook } from './book';
import { COURSE_NAMES, against, inkText, parTo, sum, type CourseId } from './score';

/** What the hub says about the player's best at this booth, or null before there is one. Kept free of the engine, as the hub loads it. */
export function golfBest(): string | null {
  const { best, rounds } = loadBook();
  const done = (Object.keys(COURSE_NAMES) as CourseId[]).flatMap((course) => {
    const scores = best[course];
    return scores ? { score: sum(scores), par: parTo(course) } : [];
  });
  // The courses are not equally long, so it is par that tells which round was the better one.
  const [top] = done.sort((a, b) => a.score - a.par - (b.score - b.par));
  if (top) return `Best round: ${inkText(top.score)}, ${against(top.score, top.par)}`;
  return Object.values(rounds).some((r) => r.scores.length > 0) ? 'A round is under way' : null;
}
