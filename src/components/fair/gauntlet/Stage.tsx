import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { aboutOf, levelAt, playable, rowOf } from '../../../fair/gauntlet/draw';
import { endIfLost, endOf, inkLeft, inkText, livesText, lose, pass, spend, tenths, type Run } from '../../../fair/gauntlet/run';
import type { Game } from '../../../game/engine';
import type { LevelDef, Result } from '../../../game/types';
import type { Attempt } from '../../../game/undo';
import GameScreen, { type GauntletRules } from '../../GameScreen';
import { PaperDialog } from '../../PaperDialog';
import { PinStat } from '../../PinStat';
import { RestartIcon } from '../../icons';
import { Lives, Steps } from './marks';

interface Props {
  /** The run as it stands. Once this level is passed, that is one level further than `at`. */
  run: Run;
  at: number;
  /** Something to say in place of the level's opening line. */
  news?: string;
  onChange: (move: (run: Run) => Run) => void;
  /** On to the next level, or to how the run went if it is over. */
  onNext: () => void;
  onBack: () => void;
}

/** What to ask before going through with something that can't be taken back. */
type Question = 'leave' | 'end';

/** What an attempt has taken from the pot, in tenths of a metre. By what the gauge says, so that the two agree. */
function takenBy(attempt: Attempt): number {
  const held = tenths(attempt.level.inkLimit!);
  const ink = attempt.inputs.reduce((sum, input) => sum + (input.type === 'shape' ? input.cost : 0), 0);
  return held - Math.max(0, tenths(held / 10 - ink));
}

function settled({ inkOut, slings }: Attempt): string {
  if (slings?.loaded) return `Everything has settled. Pull the slingshot${inkOut ? '' : ', draw another shape'}, or restart and lose a life.`;
  if (inkOut) return 'Everything has settled, and the pot is empty. Restart to see how you did.';
  return 'Everything has settled. Draw another shape, or restart and lose a life.';
}

