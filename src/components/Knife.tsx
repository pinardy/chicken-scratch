import { useCallback, useEffect, useState } from 'react';
import type { Status } from '../game/types';
import type { Attempt } from '../game/undo';
import type { useEraser } from './Eraser';
import { inDialog } from './FastForward';

/** More than this many are shown as a number. */
const ROW = 2;

/**
 * The knife on levels that have one. Its button or the K key takes it in hand, and then a swipe cuts instead of drawing. Like the eraser it goes
 * back by itself once it has cut something, so that the next line can be drawn right away. A swipe that met nothing leaves it in hand for another try.
 * `acts` changes with every cut.
 */
export function useKnife(game: Attempt, { status, shapes }: { status: Status; shapes: number; acts: number }, eraser: ReturnType<typeof useEraser>) {
  const total = game.level.knives ?? 0;
  const left = game.knife?.left ?? 0;
  const usable = left > 0 && (status === 'running' || (status === 'ready' && shapes > 0)) && !game.playback;
  const [held, setHeld] = useState<Attempt | null>(null);
  const [told, setTold] = useState('');

  const { on: erasing, toggle: toggleEraser } = eraser;
  const toggle = useCallback(() => {
    if (!usable) return;
    if (erasing) toggleEraser();
    setHeld((was) => (was === game ? null : game));
  }, [usable, game, erasing, toggleEraser]);
  // One tool in the hand at a time.
  useEffect(() => {
    if (erasing) setHeld(null);
  }, [erasing]);
  /** Something has just been cut. */
  const cut = useCallback(() => {
    setHeld(null);
    const more = game.knife!.left;
    setTold(`Cut. ${more ? `The knife is good for ${more} more.` : 'That was the last cut.'}`);
  }, [game]);

  useEffect(() => {
    if (!total) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'k' && e.key !== 'K') || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total, toggle]);

  return { total, left, usable, on: usable && held === game && !erasing, toggle, cut, told: left < total ? told : '' };
}

const KnifeIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'rubber rubber-left' : 'rubber'}>
    <path className="knife-blade" d="M2 2.6c4.6.5 7.6 3 9.9 6.6l-2.7 2.7C5.7 9.5 3 6.7 2 2.6z" />
    <path className="knife-grip" d="m9.5 11.5 2-2 5.7 5.7a1.4 1.4 0 0 1-2 2z" />
  </svg>
);

/** Among the readouts under the board, and built like the eraser's: how many cuts are left. All of it is the button that takes the knife in hand. */
export function KnifeStat({ knife: { total, left, usable, on, toggle } }: { knife: ReturnType<typeof useKnife> }) {
  return (
    <div className={`stat-pins stat-eraser stat-knife${on ? ' stat-eraser-on' : ''}`}>
      <dt>Knife</dt>
      <dd>
        <button
          aria-pressed={on}
          // Not `disabled`, which would drop the keyboard focus on the way to the first shape.
          aria-disabled={!usable}
          aria-label={`Knife, ${left} left`}
          title="Knife (K). Swipe across a line to cut it."
          onClick={toggle}
        >
          {total <= ROW ? Array.from({ length: total }, (_, i) => <KnifeIcon key={i} left={i < left} />) : <KnifeIcon left={left > 0} />}
        </button>
      </dd>
      <dd className="par">{left} left</dd>
    </div>
  );
}

/** What it says on the board while the knife is in hand. */
export const KNIFE_NOTE = 'Swipe across a line to cut it.';
