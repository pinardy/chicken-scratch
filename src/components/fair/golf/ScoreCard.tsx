import { COURSE_NAMES, HOLES, TERMS, against, parOf, parTo, sum, termOf, type CourseId, type Term } from '../../../fair/golf/score';

const ORDER = Object.keys(TERMS) as Term[];

/**
 * A score as it is written on a golf card: ringed when it is under par and boxed when it is over, once for a stroke
 * and twice for more.
 */
export function Mark({ score, par }: { score: number; par: number }) {
  return <span className={`golf-mark golf-${termOf(score, par)}`}>{(score / 10).toFixed(1)}</span>;
}

/** The whole card, hole by hole. What has yet to be played is left open. */
export function ScoreCard({ course, titles, scores }: { course: CourseId; titles: readonly string[]; scores: readonly number[] }) {
  const total = sum(scores);
  return (
    <table className="golf-card">
      <caption className="hidden-text">Score card, {COURSE_NAMES[course]}. All in metres of ink.</caption>
      <thead>
        <tr>
          <th scope="col">Hole</th>
          <th scope="col">Par</th>
          <th scope="col">Ink</th>
        </tr>
      </thead>
      <tbody>
        {titles.map((title, hole) => {
          const par = parOf(course, hole);
          const score = scores[hole];
          return (
            <tr key={title} className={hole === scores.length ? 'golf-now' : undefined}>
              <th scope="row">
                <b>{hole + 1}</b> {title}
              </th>
              <td>{(par / 10).toFixed(1)}</td>
              <td>
                {score === undefined ? (
                  <span aria-label="Not played yet">{'\u2013'}</span>
                ) : (
                  <>
                    <Mark score={score} par={par} />
                    <span className="hidden-text">, {TERMS[termOf(score, par)].name}</span>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{scores.length > 0 ? against(total, parTo(course, scores.length)) : 'Total'}</th>
          <td>{(parTo(course) / 10).toFixed(1)}</td>
          <td>{scores.length > 0 ? (total / 10).toFixed(1) : '\u2013'}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** The card in one line, for on a win card: the holes so far, and room for the rest. */
export function CardStrip({ course, scores }: { course: CourseId; scores: readonly number[] }) {
  return (
    <ol className="golf-strip" aria-label="The holes so far">
      {Array.from({ length: HOLES }, (_, hole) => {
        const par = parOf(course, hole);
        const score = scores[hole];
        return (
          <li key={hole} aria-hidden={score === undefined || undefined}>
            <span>
              <span className="hidden-text">Hole </span>
              {hole + 1}
            </span>
            {score === undefined ? <span className="golf-mark" /> : <Mark score={score} par={par} />}
          </li>
        );
      })}
    </ol>
  );
}

/** The golf words, each with its mark. */
export function Terms() {
  return (
    <dl className="golf-terms">
      {ORDER.map((term) => (
        <div key={term}>
          <dt>
            <span className={`golf-mark golf-${term}`} aria-hidden />
            {TERMS[term].name}
          </dt>
          <dd>{TERMS[term].means}</dd>
        </div>
      ))}
    </dl>
  );
}
