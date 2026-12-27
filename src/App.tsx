import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { DailyPick } from './components/Daily';
import { Henhouse } from './components/Henhouse';
import { JourneyNote } from './components/Journey';
import { LevelNav, LevelNews } from './components/LevelNav';
import { forgetFilter } from './components/LevelFilter';
import { LevelSelect } from './components/LevelSelect';
import { LINK_PREFIX, type Place } from './components/editor/place';
import type { Booth } from './components/fair/booths';
import { countEggs, loadBasket, saveBasket } from './game/eggBasket';
import { countFeathers, loadFeathers, saveFeathers } from './game/feathers';
import { keepEarned, keepEgged, keepFeathered, rewardFor, totalStars, type Item, type Reward } from './game/flock';
import { hideEgg } from './game/goldenEggs';
import { LEGS, STOPS, arrive, legOf, neighbourStop, rememberStop, type Arrival } from './game/journey';
import { LEVELS, type SectionId } from './game/levels';
import { neighbour } from './game/neighbours';
import { isUnlocked, loadProgress, mergeResult, saveProgress, type Progress } from './game/storage';
import type { LevelDef, Result } from './game/types';
import { rememberLevel } from './game/whatsLeft';

// The physics engine is the heaviest part of the bundle. Loading it separately lets the
// level list appear first; it is fetched in the background right after.
const loadGame = () => import('./components/GameScreen');
const GameScreen = lazy(loadGame);
const DailyScreen = lazy(() => import('./components/DailyScreen'));
// Building levels is a side door that most visits never use, so it is only fetched when it is opened.
const Workshop = lazy(() => import('./components/editor/Workshop'));
const FreePlay = lazy(() => import('./components/free/FreePlay'));
const JourneyScreen = lazy(() => import('./components/JourneyScreen'));
const Fairground = lazy(() => import('./components/fair/Fairground'));
const StickerBook = lazy(() => import('./components/stickers/StickerBook'));
const TallyBoard = lazy(() => import('./components/stats/TallyBoard'));

/** History entries carry the open screen, so the browser/Android back button returns to the level list. */
interface NavState {
  level?: number;
  henhouse?: boolean;
  stickers?: boolean;
  tally?: boolean;
  /** Not the date: whoever comes back to it the next morning gets the new one. */
  daily?: DailyPick;
  /** Somewhere among the player's own levels, or a level someone sent them. */
  workshop?: Place;
  free?: boolean;
  /** On the fairground: between the booths, or at one of them. */
  fair?: 'hub' | Booth;
  /** On the journey: looking at the path (true), or at the stop with this level. Not its place, which moves when stops are added. */
  journey?: true | string;
}

/** Where in the workshop the current history entry is, if it is there at all. A link is a fresh entry with a level in its hash. */
function workshopPlace(): Place | null {
  const state = history.state as NavState | null;
  const code = location.hash.startsWith(LINK_PREFIX) ? location.hash.slice(LINK_PREFIX.length) : undefined;
  if (state?.workshop) return { ...state.workshop, code };
  return code !== undefined && typeof state?.level !== 'number' && !state?.henhouse && !state?.daily ? { view: 'link', code } : null;
}

const fairPlace = () => (history.state as NavState | null)?.fair ?? null;

