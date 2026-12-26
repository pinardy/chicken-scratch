import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A booth's book of records: what is on screen, and the same thing saved with every change. `latest` is for what can't wait
 * for the next render to know how things stand.
 */
export function useBook<Book>(first: Book, save: (book: Book) => void) {
  const [book, setBook] = useState(first);
  const latest = useRef(book);
  const update = useCallback(
    (move: (book: Book) => Book) => {
      const next = move(latest.current);
      if (next === latest.current) return;
      latest.current = next;
      save(next);
      setBook(next);
    },
    [save],
  );
  useEffect(() => save(latest.current), [save]);
  return { book, latest, update };
}

/** What the history entry says under `key` about where in a booth the player is. */
export const placeIn = (key: string): unknown => (history.state as Record<string, unknown> | null)?.[key];

/**
 * Getting about in a booth. The history entry carries the place, so Back and a reload do what they should. `enter` shows a
 * place, or the entrance for null. `go` moves on to one, and `home` goes back to the entrance.
 */
export function usePlace<Place>(key: string, read: (at: unknown) => Place | null, enter: (to: Place | null) => void) {
  useEffect(() => {
    const onPop = () => enter(read(placeIn(key)));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [key, read, enter]);

  const go = useCallback(
    (to: Place, mode: 'pushState' | 'replaceState' = 'pushState') => {
      try {
        history[mode]({ ...(history.state as object | null), [key]: to }, '');
      } catch {
        /* history unavailable (some embedded contexts): the buttons in here still work */
      }
      enter(to);
    },
    [key, enter],
  );

  const home = useCallback(() => {
    if (read(placeIn(key))) history.back();
    else enter(null);
  }, [key, read, enter]);

  return { go, home };
}
