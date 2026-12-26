import { useEffect, useRef, useState } from 'react';
import { resultText, scoreText, waits } from '../../../fair/rush/best';
import { BOSSES, bossOf, fullRun, opens, parOf, shortRun } from '../../../fair/rush/draw';
import { COST, OPENS_AT, OVER, SHORT, beaten, bossesText, isOver, slipsOf, slipsText, timeText, totalOf, type Kind, type Run } from '../../../fair/rush/run';
import type { RushBook } from '../../../fair/rush/store';
import { dateText } from '../../../game/daily/calendar';
import type { LevelDef } from '../../../game/types';
import { PaperDialog } from '../../PaperDialog';
import { BackIcon } from '../../icons';
import { MedalLines } from './marks';

interface Props {
  book: RushBook;
  today: number;
  /** The bosses that are beaten in the barn. */
  mine: readonly LevelDef[];
  /** A run was left while the clock ran, and that has just been settled. */
  left: boolean;
  /** Go on with a run, or look at how it went if it is over. */
  onRun: (kind: Kind) => void;
  onNew: (kind: Kind) => void;
  onGiveUp: (kind: Kind) => void;
  onBack: () => void;
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const inWords = (n: number) => NUMBERS[n] ?? String(n);

/** Where runs begin. It is laid out as the gauntlet's entrance is, on the paper of ink golf's clubhouse (golf.css). */
export function Entrance({ book, today, mine, left, onRun, onNew, onGiveUp, onBack }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  /** The run that is about to be given up, once the player has said so again. */
  const [asking, setAsking] = useState<Kind | null>(null);
  const asked = useRef<HTMLElement | null>(null);
  /** The question itself gets the focus, not the button that goes through with it. */
  const question = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (asking) question.current?.focus();
  }, [asking]);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const open = opens('short', mine);
  const kinds: Array<{ kind: Kind; name: string; blurb: string; fresh: Run }> = [
    {
      kind: 'short',
      name: `Today\u2019s ${inWords(Math.min(SHORT, Math.max(OPENS_AT, mine.length)))}`,
      blurb: `${dateText(today)}. The same bosses for everybody who has beaten them.`,
      fresh: shortRun(today, mine),
    },
    { kind: 'full', name: 'Full rush', blurb: `Every boss you have beaten, in the order of the barn: ${mine.length === BOSSES.length ? `all ${mine.length} of them` : `${mine.length} of them so far`}.`, fresh: fullRun(mine) },
  ];
  const waiting = asking && book.runs[asking];

  return (
    <main className="select fair golf-house">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Fairground (Esc)">
        <BackIcon />
        Fairground
      </button>
      <h1 className="wordmark" ref={heading} tabIndex={-1}>
        Boss rush
      </h1>
      <p className="golf-lead">The bosses you have beaten, one after another, against the clock.</p>
      {left && (
        <p className="gt-news" role="status">
          You left while the clock was running, so that cost {COST}.
        </p>
      )}
      {!open && (
        <p className="gt-news rush-closed">
          The booth opens with {inWords(OPENS_AT)} beaten bosses, and you have {inWords(mine.length)}. A boss is the last level of a row in the barn.
        </p>
      )}
      {open && (
        <div className="golf-courses">
          {kinds.map(({ kind, name, blurb, fresh }) => {
            const run = book.runs[kind];
            const under = waits(run, today) ? run : undefined;
            // Yesterday's result is of no use to anybody today.
            const last = run && isOver(run) && (run.day === null || run.day === today);
            const best = kind === 'short' ? (book.today?.day === today ? book.today.best : undefined) : book.best.full;
            const bosses = (under ?? fresh).bosses;
            return (
              <section key={kind} className="golf-course" aria-labelledby={`rush-${kind}`}>
                <h2 id={`rush-${kind}`}>{name}</h2>
                <p>{blurb}</p>
                {!opens(kind, mine) && !under ? (
                  <p className="golf-record">
                    Opens with {inWords(SHORT + 1)} beaten bosses. Until then it would be today&rsquo;s all over again.
                  </p>
                ) : (
                  <>
                    {kind === 'short' && (
                      <ol className="rush-bosses">
                        {bosses.map((id) => (
                          <li key={id}>{bossOf(id)!.title}</li>
                        ))}
                      </ol>
                    )}
                    <MedalLines score={{ par: parOf(bosses), bosses: bosses.length }} />
                    {best && (
                      <p className="golf-record">
                        Your best{kind === 'short' ? ` today: ${resultText(best)}` : `: ${scoreText(best)}`}.
                      </p>
                    )}
                    {under ? (
                      <>
                        <p className="gt-under-way">
                          Boss {beaten(under) + 1} of {under.bosses.length} is up. {timeText(totalOf(under))} on the clock, {slipsText(slipsOf(under))}.
                        </p>
                        <div className="golf-start">
                          <button className="btn btn-primary" onClick={() => onRun(kind)}>
                            Go on at boss {beaten(under) + 1}
                          </button>
                          <button
                            className="btn"
                            onClick={(e) => {
                              asked.current = e.currentTarget;
                              setAsking(kind);
                            }}
                          >
                            Give up the run
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="golf-start">
                        <button className="btn btn-primary" onClick={() => onNew(kind)}>
                          {last ? 'Run it again' : 'Start'}
                        </button>
                        {last && (
                          <button className="btn" onClick={() => onRun(kind)}>
                            Last result
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
      <section className="golf-rules" aria-labelledby="rush-rules">
        <h2 id="rush-rules">The rules</h2>
        <ul>
          <li>The clock is the score. It runs from your first shape to the win, on every boss, and it waits while you look a board over.</li>
          <li>
            An attempt that fails costs {COST}, and so does a restart once the clock is running. Nothing ends the run but you.
          </li>
          <li>What you have drawn stays drawn: there is no undo, and no hint. On a tall board, going back to a flag costs {COST} as well.</li>
          <li>The run is kept after every boss, so a long one can be put down and gone on with later.</li>
          <li>
            Gold is for the time targets of the bosses added up. Silver allows {OVER.silver / 10} seconds more for each boss, bronze {OVER.bronze / 10}.
          </li>
        </ul>
      </section>
      {waiting && (
        <PaperDialog title="Give up the run?" className="gt-paper" from={asked} onClose={() => setAsking(null)}>
          <p ref={question} tabIndex={-1}>
            You have beaten {beaten(waiting)} of {bossesText(waiting.bosses.length)}, with {timeText(totalOf(waiting))} on the clock. A run that is given up counts for nothing.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onGiveUp(asking);
              setAsking(null);
              heading.current?.focus({ preventScroll: true });
            }}
          >
            Give it up
          </button>
        </PaperDialog>
      )}
    </main>
  );
}
