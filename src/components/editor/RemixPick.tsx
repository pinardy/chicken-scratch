import { useMemo, useState } from 'react';
import { remix } from '../../editor/remix';
import { LEVELS, SECTIONS, sectionOf } from '../../game/levels';
import { loadProgress } from '../../game/storage';

interface Props {
  /** A copy is among the player's own levels now. */
  onMade: (id: string) => void;
  /** The browser wouldn't keep it. */
  onFull: () => void;
}

/**
 * Start from a level of the game instead of an empty board. Only the ones the player has solved are on the list, so
 * that the editor is no way round a puzzle.
 */
export function RemixPick({ onMade, onFull }: Props) {
  const { groups, left } = useMemo(() => {
    const progress = loadProgress();
    const solved = LEVELS.map((level, i) => ({ level, number: i + 1 })).filter(({ level }) => progress[level.id]);
    // Tall boards are what the editor can't hold. Whether it can hold the one that is picked is looked into then.
    const fit = solved.filter(({ level }) => !level.tall);
    return {
      groups: SECTIONS.map((s) => ({ ...s, levels: fit.filter(({ level }) => sectionOf(level) === s.id) })).filter((g) => g.levels.length > 0),
      left: solved.length - fit.length,
    };
  }, []);
  const [refused, setRefused] = useState('');
  if (groups.length === 0) return null;

  const pick = (levelId: string) => {
    const level = LEVELS.find((l) => l.id === levelId);
    const id = level ? remix(level) : 'no';
    setRefused(id === 'no' && level ? level.title : '');
    if (id === 'full') onFull();
    else if (id !== 'no') onMade(id);
  };

  return (
    <label className="remix-pick">
      <span>Or remix a level you have solved</span>
      <select value="" onChange={(e) => pick(e.target.value)}>
        <option value="" disabled>
          Pick a level
        </option>
        {groups.map((g) => (
          <optgroup key={g.id} label={g.label}>
            {g.levels.map(({ level, number }) => (
              <option key={level.id} value={level.id}>
                {number}. {level.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {refused ? (
        <small role="alert">“{refused}” has something in it that the editor can’t hold, so there is no copy of it to be had.</small>
      ) : (
        <small>You get a copy to change and share.{left > 0 && ' Boards taller than the screen are left out: the editor has no room for them.'}</small>
      )}
    </label>
  );
}
