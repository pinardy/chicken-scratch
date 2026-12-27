import { useEffect, useRef, useState } from 'react';
import {
  BREEDS,
  HATS,
  ITEMS,
  PLAIN,
  isEarned,
  isWorn,
  markSeen,
  nameInText,
  nextPrize,
  starsNeeded,
  unseenItems,
  wear,
  type Item,
} from '../game/flock';
import { HenPicture, useOutfit, withItem } from './Hen';
import { BackIcon, FeatherIcon, GoldenEggIcon, Star } from './icons';

interface Props {
  /** Total stars earned. */
  stars: number;
  /** Feathers earned, one for each extra challenge met. */
  feathers: number;
  /** Golden eggs found. */
  eggs: number;
  onBack: () => void;
}

/**
 * The wardrobe: the hen in the henhouse window, and a wall of nest boxes to pick from. Breeds and
 * hats are two plain radio groups, so arrow keys, focus and screen readers work without extra code.
 */
export function Henhouse({ stars, feathers, eggs, onBack }: Props) {
  const outfit = useOutfit();
  const heading = useRef<HTMLHeadingElement>(null);
  // Remembered from before this visit marks them as seen, so the tags stay up while the player looks.
  const [fresh] = useState(() => unseenItems(stars));
  const breed = BREEDS.find((b) => b.id === outfit.breed)!;
  const hat = HATS.find((h) => h.id === outfit.hat)!;
  const have = ITEMS.filter((i) => isEarned(i, stars)).length;
  const next = nextPrize(stars);
  const plume = ITEMS.find((i) => i.feathers && !isEarned(i, stars));
  const laid = ITEMS.filter((i) => i.eggs && !isEarned(i, stars)).sort((a, b) => a.eggs! - b.eggs!)[0];

  useEffect(() => {
    markSeen(fresh);
  }, [fresh]);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const boxes = (legend: string, items: Item[]) => (
    <fieldset className={`nests nests-${items[0].kind}`}>
      <legend>{legend}</legend>
      <div className="nest-wall">
        {items.map((item) => {
          const open = isEarned(item, stars);
          return (
            <label key={item.id} className={`nest${open ? '' : ' nest-locked'}`}>
              <input
                type="radio"
                name={item.kind}
                checked={isWorn(item, outfit)}
                disabled={!open}
                onChange={() => wear(item)}
              />
              <span className="nest-box">
                {/* A locked breed is bareheaded, to show as much of her as the dark allows. */}
                <HenPicture
                  outfit={withItem(open ? outfit : PLAIN, item)}
                  size={96}
                  shadow={open ? undefined : item.kind}
                />
              </span>
              <span className="nest-plate">
                <span className="nest-name">{item.name}</span>
                {!open && (
                  <span className="nest-cost">
                    <span className="hidden-text">, locked, needs </span>
                    {item.feathers ? <FeatherIcon on size={15} /> : item.eggs ? <GoldenEggIcon size={15} /> : <Star on size={13} />}
                    {item.feathers ?? item.eggs ?? starsNeeded(item)}
                    <span className="hidden-text"> {item.feathers ? 'feathers' : item.eggs ? 'golden eggs' : 'stars'}</span>
                  </span>
                )}
              </span>
              {fresh.includes(item) && <span className="new-tag">New</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <main className="select henhouse">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Barn (Esc)">
        <BackIcon />
        Barn
      </button>

      <div className="coop">
        <header className="coop-roof">
          <h1 className="wordmark" ref={heading} tabIndex={-1}>
            Henhouse
          </h1>
        </header>

        <div className="coop-wall">
          <section className="coop-show" aria-label="Your hen">
            <div className="coop-window">
              {/* Keyed so that each change of outfit replays her little hop. */}
              <HenPicture
                key={`${outfit.breed} ${outfit.hat}`}
                outfit={outfit}
                size={230}
                label={`${breed.name}, ${nameInText(hat)}`}
              />
            </div>
            <div className="coop-notes">
              <p className="coop-name">{breed.name}</p>
              <p className="coop-count">
                {have} of {ITEMS.length} collected
              </p>
              {next ? (
                <>
                  <p className="coop-next">
                    <Star on size={16} />
                    {next.toGo} more {next.toGo === 1 ? 'star' : 'stars'} to the {nameInText(next.item)}
                  </p>
                  <p className="coop-tip">Go back to a solved level for the stars you missed.</p>
                </>
              ) : (
                !plume && !laid && <p className="coop-next">You have collected them all.</p>
              )}
              {plume && (
                <>
                  <p className="coop-next">
                    <FeatherIcon on size={18} />
                    {plume.feathers! - feathers} more {plume.feathers! - feathers === 1 ? 'feather' : 'feathers'} to the{' '}
                    {nameInText(plume)}
                  </p>
                  <p className="coop-tip">A solved level has a challenge in store that earns one.</p>
                </>
              )}
              {laid && (
                <>
                  <p className="coop-next">
                    <GoldenEggIcon size={18} />
                    {laid.eggs! - eggs} more golden {laid.eggs! - eggs === 1 ? 'egg' : 'eggs'} to the {nameInText(laid)}
                  </p>
                  <p className="coop-tip">Every chapter hides one, in one of its levels.</p>
                </>
              )}
            </div>
          </section>

          <div className="coop-pick">
            {boxes('Breeds', BREEDS)}
            {boxes('Hats', HATS)}
          </div>
        </div>
        <div className="barn-ground" aria-hidden />
      </div>
    </main>
  );
}
