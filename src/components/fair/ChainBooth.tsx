import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/free.css';
import '../../styles/chain.css';
import { CHAIN_BOARDS } from '../../fair/chain/boards';
import { ChainGame } from '../../fair/chain/chainGame';
import { medalsFor } from '../../fair/chain/medals';
import { ChainScore } from '../../fair/chain/score';
import { loadChain, MOST_SEED, saveChain, seedOf, surpriseId, withScore, type Best } from '../../fair/chain/store';
import { surpriseBoard } from '../../fair/chain/surprise';
import { inkLook } from '../../game/render/theme';
import { sfx } from '../../game/sound';
import { nudgeStickers } from '../../stickers/store';
import type { LevelDef } from '../../game/types';
import { Confetti, useCheering } from '../Confetti';
import { FastForwardButton, useFastForward } from '../FastForward';
import { BoardsIcon } from '../free/icons';
import { BackIcon, RestartIcon } from '../icons';
import { InkChip } from '../InkChip';
import { InkGauge } from '../InkGauge';
import { SettingsButton } from '../Settings';
import { useDrawingInput } from '../useDrawingInput';
import { useGameLoop } from '../useGameLoop';
import { useNoteSpot } from '../useNoteSpot';
import { ChainBoards } from './ChainBoards';
import { ChainCard, ChainTrace, Medal, points } from './ChainCard';
import { useChainShow } from './useChainShow';
import type { BoothProps } from './Fairground';

/** What the game came to, and what there was to beat. */
interface Outcome {
  game: ChainGame;
  before?: Best;
}

const nothing = () => {};
const boardOf = (id: string | undefined): LevelDef => {
  const seed = id ? seedOf(id) : null;
  return seed ? surpriseBoard(seed) : (CHAIN_BOARDS.find((b) => b.id === id) ?? CHAIN_BOARDS[0]);
};
const anySeed = () => 1 + Math.floor(Math.random() * MOST_SEED);

