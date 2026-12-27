import { useState, useSyncExternalStore } from 'react';
import { currentFavourites, subscribeFavourites, toggleFavourite, type Favourites } from '../game/favourites';
import { sfx } from '../game/sound';

/** Which levels have a heart, kept up to date. */
export const useFavourites = (): Favourites => useSyncExternalStore(subscribeFavourites, currentFavourites);

/** Filled for a favourite, an outline for what could be one. */
export const HeartIcon = ({ on, size = 20 }: { on: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className={on ? 'heart heart-on' : 'heart'}>
    <path d="M10 17.2C4.4 13.2 1.8 10.2 1.8 7a4.2 4.2 0 0 1 8.2-1.4A4.2 4.2 0 0 1 18.2 7c0 3.2-2.6 6.2-8.2 10.2z" />
  </svg>
);

/** Makes a level a favourite, or no longer. On its sign and on its win card, which stay in step. */
export function HeartButton({ id, size }: { id: string; size?: number }) {
  const on = useFavourites().has(id);
  // It only beats when it has just been given, not whenever the level is opened.
  const [given, setGiven] = useState(false);
  return (
    <button
      type="button"
      className={`heart-btn${given && on ? ' heart-given' : ''}`}
      aria-pressed={on}
      aria-label="Favourite"
      title={on ? 'One of your favourites' : 'Make it a favourite'}
      onClick={() => {
        const now = toggleFavourite(id);
        setGiven(now);
        if (now) sfx.heart();
      }}
    >
      <HeartIcon on={on} size={size} />
    </button>
  );
}
