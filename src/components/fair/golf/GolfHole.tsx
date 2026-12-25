import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Round } from '../../../fair/golf/book';
import { COST, FINE, HOLES, TERMS, against, inkText, mostOf, parOf, parTo, scoreOf, sum, tenths, termOf, type CourseId } from '../../../fair/golf/score';
import type { Cheer } from '../../../game/cheer';
import type { Game } from '../../../game/engine';
import type { LevelDef, Result } from '../../../game/types';
import GameScreen, { type GolfRules } from '../../GameScreen';
import { PaperDialog } from '../../PaperDialog';
import { RestartIcon } from '../../icons';
import { CardStrip, Mark, ScoreCard, Terms } from './ScoreCard';

interface Props {
  course: CourseId;
  hole: number;
  level: LevelDef;
  titles: readonly string[];
  /** The round it is played in, or null for practice. Once the hen is in, that has this hole's score as its last. */
  round: Round | null;
  /** The least ink the player ever did it with. */
  least: number | null;
  onBegin: () => void;
  onGoBack: (left: boolean) => void;
  onHoleOut: (ink: number) => void;
  onGiveUp: () => void;
  onNext?: () => void;
  onBack: () => void;
}

/** What came of a hole. */
interface Outcome {
  ink: number;
  fines: number;
  score: number;
  /** The least it had been done with before. */
  before: number | null;
}

/** One hole of ink golf, played in the real game. */
export function GolfHole({ course, hole, level, titles, round, least, onBegin, onGoBack, onHoleOut, onGiveUp, onNext, onBack }: Props) {
  const par = parOf(course, hole);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [card, setCard] = useState(false);
  const cardButton = useRef<HTMLButtonElement>(null);
  /** The card is there to be read, so that gets the focus, not the button that gives up. */
  const reading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (card) reading.current?.focus();
  }, [card]);
  const playing = round !== null && round.scores.length === hole;
  const fines = playing ? round.fines : 0;

  // By way of a ref, as the board starts over whenever it gets another callback.
  const now = useRef({ fines, least });
  useEffect(() => {
    now.current = { fines, least };
  });
  const solved = useCallback(
    (_id: string, _result: Result, game: Game) => {
      const { fines, least } = now.current;
      const ink = tenths(game.bonus!.ink);
      setOutcome({ ink, fines, score: scoreOf(ink, fines, par), before: least });
      onHoleOut(ink);
    },
    [par, onHoleOut],
  );

  const stats = (spent: Ref<HTMLSpanElement>): ReactNode => {
    // What the win made of it, once there is one: by then the round has moved on.
    const back = round && outcome ? outcome.fines : fines;
    const scores = round?.scores ?? [];
    return (
      <dl className="stats golf-stats">
        <div>
          <dt>Ink</dt>
          <dd>
            <span ref={spent} data-plus={(back * FINE) / 10} data-most={round ? mostOf(par) / 10 : undefined} />
          </dd>
          <dd className="par">
            par {inkText(par)}
            {back > 0 && <>, penalty {inkText(back * FINE)}</>}
          </dd>
        </div>
        {round ? (
          <>
            <div>
              <dt>Round</dt>
              <dd>{scores.length ? inkText(sum(scores)) : '\u2013'}</dd>
              <dd className="par">{scores.length ? against(sum(scores), parTo(course, scores.length)) : 'first hole'}</dd>
            </div>
            <div className="golf-more">
              <dt className="hidden-text">Score card</dt>
              <dd>
                <button className="btn" ref={cardButton} onClick={() => setCard(true)} aria-haspopup="dialog">
                  Card
                </button>
              </dd>
            </div>
          </>
        ) : (
          <div className="stat-best">
            <dt>Best</dt>
            <dd>{least === null ? <span className="dash">Not done</span> : inkText(least)}</dd>
            <dd className="par">{least === null ? '\u00a0' : TERMS[termOf(least, par)].name}</dd>
          </div>
        )}
      </dl>
    );
  };

  const golf: GolfRules = {
    stats,
    card: ({ extras, cheering, restart }) =>
      outcome && (
        <HoleResult
          course={course}
          hole={hole}
          par={par}
          outcome={outcome}
          round={round}
          extras={extras}
          cheering={cheering}
          onRestart={restart}
          onNext={onNext}
          onBack={onBack}
        />
      ),
    cheer: outcome && cheerOf(outcome.score, par),
    price: round ? COST : undefined,
    final: round !== null,
    shows: round === null,
    onBegin,
    onGoBack,
  };

  const label = `${round ? 'Hole' : 'Practice'} ${hole + 1}`;

  return (
    <>
      <GameScreen level={level} custom={{ label, back: 'Ink golf', golf }} onBack={onBack} onSolved={solved} onNext={outcome ? onNext : undefined} reward={null} />
      {card && round && (
        <PaperDialog title="Score card" className="golf-paper" from={cardButton} onClose={() => setCard(false)}>
          <div className="golf-reading" ref={reading} tabIndex={-1}>
            <ScoreCard course={course} titles={titles} scores={round.scores} />
          </div>
          <details>
            <summary>What the marks mean</summary>
            <Terms />
          </details>
          {playing && (
            <button type="button" className="btn" onClick={onGiveUp}>
              Give up this hole for {inkText(mostOf(par))}
            </button>
          )}
        </PaperDialog>
      )}
    </>
  );
}

