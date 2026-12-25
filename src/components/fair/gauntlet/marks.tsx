import { LIVES, livesText } from '../../../fair/gauntlet/run';

/** The lives, as hearts. One that is gone is an outline with a crack in it. */
export function Lives({ left, size = 20 }: { left: number; size?: number }) {
  return (
    <span className="gt-lives" role="img" aria-label={`${livesText(left)} left`}>
      {Array.from({ length: LIVES }, (_, i) => (
        <svg key={i} className={i < left ? 'gt-heart' : 'gt-heart gt-heart-gone'} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path d="M12 20.8 3.9 12.6a5.1 5.1 0 0 1 0-7.2 5 5 0 0 1 7.1 0l1 1 1-1a5 5 0 0 1 7.1 0 5.1 5.1 0 0 1 0 7.2z" />
          {i >= left && <path className="gt-crack" d="m12 6.6-2 3.6 3.6 2.4-2 4" />}
        </svg>
      ))}
    </span>
  );
}

/** The levels of a run as a row of steps: a tick for each that is passed, and a number for the rest. */
export function Steps({ passed, of }: { passed: number; of: number }) {
  return (
    <span className="gt-steps" role="img" aria-label={`${passed} of ${of} levels passed`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < passed ? 'gt-step gt-step-done' : 'gt-step'} aria-hidden>
          {i < passed ? '\u2713' : i + 1}
        </span>
      ))}
    </span>
  );
}
