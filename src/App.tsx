import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { LevelSelect } from './components/LevelSelect';
import { LEVELS } from './game/levels';
import { isUnlocked, loadProgress, mergeResult, saveProgress, type Progress } from './game/storage';
import type { Result } from './game/types';

// The physics engine is the heaviest part of the bundle. Loading it separately lets the
// level list appear first; it is fetched in the background right after.
const loadGame = () => import('./components/GameScreen');
const GameScreen = lazy(loadGame);

/** History entries carry the open level, so the browser/Android back button returns to the level list. */
interface NavState {
  level?: number;
}

function navigate(mode: 'push' | 'replace', level: number): void {
  try {
    const state: NavState = { level };
    if (mode === 'push') history.pushState(state, '');
    else history.replaceState(state, '');
  } catch {
    /* history unavailable (some embedded contexts): in-app buttons still work */
  }
}

export function App() {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [playing, setPlaying] = useState<number | null>(null);
  const lastPlayed = useRef<number | null>(null);

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 300));
    idle(() => void loadGame());
    const onPop = (e: PopStateEvent) => {
      const level = (e.state as NavState | null)?.level;
      setPlaying(typeof level === 'number' && level >= 0 && level < LEVELS.length ? level : null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const open = useCallback((index: number) => {
    lastPlayed.current = index;
    navigate('push', index);
    setPlaying(index);
  }, []);

  const back = useCallback(() => {
    const state = history.state as NavState | null;
    if (typeof state?.level === 'number') history.back();
    else setPlaying(null);
  }, []);

  const onSolved = useCallback((levelId: string, result: Result) => {
    setProgress((p) => {
      const next = mergeResult(p, levelId, result);
      saveProgress(next);
      return next;
    });
  }, []);

  if (playing === null) {
    return <LevelSelect levels={LEVELS} progress={progress} onPlay={open} returnTo={lastPlayed.current} />;
  }

  const level = LEVELS[playing];
  const nextIndex = playing + 1;
  const hasNext = nextIndex < LEVELS.length && isUnlocked(nextIndex, LEVELS, progress);
  return (
    <Suspense fallback={<main className="play" aria-busy="true" />}>
      <GameScreen
        key={level.id}
        level={level}
        number={playing + 1}
        best={progress[level.id]}
        onBack={back}
        onSolved={onSolved}
        onNext={
          hasNext
            ? () => {
                lastPlayed.current = nextIndex;
                navigate('replace', nextIndex);
                setPlaying(nextIndex);
              }
            : undefined
        }
      />
    </Suspense>
  );
}
