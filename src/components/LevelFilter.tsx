import { type Ref, useState } from 'react';
import { FILTERS, type Filter } from '../game/whatsLeft';
import { Mascot } from './Hen';

/** Outlives the barn, which goes away while a level is played, but not the page. */
let kept: Filter = 'all';

/** The barn comes back with all of its levels. */
export const forgetFilter = (): void => void (kept = 'all');

export function useLevelFilter(): [Filter, (filter: Filter) => void] {
  const [filter, setFilter] = useState(kept);
  return [
    filter,
    (next) => {
      kept = next;
      setFilter(next);
    },
  ];
}

interface Props {
  filter: Filter;
  onChange: (filter: Filter) => void;
  /** How many levels are left with this filter. */
  count: number;
  ref: Ref<HTMLSelectElement>;
}

export function LevelFilter({ filter, onChange, count, ref }: Props) {
  return (
    <div className="level-filter">
      <label>
        <span>Show</span>
        <select ref={ref} value={filter} onChange={(e) => onChange(e.target.value as Filter)}>
          {FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <p role="status">
        {count} {count === 1 ? 'level' : 'levels'}
      </p>
    </div>
  );
}

const NOTHING_LEFT: Record<Exclude<Filter, 'all'>, string> = {
  unsolved: 'You have solved every level in the barn.',
  stars: 'Every level you have solved has all its stars.',
  feathers: 'You have the feather of every level you have solved.',
  favourites: 'Tap the heart on the sign of a level you like, and you will find it here.',
};

/** In place of the stalls when the filter leaves none. */
export function NothingLeft({ filter, onShowAll, ref }: { filter: Filter; onShowAll: () => void; ref: Ref<HTMLButtonElement> }) {
  return (
    <div className="nothing-left">
      <Mascot />
      <p>
        <strong>{filter === 'favourites' ? 'No favourites yet' : 'Nothing left here!'}</strong>
        {filter !== 'all' && NOTHING_LEFT[filter]}
      </p>
      <button className="btn btn-primary" ref={ref} onClick={onShowAll}>
        Show all levels
      </button>
    </div>
  );
}
