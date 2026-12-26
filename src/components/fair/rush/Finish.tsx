import { useEffect, useRef } from 'react';
import { levelAt, parOf, rowOf } from '../../../fair/rush/draw';
import { beats, bossesText, medalOf, scoreOf, slipsOf, slipsText, splitOf, timeText, type Run, type Score } from '../../../fair/rush/run';
import { runText } from '../../../fair/rush/share';
import { dateText } from '../../../game/daily/calendar';
import { HenPicture, useOutfit } from '../../Hen';
import { ShareIcon } from '../../editor/icons';
import { BackIcon } from '../../icons';
import { useShareText } from '../useShareText';
import { MedalIcon, MedalLines } from './marks';

interface Props {
  run: Run;
  /** The best there has been with the same bosses, this run included: today's, or the best full rush. */
  best: Score | undefined;
  onNew: () => void;
  onBack: () => void;
}

/** How a run went, once it is over. */
export function Finish({ run, best, onNew, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const outfit = useOutfit();
  const { share, said } = useShareText(() => runText(run));
  const score = scoreOf(run, parOf(run.bosses));
  const medal = medalOf(score);
  const count = run.bosses.length;
  const which = run.day === null ? 'full rush' : 'time today';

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
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Boss rush (Esc)">
        <BackIcon />
        Boss rush
      </button>
      <section className="golf-final" aria-labelledby="rush-final">
        <HenPicture className="golf-hen" outfit={outfit} size={64} />
        <h1 id="rush-final" ref={heading} tabIndex={-1}>
          {timeText(score.time)}
          <small>
            {bossesText(count)}, {slipsText(slipsOf(run))}
          </small>
        </h1>
        <p className="rush-prize">
          {medal && <MedalIcon medal={medal} size={30} />}
          {medal ? `A ${medal} medal!` : 'No medal this time.'}
        </p>
        <p>{run.day === null ? 'Every boss you had beaten, in the order of the barn.' : `The bosses of ${dateText(run.day)}.`}</p>
        <MedalLines score={score} />
        <p className="golf-record">
          {best && beats(best, score) ? `Your best ${which} is ${best.bosses === count ? '' : `${bossesText(best.bosses)} in `}${timeText(best.time)}.` : `Your best ${which} yet!`}
        </p>
        <ol className="gt-levels">
          {run.bosses.map((id, i) => {
            const slips = run.slips[i];
            return (
              <li key={id} className={slips ? 'gt-failed' : 'gt-passed'}>
                <span className="gt-sign" aria-hidden>
                  {slips ? `+${slips}` : '\u2713'}
                </span>
                <span className="gt-title">
                  {levelAt(run, i).title}
                  <small>{rowOf(levelAt(run, i))}</small>
                  <span className="hidden-text">, {slips ? `after ${slipsText(slips)}` : 'at the first go'}</span>
                </span>
                <span>{timeText(splitOf(run, i))}</span>
              </li>
            );
          })}
        </ol>
        <div className="golf-start">
          <button className="btn" onClick={share}>
            <ShareIcon />
            Share
          </button>
          <button className="btn btn-primary" onClick={onNew}>
            Again
          </button>
        </div>
        <p role="status">{said}</p>
      </section>
    </main>
  );
}