/** One line, and then watch: the chain reaction booth of the fairground. */
export default function ChainBooth({ onBack }: BoothProps) {
  const [log, setLog] = useState(loadChain);
  const latest = useRef(log);
  const [game, setGame] = useState(() => new ChainGame(boardOf(log.last)));
  const { level } = game;
  const [boards, setBoards] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** The card has been put away to have a look at the board. */
  const [looking, setLooking] = useState(false);
  /** Whether this is another go at the same board. */
  const [retry, setRetry] = useState(false);
  const boardsButton = useRef<HTMLButtonElement>(null);
  const againButton = useRef<HTMLButtonElement>(null);
  const { stageRef, boardRef, matRef, liveRef, gaugeRef, overlayRef, fastRef, boardRect, hud, reset } = useGameLoop(game, nothing);

  const seed = seedOf(level.id);
  const at = CHAIN_BOARDS.indexOf(level);
  const best = log.best[level.id];
  const ink = game.inks[0];
  const landed = hud.shapes > 0;
  const over = outcome?.game === game ? outcome : null;

  // ------------------------------------------------------------- one go after another

  const start = useCallback(
    (next: LevelDef) => {
      const fresh = new ChainGame(next);
      reset(fresh);
      setGame(fresh);
      setLooking(false);
      setRetry(next === game.level);
      if (latest.current.last !== next.id) {
        latest.current = { ...latest.current, last: next.id };
        saveChain(latest.current);
      }
      // The button that was pressed may have gone with the card.
      againButton.current?.focus({ preventScroll: true });
    },
    [reset, game],
  );
  const again = useCallback(() => start(level), [start, level]);
  const onward = useCallback(() => start(at >= 0 && at < CHAIN_BOARDS.length - 1 ? CHAIN_BOARDS[at + 1] : surpriseBoard(anySeed())), [start, at]);

  // The best line so far is there to be drawn after, until another one lands.
  useEffect(() => {
    const line = latest.current.best[level.id]?.line;
    overlayRef.current.ghost = line && [{ points: line, ink, pins: [] }];
  }, [game, level, ink, overlayRef]);

  // The board stands still by itself only once it is over.
  const told = useRef<ChainGame | null>(null);
  useEffect(() => {
    if (!game.done || told.current === game) return;
    told.current = game;
    const { total } = game.score;
    const before = latest.current.best[level.id];
    const line = game.inputs.find((i) => i.type === 'shape');
    if (line) latest.current = withScore(latest.current, level.id, total, line.points);
    saveChain(latest.current);
    nudgeStickers();
    setLog(latest.current);
    setOutcome({ game, before });
    sfx.win(medalsFor(level.id, total));
  }, [game, level, hud.waiting]);

  const fast = useFastForward(game, hud.status === 'running' && !hud.waiting, fastRef);
  const { scoreRef, linksRef, nextRef, floatsRef } = useChainShow(game);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'r') again();
      else if (key === 'n') onward();
      else if (key === 'b') setBoards(true);
      else if (key === 'escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [again, onward, onBack]);

  const drawing = useDrawingInput(game, { overlayRef, boardRect, onStart: nothing });

  // Whoever has another go knows what to do, and wants to see the line that lies under the note.
  const note = landed || (best && retry) ? null : best ? `The faint line got you your best, ${points(best.score)}.` : (level.intro ?? 'Nothing moves until your line lands.');
  const noteRef = useRef<HTMLParagraphElement>(null);
  useNoteSpot(noteRef, game, note);

  // ---- the end
  const total = game.score.total;
  const medals = medalsFor(level.id, total);
  const cheering = useCheering(game, over !== null && medals > medalsFor(level.id, over.before?.score ?? 0));
  const chain = useMemo(() => (over ? ChainScore.chainTo(over.game.score.longest) : []), [over]);
  const had = medalsFor(level.id, best?.score ?? 0);

  return (
    <main className="play chain">
      <section className="panel">
        <div className="bar">
          <button className="btn btn-quiet btn-back" onClick={onBack} aria-label="Fairground" title="Fairground (Esc)">
            <BackIcon />
            <span className="btn-label">Fairground</span>
          </button>
          <span className="bar-level">
            {seed ? 'Surprise' : `Board ${at + 1}`} <span className="bar-title">{level.title}</span>
          </span>
        </div>

        <div className="sign">
          <h1 className="goal">{level.goal}</h1>
        </div>
        {ink !== 'normal' && <InkChip ink={ink} />}

        <dl className="stats">
          <div className="chain-score">
            <dt>Score</dt>
            <dd ref={scoreRef} />
            <dd ref={nextRef} className="par" />
          </div>
          <div>
            <dt>Chain</dt>
            <dd ref={linksRef} />
            <dd className="par">{'\u00a0'}</dd>
          </div>
          <div className="stat-best">
            <dt>Best</dt>
            <dd>
              {best ? (
                <>
                  {had > 0 && <Medal of={had} size={20} />}
                  {points(best.score)}
                </>
              ) : (
                <span className="dash">None yet</span>
              )}
            </dd>
            <dd className="par">{'\u00a0'}</dd>
          </div>
        </dl>

        <div className="actions">
          <button ref={againButton} className={`btn${over && looking ? ' btn-nudge' : ''}`} onClick={again} aria-label="Again" title="Again (R)">
            <RestartIcon />
            <span className="btn-label">Again</span>
          </button>
          <button ref={boardsButton} className="btn" onClick={() => setBoards(true)} aria-label="Boards" title="Boards (B)">
            <BoardsIcon />
            <span className="btn-label">Boards</span>
          </button>
          <FastForwardButton fast={fast} />
          <SettingsButton onOpen={() => fast.throttle.off()} />
        </div>
      </section>

      <InkGauge ref={gaugeRef} limit={level.inkLimit!} look={inkLook(ink)} />

      <section className="stage" ref={stageRef}>
        <div className="board" ref={boardRef}>
          <canvas ref={matRef} className="board-layer" aria-hidden />
          <canvas
            ref={liveRef}
            className="board-layer board-live"
            aria-label={`Game board. ${level.goal} Draw with a finger or the mouse. You have ${level.inkLimit} metres of ink, and there are ${game.score.things} things to set off.`}
            {...(!landed && drawing)}
            style={landed ? { cursor: 'default' } : undefined}
            onContextMenu={(e) => e.preventDefault()}
          />
          {over && <ChainTrace chain={chain} />}
          <div className="chain-floats" ref={floatsRef} aria-hidden />
          {note && (
            <p ref={noteRef} className="board-note">
              {note}
            </p>
          )}
          {cheering && <Confetti cheer={medals === 3 ? 'burst' : 'puff'} layer="behind" />}
          {over && !looking && (
            <ChainCard id={level.id} score={over.game.score} before={over.before} onLook={() => setLooking(true)} onAgain={again} onNext={onward} surprise={seed !== null} />
          )}
          {cheering && <Confetti cheer={medals === 3 ? 'burst' : 'puff'} layer="front" />}
          {over && looking && (
            <div className="chain-after">
              <button className="btn" onClick={() => setLooking(false)} autoFocus>
                Back to the score
              </button>
            </div>
          )}
        </div>
      </section>

      {boards && (
        <ChainBoards
          from={boardsButton}
          log={log}
          now={level.id}
          onPick={(id) => {
            setBoards(false);
            start(boardOf(id));
          }}
          onSurprise={(n) => {
            setBoards(false);
            start(boardOf(surpriseId(n ?? anySeed())));
          }}
          onClose={() => setBoards(false)}
        />
      )}
    </main>
  );
}