/** One level of a run, played in the real game. */
export function Stage({ run, at, news, onChange, onNext, onBack }: Props) {
  const [level, setLevel] = useState(() => playable(run, news));
  const [asking, setAsking] = useState<Question | null>(null);
  const [said, setSaid] = useState('');
  /** Whatever had the focus when the question came up. */
  const asked = useRef<HTMLElement | null>(null);
  /** The question itself gets it, not the button that goes through with it. */
  const question = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (asking) question.current?.focus();
  }, [asking]);
  /** The attempt whose fate has been written down. */
  const done = useRef<Game | null>(null);
  // By way of a ref, as the board starts over whenever it gets another callback.
  const now = useRef(run);
  useEffect(() => {
    now.current = run;
  });

  const change = useCallback(
    (move: (run: Run) => Run) => {
      now.current = move(now.current);
      onChange(move);
    },
    [onChange],
  );

  const onMove = useCallback(
    (attempt: Attempt) => {
      if (attempt.status === 'won' || !attempt.inputs.length || done.current === attempt) return;
      const ink = takenBy(attempt);
      change((r) => spend(r, ink));
      if (attempt.status !== 'lost') return;
      done.current = attempt;
      change(lose);
    },
    [change],
  );

  const onSolved = useCallback(
    (_id: string, _result: Result, game: Game) => {
      if (done.current === game) return;
      done.current = game;
      const ink = takenBy(game as Attempt);
      change((r) => pass(spend(r, ink)));
    },
    [change],
  );

  const ask = useCallback((what: Question) => {
    asked.current = document.activeElement as HTMLElement | null;
    setAsking(what);
  }, []);

  const startOver = useCallback((): LevelDef => {
    const next = playable(now.current);
    setLevel(next);
    return next;
  }, []);

  const onAgain = useCallback(
    (attempt: Attempt): LevelDef | null => {
      onMove(attempt);
      const { trying } = now.current;
      if (trying !== null) {
        if (endIfLost(now.current)) {
          ask('end');
          return null;
        }
        done.current = attempt;
        change(lose);
        const { lives } = now.current;
        // The same words twice over would not be read out again, but the number is never the same.
        setSaid(`That cost a life. You have ${livesText(lives)} and ${inkText(inkLeft(now.current))} of ink left.`);
      } else if (endOf(now.current)) {
        onNext();
        return null;
      }
      return startOver();
    },
    [onMove, ask, change, onNext, startOver],
  );

  const leave = useCallback(() => {
    if (now.current.trying === null) onBack();
    else ask('leave');
  }, [ask, onBack]);

  const last = endIfLost(run) !== null;
  const over = endOf(run);
  const left = `${livesText(run.lives)} and ${inkText(inkLeft(run))} of ink left`;

  const rules: GauntletRules = {
    pot: run.pot / 10,
    onMove,
    onAgain,
    settled,
    last,
    price: last ? 'ends the run' : 'costs a life',
    cheer: run.passed >= run.levels.length ? 'burst' : 'puff',
    stats: (_spent, pinsLeft) => (
      <dl className="stats gt-stats">
        <div>
          <dt>Lives</dt>
          <dd>
            <Lives left={run.lives} />
          </dd>
        </div>
        <PinStat pins={level.pins} left={pinsLeft} />
        <div className="stat-best">
          <dt>Passed</dt>
          <dd>
            <Steps passed={run.passed} of={run.levels.length} />
          </dd>
        </div>
      </dl>
    ),
    lost: (message, restart) => (
      <div className="sheet gt-sheet" role="alertdialog" aria-label="Attempt over" aria-describedby="gt-lost">
        <div id="gt-lost">
          <h2>{message}</h2>
          <p>{over === 'lives' ? 'That was your last life.' : over === 'ink' ? 'And there is no ink left for another try.' : `That cost a life. You have ${left}.`}</p>
        </div>
        <Lives left={run.lives} size={30} />
        <div className="sheet-actions">
          <button className="btn btn-primary" onClick={restart} autoFocus>
            {over ? (
              'See how you did'
            ) : (
              <>
                <RestartIcon />
                Try again
              </>
            )}
          </button>
        </div>
      </div>
    ),
    card: ({ extras, cheering }) => <PassedCard run={run} at={at} extras={extras} cheering={cheering} onNext={onNext} />,
  };

  return (
    <>
      <GameScreen level={level} custom={{ label: `Level ${at + 1} of ${run.levels.length}`, back: 'Gauntlet', gauntlet: rules }} onBack={leave} onSolved={onSolved} onNext={onNext} reward={null} />
      <p className="hidden-text" role="status">
        {said}
      </p>
      {asking && (
        <PaperDialog title={asking === 'leave' ? 'Leave the board?' : 'End the run?'} className="gt-paper" from={asked} onClose={() => setAsking(null)}>
          <p ref={question} tabIndex={-1}>
            {asking === 'leave' ? 'What you have drawn will be lost, and that costs a life. ' : ''}
            {last && (run.lives === 1 ? 'This is your last life.' : 'There is not enough ink left for another try.')}
            {asking === 'leave' && last && ' The run ends here if you go.'}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              change(lose);
              if (asking === 'leave') onBack();
              else onNext();
            }}
          >
            {asking === 'leave' ? 'Leave' : 'End the run'}
          </button>
        </PaperDialog>
      )}
    </>
  );
}

/** Shown over the board when a level is passed: how the run stands, and what comes next. */
function PassedCard({ run, at, extras, cheering, onNext }: { run: Run; at: number; extras: ReactNode; cheering: boolean; onNext: () => void }) {
  const over = endOf(run);
  const count = run.levels.length;
  const next = over ? null : levelAt(run, run.passed);
  const row = next && rowOf(next);
  return (
    <div className="sheet gt-sheet" data-cheering={cheering || undefined} role="dialog" aria-label="Level passed" aria-describedby="gt-passed">
      <div id="gt-passed">
        <h2>{over === 'passed' ? `All ${count} passed` : `${at + 1} of ${count} passed`}</h2>
        <p>
          {over === 'ink'
            ? `This one took ${inkText(run.used[at])}, and that was the last of the ink.`
            : `This one took ${inkText(run.used[at])}. You have ${livesText(run.lives)} and ${inkText(inkLeft(run))} left.`}
        </p>
        {next && (
          <p className="gt-next">
            <span>
              Next: {next.chapter && `${row!.label}, `}
              {next.difficulty}
            </span>
            <strong>{next.title}</strong>
            {aboutOf(next)}
          </p>
        )}
      </div>
      <div className="sheet-extras">{extras}</div>
      <div className="sheet-actions">
        <button className="btn btn-primary" onClick={onNext} autoFocus>
          {over ? 'See how you did' : 'Next level'}
        </button>
      </div>
    </div>
  );
}
