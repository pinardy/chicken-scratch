import { useEffect, useRef } from 'react';
import { levelAt } from '../../../fair/gauntlet/draw';
import { beats, endOf, fateOf, inkText, pointsOf, scoreOf, type Run, type Score } from '../../../fair/gauntlet/run';
import { leftText, runText } from '../../../fair/gauntlet/share';
import { dateText } from '../../../game/daily/calendar';
import { HenPicture, useOutfit } from '../../Hen';
import { ShareIcon } from '../../editor/icons';
import { BackIcon } from '../../icons';
import { useShareText } from '../useShareText';

interface Props {
  run: Run;
  best: Score | null;
  onNew: () => void;
  onBack: () => void;
}

const FATES = {
  passed: { sign: '\u2713', told: 'passed' },
  failed: { sign: '\u00d7', told: 'not passed' },
  unseen: { sign: null, told: 'not played' },
};
const ENDS = { passed: 'You made it all the way through.', lives: 'You ran out of lives.', ink: 'You ran out of ink.' };

/** How a run went, once it is over. */
export function Finish({ run, best, onNew, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const outfit = useOutfit();
  const { share, said } = useShareText(() => runText(run));
  const score = scoreOf(run);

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
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Gauntlet (Esc)">
        <BackIcon />
        Gauntlet
      </button>
      <section className="golf-final" aria-labelledby="gt-final">
        <HenPicture className="golf-hen" outfit={outfit} size={64} />
        <h1 id="gt-final" ref={heading} tabIndex={-1}>
          {pointsOf(score)} points
          <small>
            {score.passed} of {run.levels.length} levels
          </small>
        </h1>
        <p>
          {run.day !== null && `The five of ${dateText(run.day)}. `}
          {ENDS[endOf(run) ?? 'lives']} {leftText(run).replace(/^./, (c) => c.toUpperCase())}.
        </p>
        {score.passed > 0 && <p className="golf-record">{best && beats(best, score) ? `Your best run is ${pointsOf(best)} points.` : 'Your best run yet!'}</p>}
        <ol className="gt-levels">
          {run.levels.map((id, i) => {
            const fate = fateOf(run, i);
            const { sign, told } = FATES[fate];
            return (
              <li key={id} className={`gt-${fate}`}>
                <span className="gt-sign" aria-hidden>
                  {sign ?? i + 1}
                </span>
                <span className="gt-title">
                  {levelAt(run, i).title}
                  <small>{levelAt(run, i).difficulty}</small>
                  <span className="hidden-text">, {told}</span>
                </span>
                <span>{fate === 'unseen' ? '\u2013' : inkText(run.used[i])}</span>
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
            {run.day === null ? 'Again, five new ones' : 'Again'}
          </button>
        </div>
        <p role="status">{said}</p>
      </section>
    </main>
  );
}
