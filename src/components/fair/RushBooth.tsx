import { useCallback, useState } from 'react';
import '../../styles/golf.css';
import '../../styles/gauntlet.css';
import '../../styles/rush.css';
import { beatenIn, fullRun, levelAt, shortRun } from '../../fair/rush/draw';
import { COST, beaten, isOver, type Kind, type Run } from '../../fair/rush/run';
import { loadBook, saveBook, settle, withRun, without, type RushBook } from '../../fair/rush/store';
import { loadProgress } from '../../game/storage';
import { today, useToday } from '../useToday';
import type { BoothProps } from './Fairground';
import { Entrance } from './rush/Entrance';
import { Finish } from './rush/Finish';
import { Stage } from './rush/Stage';
import { placeIn, useBook, usePlace } from './useBooth';

/** Which run the player is at, if not at the entrance. */
const placeOf = (at: unknown): Kind | null => (at === 'short' || at === 'full' ? at : null);
const placeNow = () => placeOf(placeIn('rush'));

const LEFT = `Welcome back. You left while the clock was running, so that cost ${COST}.`;

/** Bosses in a row against the clock: the entrance, the bosses, and how it went. */
export default function RushBooth({ onBack }: BoothProps) {
  const now = useToday();
  /** What is beaten in the barn can't change while the player is here. */
  const [mine] = useState(() => beatenIn(loadProgress()));
  const [start] = useState(() => {
    const before = loadBook();
    const book = settle(before);
    return { book, left: book !== before };
  });
  const { book, latest, update } = useBook(start.book, saveBook);
  const [place, setPlace] = useState(placeNow);
  /** The boss on screen. After a win that is still the one that was beaten, while the run is at the next. */
  const [at, setAt] = useState(() => atOf(start.book, placeNow()));
  /** A boss was left while its clock ran, which is only news on coming back. */
  const [left, setLeft] = useState(start.left);

  const enter = useCallback(
    (to: Kind | null) => {
      const before = latest.current;
      update(settle);
      setLeft(latest.current !== before);
      setAt(atOf(latest.current, to));
      setPlace(to);
    },
    [update, latest],
  );
  const { go, home } = usePlace('rush', placeOf, enter);

  const playNew = useCallback(
    (kind: Kind, mode?: 'replaceState') => {
      const run = kind === 'short' ? shortRun(today(), mine) : fullRun(mine);
      if (!run.bosses.length) return;
      update((b) => withRun(b, kind, run));
      go(kind, mode);
    },
    [update, go, mine],
  );

  const onChange = useCallback(
    (move: (run: Run) => Run) => {
      if (place) update((b) => (b.runs[place] ? withRun(b, place, move(b.runs[place])) : b));
    },
    [place, update],
  );
  const onNext = useCallback(() => {
    setLeft(false);
    setAt(atOf(latest.current, place));
  }, [place, latest]);

  const run = place && book.runs[place];
  if (!run) {
    return <Entrance book={book} today={now} mine={mine} left={left} onRun={go} onNew={playNew} onGiveUp={(kind) => update((b) => without(b, kind))} onBack={onBack} />;
  }
  if (at === null) {
    const best = place === 'short' ? (book.today?.day === run.day ? book.today.best : undefined) : book.best.full;
    return <Finish run={run} best={best} onNew={() => playNew(place, 'replaceState')} onBack={home} />;
  }
  return (
    <>
      <p className="hidden-text" role="status">
        Boss {at + 1} of {run.bosses.length}, {levelAt(run, at).title}.
      </p>
      <Stage key={at} run={run} at={at} news={left ? LEFT : undefined} onChange={onChange} onNext={onNext} onBack={home} />
    </>
  );
}

/** The boss that is up in that run, or null if it is over. */
function atOf(book: RushBook, place: Kind | null): number | null {
  const run = place && book.runs[place];
  return run && !isOver(run) ? beaten(run) : null;
}
