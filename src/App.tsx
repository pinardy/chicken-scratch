import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { DailyPick } from './components/Daily';
import { Henhouse } from './components/Henhouse';
import { LevelNav, LevelNews } from './components/LevelNav';
import { LevelSelect } from './components/LevelSelect';
import { LINK_PREFIX, type Place } from './components/editor/place';
import type { Booth } from './components/fair/booths';
import { countFeathers, loadFeathers, saveFeathers } from './game/feathers';
import { keepEarned, keepFeathered, rewardFor, totalStars, type Reward } from './game/flock';
import { LEVELS } from './game/levels';
import { isUnlocked, loadProgress, mergeResult, saveProgress, type Progress } from './game/storage';
import type { Result } from './game/types';
import { rememberLevel } from './game/whatsLeft';

// The physics engine is the heaviest part of the bundle. Loading it separately lets the
// level list appear first; it is fetched in the background right after.
const loadGame = () => import('./components/GameScreen');
const GameScreen = lazy(loadGame);
const DailyScreen = lazy(() => import('./components/DailyScreen'));
// Building levels is a side door that most visits never use, so it is only fetched when it is opened.
const Workshop = lazy(() => import('./components/editor/Workshop'));
const FreePlay = lazy(() => import('./components/free/FreePlay'));
const Fairground = lazy(() => import('./components/fair/Fairground'));

/** History entries carry the open screen, so the browser/Android back button returns to the level list. */
interface NavState {
  level?: number;
  henhouse?: boolean;
  /** Not the date: whoever comes back to it the next morning gets the new one. */
  daily?: DailyPick;
  /** Somewhere among the player's own levels, or a level someone sent them. */
  workshop?: Place;
  free?: boolean;
  /** On the fairground: between the booths, or at one of them. */
  fair?: 'hub' | Booth;
}

/** Where in the workshop the current history entry is, if it is there at all. A link is a fresh entry with a level in its hash. */
function workshopPlace(): Place | null {
  const state = history.state as NavState | null;
  const code = location.hash.startsWith(LINK_PREFIX) ? location.hash.slice(LINK_PREFIX.length) : undefined;
  if (state?.workshop) return { ...state.workshop, code };
  return code !== undefined && typeof state?.level !== 'number' && !state?.henhouse && !state?.daily ? { view: 'link', code } : null;
}

const fairPlace = () => (history.state as NavState | null)?.fair ?? null;

const dailyPick = (): DailyPick | null => (history.state as NavState | null)?.daily ?? null;

function navigate(mode: 'push' | 'replace', state: NavState): void {
  // Moving on from someone's link takes the level out of the address, or a reload would bring it back.
  const url = location.hash.startsWith(LINK_PREFIX) && !state.workshop?.view.startsWith('link') ? location.pathname + location.search : undefined;
  try {
    if (mode === 'push') history.pushState(state, '', url);
    else history.replaceState(state, '', url);
  } catch {
    /* history unavailable (some embedded contexts): in-app buttons still work */
  }
}

