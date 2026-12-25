import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { describeBelts } from '../game/belts';
import { describeBurrows } from '../game/burrows';
import { cheerFor, type Cheer } from '../game/cheer';
import { safeDrop } from '../game/eggs';
import type { Game } from '../game/engine';
import type { Reward } from '../game/flock';
import { describeFires } from '../game/fire';
import { describeGates } from '../game/gates';
import { describeMills } from '../game/mills';
import { INK_CHOICES } from '../game/inks';
import { SECTIONS, sectionOf } from '../game/levels';
import { ghostAfterRestart, ghostAfterUndo } from '../game/marks';
import { inkLook } from '../game/render/theme';
import { sfx } from '../game/sound';
import type { Best } from '../game/storage';
import type { InkChoice, LevelDef, Result } from '../game/types';
import { Attempt } from '../game/undo';
import { UndoIcon } from './editor/icons';
import { BonusLine } from './Bonus';
import { Confetti, useCheering } from './Confetti';
import { EraserStat, eraserNote, useEraser } from './Eraser';
import { FastForwardButton, useFastForward } from './FastForward';
import { HintNote } from './HintNote';
import { InkChip } from './InkChip';
import { InkGauge } from './InkGauge';
import { InkPicker } from './InkPicker';
import { BackIcon, HintIcon, LetGoIcon, PinIcon, ReplayIcon, RestartIcon, Star, Stars } from './icons';
import { LostSheet, ResultSheet } from './ResultSheet';
import { ReplayNote } from './ReplayNote';
import { SettingsButton } from './Settings';
import { ShareWin } from './ShareWin';
import { useDrawingInput } from './useDrawingInput';
import { useGameLoop } from './useGameLoop';
import { useHint } from './useHint';
import { useNoteSpot } from './useNoteSpot';
import { ownAttempt, useReplay } from './useReplay';
import { UNDO_LABEL, useUndo } from './useUndo';

/** What sets the daily puzzle apart: its date and twist, and what the win card says about the days. */
interface Daily {
  date: string;
  twist: string;
  note: ReactNode;
}

/** Ink golf: ink is what counts, going back has a price, and a hole has readouts and a win card of its own. */
export interface GolfRules {
  /** In place of the shapes, time and stars. `spent` goes on what shows the ink (see spentWriter in Bonus.tsx). */
  stats: (spent: Ref<HTMLSpanElement>) => ReactNode;
  /** In place of the win card. */
  card: (win: { extras: ReactNode; cheering: boolean; restart: () => void }) => ReactNode;
  cheer: Cheer;
  /** What undoing or starting again costs, in words, if it does. */
  price?: string;
  /** Once the hen is in, that is that: no starting again. */
  final: boolean;
  /** Whether a hint may show where to draw. */
  shows: boolean;
  /** There is ink on the board. */
  onBegin: () => void;
  /** Something was taken back, all of it if nothing is `left`. */
  onGoBack: (left: boolean) => void;
}

interface Props {
  level: LevelDef;
  /** Its place among the built-in levels. */
  number?: number;
  /** For a level that isn't one of those: what to call it, where its back button leads, and the link to it. */
  custom?: { label: string; back: string; link?: () => string; daily?: Daily; golf?: GolfRules };
  best?: Best;
  /** Whether the player has the feather for this level's extra challenge. */
  feather?: boolean;
  onBack: () => void;
  onSolved: (levelId: string, result: Result, game: Game) => void;
  onNext?: () => void;
  /** The way to the levels before and after it, for the top bar. */
  nav?: ReactNode;
  /** What the latest solve added to the hen collection, if it earned any new stars. */
  reward: Reward | null;
}

/** What to do next while a pin level is held still. */
function pinNote(level: LevelDef, shapes: number, pinsLeft: number): string {
  if (shapes === 0) return level.intro ?? 'Everything stays put until you let go. Draw a shape first.';
  // Rope holds things together by itself, so a pin may well not be needed.
  if (pinsLeft === level.pins && level.inks?.includes('rope')) return 'Tap a shape to pin it, or press Let\u00a0go.';
  if (pinsLeft === level.pins) return 'Now tap your shape where you want to pin it.';
  if (pinsLeft > 0) return 'Add another pin, or press Let\u00a0go. Tapping a pin takes it out.';
  return 'Ready? Press Let\u00a0go. Tapping a pin takes it out.';
}

/** What to suggest once the board has gone still without a win. */
function settledNote({ inkOut, drawn, eraser }: Game, price?: string): string {
  if (price) return `Everything has settled. Draw another shape, or go back: undo and restart cost ${price} each.`;
  if (eraser?.left && drawn.some((d) => !d.gone)) return `Everything has settled. Tap a shape to rub it out, ${inkOut ? '' : 'draw another, '}undo the last, or restart.`;
  if (inkOut) return 'Out of ink. Undo a shape to get its ink back, or restart.';
  return 'Everything has settled. Draw another shape, undo the last, or restart.';
}

