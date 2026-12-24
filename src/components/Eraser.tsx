import { useCallback, useEffect, useState } from 'react';
import type { Status } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';

/** More than this many are shown as a number. */
const ROW = 3;

/**
 * The eraser on levels that have one. A tap on a drawn shape rubs it out at any time; taking the eraser in hand, with
 * its button or the E key, is the careful way: nothing can be drawn by mistake, and it needn't be aimed as well. It
 * goes back by itself after one shape, so that the next line can be drawn right away.
 * `rubs` is how many shapes have been rubbed out so far.
 */
export function useEraser(game: Attempt, { status, rubs }: { status: Status; rubs: number }) {
  const total = game.level.erasers ?? 0;
  const left = total - rubs;
  const usable = left > 0 && status === 'running' && !game.playback;
  const [held, setHeld] = useState<Attempt | null>(null);
  const [told, setTold] = useState('');

  const toggle = useCallback(() => {
    if (usable) setHeld((was) => (was === game ? null : game));
  }, [usable, game]);
  /** A shape has just been rubbed out. */
  const rubbed = useCallback(() => {
    setHeld(null);
    const { left: more } = game.eraser!;
    setTold(`Rubbed out. ${more ? `The eraser is good for ${more} more.` : 'The eraser is used up.'}`);
  }, [game]);

  useEffect(() => {
    if (!total) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'e' && e.key !== 'E') || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total, toggle]);

  return { total, left, usable, on: usable && held === game, toggle, rubbed, told: rubs ? told : '' };
}

const EraserIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'rubber rubber-left' : 'rubber'}>
    <path className="rubber-tip" d="m2.6 11.2 3.9-3.9 6.2 6.2-3.9 3.9a1.6 1.6 0 0 1-2.3 0l-3.9-3.9a1.6 1.6 0 0 1 0-2.3z" />
    <path className="rubber-sleeve" d="m6.5 7.3 4.7-4.7a1.6 1.6 0 0 1 2.3 0l3.9 3.9a1.6 1.6 0 0 1 0 2.3l-4.7 4.7z" />
  </svg>
);

/** Among the readouts under the board: how much rubbing out is left. All of it is the button that takes the eraser in hand. */
export function EraserStat({ eraser: { total, left, usable, on, toggle } }: { eraser: ReturnType<typeof useEraser> }) {
  return (
    <div className={`stat-pins stat-eraser${on ? ' stat-eraser-on' : ''}`}>
      <dt>Eraser</dt>
      <dd>
        <button
          aria-pressed={on}
          // Not `disabled`, which would drop the keyboard focus on the way to the first shape.
          aria-disabled={!usable}
          aria-label={`Eraser, ${left} left`}
          title="Eraser (E). You can also just tap a shape."
          onClick={toggle}
        >
          {total <= ROW ? Array.from({ length: total }, (_, i) => <EraserIcon key={i} left={i < left} />) : <EraserIcon left={left > 0} />}
        </button>
      </dd>
      <dd className="par">{left} left</dd>
    </div>
  );
}

/** What it says on the board while the eraser is in hand. */
export function eraserNote(inkLimit?: number): string {
  return `Tap a shape to rub it out. It still counts as a shape${inkLimit === undefined ? '' : ', and its ink stays spent'}.`;
}
