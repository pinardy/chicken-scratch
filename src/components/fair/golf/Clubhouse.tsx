import { useEffect, useRef } from 'react';
import { isOver, type GolfBook } from '../../../fair/golf/book';
import { COST, COURSE_NAMES, HOLES, against, inkText, parOf, parTo, sum, type CourseId } from '../../../fair/golf/score';
import { BackIcon } from '../../icons';
import { Mark, Terms } from './ScoreCard';

const BLURBS: Record<CourseId, string> = {
  front: 'Ponds, a rabbit hole and one fox. The place to start.',
  back: 'Belts, burrows, gates and mills. For when the paddock is too easy.',
};

interface Props {
  book: GolfBook;
  titles: Record<CourseId, readonly string[]>;
  /** Go on with the round of a course, or look at its card if it is finished. */
  onRound: (course: CourseId) => void;
  onNew: (course: CourseId) => void;
  onPractise: (course: CourseId, hole: number) => void;
  onBack: () => void;
}

/** Where rounds begin: the two courses, their holes to practise on, and the rules. */
export function Clubhouse({ book, titles, onRound, onNew, onPractise, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <main className="select fair golf-house">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Fairground (Esc)">
        <BackIcon />
        Fairground
      </button>
      <h1 className="wordmark" ref={heading} tabIndex={-1}>
        Ink golf
      </h1>
      <p className="golf-lead">Get the hen into nine nests with as little ink as you can.</p>
      <div className="golf-courses">
        {(Object.keys(COURSE_NAMES) as CourseId[]).map((course) => {
          const round = book.rounds[course];
          const best = book.best[course];
          const scores = round?.scores ?? [];
          const going = round && !isOver(round) && (scores.length > 0 || round.begun || round.fines > 0);
          return (
            <section key={course} className="golf-course" aria-labelledby={`golf-${course}`}>
              <h2 id={`golf-${course}`}>{COURSE_NAMES[course]}</h2>
              <p>{BLURBS[course]}</p>
              <p className="golf-record">
                Par {inkText(parTo(course))}.{' '}
                {best ? `Your best: ${inkText(sum(best))}, ${against(sum(best), parTo(course))}.` : 'No round finished yet.'}
              </p>
              <div className="golf-start">
                {going ? (
                  <>
                    <button className="btn btn-primary" onClick={() => onRound(course)}>
                      Go on at hole {scores.length + 1}
                    </button>
                    <button className="btn" onClick={() => onNew(course)}>
                      New round
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-primary" onClick={() => onNew(course)}>
                      Tee off
                    </button>
                    {round && isOver(round) && (
                      <button className="btn" onClick={() => onRound(course)}>
                        Last card
                      </button>
                    )}
                  </>
                )}
              </div>
              <h3>Practise a hole</h3>
              <ol className="golf-holes">
                {Array.from({ length: HOLES }, (_, hole) => {
                  const least = book.holes[course][hole];
                  const par = parOf(course, hole);
                  return (
                    <li key={hole}>
                      <button
                        onClick={() => onPractise(course, hole)}
                        aria-label={`Hole ${hole + 1}, ${titles[course][hole]}, par ${inkText(par)}${least === null ? '' : `, your best ${inkText(least)}`}`}
                        title={titles[course][hole]}
                      >
                        <b>{hole + 1}</b>
                        {least === null ? <span className="golf-mark" /> : <Mark score={least} par={par} />}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
      <section className="golf-rules" aria-labelledby="golf-rules">
        <h2 id="golf-rules">The rules</h2>
        <ul>
          <li>Draw as many shapes as you like. Every bit of ink counts, and a dot counts as 0.3 m.</li>
          <li>
            Undo and restart give the ink back, but cost <strong>{COST}</strong> each time.
          </li>
          <li>A hole never costs more than twice its par. If you are stuck, you can give it up for that.</li>
          <li>Practice is free, and doesn’t count for a round.</li>
        </ul>
        <Terms />
      </section>
    </main>
  );
}
