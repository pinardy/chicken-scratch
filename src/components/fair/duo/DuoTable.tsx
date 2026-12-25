import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { DuoGame, other, type DuoBoard, type Hand } from '../../../fair/duo/duoGame';
import { PENS, type Pen } from '../../../fair/duo/pens';
import { canLetGo, canPass, canUndo, letGo, over, pass, ready, sitDown, type Rules, type Table } from '../../../fair/duo/turns';
import type { Cheer } from '../../../game/cheer';
import { ghostAfterRestart, type Mark } from '../../../game/marks';
import { inkLook } from '../../../game/render/theme';
import { sfx } from '../../../game/sound';
import { Confetti, useCheering } from '../../Confetti';
import { UndoIcon } from '../../editor/icons';
import { InkGauge } from '../../InkGauge';
import { SettingsButton } from '../../Settings';
import { BackIcon, LetGoIcon, RestartIcon } from '../../icons';
import { useDrawingInput } from '../../useDrawingInput';
import { useGameLoop } from '../../useGameLoop';
import { HandOverIcon } from './marks';
import { useMarks } from './useMarks';

/** The players get this long (ms) to see how it ended before the card comes up. */
const AFTERMATH = 900;

const nothing = () => {};

interface Props {
  board: DuoBoard;
  rules: Rules;
  /** Whose pen each hand draws with. */
  pens: readonly [Pen, Pen];
  /** What it says at the top. */
  title: ReactNode;
  back: string;
  onBack: () => void;
  /** The sign: what whoever draws now is after, or with null what is going on. */
  goal: (hand: Hand | null) => string;
  /** What is on the card before a turn, under whose turn it is. */
  brief: (table: Table) => ReactNode;
  /** About the two players, one beside the other. */
  about: (hand: Hand, game: DuoGame, now: boolean) => ReactNode;
  /** It has all come to an end. Called once for every try. */
  onEnd: (game: DuoGame) => void;
  /** The card after that. */
  result: (game: DuoGame, again: () => void) => ReactNode;
  cheer?: Cheer;
  /** Whether the same board can be begun again halfway. */
  restarts?: boolean;
}

