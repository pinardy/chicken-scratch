import { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/climb.css';
import { loadClimb } from '../../fair/climb/best';
import { ClimbGame, POT } from '../../fair/climb/climbGame';
import { inkLook } from '../../game/render/theme';
import { HoldIcon } from '../free/icons';
import { BackIcon, PlayIcon, RestartIcon } from '../icons';
import { InkGauge } from '../InkGauge';
import { SettingsButton } from '../Settings';
import { useDrawingInput } from '../useDrawingInput';
import type { BoothProps } from './Fairground';
import { useClimbLoop } from './useClimbLoop';

/** Every climb is another one. The seed is all the chance there is in it. */
const fresh = () => new ClimbGame(Math.floor(Math.random() * 2 ** 31));
/** Whoever has been this far up knows how it goes (metres). */
const KNOWS = 25;

interface Over {
  height: number;
  corn: number;
  /** The best there was before this climb. */
  before: number;
  how: string;
}

/** The endless climb: the hen hops, the player draws what she lands on. */
export default function ClimbBooth({ onBack }: BoothProps) {
  const [game, setGame] = useState(fresh);
  const [best, setBest] = useState(() => loadClimb().height);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState<Over | null>(null);
  const [note, setNote] = useState<'start' | 'record' | null>('start');
  const bestRef = useRef(best);
  bestRef.current = best;

  const { stageRef, boardRef, skyRef, liveRef, gaugeRef, heightRef, cornRef, overlayRef, boardRect } = useClimbLoop(game, paused, {
    onPause: () => setPaused(true),
    onRecord: () => setNote('record'),
    onOver: () => {
      setNote(null);
      setOver({ height: game.metres, corn: game.corn, before: bestRef.current, how: game.lostMessage });
      setBest(Math.max(bestRef.current, game.metres));
    },
  });
  const drawing = useDrawingInput(game, { overlayRef, boardRect, onStart: () => note === 'start' && best >= KNOWS && setNote(null) });

  // Out of the way once she is on her way up.
  useEffect(() => {
    if (!note || over) return;
    const t = setInterval(() => (note === 'record' || game.reached > 7) && setNote(null), note === 'record' ? 2500 : 500);
    return () => clearInterval(t);
  }, [note, over, game]);

  const again = useCallback(() => {
    setBest(Math.max(bestRef.current, game.metres));
    setOver(null);
    setPaused(false);
    setNote('start');
    setGame(fresh());
  }, [game]);

  const pause = () => {
    if (over || game.status !== 'running') return;
    game.cancelStroke();
    setPaused(!paused);
  };

  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    const onButton = e.target instanceof Element && e.target.closest('button');
    if (key === 'escape') onBack();
    else if (key === 'r') again();
    else if (key === 'p' || (key === ' ' && !onButton)) pause();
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

  return (
    <main className="play climb">
      <section className="panel">
        <div className="bar">
          <button className="btn btn-quiet btn-back" onClick={onBack} aria-label="Fairground" title="Fairground (Esc)">
            <BackIcon />
            <span className="btn-label">Fairground</span>
          </button>
          <h1 className="bar-level">Endless climb</h1>
        </div>

        <dl className="stats">
          <div>
            <dt>Height</dt>
            <dd ref={heightRef}>0 m</dd>
          </div>
          <div>
            <dt>Corn</dt>
            <dd ref={cornRef}>0</dd>
          </div>
          <div className="stat-best">
            <dt>Best</dt>
            <dd>{best ? `${best} m` : <span className="dash">None yet</span>}</dd>
          </div>
        </dl>

        <div className="actions">
          <button className={`btn${paused ? ' btn-on' : ''}`} onClick={pause} aria-label={paused ? 'Go on' : 'Pause'} title={paused ? 'Go on (P)' : 'Pause (P)'}>
            {paused ? <PlayIcon /> : <HoldIcon />}
            <span className="btn-label">{paused ? 'Go on' : 'Pause'}</span>
          </button>
          <button className="btn" onClick={again} aria-label="Start again" title="Start again (R)">
            <RestartIcon />
            <span className="btn-label">Again</span>
          </button>
          <SettingsButton onOpen={() => game.cancelStroke()} />
        </div>
      </section>

      <InkGauge ref={gaugeRef} limit={POT} look={inkLook()} />

      <section className="stage" ref={stageRef}>
        <div className="board" ref={boardRef}>
          <div className="board-layer climb-sky" ref={skyRef} aria-hidden />
          <canvas
            ref={liveRef}
            className="board-layer board-live"
            aria-label="Game board. The hen hops by herself. Draw lines with a finger or the mouse for her to land on. She goes up through them, and a slope sends her sideways. Each line holds for two landings. Don't let her drop out of the bottom."
            {...drawing}
            onContextMenu={(e) => e.preventDefault()}
          />
          {!paused && !over && note && (
            <p className="board-note board-note-info" role="status">
              {note === 'record' ? 'Your best yet!' : 'Draw a line above her, and she hops up onto it. A slope sends her that way.'}
            </p>
          )}
          {paused && !over && (
            <button className="climb-paused" onClick={pause} autoFocus>
              <strong>Paused</strong>
              Tap to go on
            </button>
          )}
          {over && <OverSheet {...over} onAgain={again} onBack={onBack} />}
        </div>
      </section>
    </main>
  );
}

function OverSheet({ height, corn, before, how, onAgain, onBack }: Over & { onAgain: () => void; onBack: () => void }) {
  const record = height > before;
  return (
    <div className="sheet climb-over" role="dialog" aria-label="The climb is over" aria-describedby="climb-over">
      <div id="climb-over">
        {record && <p className="climb-record">Your best yet</p>}
        <h2>{height} m</h2>
        <p>{how}</p>
        <dl>
          <div>
            <dt>{record && before ? 'Best before' : 'Best'}</dt>
            <dd>{before || record ? `${record && before ? before : Math.max(before, height)} m` : 'None yet'}</dd>
          </div>
          <div>
            <dt>Corn</dt>
            <dd>{corn}</dd>
          </div>
        </dl>
      </div>
      <div className="sheet-actions">
        <button className="btn" onClick={onBack}>
          Fairground
        </button>
        <button className="btn btn-primary" onClick={onAgain} autoFocus>
          <RestartIcon />
          Again
        </button>
      </div>
    </div>
  );
}