export default function GameScreen({ level, number, custom, best, feather = false, onBack, onSolved, onNext, nav, reward }: Props) {
  // One per attempt. Undoing swaps in another one, as it was a moment earlier.
  const [game, setGame] = useState(() => new Attempt(level));

  const { stageRef, boardRef, matRef, liveRef, timeRef, holdRef, gaugeRef, spentRef, overlayRef, fastRef, boardRect, hud, result, reset } =
    useGameLoop(game, onSolved);
  /** The record to beat, as it stood when this attempt began. */
  const bestAtStart = useRef(best);
  const featherAtStart = useRef(feather);

  // ---- levels with a choice of inks
  const { inks } = game;
  const [ink, setInk] = useState<InkChoice>(inks[0]);
  useEffect(() => {
    game.inkPick = ink;
  }, [game, ink]);

  const golf = custom?.golf;
  const { final = false, onGoBack, onBegin } = golf ?? {};
  const inkDown = hud.shapes > 0 && !hud.waiting && hud.status !== 'won' && !game.playback;
  useEffect(() => {
    if (inkDown) onBegin?.();
  }, [inkDown, onBegin]);

  const restart = useCallback(() => {
    if (final && ownAttempt(game).status === 'won') return;
    if (game.drawn.length && ownAttempt(game).status !== 'won') onGoBack?.(false);
    // A retry usually repeats the plan, so it opens with the ink this attempt began with.
    setInk((picked) => ownAttempt(game).drawn[0]?.ink ?? picked);
    bestAtStart.current = best;
    featherAtStart.current = feather;
    overlayRef.current.ghost = ghostAfterRestart(overlayRef.current.ghost ?? [], ownAttempt(game));
    const fresh = new Attempt(level);
    reset(fresh);
    setGame(fresh);
  }, [game, level, best, feather, reset, overlayRef, final, onGoBack]);

  const hint = useHint(game, { shapes: hud.shapes, pins: hud.pins, rubs: hud.rubs, overlayRef, known: !custom || custom.daily !== undefined || golf?.shows === true, restart });

  const { undo, last, told, rewinding } = useUndo(
    game,
    `${hud.status} ${hud.shapes} ${hud.pins} ${hud.rubs}`,
    useCallback(
      (next: Attempt) => {
        setInk(next.inkPick);
        overlayRef.current.ghost = ghostAfterUndo(overlayRef.current.ghost ?? [], game);
        onGoBack?.(next.drawn.length > 0);
        reset(next);
        setGame(next);
      },
      [game, reset, overlayRef, onGoBack],
    ),
  );

  // ---- time: a win shown again, and hurrying things along
  const replay = useReplay(
    game,
    hud.status,
    useCallback(
      (next: Attempt) => {
        reset(next);
        setGame(next);
      },
      [reset],
    ),
  );
  const goingOn = replay.playing ? hud.status !== 'won' : hud.status === 'running' && !hud.waiting && (!hud.settled || game.restless);
  const fast = useFastForward(game, goingOn, fastRef);

  // ---- pin levels: the board is held still until the player lets go
  const pinsLeft = (level.pins ?? 0) - hud.pins;
  const held = !replay.playing && level.pins !== undefined && (hud.status === 'ready' || hud.waiting);
  const letGo = useCallback(() => {
    if (game.start()) sfx.letGo();
  }, [game]);

  const eraser = useEraser(game, hud);

  const lost = hud.status === 'lost';
  const over = lost || result !== null || replay.playing;

  // ---- keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === (e.metaKey || e.ctrlKey ? 'z' : 'u') && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A focused button keeps Space and Enter for itself, or one press would do two things.
      const onButton = e.target instanceof Element && e.target.closest('button') !== null;
      if (e.key === ' ' && !onButton) {
        e.preventDefault();
        letGo();
      } else if (e.key === 'r' || e.key === 'R') restart();
      else if (e.key === 'h' || e.key === 'H') hint.ask();
      else if (e.key >= '1' && e.key <= String(inks.length) && !over) setInk(inks[Number(e.key) - 1]);
      else if (e.key === 'Escape' && eraser.on) eraser.toggle();
      else if (e.key === 'Escape' && hint.on && !over) hint.close();
      else if (e.key === 'Escape') onBack();
      else if (e.key === 'Enter' && !onButton && result && onNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [restart, undo, onBack, onNext, result, letGo, inks, over, hint, eraser]);

  // Once the player has read the hint and started drawing, get it out of the way.
  const drawing = useDrawingInput(game, {
    overlayRef,
    boardRect,
    onStart: () => {
      hint.hush();
      fast.throttle.off();
    },
    erasing: eraser.on,
    onRub: eraser.rubbed,
  });

  const backTo = custom?.back ?? 'Levels';
  const before = bestAtStart.current;
  // The extra challenge comes to light once the level has been solved. Player-made levels have none.
  const bonus = custom ? undefined : level.bonus;
  const newBest =
    result !== null &&
    before !== undefined &&
    (result.stars > before.stars || (result.stars === before.stars && result.time < before.time - 0.05));

  const cheering = useCheering(game, result !== null) && !replay.over;
  const cheer = golf ? golf.cheer : result && cheerFor(result.stars, before?.stars, newBest, result.bonus === true && !featherAtStart.current);

  // One note at a time sits at the top of the board. It floats over the scene, so showing or
  // hiding it never moves anything else on screen.
  const hintNote = over ? null : hint.note;
  let note: { kind: 'info'; text: string } | null = null;
  if (over || hintNote) note = null;
  else if (rewinding) note = { kind: 'info', text: 'Rewinding\u2026' };
  else if (eraser.on) note = { kind: 'info', text: eraserNote(level.inkLimit) };
  else if (hud.waiting) note = { kind: 'info', text: held ? 'Held still. Draw or pin what you like, then press Let\u00a0go.' : `Held still. Draw${eraser.usable ? ' or rub out' : ''}\u00a0again,\u00a0or` };
  else if (held) note = { kind: 'info', text: pinNote(level, hud.shapes, pinsLeft) };
  else if (hud.status === 'ready') note = { kind: 'info', text: level.intro ?? 'Nothing moves until your first shape lands.' };
  else if (hud.settled) note = { kind: 'info', text: settledNote(game, golf?.price) };

  const noteRef = useRef<HTMLParagraphElement>(null);
  useNoteSpot(noteRef, game, hud.status === 'ready' && hud.shapes === 0 && note ? note.text : null);

  /** Ink golf: what it costs to go back right now. */
  const priced = golf?.price && hud.shapes > 0 && !over ? `, costs ${golf.price}` : '';
  const replayButton = (
    <button className="btn" onClick={replay.start}>
      <ReplayIcon />
      Replay
    </button>
  );

  return (
    <main className={`play${held ? ' play-held' : ''}${replay.playing ? ' play-replay' : replay.over ? ' play-replayed' : ''}${eraser.on ? ' play-erasing' : ''}`}>
      <section className="panel">
        <div className="bar">
          <button className="btn btn-quiet btn-back" onClick={onBack} aria-label={backTo} title={`${backTo} (Esc)`}>
            <BackIcon />
            <span className="btn-label">{backTo}</span>
          </button>
          <span className="bar-level">
            {custom?.label ?? `Level ${number}`} <span className="bar-title">{level.title}</span>
          </span>
          {!custom && <span className="bar-tier">{SECTIONS.find((s) => s.id === sectionOf(level))?.label}</span>}
        </div>
        {nav}

        <div className="sign">
          <h1 className="goal">{level.goal}</h1>
          {custom?.daily && <p className="bonus-line daily-line">Twist: {custom.daily.twist}</p>}
          {bonus && before && <BonusLine bonus={bonus} feather={feather} state={replay.playing ? null : hud.bonus} spentRef={spentRef} />}
        </div>
        {inks.length > 1 ? (
          <InkPicker inks={inks} picked={ink} onPick={setInk} disabled={over} />
        ) : (
          ink !== 'normal' && <InkChip ink={ink} />
        )}

        {golf?.stats(spentRef)}
        {!golf && <dl className="stats">
          <div>
            <dt>Shapes</dt>
            <dd>{hud.shapes}</dd>
            <dd className="par">
              <Star on size={13} /> {level.par.shapes} or fewer
            </dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd ref={timeRef}>0.0 s</dd>
            <dd className="par">
              <Star on size={13} /> {level.par.time} s or less
            </dd>
          </div>
          {level.pins !== undefined && (
            <div className="stat-pins">
              <dt>Pins</dt>
              <dd>
                {Array.from({ length: level.pins }, (_, i) => (
                  <PinIcon key={i} left={i < pinsLeft} />
                ))}
              </dd>
              <dd className="par">{pinsLeft} left</dd>
            </div>
          )}
          {eraser.total > 0 && <EraserStat eraser={eraser} />}
          <div className="stat-best">
            <dt>Best</dt>
            <dd>{best ? <Stars count={best.stars} size={17} /> : <span className="dash">Not solved</span>}</dd>
            <dd className="par">{best ? `${best.time.toFixed(1)} s` : '\u00a0'}</dd>
          </div>
        </dl>}

        {held && (
          <button
            className={`btn btn-primary let-go${hud.pins > 0 ? ' btn-nudge' : ''}`}
            onClick={letGo}
            disabled={hud.shapes === 0}
            title="Let go (Space)"
          >
            <LetGoIcon />
            Let go
          </button>
        )}

        <div className="actions" data-price={priced ? golf?.price : undefined}>
          <button className={`btn${hud.settled ? ' btn-nudge' : ''}`} onClick={restart} aria-disabled={(final && hud.status === 'won') || undefined} aria-label={`Restart${priced}`} title={`Restart${priced} (R)`}>
            <RestartIcon />
            <span className="btn-label">Restart</span>
          </button>
          <button
            className="btn"
            // Not `disabled`, which would drop the keyboard focus on the way to the first shape.
            aria-disabled={last === null}
            aria-label={`Undo${priced}`}
            title={`${last ? UNDO_LABEL[last] + priced : 'Nothing to undo'} (U)`}
            onClick={undo}
          >
            <UndoIcon />
            <span className="btn-label">Undo</span>
          </button>
          <button
            className={`btn btn-hint${hint.on ? ' btn-on' : ''}`}
            aria-pressed={hint.on}
            aria-label="Hint"
            aria-disabled={replay.playing}
            title="Hint (H)"
            onClick={() => replay.playing || hint.ask()}
          >
            <HintIcon />
            <span className="btn-label">Hint</span>
          </button>
          <FastForwardButton fast={fast} />
          <SettingsButton onOpen={() => fast.throttle.off()} />
        </div>
      </section>

      {level.inkLimit !== undefined && <InkGauge ref={gaugeRef} limit={level.inkLimit} look={inkLook(ink)} />}

      <section className="stage" ref={stageRef}>
        <div className="board" ref={boardRef}>
          <canvas ref={matRef} className="board-layer" aria-hidden />
          <canvas
            ref={liveRef}
            className="board-layer board-live"
            aria-label={[
              `Game board. ${level.goal}`,
              inks.length > 1
                ? 'Pick an ink before each shape.'
                : ink !== 'normal' && `You draw with ${INK_CHOICES[ink].label.toLowerCase()}.`,
              level.inkLimit !== undefined && `You have ${level.inkLimit} metres of ink.`,
              'Draw with a finger or the mouse.',
              game.gates?.gates.length && describeGates(game.gates),
              game.belts && describeBelts(game.belts),
              game.burrows && describeBurrows(game.burrows),
              game.fires && describeFires(game.fires),
              game.mills && describeMills(game.mills),
              level.pins && 'Tap a drawn shape to pin it.',
              level.erasers && `Tap a drawn shape to rub it out again, ${level.erasers === 1 ? 'once' : `${level.erasers} times`} at the most. It still counts as a shape.`,
              game.eggs && `The egg breaks if it falls more than ${safeDrop(game.eggs.eggs[0].limit).toFixed(2)} metres onto something hard. The board is 14 metres tall.`,
            ]
              .filter(Boolean)
              .join(' ')}
            {...drawing}
            {...(replay.playing && { onPointerDown: undefined, onClick: replay.stop })}
            style={rewinding ? { pointerEvents: 'none' } : undefined}
            onContextMenu={(e) => e.preventDefault()}
          />

          {hintNote && <HintNote note={hintNote} onClose={hint.close} />}
          {note && (
            <p ref={noteRef} className={`board-note board-note-${note.kind}`}>
              {note.text}
              {hud.waiting && !held && !rewinding && (
                <button className="note-btn" onClick={letGo} title="Let go (Space)">
                  Let go
                </button>
              )}
            </p>
          )}
          <p className="hold-chip" ref={holdRef} hidden />
          <p className="hidden-text" role="status">
            {told}
          </p>
          <p className="hidden-text" role="status">
            {eraser.told}
          </p>
          <p className="hidden-text" role="status">
            {replay.told}
          </p>
          {replay.playing && <ReplayNote onStop={replay.stop} />}

          {lost && <LostSheet message={game.lostMessage} onRestart={restart} onUndo={undo} price={golf?.price} undoLabel={rewinding ? 'Rewinding\u2026' : UNDO_LABEL[last ?? 'shape']} />}
          {cheering && cheer && <Confetti cheer={cheer} layer="behind" />}
          {result && golf?.card({ extras: replayButton, cheering, restart })}
          {result && !golf && (
            <ResultSheet
              level={level}
              result={result}
              newBest={newBest}
              reward={reward}
              bonus={bonus}
              hadFeather={featherAtStart.current}
              note={custom?.daily?.note}
              cheering={cheering}
              extras={
                <>
                  {replayButton}
                  <ShareWin game={game} result={result} number={number} link={custom?.link} daily={custom?.daily?.date} />
                </>
              }
              onRestart={restart}
              onBack={onBack}
              backLabel={custom?.back}
              onNext={onNext}
            />
          )}
          {cheering && cheer && <Confetti cheer={cheer} layer="front" />}
        </div>
      </section>
    </main>
  );
}
