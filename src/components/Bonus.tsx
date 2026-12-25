import type { Ref } from 'react';
import { bonusText } from '../game/bonus';
import type { Game } from '../game/engine';
import type { Bonus } from '../game/types';
import { FeatherIcon } from './icons';

interface LineProps {
  bonus: Bonus;
  /** Whether the player already has this level's feather. */
  feather: boolean;
  /** How it stands in this attempt, once that is settled either way. */
  state: 'missed' | 'done' | null;
  spentRef: Ref<HTMLSpanElement>;
}

/** The challenge while playing: a paper strip tucked under the goal sign. It is struck through once it is out of reach. */
export function BonusLine({ bonus, feather, state, spentRef }: LineProps) {
  return (
    <p className={`bonus-line${state ? ` bonus-${state}` : ''}`}>
      <FeatherIcon on={feather} size={17} />
      <span className="hidden-text">{feather ? 'Challenge, feather earned: ' : 'Challenge: '}</span>
      <span className="bonus-text">{bonusText(bonus)}</span>
      {bonus.type === 'ink' && <span className="bonus-spent" ref={spentRef} />}
      <span className="hidden-text" role="status">
        {state === 'missed' ? 'Challenge missed this time.' : state === 'done' ? 'Challenge met. Now solve the level.' : ''}
      </span>
    </p>
  );
}

/** Keeps the ink readout in step, straight to the DOM like the clock. Call the result every frame. Ink golf adds something to it, up to a limit. */
export function spentWriter(el: HTMLElement | null, game: Game): () => void {
  if (!el) return () => {};
  let shown = '';
  return () => {
    const { plus = 0, most = Infinity } = el.dataset;
    const spent = `${Math.min(Number(most), game.inkSpent + Number(plus)).toFixed(1)} m`;
    if (spent !== shown) el.textContent = shown = spent;
  };
}

interface CardProps {
  id: string;
  bonus: Bonus;
  met: boolean;
  /** Whether the player had the feather before this attempt. */
  had: boolean;
}

/** The challenge on the win card: met, or there to be tried. Nothing for a feather that wasn't up for grabs. */
export function BonusCard({ id, bonus, met, had }: CardProps) {
  if (had && !met) return null;
  return (
    <div className={`bonus-card${met ? ' bonus-card-met' : ''}${met && !had ? ' bonus-card-new' : ''}`} id={id}>
      <span className={met ? 'pop' : undefined}>
        <FeatherIcon on={met} size={34} />
      </span>
      <p>
        <strong>{!met ? 'Win a feather' : had ? 'Challenge met again' : 'Feather earned'}</strong>
        {bonusText(bonus)}
      </p>
    </div>
  );
}
