import { useCallback, useEffect, useState } from 'react';
import { sfx } from '../game/sound';
import { Rewinder, lastInput, type Attempt, type Undoable } from '../game/undo';

/** Milliseconds per frame spent on getting ready for the next undo: while things move, and while nothing does. */
const BUSY_BUDGET = 3;
const IDLE_BUDGET = 8;
/** And once it has been asked for but isn't ready: all there is, without freezing the page. */
const WAITING_BUDGET = 14;
/** Shorter than this (ms) it feels instant, so then there is no need to say "Rewinding". */
const INSTANT = 60;

export const UNDO_LABEL: Record<Undoable, string> = {
  shape: 'Undo last shape',
  pin: 'Undo last pin',
  start: 'Undo letting go',
  rub: 'Undo rubbing out',
  shot: 'Undo the slingshot',
};
const TOLD: Record<Undoable, string> = {
  shape: 'Took back the last shape.',
  pin: 'Took back the last pin.',
  start: 'Everything is held again.',
  rub: 'Brought back what was rubbed out.',
  shot: 'Back before the slingshot was let go.',
};

/**
 * Taking back the last shape, pin, rubbing out or "Let go". `inputs` is anything that changes when the player does one of
 * those. `onUndone` gets the attempt to carry on with in place of this one.
 */
export function useUndo(attempt: Attempt, inputs: string, onUndone: (next: Attempt) => void) {
  const [rewinder] = useState(() => new Rewinder());
  /** What the latest undo did, for screen readers. */
  const [told, setTold] = useState('');

  /** The attempt being taken back a step, where that takes longer than a moment. */
  const [rewinding, setRewinding] = useState<Attempt | null>(null);

  const swap = useCallback(
    (next: Attempt, what: Undoable) => {
      sfx.undo();
      setRewinding(null);
      const { length } = next.shapes.filter((d) => !d.gone);
      const news = `${TOLD[what]} ${length} ${length === 1 ? 'shape' : 'shapes'} on the board.${next.waiting ? ' It is held still.' : ''}`;
      // The same words twice over are only read out once, unless something about them is different.
      setTold((before) => (before === news ? `${news}\u00a0` : news));
      onUndone(next);
    },
    [onUndone],
  );

  useEffect(() => {
    let raf = 0;
    const asked = rewinding === attempt;
    const work = () => {
      const now = performance.now();
      const what = lastInput(attempt);
      if (asked && what) {
        const next = rewinder.undo(attempt, now + WAITING_BUDGET);
        if (next) return swap(next, what);
      } else {
        const busy = attempt.status === 'running' && attempt.isMoving();
        if (rewinder.prepare(attempt, now + (busy ? BUSY_BUDGET : IDLE_BUDGET))) return;
      }
      raf = requestAnimationFrame(work);
    };
    raf = requestAnimationFrame(work);
    return () => cancelAnimationFrame(raf);
  }, [attempt, inputs, rewinder, rewinding, swap]);

  const undo = useCallback(() => {
    // A line in progress is the last thing they did. It has not become anything yet, so time doesn't turn back.
    if (attempt.stroke || attempt.pull) return attempt.cancelStroke();
    const what = lastInput(attempt);
    if (!what || rewinding === attempt) return;
    const next = rewinder.undo(attempt, performance.now() + INSTANT);
    if (next) return swap(next, what);
    // Nothing more should happen on a board that is about to be taken back. Drawing on it is off as well.
    attempt.waiting = true;
    setRewinding(attempt);
  }, [attempt, rewinder, rewinding, swap]);

  return { undo, last: lastInput(attempt), told, rewinding: rewinding === attempt };
}