/** A board that two people draw on in turns, on one device: they hand it over, and once both have drawn it all runs. */
export function DuoTable({ board, rules, pens, title, back, onBack, goal, brief, about, onEnd, result, cheer = null, restarts }: Props) {
  const [table, setTable] = useState(sitDown);
  const [game, setGame] = useState(() => new DuoGame(board, 0));
  const { stageRef, boardRef, matRef, liveRef, timeRef, holdRef, gaugeRef, overlayRef, boardRect, hud, reset } = useGameLoop(game, nothing);
  const marksRef = useMarks(game, pens, liveRef);
  const sign = useRef<HTMLHeadingElement>(null);
  /** The last try, faintly, for the next one. */
  const ghost = useRef<readonly Mark[]>([]);
  const { phase, hand } = table;
  const drawing = phase === 'draw';
  const running = phase === 'run';

  /** Go on with that table, and a board to match. */
  const move = useCallback(
    (next: Table, strokes = next.laid) => {
      const fresh = new DuoGame(board, next.phase === 'run' ? null : next.hand, strokes);
      if (next.phase === 'run') fresh.start();
      reset(fresh);
      setGame(fresh);
      setTable(next);
    },
    [board, reset],
  );

  const begin = () => {
    setTable(ready(table));
    // What to do is read out next, and no key that is still down can press a button by accident.
    sign.current?.focus({ preventScroll: true });
  };
  const undo = () => {
    if (game.stroke) return game.cancelStroke();
    if (!canUndo(table, game.strokes)) return;
    sfx.undo();
    move(table, game.strokes.slice(0, -1));
  };
  const handOver = () => {
    if (!canPass(table, rules)) return;
    game.cancelStroke();
    sfx.gate(true);
    move(pass(table, rules, game.strokes));
  };
  const release = () => {
    if (!canLetGo(table, rules, game.strokes)) return;
    game.cancelStroke();
    sfx.unpin();
    move(letGo(table, rules, game.strokes));
    sign.current?.focus({ preventScroll: true });
  };
  const again = () => {
    ghost.current = ghostAfterRestart(ghost.current, game);
    overlayRef.current.ghost = ghost.current;
    move(sitDown());
  };
  const started = table.turns > 1 || game.strokes.length > 0;
  const letsGo = canLetGo(table, rules, game.strokes);
  /** What this turn ends with, also while the card is still up. */
  const lastTurn = letsGo || (rules.once && hand === 1);
  const goOn = letsGo ? release : handOver;

  const told = useRef<DuoGame | null>(null);
  useEffect(() => {
    if (phase !== 'run' || (hud.status !== 'won' && hud.status !== 'lost') || told.current === game) return;
    told.current = game;
    if (hud.status === 'won') sfx.win(3);
    onEnd(game);
  }, [phase, hud.status, game, onEnd]);
  // Apart from that, as whoever is told may well change what is on screen meanwhile.
  const ended = phase === 'run' && (hud.status === 'won' || hud.status === 'lost');
  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(() => setTable(over), AFTERMATH);
    return () => clearTimeout(timer);
  }, [ended]);

  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey && key !== 'z') return;
    const onButton = e.target instanceof Element && e.target.closest('button');
    if (key === 'escape') onBack();
    else if (key === 'u' || (key === 'z' && e.ctrlKey)) undo();
    else if (key === ' ' && drawing && !onButton) goOn();
    else if (key === 'r' && restarts && started) again();
    else return;
    e.preventDefault();
  };
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => latest.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const input = useDrawingInput(game, { overlayRef, boardRect, onStart: nothing });
  const cheering = useCheering(game, hud.status === 'won' && cheer !== null);
  const kit = board.kits[hand];
  const whose = PENS[pens[hand]].name;
  const partner = PENS[pens[other(hand)]].name;
  const doing = goal(drawing || phase === 'handover' ? hand : null);

  return (
    <main className={`play duo duo-${phase}`}>
      <p className="hidden-text" role="status">
        {phase === 'over' ? '' : running ? doing : `${whose}\u2019s turn.`}
      </p>
      <section className="panel">
        <div className="bar">
          <button className="btn btn-quiet btn-back" onClick={onBack} aria-label={back} title={`${back} (Esc)`}>
            <BackIcon />
            <span className="btn-label">{back}</span>
          </button>
          <span className="bar-level">{title}</span>
        </div>

        <h1 className="goal" ref={sign} tabIndex={-1}>
          {doing}
        </h1>

        <div className="stats duo-stats">
          <ul className="duo-players" aria-label="The players">
            {(pens[0] ? ([1, 0] as const) : ([0, 1] as const)).map((h) => (
              <li key={pens[h]} aria-current={(!running && phase !== 'over' && h === hand) || undefined}>
                {about(h, game, h === hand && !running)}
              </li>
            ))}
          </ul>
          {drawing || phase === 'handover' ? (
            <button className="btn btn-primary duo-go" onClick={goOn} disabled={!drawing} title={lastTurn ? 'Let go (Space)' : `Pass it on to ${partner} (Space)`}>
              {lastTurn ? <LetGoIcon /> : <HandOverIcon />}
              {lastTurn ? 'Let go' : 'Pass it on'}
            </button>
          ) : (
            <p className="duo-clock">
              <span ref={timeRef as RefObject<HTMLSpanElement | null>}>0.0 s</span>
              <span>of {board.seconds} s</span>
            </p>
          )}
        </div>

        <div className="actions">
          <button className="btn" onClick={undo} aria-disabled={!canUndo(table, game.strokes)} aria-label="Undo last shape" title="Undo last shape (U)">
            <UndoIcon />
            <span className="btn-label">Undo</span>
          </button>
          {!rules.once && (
            <button className="btn" onClick={() => letsGo && handOver()} aria-disabled={!letsGo} aria-label={`Pass back to ${partner}`} title={`Pass back to ${partner}`}>
              <HandOverIcon />
              <span className="btn-label">Pass back</span>
            </button>
          )}
          {restarts && (
            <button className="btn" onClick={() => started && again()} aria-disabled={!started} aria-label="Start again" title="Start again (R)">
              <RestartIcon />
              <span className="btn-label">Again</span>
            </button>
          )}
          <SettingsButton onOpen={() => game.cancelStroke()} />
        </div>
      </section>

      <InkGauge ref={gaugeRef} limit={kit.metres} look={inkLook(kit.ink)} />

      <section className="stage" ref={stageRef}>
        <div className="board" ref={boardRef}>
          <canvas ref={matRef} className="board-layer" aria-hidden />
          <canvas
            ref={liveRef}
            className="board-layer board-live"
            aria-label={`Game board. ${doing} ${drawing ? `Draw with a finger or the mouse. ${whose} has ${kit.metres} metres of ink.` : ''}`}
            {...(drawing && input)}
            style={drawing ? undefined : { cursor: 'default' }}
            onContextMenu={(e) => e.preventDefault()}
          />
          <canvas ref={marksRef} className="board-layer duo-marks" aria-hidden />
          <p ref={holdRef} className="hold-chip" hidden />
          {cheering && <Confetti cheer={cheer!} layer="behind" />}
          {phase === 'handover' && (
            <div className="sheet duo-card" role="dialog" aria-label={`${whose}\u2019s turn`} aria-describedby="duo-brief" key={table.turns}>
              {brief(table)}
              <div className="sheet-actions">
                {!rules.once && table.turns === 1 && (
                  <button className="btn" onClick={handOver}>
                    {partner} first
                  </button>
                )}
                <button className="btn btn-primary" onClick={begin} autoFocus>
                  I’m ready
                </button>
              </div>
            </div>
          )}
          {phase === 'over' && result(game, again)}
          {cheering && <Confetti cheer={cheer!} layer="front" />}
        </div>
      </section>
    </main>
  );
}
