import { countEggs, eggLevels, loadBasket } from '../game/eggBasket';
import { GoldenEggIcon } from './icons';

/** On the win card: the egg that was found on the way. It is in the basket by then. */
export function GoldenCard() {
  return (
    <div className="bonus-card golden-card">
      <span className="pop">
        <GoldenEggIcon size={36} />
      </span>
      <p>
        <strong>Golden egg found</strong>
        {countEggs(loadBasket())} of {eggLevels().length} so far
      </p>
    </div>
  );
}

/** Under the name of a chapter in the barn. */
export function EggNote({ egg }: { egg: 'found' | 'hidden' | null }) {
  if (!egg) return null;
  return (
    <p className={`egg-note egg-note-${egg}`}>
      <GoldenEggIcon size={16} />
      {egg === 'found' ? 'Golden egg found' : 'A golden egg is hidden in this chapter.'}
    </p>
  );
}
