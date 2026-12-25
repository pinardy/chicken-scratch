import { useEffect, useRef, useState } from 'react';
import type { Attempt } from '../game/undo';
import { FlagIcon, LookIcon } from './icons';
import type { ViewState } from './useGameLoop';
import { PAGE } from './useLookAround';

/** How long the note about a flag stays up (ms). */
const NOTE_TIME = 3000;

interface ControlsProps {
  view: ViewState;
  look: (by: number) => void;
  /** Whether this level has flags, and whether there is one to go back to right now. */
  flags: boolean;
  canGoToFlag: boolean;
  onFlag: () => void;
  /** Point at the flag button, as the way out of a board that has gone still. */
  nudge: boolean;
}

/** For boards taller than the screen: up, down and back to the last flag. */
export function TallControls({ view, look, flags, canGoToFlag, onFlag, nudge }: ControlsProps) {
  // Not `disabled`, which would drop the keyboard focus on getting to the end.
  return (
    <div className="tall-controls" role="group" aria-label="Look around">
      <button className="btn" aria-disabled={!view.up} aria-label="Look up" title="Look up (Page Up, or the mouse wheel)" onClick={() => look(PAGE)}>
        <LookIcon />
        <span className="btn-label">Up</span>
      </button>
      <button className="btn" aria-disabled={!view.down} aria-label="Look down" title="Look down (Page Down, or the mouse wheel)" onClick={() => look(-PAGE)}>
        <LookIcon down />
        <span className="btn-label">Down</span>
      </button>
      {flags && (
        <button
          className={`btn${nudge && canGoToFlag ? ' btn-nudge' : ''}`}
          aria-disabled={!canGoToFlag}
          aria-label="Go on from the last flag"
          title="Go on from the last flag (G)"
          onClick={onFlag}
        >
          <FlagIcon />
          <span className="btn-label">Last flag</span>
        </button>
      )}
    </div>
  );
}

/** What to say when a hen has got to a flag. Null once it has been up for a while. */
export function useFlagNote(game: Attempt, reached: number): string | null {
  const [note, setNote] = useState<string | null>(null);
  const before = useRef({ game, reached });
  useEffect(() => {
    const was = before.current;
    before.current = { game, reached };
    // Another attempt that has as many flags up already is an undo, and one with fewer as well.
    if (was.game !== game || reached <= was.reached) return setNote(null);
    const all = game.flags!.flags.length;
    setNote(`Flag ${reached} of ${all}! ${game.playback ? '' : 'From now on you can go on from here.'}`.trim());
    const timer = setTimeout(() => setNote(null), NOTE_TIME);
    return () => clearTimeout(timer);
  }, [game, reached]);
  return note;
}
