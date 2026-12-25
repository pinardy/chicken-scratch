import { useEffect, useRef } from 'react';
import { INK_CHOICES } from '../game/inks';
import type { InkChoice } from '../game/types';
import { InkChip, InkSwatch } from './InkChip';

interface Props {
  inks: readonly InkChoice[];
  picked: InkChoice;
  onPick: (ink: InkChoice) => void;
  /** Once the attempt is over there is nothing left to draw. */
  disabled: boolean;
}

/** The pots of ink on levels with a choice, and what the picked one does. */
export function InkPicker({ inks, picked, onPick, disabled }: Props) {
  const pots = useRef<HTMLDivElement>(null);

  // A number key can move the pick while a pot has the focus; the focus should go along.
  useEffect(() => {
    if (pots.current?.contains(document.activeElement)) pots.current.querySelector<HTMLInputElement>(':checked')?.focus();
  }, [picked]);

  return (
    <>
      <div className="ink-pots" role="radiogroup" aria-label="Ink for the next shape" ref={pots}>
        {inks.map((ink, i) => {
          const { label, blurb } = INK_CHOICES[ink];
          return (
            <label key={ink} className="ink-pot" title={`${label} (${i + 1})`}>
              <input
                type="radio"
                name="ink"
                checked={ink === picked}
                onChange={() => onPick(ink)}
                disabled={disabled}
                aria-label={`${label}: ${blurb}`}
              />
              <InkSwatch ink={ink} />
              <span className="ink-pot-name" aria-hidden>
                {label.replace(/(ing)? ink$/, '')}
              </span>
              <kbd aria-hidden>{i + 1}</kbd>
            </label>
          );
        })}
      </div>
      <InkChip ink={picked} />
    </>
  );
}