const journeyPlace = () => {
  const at = (history.state as NavState | null)?.journey;
  // A level that is no longer a stop leads back to the path.
  return at === undefined ? null : typeof at === 'string' && STOPS.includes(at) ? at : true;
};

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
  const [basket, setBasket] = useState(loadBasket);
  const [playing, setPlaying] = useState<number | null>(null);
  // Survives a reload, because the history entry does.
  const [inHenhouse, setInHenhouse] = useState(() => (history.state as NavState | null)?.henhouse === true);
  const [inStickers, setInStickers] = useState(() => (history.state as NavState | null)?.stickers === true);
  const [inTally, setInTally] = useState(() => (history.state as NavState | null)?.tally === true);
  const [daily, setDaily] = useState(dailyPick);
  const [workshop, setWorkshop] = useState(workshopPlace);
  const [inFree, setInFree] = useState(() => (history.state as NavState | null)?.free === true);
  const [fair, setFair] = useState(fairPlace);
  const [journey, setJourney] = useState(journeyPlace);
  const [reward, setReward] = useState<Reward | null>(null);
  /** What the latest win did on the journey, for as long as that stop is open. */
  const [arrival, setArrival] = useState<Arrival | null>(null);
  /** The latest progress, so that a solve can be compared with what came before it. */
  const latest = useRef(progress);
  const latestFeathers = useRef(feathers);
  const latestBasket = useRef(basket);
  /** Where the player was last; the level list puts focus back there. */
  const cameFrom = useRef<number | 'henhouse' | 'daily' | 'workshop' | 'free' | 'fair' | 'journey' | 'stickers' | 'tally' | { chapter: SectionId } | null>(journeyPlace() ? 'journey' : fairPlace() ? 'fair' : dailyPick() && 'daily');

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 300));
    idle(() => void loadGame());
    // What the saved progress has earned already goes into the sticker book, without a word.
    idle(() => void import('./components/stickers/StickerToasts').then((m) => m.startStickers()));
    const onPop = (e: PopStateEvent) => {
      const { level, henhouse, free, stickers, tally } = (e.state as NavState | null) ?? {};
      setInStickers(stickers === true);
      if (stickers) cameFrom.current = 'stickers';
      setInTally(tally === true);
      if (tally) cameFrom.current = 'tally';
      setInFree(free === true);
      if (free) cameFrom.current = 'free';
      setInHenhouse(henhouse === true);
      if (henhouse) cameFrom.current = 'henhouse';
      setPlaying(typeof level === 'number' && level >= 0 && level < LEVELS.length ? level : null);
      setFair(fairPlace);
      if (fairPlace()) cameFrom.current = 'fair';
      setJourney(journeyPlace);
      if (journeyPlace()) cameFrom.current = 'journey';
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
    if (playing === null) return;
    rememberLevel(LEVELS[playing].id);
    rememberStop(null);
  }, [playing]);

  useEffect(() => {
    // The path still has to hear of it.
    if (journey === true) return;
    setArrival(null);
    if (!journey) return;
    rememberLevel(journey);
    rememberStop(journey);
  }, [journey]);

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

  const openStickers = useCallback(() => {
    cameFrom.current = 'stickers';
    navigate('push', { stickers: true });
    setInStickers(true);
  }, []);

  const openTally = useCallback(() => {
    cameFrom.current = 'tally';
    navigate('push', { tally: true });
    setInTally(true);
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

  /** Into the editor with a copy of a solved level. The list comes first, so that Back from the editor shows where the copy is kept. */
  const openRemix = useCallback(
    (id: string) => {
      goWorkshop({ view: 'list' }, 'push');
      goWorkshop({ view: 'edit', id }, 'push');
    },
    [goWorkshop],
  );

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

  /** To the path, or on to one of its stops. */
  const openJourney = useCallback((stop?: string) => {
    cameFrom.current = 'journey';
    // The path comes first, so that Back leads there from a stop opened from the barn.
    if (!journeyPlace()) navigate('push', { journey: true });
    if (stop) navigate('push', { journey: stop });
    setJourney(stop ?? true);
  }, []);

  /** Straight on to another stop, which takes the place of this one. */
  const moveOn = useCallback((place: number) => {
    navigate('replace', { journey: STOPS[place] });
    setJourney(STOPS[place]);
  }, []);

  const back = useCallback(() => {
    const state = history.state as NavState | null;
    if (typeof state?.level === 'number' || state?.henhouse || state?.stickers || state?.tally || state?.daily || state?.free || state?.fair || state?.journey) history.back();
    else {
      setInFree(false);
      setFair(null);
      setJourney((at) => (typeof at === 'string' ? true : null));
      setPlaying(null);
      setInHenhouse(false);
      setInStickers(false);
      setInTally(false);
      setDaily(null);
    }
  }, []);

  /** From the tally board to a floor of the barn, whatever the filter was set to. */
  const toChapter = useCallback(
    (chapter: SectionId) => {
      cameFrom.current = { chapter };
      forgetFilter();
      back();
    },
    [back],
  );

  const onSolved = useCallback((levelId: string, result: Result) => {
    const before = latest.current;
    const next = mergeResult(before, levelId, result);
    latest.current = next;
    saveProgress(next);
    setProgress(next);
    if (journeyPlace() === levelId) {
      // Won again before moving on: the way ahead stays as it was, but it has been cheered.
      setArrival((had) => (had ? { ...had, leg: null, end: false } : arrive(STOPS.indexOf(levelId), before, next)));
    }
    const won = rewardFor(before, next);
    keepEarned(totalStars(next));
    const bought: Item[] = [];
    if (result.golden && !latestBasket.current.has(levelId)) {
      const more = new Set([...latestBasket.current, levelId]);
      latestBasket.current = more;
      saveBasket(more);
      setBasket(more);
      bought.push(...keepEgged(countEggs(more)));
    }
    if (result.bonus && !latestFeathers.current.has(levelId)) {
      const plucked = new Set([...latestFeathers.current, levelId]);
      latestFeathers.current = plucked;
      saveFeathers(plucked);
      setFeathers(plucked);
      bought.push(...keepFeathered(countFeathers(plucked)));
    }
    setReward(bought.length ? { unlocked: [...(won?.unlocked ?? []), ...bought], next: null } : won);
  }, []);

  /** The level with its golden egg, for as long as that hasn't been found. */
  const withEgg = (level: LevelDef) => (basket.has(level.id) ? level : hideEgg(level, !progress[level.id]));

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

  if (journey === true) {
    return (
      <Suspense fallback={<main className="select" aria-busy="true" />}>
        <JourneyScreen levels={LEVELS} progress={progress} finished={arrival?.end === true} onPlay={openJourney} onBack={back} />
      </Suspense>
    );
  }

  if (journey) {
    const place = STOPS.indexOf(journey);
    const number = LEVELS.findIndex((l) => l.id === journey);
    const stop = LEVELS[number];
    const next = arrival?.next ?? null;
    return (
      <>
        <LevelNews now={`Stop ${place + 1} of ${STOPS.length}, ${stop.title}`} />
        <Suspense fallback={<main className="play" aria-busy="true" />}>
          <GameScreen
            key={stop.id}
            level={withEgg(stop)}
            number={number + 1}
            journey={{
              label: (
                <>
                  Stop {place + 1} <span className="bar-of">of {STOPS.length}</span>
                </>
              ),
              leg: LEGS[legOf(place)].name,
              note: arrival && <JourneyNote arrival={arrival} />,
              milestone: arrival !== null && (arrival.leg !== null || arrival.end),
            }}
            best={progress[stop.id]}
            feather={feathers.has(stop.id)}
            onBack={back}
            onSolved={onSolved}
            reward={reward}
            onRemix={openRemix}
            onNext={next === null ? undefined : () => moveOn(next)}
            nav={<LevelNav find={(way) => neighbourStop(place, way, progress, LEVELS)} count={STOPS.length} onGo={moveOn} />}
          />
        </Suspense>
      </>
    );
  }

  if (playing === null && inHenhouse) {
    return <Henhouse stars={totalStars(progress)} feathers={countFeathers(feathers)} eggs={countEggs(basket)} onBack={back} />;
  }

  if (playing === null && inStickers) {
    return (
      <Suspense fallback={<main className="select" aria-busy="true" />}>
        <StickerBook onBack={back} />
      </Suspense>
    );
  }

  if (playing === null && inTally) {
    return (
      <Suspense fallback={<main className="select" aria-busy="true" />}>
        <TallyBoard onBack={back} onChapter={toChapter} onBegin={() => open(0)} />
      </Suspense>
    );
  }

  if (playing === null) {
    return (
      <LevelSelect
        levels={LEVELS}
        progress={progress}
        feathers={feathers}
        basket={basket}
        onPlay={open}
        onDaily={openDaily}
        onHenhouse={openHenhouse}
        onWorkshop={() => goWorkshop({ view: 'list' }, 'push')}
        onFree={openFree}
        onFair={() => openFair('hub')}
        onStickers={openStickers}
        onTally={openTally}
        onJourney={openJourney}
        returnTo={cameFrom.current}
      />
    );
  }

  const level = LEVELS[playing];
  const nextIndex = playing + 1;
  const hasNext = nextIndex < LEVELS.length && isUnlocked(nextIndex, LEVELS, progress);
  return (
    <>
      <LevelNews now={`Level ${playing + 1}, ${level.title}`} />
      <Suspense fallback={<main className="play" aria-busy="true" />}>
        <GameScreen
          key={level.id}
          level={withEgg(level)}
          number={playing + 1}
          best={progress[level.id]}
          feather={feathers.has(level.id)}
          onBack={back}
          onSolved={onSolved}
          reward={reward}
          onRemix={openRemix}
          onNext={hasNext ? () => move(nextIndex) : undefined}
          nav={<LevelNav find={(way) => neighbour(LEVELS, playing, way, progress)} count={LEVELS.length} onGo={move} />}
        />
      </Suspense>
    </>
  );
}
