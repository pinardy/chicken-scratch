import { useCallback, useMemo, useState } from 'react';
import { attempt } from './scene';
import type { Best } from '../../game/storage';
import type { LevelDef, Result } from '../../game/types';
import GameScreen from '../GameScreen';
import { linkTo } from './SharePanel';

interface Props {
  level: LevelDef;
  label: string;
  back: string;
  onBack: () => void;
  onSolved?: (levelId: string, result: Result) => void;
}

/**
 * The real game, playing a level that isn't one of its own. Nothing here touches the player's progress:
 * the best run is only remembered until they leave, and there are no stars to spend.
 */
export function PlayLevel({ level, label, back, onBack, onSolved }: Props) {
  const [best, setBest] = useState<Best>();
  const shown = useMemo(
    () => ({
      ...level,
      title: level.title || 'Untitled',
      hint: level.hint || 'There is no hint for this one. You are on your own.',
    }),
    [level],
  );
  const sound = useMemo(() => attempt(shown) !== null, [shown]);
  const solved = useCallback(
    (id: string, r: Result) => {
      setBest((b) => ({
        stars: Math.max(b?.stars ?? 0, r.stars),
        time: Math.min(b?.time ?? Infinity, r.time),
        shapes: Math.min(b?.shapes ?? Infinity, r.shapes),
      }));
      onSolved?.(id, r);
    },
    [onSolved],
  );
  // The last line of defence: the validator should never let through anything the engine can't build.
  if (!sound) {
    return (
      <main className="select">
        <div className="shared-card">
          <h1>This level can’t be played</h1>
          <button className="btn btn-primary" onClick={onBack}>
            {back}
          </button>
        </div>
      </main>
    );
  }
  return <GameScreen level={shown} custom={{ label, back, link: () => linkTo(level) }} best={best} onBack={onBack} onSolved={solved} reward={null} />;
}
