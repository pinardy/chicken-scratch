import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { beats, bestRun, raceLine, racing, runsVersion, setRacing, subscribeRuns, trustRun, type Run } from '../../game/race/runs';
import { raceSpot } from '../../game/race/spot';
import { FLOOR_BAND, type Overlay } from '../../game/render/theme';
import { BOARD_H, BOARD_W, type Result } from '../../game/types';
import type { Attempt } from '../../game/undo';
import type { RaceNews } from './ShadowLayer';
import '../../styles/race.css';

// The second board, its painter and what packs a run up are only fetched once there is a use for them.
const load = () => import('./ShadowLayer');
const ShadowLayer = lazy(load);

/** A win, and how it compared with the run that was the best until then. */
interface Win {
  run: Run;
  /** For the win card, if the best run was being raced. */
  text: string | null;
  /** It is the best run now. */
  better: boolean;
  /** That has been seen to. */
  kept: boolean;
}

/** They belong to the attempt, so a replay changes nothing about them. */
const wins = new WeakMap<Attempt, Win>();

function winOf(game: Attempt): Win {
  let win = wins.get(game);
  if (!win) {
    const { level } = game;
    const run: Run = { steps: Math.round(game.time * 60), shapes: game.result().shapes, inputs: [...game.inputs] };
    const before = bestRun(level);
    win = { run, text: before && racing() ? raceLine(run, before, level) : null, better: !before || beats(run, before, level), kept: false };
    wins.set(game, win);
  }
  return win;
}

const ShadowIcon = () => (
  <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden>
    <circle cx="8" cy="9" r="6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 3.67" />
    <circle cx="17.5" cy="9" r="6.5" fill="currentColor" />
  </svg>
);

interface Options {
  /** Whether runs of this level are kept: only of the built-in ones, in the barn or on the journey. */
  kept: boolean;
  /** Nothing has been done on the board yet. That is when the switch is there. */
  fresh: boolean;
  result: Result | null;
  overlayRef: RefObject<Overlay>;
  /** On a tall board: how far up the bottom of the screen is. */
  low: number;
}

/**
 * Racing your own best run (game/race/). `layer` goes on the board, between its two canvases: the switch, and the shadow
 * while it is on. `line` goes on the win card.
 */
export function useRace(game: Attempt, { kept, fresh, result, overlayRef, low }: Options): { layer: ReactNode; line: ReactNode } {
  const { level } = game;
  useSyncExternalStore(subscribeRuns, runsVersion);
  const best = kept ? bestRun(level) : null;
  const on = best !== null && racing();
  const [news, setNews] = useState<RaceNews>('on');
  const hear = useCallback((what: RaceNews) => setNews(what), []);
  useEffect(() => {
    if (fresh) setNews((had) => (had === 'home' ? 'on' : had));
  }, [fresh, game]);

  // A win: how did it compare, and is it the one to race from now on?
  const win = kept && result && !game.playback && game.status === 'won' ? winOf(game) : null;
  useEffect(() => {
    if (!win?.better || win.kept) return;
    win.kept = true;
    trustRun(level, win.run);
    // If it can't be fetched or saved, the run is still there to race for the rest of this visit.
    void load().then(({ keep }) => keep(level, win.run, game)).catch(() => {});
  }, [win, level, game]);

  const chip = useRef<HTMLButtonElement>(null);
  const showing = best !== null && fresh && !game.playback;
  useLayoutEffect(() => {
    const el = chip.current;
    const board = el?.offsetParent;
    if (!el || !board) return;
    const place = () => {
      const metre = board.clientWidth / BOARD_W;
      const down = board.clientHeight / (BOARD_H + FLOOR_BAND);
      if (!metre || !down) return;
      const { right, y } = raceSpot(game, el.offsetWidth / metre, el.offsetHeight / down, low);
      el.style.bottom = `${(y - low + FLOOR_BAND) * down}px`;
      el.style.left = right ? 'auto' : '';
      el.style.right = right ? '3%' : '';
    };
    place();
    const seen = new ResizeObserver(place);
    seen.observe(board);
    seen.observe(el);
    return () => seen.disconnect();
  }, [game, showing, low, on, news]);

  const sorry = on && news === 'slow';
  const layer = best && (
    <>
      {on && (
        <Suspense fallback={null}>
          <ShadowLayer game={game} overlayRef={overlayRef} onNews={hear} />
        </Suspense>
      )}
      {showing && (
        <button ref={chip} className="race-chip" role="switch" aria-checked={on} onClick={() => setRacing(!on)}>
          <ShadowIcon />
          <span>
            Race your best
            {sorry && <small>No shadow here: this board is too busy for this device.</small>}
          </span>
          <span className="race-knob" aria-hidden />
        </button>
      )}
      <p className="hidden-text" role="status">
        {on && !fresh && news === 'home' && !result && 'Your best run is home.'}
      </p>
    </>
  );
  const line = win?.text && <p className="race-line">{win.text}</p>;
  return { layer, line };
}
