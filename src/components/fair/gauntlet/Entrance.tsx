import { useEffect, useRef } from 'react';
import { LIVES, POINTS, STAGES, endOf, inkLeft, inkText, livesText, pointsOf, type Kind, type Run } from '../../../fair/gauntlet/run';
import type { GauntletBook } from '../../../fair/gauntlet/store';
import { dateText } from '../../../game/daily/calendar';
import { BackIcon } from '../../icons';
import { Steps } from './marks';

interface Props {
  book: GauntletBook;
  today: number;
  /** A run was left with something on the board, and that has just been settled. */
  lost: boolean;
  /** Go on with a run, or look at how it went if it is over. */
  onRun: (kind: Kind) => void;
  onNew: (kind: Kind) => void;
  onBack: () => void;
}

const KINDS: Array<{ kind: Kind; name: string; blurb: string }> = [
  { kind: 'daily', name: 'Today\u2019s five', blurb: 'The same five levels for everybody.' },
  { kind: 'random', name: 'Random five', blurb: 'Different levels every time.' },
];

/** Where runs begin. It is laid out as the clubhouse of ink golf is, and borrows its paper (golf.css). */
export function Entrance({ book, today, lost, onRun, onNew, onBack }: Props) {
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
        Gauntlet
      </h1>
      <p className="golf-lead">Five levels in a row, on one pot of ink and three lives.</p>
      {lost && (
        <p className="gt-news" role="status">
          You left with ink on the board, so that cost a life.
        </p>
      )}
      <div className="golf-courses">
        {KINDS.map(({ kind, name, blurb }) => {
          const run = book.runs[kind];
          // Yesterday's five are of no use to anybody today.
          const mine = run && (kind === 'random' || run.day === today) ? run : undefined;
          return (
            <section key={kind} className="golf-course" aria-labelledby={`gt-${kind}`}>
              <h2 id={`gt-${kind}`}>{name}</h2>
              <p>
                {kind === 'daily' && `${dateText(today)}. `}
                {blurb}
              </p>
              {kind === 'daily' && book.today?.day === today && book.today.best.passed > 0 && <p className="golf-record">Your best today: {pointsOf(book.today.best)} points.</p>}
              {mine && !endOf(mine) ? (
                <UnderWay run={mine} onGo={() => onRun(kind)} onNew={() => onNew(kind)} />
              ) : (
                <div className="golf-start">
                  <button className="btn btn-primary" onClick={() => onNew(kind)}>
                    {mine && kind === 'daily' ? 'Run it again' : 'Start'}
                  </button>
                  {mine && (
                    <button className="btn" onClick={() => onRun(kind)}>
                      Last result
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <section className="golf-rules" aria-labelledby="gt-rules">
        <h2 id="gt-rules">The rules</h2>
        {book.best && book.best.passed > 0 && (
          <p className="golf-record">
            Your best run: {pointsOf(book.best)} points.
          </p>
        )}
        <ul>
          <li>{STAGES} levels, easy ones first. The pot has to last for all of them.</li>
          <li>What you have drawn stays drawn: there is no undo, and no ink comes back.</li>
          <li>You have {LIVES} lives. Every attempt that fails costs one, and so does a restart.</li>
          <li>When the pot is empty, the attempt under way may still make it. After that the run is over.</li>
          <li>{POINTS} points for each level, and one for every percent of the ink that is left.</li>
        </ul>
      </section>
    </main>
  );
}

function UnderWay({ run, onGo, onNew }: { run: Run; onGo: () => void; onNew: () => void }) {
  const begun = run.passed > 0 || run.lives < LIVES;
  return (
    <>
      <div className="gt-under-way">
        <Steps passed={run.passed} of={run.levels.length} />
        <p>
          {livesText(run.lives)} and {inkText(inkLeft(run))} of ink left.
        </p>
      </div>
      <div className="golf-start">
        <button className="btn btn-primary" onClick={onGo}>
          {begun ? `Go on at level ${run.passed + 1}` : 'Start'}
        </button>
        {begun && (
          <button className="btn" onClick={onNew}>
            Start over
          </button>
        )}
      </div>
    </>
  );
}
