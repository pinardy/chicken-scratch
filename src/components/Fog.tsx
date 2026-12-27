import { useEffect, useRef, type MouseEvent } from 'react';
import { fogOf } from '../game/fog';
import type { Attempt } from '../game/undo';

/** What the board's own note says about the fog, if there is nothing more pressing. `drawn` is how many shapes are on the board. */
export function fogNote({ level }: Attempt, look: number | null, fogged: boolean, drawn: number): string | null {
  if (look !== null && drawn === 0) return level.intro ?? 'Have a good look. Fog is coming in.';
  return fogged && drawn === 0 ? 'Draw from memory.' : null;
}

/** Beside that note: how long there is left to look, or the way to another look. */
export function FogExtra({ game, look, fogged }: { game: Attempt; look: number | null; fogged: boolean }) {
  if (look !== null) return <span className="fog-count">Fog in {look}</span>;
  if (!fogged) return null;
  const again = (e: MouseEvent) => {
    fogOf(game)?.again();
    // The button goes. For those who use a keyboard the focus has to be somewhere.
    if (e.detail === 0) document.querySelector<HTMLElement>('.btn-hint')?.focus();
  };
  return (
    <button className="note-btn fog-again" onClick={again}>
      Look again
    </button>
  );
}

/** For screen readers. */
export function FogTold({ look, fogged, over }: { look: number | null; fogged: boolean; over: boolean }) {
  return (
    <p className="hidden-text" role="status">
      {over ? '' : look !== null ? 'You can see the board.' : fogged ? 'The fog is in. Draw from memory.' : 'The fog has lifted.'}
    </p>
  );
}

/** How long the sign of a boss hangs over the board (s, see boss.css). */
const PLAQUE = 2.1;

/** Has the look at a boss wait for its sign to go. Returns whether the player has got by on a single look since they opened the level. */
export function useSingleLook(game: Attempt, fogged: boolean): () => boolean {
  const { level } = game;
  const first = useRef(game);
  useEffect(() => {
    if (level.boss) fogOf(first.current)?.hold(PLAQUE);
  }, [level]);
  const looks = useRef(0);
  useEffect(() => {
    if (fogged) looks.current++;
  }, [fogged]);
  return () => looks.current === 1;
}
