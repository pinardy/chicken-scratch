import { MEDALS, lineFor, timeText, type Medal, type Score } from '../../../fair/rush/run';

/** A medal on its ribbon. Each has a number as well as a colour: 1 for gold, 2 for silver, 3 for bronze. */
export function MedalIcon({ medal, size = 22 }: { medal: Medal; size?: number }) {
  return (
    <svg className={`rush-medal rush-${medal}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path className="rush-ribbon" d="M7 1.5h10l-2.6 8.2H9.6z" />
      <circle cx="12" cy="14.5" r="7.2" />
      <text x="12" y="18.1" textAnchor="middle">
        {MEDALS.indexOf(medal) + 1}
      </text>
    </svg>
  );
}

/** The times to stay under for each medal with these bosses. */
export function MedalLines({ score }: { score: Pick<Score, 'par' | 'bosses'> }) {
  return (
    <dl className="rush-lines">
      {MEDALS.map((medal) => (
        <div key={medal}>
          <dt>
            <MedalIcon medal={medal} />
            <span className="hidden-text">{medal} medal: </span>
          </dt>
          <dd>{timeText(lineFor(medal, score))}</dd>
        </div>
      ))}
    </dl>
  );
}
