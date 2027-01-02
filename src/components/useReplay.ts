import { useCallback, useEffect, useState } from 'react';
import { lessMotion } from '../game/motion';
import { Playback } from '../game/playback';
import { sfx } from '../game/sound';
import type { Status } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import { usePaused } from './modal';

/** How long (ms) the end of a replay stays in view before the result comes back. */
const LINGER = 1400;

/** The attempt on the board, or the one it is a replay of: the one that the player played. */
export const ownAttempt = (game: Attempt): Attempt => (game instanceof Playback ? game.then : game);

/**
 * Showing a win again. The replay is an attempt that takes the place of the won one for as long as it lasts, by way
 * of `swap`. Anything else that swaps the attempt, like a restart, ends it too.
 */
export function useReplay(game: Attempt, status: Status, swap: (next: Attempt) => void) {
  const playing = game instanceof Playback ? game : null;
  /** The last attempt that was replayed. */
  const [shown, setShown] = useState<Attempt | null>(null);

  const start = useCallback(() => {
    if (game.playback || game.status !== 'won') return;
    // The win may have come in the middle of another line, with the finger still down.
    game.cancelStroke();
    setShown(game);
    // A whistle is heard from the board itself.
    const sound = {
      shape: () => sfx.draw(),
      pin: () => sfx.pin(),
      start: () => sfx.letGo(),
      rub: () => sfx.rub(),
      shot: () => sfx.twang(1),
      cut: () => sfx.cut(),
      whistle: () => {},
      place: () => sfx.setDown(),
      // A line each. What the board sounds by itself (gameSounds.ts) needs nothing here.
      hop: () => {},
      swap: () => {},
      frost: () => {},
      scare: () => {},
      rewind: () => {},
      gust: () => {},
      clone: () => {},
      flip: () => {},
    };
    swap(
      new Playback(
        game,
        (what, { drawn, mirror }) => {
          if (what === 'shape' && mirror) sfx.reflect();
          if (what === 'shape' && drawn.slice(mirror ? -2 : -1).some((d) => d.rope?.ties.some(Boolean))) sfx.tie();
          else if (what === 'shape' && game.stamps) sfx.stamp();
          else sound[what]();
        },
        lessMotion(),
      ),
    );
  }, [game, swap]);

  const stop = useCallback(() => {
    if (playing) swap(playing.then);
  }, [playing, swap]);

  const paused = usePaused();
  useEffect(() => {
    if (!playing || status !== 'won' || paused) return;
    const timer = setTimeout(stop, LINGER);
    return () => clearTimeout(timer);
  }, [playing, status, stop, paused]);

  // Ahead of the game's own shortcuts: Esc leaves the replay, not the level, and there is nothing to give hints for.
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (inDialog(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') stop();
      else if (e.key !== 'h' && e.key !== 'H') return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [playing, stop]);

  /** The result is back up after a replay, so it is no news. */
  const over = !playing && shown === game;
  return { playing: playing !== null, over, start, stop, told: playing ? 'Replay started.' : over ? 'Replay over.' : '' };
}