export function App() {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [feathers, setFeathers] = useState(loadFeathers);
  const [playing, setPlaying] = useState<number | null>(null);
  // Survives a reload, because the history entry does.
  const [inHenhouse, setInHenhouse] = useState(() => (history.state as NavState | null)?.henhouse === true);
  const [daily, setDaily] = useState(dailyPick);
  const [workshop, setWorkshop] = useState(workshopPlace);
  const [inFree, setInFree] = useState(() => (history.state as NavState | null)?.free === true);
  const [fair, setFair] = useState(fairPlace);
  const [reward, setReward] = useState<Reward | null>(null);
  /** The latest progress, so that a solve can be compared with what came before it. */
  const latest = useRef(progress);
  const latestFeathers = useRef(feathers);
  /** Where the player was last; the level list puts focus back there. */
  const cameFrom = useRef<number | 'henhouse' | 'daily' | 'workshop' | 'free' | 'fair' | null>(fairPlace() ? 'fair' : dailyPick() && 'daily');

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 300));
    idle(() => void loadGame());
    const onPop = (e: PopStateEvent) => {
      const { level, henhouse, free } = (e.state as NavState | null) ?? {};
      setInFree(free === true);
      if (free) cameFrom.current = 'free';
      setInHenhouse(henhouse === true);
      if (henhouse) cameFrom.current = 'henhouse';
      setPlaying(typeof level === 'number' && level >= 0 && level < LEVELS.length ? level : null);
      setFair(fairPlace);
      if (fairPlace()) cameFrom.current = 'fair';
      setDaily(dailyPick);
      if (dailyPick()) cameFrom.current = 'daily';
      const place = workshopPlace();
      setWorkshop(place);
      if (place) cameFrom.current = 'workshop';
    };
    // Also fires when a level link is opened while the game is already running: only the hash changes then.
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // However it was opened, so that the barn can offer to go on from there.
  useEffect(() => {
    if (playing !== null) rememberLevel(LEVELS[playing].id);
  }, [playing]);

  const open = useCallback((index: number) => {
    cameFrom.current = index;
    navigate('push', { level: index });
    setPlaying(index);
  }, []);

  /** Straight on to another level. It takes the place of this one, so that Back still leads to the barn. */
  const move = useCallback((index: number) => {
    cameFrom.current = index;
    navigate('replace', { level: index });
    setPlaying(index);
  }, []);

  const openHenhouse = useCallback(() => {
    cameFrom.current = 'henhouse';
    navigate('push', { henhouse: true });
    setInHenhouse(true);
  }, []);

  const openDaily = useCallback((pick: DailyPick) => {
    cameFrom.current = 'daily';
    navigate('push', { daily: pick });
    setDaily(pick);
  }, []);

  /** Go to another place in the workshop, or with null back to the barn. */
  const goWorkshop = useCallback((place: Place | null, mode: 'push' | 'replace') => {
    cameFrom.current = 'workshop';
    navigate(mode, place ? { workshop: { ...place, code: undefined, up: mode === 'push' } } : {});
    setWorkshop(place && { ...place, code: place.view.startsWith('link') ? workshopPlace()?.code : undefined });
  }, []);

  const openFree = useCallback(() => {
    cameFrom.current = 'free';
    navigate('push', { free: true });
    setInFree(true);
  }, []);

  const openFair = useCallback((place: 'hub' | Booth) => {
    cameFrom.current = 'fair';
    navigate('push', { fair: place });
    setFair(place);
  }, []);

  const back = useCallback(() => {
    const state = history.state as NavState | null;
    if (typeof state?.level === 'number' || state?.henhouse || state?.daily || state?.free || state?.fair) history.back();
    else {
      setInFree(false);
      setFair(null);
      setPlaying(null);
      setInHenhouse(false);
      setDaily(null);
    }
  }, []);

  const onSolved = useCallback((levelId: string, result: Result) => {
    const before = latest.current;
    const next = mergeResult(before, levelId, result);
    latest.current = next;
    saveProgress(next);
    setProgress(next);
    const won = rewardFor(before, next);
    keepEarned(totalStars(next));
    if (result.bonus && !latestFeathers.current.has(levelId)) {
      const plucked = new Set([...latestFeathers.current, levelId]);
      latestFeathers.current = plucked;
      saveFeathers(plucked);
      setFeathers(plucked);
      const bought = keepFeathered(countFeathers(plucked));
      if (bought.length) return setReward({ unlocked: [...(won?.unlocked ?? []), ...bought], next: null });
    }
    setReward(won);
  }, []);

  if (workshop) {
    return (
      <Suspense fallback={<main className="select" aria-busy="true" />}>
        <Workshop place={workshop} go={goWorkshop} />
      </Suspense>
    );
  }

  if (daily) {
    return (
      <Suspense fallback={<main className="play" aria-busy="true" />}>
        <DailyScreen pick={daily} onBack={back} />
      </Suspense>
    );
  }

  if (inFree) {
    return (
      <Suspense fallback={<main className="play" aria-busy="true" />}>
        <FreePlay onBack={back} onLevel={(id) => goWorkshop({ view: 'edit', id }, 'push')} />
      </Suspense>
    );
  }

  if (fair) {
    return (
      <Suspense fallback={<main className="select" aria-busy="true" />}>
        <Fairground place={fair} onOpen={openFair} onBack={back} />
      </Suspense>
    );
  }

  if (playing === null && inHenhouse) {
    return <Henhouse stars={totalStars(progress)} feathers={countFeathers(feathers)} onBack={back} />;
  }

  if (playing === null) {
    return (
      <LevelSelect
        levels={LEVELS}
        progress={progress}
        feathers={feathers}
        onPlay={open}
        onDaily={openDaily}
        onHenhouse={openHenhouse}
        onWorkshop={() => goWorkshop({ view: 'list' }, 'push')}
        onFree={openFree}
        onFair={() => openFair('hub')}
        returnTo={cameFrom.current}
      />
    );
  }

  const level = LEVELS[playing];
  const nextIndex = playing + 1;
  const hasNext = nextIndex < LEVELS.length && isUnlocked(nextIndex, LEVELS, progress);
  return (
    <>
      <LevelNews number={playing + 1} title={level.title} />
      <Suspense fallback={<main className="play" aria-busy="true" />}>
        <GameScreen
          key={level.id}
          level={level}
          number={playing + 1}
          best={progress[level.id]}
          feather={feathers.has(level.id)}
          onBack={back}
          onSolved={onSolved}
          reward={reward}
          onNext={hasNext ? () => move(nextIndex) : undefined}
          nav={<LevelNav levels={LEVELS} index={playing} progress={progress} onGo={move} />}
        />
      </Suspense>
    </>
  );
}
