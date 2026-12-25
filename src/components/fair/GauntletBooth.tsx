import { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/golf.css';
import '../../styles/gauntlet.css';
import { dailyRun, levelAt, randomRun } from '../../fair/gauntlet/draw';
import { endOf, type Kind, type Run } from '../../fair/gauntlet/run';
import { loadBook, saveBook, settle, withRun, type GauntletBook } from '../../fair/gauntlet/store';
import { today, useToday } from '../useToday';
import type { BoothProps } from './Fairground';
import { Entrance } from './gauntlet/Entrance';
import { Finish } from './gauntlet/Finish';
import { Stage } from './gauntlet/Stage';

/** Which run the player is at, if not at the entrance. The history entry carries it, so Back and a reload do what they should. */
function placeNow(): Kind | null {
  const at = (history.state as { gauntlet?: unknown } | null)?.gauntlet;
  return at === 'daily' || at === 'random' ? at : null;
}

const LEFT = 'Welcome back. You left with ink on the board, so that cost a life.';

/** Five levels in a row, on one pot of ink and three lives: the entrance, the levels, and how it went. */
export default function GauntletBooth({ onBack }: BoothProps) {
  const now = useToday();
  const [start] = useState(() => {
    const before = loadBook();
    const book = settle(before);
    return { book, lost: book !== before };
  });
  const [book, setBook] = useState(start.book);
  const latest = useRef(book);
  const [place, setPlace] = useState(placeNow);
  /** The level on screen. After a win that is still the one that was won, while the run is at the next. */
  const [at, setAt] = useState(() => atOf(start.book, placeNow()));
  /** Something was left halfway, which is only news on coming back. */
  const [lost, setLost] = useState(start.lost);

  const update = useCallback((move: (book: GauntletBook) => GauntletBook) => {
    const next = move(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    saveBook(next);
    setBook(next);
  }, []);
  useEffect(() => saveBook(latest.current), []);

  const enter = useCallback(
    (to: Kind | null) => {
      const before = latest.current;
      update(settle);
      setLost(latest.current !== before);
      setAt(atOf(latest.current, to));
      setPlace(to);
    },
    [update],
  );

  useEffect(() => {
    const onPop = () => enter(placeNow());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [enter]);

  const go = useCallback(
    (to: Kind, mode: 'pushState' | 'replaceState' = 'pushState') => {
      try {
        history[mode]({ ...(history.state as object | null), gauntlet: to }, '');
      } catch {
        /* history unavailable (some embedded contexts): the buttons in here still work */
      }
      enter(to);
    },
    [enter],
  );

  const toEntrance = useCallback(() => {
    if (placeNow()) history.back();
    else enter(null);
  }, [enter]);

  const playNew = useCallback(
    (kind: Kind, mode?: 'replaceState') => {
      const run = kind === 'daily' ? dailyRun(today()) : randomRun(Math.floor(Math.random() * 2 ** 31));
      update((b) => withRun(b, kind, run));
      go(kind, mode);
    },
    [update, go],
  );

  const onChange = useCallback(
    (move: (run: Run) => Run) => {
      if (place) update((b) => (b.runs[place] ? withRun(b, place, move(b.runs[place])) : b));
    },
    [place, update],
  );
  const onNext = useCallback(() => {
    setLost(false);
    setAt(atOf(latest.current, place));
  }, [place]);

  const run = place && book.runs[place];
  if (!run) {
    return <Entrance book={book} today={now} lost={lost} onRun={go} onNew={playNew} onBack={onBack} />;
  }
  if (at === null) {
    return <Finish run={run} best={book.best} onNew={() => playNew(place, 'replaceState')} onBack={toEntrance} />;
  }
  return (
    <>
      <p className="hidden-text" role="status">
        Level {at + 1} of {run.levels.length}, {levelAt(run, at).title}.
      </p>
      <Stage key={at} run={run} at={at} news={lost ? LEFT : undefined} onChange={onChange} onNext={onNext} onBack={toEntrance} />
    </>
  );
}

/** The level that is up in that run, or null if it is over. */
function atOf(book: GauntletBook, place: Kind | null): number | null {
  const run = place && book.runs[place];
  return run && !endOf(run) ? run.passed : null;
}
