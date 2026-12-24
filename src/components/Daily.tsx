import type { RefObject } from 'react';
import { dateText, numberText, streakOf, weekTo, weekdayText, type DailyLog } from '../game/daily/calendar';
import { rowOf } from '../game/daily/rows';
import { nameOf } from '../game/daily/twist';
import { Stars } from './icons';

/** Which puzzle to open. Yesterday's is there for those who missed it, just for fun. */
export type DailyPick = 'today' | 'yesterday';

const inARow = (n: number) => `${n} days in a row`;

/** The last seven days as a row of eggs. The days that were missed are only empty, never crossed out. */
export function DailyWeek({ log, today }: { log: DailyLog; today: number }) {
  const week = weekTo(log, today);
  return (
    <span className="daily-week" role="img" aria-label={`Solved on ${week.filter((d) => d.done).length} of the last seven days`}>
      {week.map(({ day, done }) => (
        <span key={day} className={`daily-day${done ? ' daily-done' : ''}${day === today ? ' daily-today' : ''}`}>
          {weekdayText(day)[0]}
          <svg viewBox="0 0 20 24" aria-hidden>
            <path d="M10 2c4 0 7.5 6 7.5 11a7.5 7.5 0 0 1-15 0C2.5 8 6 2 10 2z" />
            {done && <path className="daily-tick" d="m6.3 13 2.6 2.9 4.8-5.6" />}
          </svg>
        </span>
      ))}
    </span>
  );
}

interface SignProps {
  log: DailyLog;
  today: number;
  button: RefObject<HTMLButtonElement | null>;
  onPlay: (pick: DailyPick) => void;
}

/** The sign on the barn for today's puzzle. */
export function DailySign({ log, today, button, onPlay }: SignProps) {
  const best = log.days[today];
  const streak = streakOf(log, today);
  const isNew = Object.keys(log.days).length === 0;
  return (
    <div className="daily-post">
      <button className="henhouse-sign daily-sign" ref={button} onClick={() => onPlay('today')}>
        <span className="daily-leaf" aria-hidden>
          <span>{weekdayText(today)}</span>
          <b>{numberText(today)}</b>
        </span>
        <span className="henhouse-sign-text">
          <strong>Daily puzzle</strong>
          <span>{nameOf(rowOf(today).twist)}</span>
          {best ? (
            <span className="daily-state">
              Solved <span className="hidden-text">with {best.stars} of 3 stars</span>
              <Stars count={best.stars} size={14} />
            </span>
          ) : (
            isNew && <span>One a day, the same for everyone</span>
          )}
          {streak > 1 && <span>{inARow(streak)}</span>}
          {!isNew && <DailyWeek log={log} today={today} />}
        </span>
      </button>
      {best && !log.days[today - 1] && (
        <button className="daily-yesterday" onClick={() => onPlay('yesterday')}>
          Play yesterday’s too, just for fun
        </button>
      )}
    </div>
  );
}

/** On the win card: what the win did for the streak, and when there is more. */
export function DailyNote({ log, day, today, late }: { log: DailyLog; day: number; today: number; late: boolean }) {
  // Past midnight, the streak that this win belongs to is the one up to its own day.
  const streak = streakOf(log, day);
  return (
    <div className="daily-note">
      <p>
        <strong>{day < today && !log.days[today] ? 'Today’s puzzle is waiting in the barn' : 'Come back tomorrow'}</strong>
        {late
          ? 'That one was just for fun.'
          : streak > 1
            ? `${inARow(streak)}${log.longest > streak ? `. Your longest is ${log.longest}` : ', your longest yet'}.`
            : `That was the puzzle for ${dateText(day)}. There is a new one every day.`}
      </p>
      <DailyWeek log={log} today={day} />
    </div>
  );
}
