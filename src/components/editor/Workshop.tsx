import { useCallback, useMemo, useRef, useState } from 'react';
import '../../styles/editor.css';
import { decodeLevel } from '../../editor/codec';
import { unfinished } from '../../editor/goals';
import { betterThan, isSolved, myLevel, saveSolve, solveOf, type Solve } from '../../editor/store';
import type { Result } from '../../game/types';
import { Editor } from './Editor';
import { MyLevels } from './MyLevels';
import type { Place } from './place';
import { PlayLevel } from './PlayLevel';
import { SharedLevel } from './SharedLevel';

interface Props {
  place: Place;
  /** Null is the barn. */
  go: (place: Place | null, mode: 'push' | 'replace') => void;
}

/** What "back" means on a screen that wasn't reached from the one before it, after a reload or from a link. */
function parentOf({ view, id }: Place): Place | null {
  switch (view) {
    case 'try':
      return { view: 'edit', id };
    case 'edit':
    case 'play':
      return { view: 'list' };
    case 'link-play':
      return { view: 'link' };
    default:
      return null;
  }
}

/** Everything about levels the game didn't come with: building them, keeping them, and opening links to them. */
export default function Workshop({ place, go }: Props) {
  const { view, id = '' } = place;

  const back = useCallback(() => {
    const state = history.state as { workshop?: Place } | null;
    if (state?.workshop?.up) history.back();
    else go(parentOf(place), 'replace');
  }, [place, go]);

  switch (view) {
    case 'edit':
    case 'try':
      return (
        <Editor
          key={id}
          id={id}
          firstTab={place.tab}
          testing={view === 'try'}
          onTest={() => go({ view: 'try', id }, 'push')}
          onBack={back}
          onList={back}
        />
      );
    case 'play':
      return <PlayMine key={id} id={id} onBack={back} />;
    case 'link':
    case 'link-play':
      return <Shared key={place.code} place={place} go={go} back={back} />;
    default:
      return (
        <MyLevels
          onNew={(id) => go({ view: 'edit', id }, 'push')}
          onEdit={(id, tab) => go({ view: 'edit', id, tab }, 'push')}
          onPlay={(id) => go({ view: 'play', id }, 'push')}
          onBack={back}
        />
      );
  }
}

function PlayMine({ id, onBack }: { id: string; onBack: () => void }) {
  const [mine] = useState(() => myLevel(id));
  const best = useRef(mine && isSolved(mine.level, mine.solved) ? mine.solved : undefined);
  const onSolved = useCallback(
    (_: string, r: Result) => {
      if (!mine || !betterThan(r, best.current)) return;
      best.current = solveOf(mine.level, r);
      saveSolve(id, best.current);
    },
    [id, mine],
  );
  if (!mine || unfinished(mine.level)) {
    return (
      <main className="select">
        <div className="shared-card">
          <h1>{mine ? 'This level has no goal yet' : 'That level isn’t here any more'}</h1>
          <button className="btn btn-primary" onClick={onBack}>
            My levels
          </button>
        </div>
      </main>
    );
  }
  return <PlayLevel level={mine.level} label="My level" back="My levels" onBack={onBack} onSolved={onSolved} />;
}

function Shared({ place, go, back }: Props & { back: () => void }) {
  const decoded = useMemo(() => decodeLevel(place.code ?? ''), [place.code]);
  const [solved, setSolved] = useState<Solve>();
  const level = decoded.ok ? decoded.level : null;
  const onSolved = useCallback(
    (_: string, r: Result) => {
      if (level) setSolved((s) => (betterThan(r, s) ? solveOf(level, r) : s));
    },
    [level],
  );
  if (level && place.view === 'link-play') {
    return <PlayLevel level={level} label="Shared" back="Back" onBack={back} onSolved={onSolved} />;
  }
  return (
    <SharedLevel
      decoded={decoded}
      solved={solved}
      onPlay={() => go({ view: 'link-play' }, 'push')}
      onKept={() => go({ view: 'list' }, 'replace')}
      onBarn={() => go(null, 'replace')}
    />
  );
}