function cheerOf(score: number, par: number): Cheer {
  const term = termOf(score, par);
  if (term === 'bogey' || term === 'double') return null;
  return term === 'par' ? 'puff' : 'burst';
}

interface ResultProps {
  course: CourseId;
  hole: number;
  par: number;
  outcome: Outcome;
  round: Round | null;
  extras: ReactNode;
  cheering: boolean;
  onRestart: () => void;
  onNext?: () => void;
  onBack: () => void;
}

/** Shown over the board once the hen is in the nest. */
function HoleResult({ course, hole, par, outcome, round, extras, cheering, onRestart, onNext, onBack }: ResultProps) {
  const { ink, fines, score, before } = outcome;
  const { scores } = round ?? { scores: [] };
  const last = hole === HOLES - 1;
  return (
    <div className="sheet golf-sheet" data-cheering={cheering || undefined} role="dialog" aria-label="In the nest" aria-describedby="golf-result">
      <div id="golf-result">
        <span className="golf-big pop" aria-hidden>
          <Mark score={score} par={par} />
        </span>
        <h2>{TERMS[termOf(score, par)].name}</h2>
        <p className="golf-line">
          <strong>{inkText(score)}</strong>, par {inkText(par)}
        </p>
        {round && fines > 0 && (
          <p className="golf-small">
            {ink + fines * FINE > score ? 'The most a hole can cost.' : `${inkText(ink)} of ink and ${inkText(fines * FINE)} penalty.`}
          </p>
        )}
        {round ? (
          <p className="golf-small">
            After {scores.length} {scores.length === 1 ? 'hole' : 'holes'}: {inkText(sum(scores))}, {against(sum(scores), parTo(course, scores.length))}
          </p>
        ) : (
          <p className="golf-small">{before === null || score < before ? 'The least you ever did it with.' : `Your best is ${inkText(before)}.`}</p>
        )}
      </div>
      {round && <CardStrip course={course} scores={scores} />}
      <div className="sheet-extras">{extras}</div>
      <div className="sheet-actions">
        {!round && (
          <button className="btn" onClick={onRestart}>
            <RestartIcon />
            Again
          </button>
        )}
        <button className="btn btn-primary" onClick={onNext ?? onBack} autoFocus>
          {round && last ? 'See your card' : onNext ? 'Next hole' : 'Ink golf'}
        </button>
      </div>
    </div>
  );
}
