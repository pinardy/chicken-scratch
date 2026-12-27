import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { levelAt, parOf, playable, rowOf } from '../../../fair/rush/draw';
import { COST, beaten, begin, isOver, pass, slip, slipsOf, slipsText, splitOf, tenths, timeText, totalOf, type Run } from '../../../fair/rush/run';
import type { Game } from '../../../game/engine';
import type { LevelDef, Result } from '../../../game/types';
import type { Attempt } from '../../../game/undo';
import GameScreen, { type GauntletRules } from '../../GameScreen';
import { PaperDialog } from '../../PaperDialog';
import { PinStat } from '../../PinStat';
import { FlagIcon, RestartIcon } from '../../icons';

interface Props {
  /** The run as it stands. Once this boss is beaten, that is one boss further than `at`. */
  run: Run;
  at: number;
  /** Something to say in place of the boss's opening line. */
  news?: string;
  onChange: (move: (run: Run) => Run) => void;
  /** On to the next boss, or to how the run went if it is over. */
  onNext: () => void;
  onBack: () => void;
}

function settled({ inkOut, slings, eraser, knife, drawn, flags }: Attempt): string {
  const still = 'Everything has settled.';
  if (flags?.reached) return `${still} ${inkOut ? 'Restart' : 'Draw another shape, restart'} or go back to the flag. Going back costs ${COST}.`;
  if (slings?.loaded) return `${still} Pull the slingshot${inkOut ? '' : ', draw another shape'}, or restart for ${COST}.`;
  if (knife?.left && drawn.some((d) => !d.gone)) return `${still} Cut through something${inkOut ? '' : ', draw another shape'}, or restart for ${COST}.`;
  if (eraser?.left && drawn.some((d) => !d.gone)) return `${still} Tap a shape to rub it out${inkOut ? '' : ', draw another'}, or restart for ${COST}.`;
  if (inkOut) return `${still} The ink is gone, so restart. That costs ${COST}.`;
  return `${still} Draw another shape, or restart for ${COST}.`;
}

