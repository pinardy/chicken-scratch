import { useCallback, useEffect, useState } from 'react';
import { sfx } from '../game/sound';
import { Rewinder, flagGoal, lastInput, type Attempt, type Undoable } from '../game/undo';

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
  cut: 'Undo the cut',
  whistle: 'Undo the whistle',
  place: 'Undo putting it there',
  hop: 'Undo the hop',
  swap: 'Undo the swap',
  frost: 'Undo the frost',
  scare: 'Undo the scarecrow',
  rewind: 'Undo the rewind',
  gust: 'Undo the gust',
  clone: 'Undo the double',
  flip: 'Undo the lever',
};
/** Everything there is to go back to: just before the last thing they did, or the last flag. */
type Way = Undoable | 'flag';
const TOLD: Record<Way, string> = {
  flag: 'Back at the last flag.',
  shape: 'Took back the last shape.',
  pin: 'Took back the last pin.',
  start: 'Everything is held again.',
  rub: 'Brought back what was rubbed out.',
  shot: 'Back before the slingshot was let go.',
  cut: 'Back before the cut.',
  whistle: 'Back before the whistle.',
  place: 'Back to where it was to begin with.',
  hop: 'Back before the hop.',
  swap: 'Back before the swap.',
  frost: 'Back before the frost.',
  scare: 'Took back the scarecrow.',
  rewind: 'Back before the rewind.',
  gust: 'Back before the gust.',
  clone: 'Took back the double.',
  flip: 'Back before the lever was flipped.',
};

/**
 * Taking back the last shape, pin, rubbing out, cut, whistle, placing or "Let go". `inputs` is anything that changes when the player does one of
 * those, or gets to a flag. `onUndone` gets the attempt to carry on with in place of this one. With `off` only a line in progress can be given up,
 * and with 'undo' for it there is still the way back to a flag.
 */
export function useUndo(attempt: Attempt, inputs: string, onUndone: (next: Attempt, toFlag: boolean) => void, off: boolean | 'undo' = false) {
  const [rewinder] = useState(() => new Rewinder());
  /** What the latest undo did, for screen readers. */
  const [told, setTold] = useState('');

  /** The attempt being taken back a step, where that takes longer than a moment. */
  const [rewinding, setRewinding] = useState<{ attempt: Attempt; to: Way } | null>(null);

  const swap = useCallback(
    (next: Attempt, what: Way) => {
      sfx.undo();
      setRewinding(null);
      const { length } = next.shapes.filter((d) => !d.gone);
      const news = `${TOLD[what]}${next.placing ? '' : ` ${length} ${length === 1 ? 'shape' : 'shapes'} on the board.`}${next.waiting ? ' It is held still.' : ''}`;
      // The same words twice over are only read out once, unless something about them is different.
      setTold((before) => (before === news ? `${news}\u00a0` : news));
      onUndone(next, what === 'flag');
    },
    [onUndone],
  );

  useEffect(() => {
    if (off === true) return;
    let raf = 0;
    const asked = rewinding?.attempt === attempt ? rewinding.to : null;
    const work = () => {
      const now = performance.now();
      if (asked) {
        const next = asked === 'flag' ? rewinder.toFlag(attempt, now + WAITING_BUDGET) : rewinder.undo(attempt, now + WAITING_BUDGET);
        if (next) return swap(next, asked);
      } else {
        const busy = attempt.status === 'running' && attempt.isMoving();
        if (rewinder.prepare(attempt, now + (busy ? BUSY_BUDGET : IDLE_BUDGET))) return;
      }
      raf = requestAnimationFrame(work);
    };
    raf = requestAnimationFrame(work);
    return () => cancelAnimationFrame(raf);
  }, [attempt, inputs, rewinder, rewinding, swap, off]);

  const goBack = useCallback(
    (to: Way | null) => {
      if (off === true || (off && to !== 'flag') || !to || rewinding?.attempt === attempt) return;
      const until = performance.now() + INSTANT;
      const next = to === 'flag' ? rewinder.toFlag(attempt, until) : rewinder.undo(attempt, until);
      if (next) return swap(next, to);
      // Nothing more should happen on a board that is about to be taken back. Drawing on it is off as well.
      attempt.waiting = true;
      setRewinding({ attempt, to });
    },
    [attempt, rewinder, rewinding, swap, off],
  );

  const undo = useCallback(() => {
    // A line in progress is the last thing they did. It has not become anything yet, so time doesn't turn back.
    if (attempt.stroke || attempt.pull) attempt.cancelStroke();
    else goBack(lastInput(attempt));
  }, [attempt, goBack]);

  const toFlag = useCallback(() => {
    attempt.cancelStroke();
    goBack(flagGoal(attempt) && 'flag');
  }, [attempt, goBack]);

  return { undo, last: off ? null : lastInput(attempt), toFlag, canGoToFlag: off !== true && flagGoal(attempt) !== null, told, rewinding: rewinding?.attempt === attempt };
}
