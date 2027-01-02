import { useCallback, useEffect, useState } from 'react';
import { PEN_BLURBS, PEN_NAMES, PEN_SHORT, PEN_W, describePens } from '../game/nibs';
import type { PenId } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import '../styles/pens.css';

/** The key that takes the next pen, and with Shift the one before. The number keys are the ink pots'. */
const KEY = 'p';

/**
 * Which pen the next shape is drawn with, on levels with `pens`. The choice is kept from one attempt to the next, as the ink is, and the
 * game is told of it (`game.penPick`), which is what gets into the recorded shape.
 */
export function usePens(game: Attempt) {
  const pens = game.level.pens ?? [];
  const [picked, setPicked] = useState<PenId>(game.penPick);
  const pen = pens.includes(picked) ? picked : (pens[0] ?? 'normal');
  useEffect(() => {
    game.penPick = pen;
  }, [game, pen]);

  // Ready-made shapes are all of one thickness, so there is nothing to pick on a stamp level.
  const many = pens.length > 1 && !game.level.stamps;
  useEffect(() => {
    if (!many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== KEY || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      setPicked((was) => pens[(Math.max(0, pens.indexOf(was)) + (e.shiftKey ? pens.length - 1 : 1)) % pens.length]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [many, pens]);
  /** After an undo: the pen that was picked then. */
  const follow = useCallback((next: Attempt) => setPicked(next.penPick), []);

  const told = pens.filter((p) => p !== 'normal').length > 0 && !game.level.stamps;
  return {
    pens: many ? pens : [],
    pen,
    pick: setPicked,
    follow,
    about: !told
      ? ''
      : `${many ? `There are ${pens.length} pens to draw with: ${pens.map((p) => PEN_NAMES[p].toLowerCase()).join(', ')}. ${KEY.toUpperCase()} takes the next one.` : `Lines here are drawn with the ${PEN_NAMES[pens[0]].toLowerCase()}.`} ${describePens(pens)}`,
  };
}

/** A stroke as wide as the pen's, next to the two others: which is which shows without the colour, and without the name. */
function NibIcon({ pen }: { pen: PenId }) {
  return (
    <svg className="pen-nib-icon" viewBox="0 0 30 18" width="30" height="18" aria-hidden>
      <path d="M4 12c4-8 7-8 11-3s7 5 11-3" fill="none" stroke="currentColor" strokeWidth={(PEN_W[pen] / PEN_W.normal) * 3.2} strokeLinecap="round" />
    </svg>
  );
}

/** The nibs, on levels with a choice of pens. Nothing at all where there is none. */
export function PenPicker({ pens: { pens, pen, pick }, disabled }: { pens: ReturnType<typeof usePens>; disabled: boolean }) {
  if (pens.length < 2) return null;
  return (
    <div className="pen-picker" role="radiogroup" aria-label="Pen for the next shape">
      {pens.map((p) => (
        <label key={p} className="pen-nib" title={`${PEN_NAMES[p]} (${KEY.toUpperCase()} takes the next pen)`}>
          <input type="radio" name="pen" checked={p === pen} onChange={() => pick(p)} disabled={disabled} aria-label={`${PEN_NAMES[p]}: ${PEN_BLURBS[p]}`} />
          <NibIcon pen={p} />
          <span className="pen-nib-name" aria-hidden>
            {PEN_SHORT[p]}
          </span>
        </label>
      ))}
      <p className="pen-note" aria-hidden>
        {PEN_BLURBS[pen]}
      </p>
    </div>
  );
}