/** One boss of a run, played in the real game. */
export function Stage({ run, at, news, onChange, onNext, onBack }: Props) {
  const [level, setLevel] = useState(() => playable(run, news));
  const [asking, setAsking] = useState(false);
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

  /** The attempt under way is given up, if there is anything to give up. */
  const giveUp = useCallback(() => {
    if (!now.current.trying) return;
    change(slip);
    // The same words twice over would not be read out again, but the time is never the same.
    setSaid(`That is ${COST} on the clock, which stands at ${timeText(totalOf(now.current))}.`);
  }, [change]);

  const onMove = useCallback(
    (attempt: Attempt) => {
      // The clock starts with the first shape, or with Let go. Until then there is nothing to lose.
      if (attempt.status === 'won' || attempt.status === 'ready' || done.current === attempt) return;
      change(begin);
      if (attempt.status !== 'lost') return;
      done.current = attempt;
      change(slip);
    },
    [change],
  );

  const onSolved = useCallback(
    (_id: string, result: Result, game: Game) => {
      if (done.current === game || beaten(now.current) !== at) return;
      done.current = game;
      change((r) => pass(r, tenths(result.time)));
    },
    [change, at],
  );

  const onAgain = useCallback(
    (attempt: Attempt): LevelDef => {
      onMove(attempt);
      done.current = attempt;
      giveUp();
      const next = playable(now.current);
      setLevel(next);
      return next;
    },
    [onMove, giveUp],
  );

  /** Back to a flag from an attempt that was still going: the part since then is given up. A lost one has had its price. */
  const onFlag = useCallback(
    (attempt: Attempt) => {
      done.current = attempt;
      giveUp();
    },
    [giveUp],
  );

  const leave = useCallback(() => {
    if (!now.current.trying) return onBack();
    asked.current = document.activeElement as HTMLElement | null;
    setAsking(true);
  }, [onBack]);

  const count = run.bosses.length;
  const total = totalOf(run);
  const slips = slipsOf(run);

  const rules: GauntletRules = {
    onMove,
    onAgain,
    onFlag: level.checkpoints ? onFlag : undefined,
    noHint: true,
    settled,
    last: false,
    price: run.trying ? `costs ${COST}` : '',
    cheer: isOver(run) ? 'burst' : 'puff',
    stats: (_spent, pinsLeft, { time, eraser }) => (
      <dl className="stats rush-stats">
        <div>
          <dt>This boss</dt>
          <dd ref={time}>0.0 s</dd>
          <dd className="par">gold pace {level.par.time} s</dd>
        </div>
        <PinStat pins={level.pins} left={pinsLeft} />
        {eraser}
        <div className="stat-best">
          <dt>Run so far</dt>
          <dd>{timeText(total)}</dd>
          <dd className="par">{slipsText(slips)}</dd>
        </div>
      </dl>
    ),
    lost: (message, restart, toFlag) => (
      <div className="sheet gt-sheet" role="alertdialog" aria-label="Attempt over" aria-describedby="rush-lost">
        <div id="rush-lost">
          <h2>{message}</h2>
          <p>
            That is {COST} on the clock, which stands at {timeText(total)}.
          </p>
        </div>
        <div className="sheet-actions">
          {toFlag && (
            <button className="btn" onClick={toFlag}>
              <FlagIcon />
              Last flag
            </button>
          )}
          <button className="btn btn-primary" onClick={restart} autoFocus>
            <RestartIcon />
            Try again
          </button>
        </div>
      </div>
    ),
    card: ({ extras, cheering }) => <BeatenCard run={run} at={at} extras={extras} cheering={cheering} onNext={onNext} />,
  };

  return (
    <>
      <GameScreen level={level} custom={{ label: `Boss ${at + 1} of ${count}`, back: 'Boss rush', gauntlet: rules }} onBack={leave} onSolved={onSolved} onNext={onNext} reward={null} />
      <p className="hidden-text" role="status">
        {said}
      </p>
      {asking && (
        <PaperDialog title="Leave the board?" className="gt-paper" from={asked} onClose={() => setAsking(false)}>
          <p ref={question} tabIndex={-1}>
            The clock is running, so leaving now costs {COST}. The run is kept, and you can go on with it whenever you like.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              change(slip);
              onBack();
            }}
          >
            Leave
          </button>
        </PaperDialog>
      )}
    </>
  );
}

/** Shown over the board when a boss is beaten: the split, the clock, and who comes next. */
function BeatenCard({ run, at, extras, cheering, onNext }: { run: Run; at: number; extras: ReactNode; cheering: boolean; onNext: () => void }) {
  const over = isOver(run);
  const count = run.bosses.length;
  const next = over ? null : levelAt(run, beaten(run));
  const slips = run.slips[at];
  /** How the clock stands against the time targets of the bosses beaten so far. */
  const ahead = parOf(run.bosses.slice(0, beaten(run))) - totalOf(run);
  return (
    <div className="sheet gt-sheet" data-cheering={cheering || undefined} role="dialog" aria-label="Boss beaten" aria-describedby="rush-beaten">
      <div id="rush-beaten">
        <h2>{over ? (count === 1 ? 'Beaten' : `All ${count} beaten`) : `${at + 1} of ${count} beaten`}</h2>
        <p className="rush-split">
          This one took {timeText(run.times[at])}
          {slips > 0 && `, and ${timeText(splitOf(run, at) - run.times[at])} for ${slipsText(slips)}`}. The clock stands at {timeText(totalOf(run))}, {timeText(Math.abs(ahead))}{' '}
          {ahead < 0 ? 'behind' : 'ahead of'} gold pace.
        </p>
        {next && (
          <p className="gt-next">
            <span>Next: the boss of {rowOf(next)}</span>
            <strong>{next.title}</strong>
          </p>
        )}
      </div>
      <div className="sheet-extras">{extras}</div>
      <div className="sheet-actions">
        <button className="btn btn-primary" onClick={onNext} autoFocus>
          {over ? 'See how you did' : 'Next boss'}
        </button>
      </div>
    </div>
  );
}
