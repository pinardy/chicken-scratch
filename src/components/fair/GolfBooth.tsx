import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/golf.css';
import { begin, comeBack, giveUp, goBack, holeOut, loadBook, practised, saveBook, teeOff, type GolfBook } from '../../fair/golf/book';
import { COURSES } from '../../fair/golf/courses';
import { COST, COURSE_NAMES, HOLES, inkText, parOf, type CourseId } from '../../fair/golf/score';
import type { BoothProps } from './Fairground';
import { Clubhouse } from './golf/Clubhouse';
import { FinalCard } from './golf/FinalCard';
import { GolfHole } from './golf/GolfHole';

/** Where in ink golf the player is, if not in the clubhouse. The history entry carries it, so Back and a reload do what they should. */
type Place = { view: 'round'; course: CourseId } | { view: 'practice'; course: CourseId; hole: number };

function placeNow(): Place | null {
  const at = (history.state as { golf?: Partial<{ view: unknown; course: unknown; hole: unknown }> } | null)?.golf;
  if (!at || typeof at.course !== 'string' || !Object.hasOwn(COURSE_NAMES, at.course)) return null;
  const course = at.course as CourseId;
  if (at.view === 'round') return { view: 'round', course };
  const { hole } = at;
  return typeof hole === 'number' && Number.isInteger(hole) && hole >= 0 && hole < HOLES ? { view: 'practice', course, hole } : null;
}

const TITLES = { front: COURSES.front.map((l) => l.title), back: COURSES.back.map((l) => l.title) };
const LEFT = `Welcome back. You left with ink on the board, so that is ${COST}.`;

/** Coming to a round: the book as it is from then on, and the hole that is up. */
function arrive(book: GolfBook, place: Place | null) {
  if (place?.view !== 'round') return { book, hole: 0, left: false };
  const { course } = place;
  const now = comeBack(book.rounds[course] ? book : teeOff(book, course), course);
  return { book: now, hole: now.rounds[course]!.scores.length, left: book.rounds[course]?.begun === true };
}

/** Ink golf: the clubhouse, the holes, and the card at the end. */
export default function GolfBooth({ onBack }: BoothProps) {
  const [place, setPlace] = useState(placeNow);
  const [start] = useState(() => arrive(loadBook(), placeNow()));
  const [book, setBook] = useState(start.book);
  /** The hole on screen. After a win that is still the one that was won, while the round is at the next. */
  const [hole, setHole] = useState(start.hole);
  /** The hole was left halfway, which is only news on coming back to it. */
  const [left, setLeft] = useState(start.left);
  const latest = useRef(book);

  const update = useCallback((move: (book: GolfBook) => GolfBook) => {
    const next = move(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    saveBook(next);
    setBook(next);
  }, []);
  useEffect(() => saveBook(latest.current), []);

  const enter = useCallback(
    (to: Place | null) => {
      const at = arrive(latest.current, to);
      update(() => at.book);
      setHole(at.hole);
      setLeft(at.left);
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
    (to: Place, mode: 'pushState' | 'replaceState' = 'pushState') => {
      try {
        history[mode]({ ...(history.state as object | null), golf: to }, '');
      } catch {
        /* history unavailable (some embedded contexts): the buttons in here still work */
      }
      enter(to);
    },
    [enter],
  );

  const toClubhouse = useCallback(() => {
    if (placeNow()) history.back();
    else enter(null);
  }, [enter]);

  const playNew = useCallback(
    (course: CourseId, mode?: 'replaceState') => {
      update((b) => teeOff(b, course));
      go({ view: 'round', course }, mode);
    },
    [update, go],
  );

  const course = place?.course ?? 'front';
  const inRound = place?.view === 'round';
  const shown = place?.view === 'practice' ? place.hole : hole;

  // Only while the hole on screen is the one that is up: a replay of the last one doesn't touch the round.
  const move = useCallback(
    (change: (book: GolfBook) => GolfBook) => {
      if (inRound) update((b) => (b.rounds[course]?.scores.length === shown ? change(b) : b));
    },
    [inRound, update, course, shown],
  );
  const onBegin = useCallback(() => move((b) => begin(b, course)), [move, course]);
  const onGoBack = useCallback((some: boolean) => move((b) => goBack(b, course, some)), [move, course]);
  const onHoleOut = useCallback(
    (ink: number) => (inRound ? move((b) => holeOut(b, course, ink)) : update((b) => practised(b, course, shown, ink))),
    [inRound, move, update, course, shown],
  );
  const onNext = useCallback(() => {
    if (!inRound) return go({ view: 'practice', course, hole: shown + 1 }, 'replaceState');
    setLeft(false);
    setHole(latest.current.rounds[course]?.scores.length ?? 0);
  }, [inRound, go, course, shown]);
  const onGiveUp = useCallback(() => {
    move((b) => giveUp(b, course));
    onNext();
  }, [move, course, onNext]);

  const plain = COURSES[course][shown];
  const level = useMemo(() => (left && inRound ? { ...plain, intro: LEFT } : plain), [plain, left, inRound]);

  if (!place) {
    return (
      <Clubhouse
        book={book}
        titles={TITLES}
        onRound={(c) => go({ view: 'round', course: c })}
        onNew={playNew}
        onPractise={(c, n) => go({ view: 'practice', course: c, hole: n })}
        onBack={onBack}
      />
    );
  }

  const round = (inRound && book.rounds[course]) || null;
  if (round && shown >= HOLES) {
    return <FinalCard course={course} titles={TITLES[course]} scores={round.scores} best={book.best[course]} onNew={() => playNew(course, 'replaceState')} onBack={toClubhouse} />;
  }

  return (
    <>
      <p className="hidden-text" role="status">
        Hole {shown + 1}, {level.title}. Par {inkText(parOf(course, shown))}.
      </p>
      <GolfHole
        key={`${place.view}-${level.id}`}
        course={course}
        hole={shown}
        level={level}
        titles={TITLES[course]}
        round={round}
        least={book.holes[course][shown]}
        onBegin={onBegin}
        onGoBack={onGoBack}
        onHoleOut={onHoleOut}
        onGiveUp={onGiveUp}
        onNext={inRound || shown < HOLES - 1 ? onNext : undefined}
        onBack={toClubhouse}
      />
    </>
  );
}
