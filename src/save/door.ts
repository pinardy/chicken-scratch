/*
 * The little of the save code that the first paint needs: where the rest is, and what to do when it has loaded a game.
 * (The format is in format.ts, what is carried in carried.ts.)
 */

/** What was here before the last code was loaded, for Undo. Not carried itself. */
export const BEFORE_KEY = 'chicken-scratch.before-load.v1';
/** In sessionStorage across the reload after a load, so that the page that comes up can say how it went. */
const NEWS_KEY = 'chicken-scratch.loaded';

export type News = 'add' | 'replace' | 'undo';

export const loadSaveDialog = () => import('../components/SaveDialog');

/**
 * Everything the game shows was read from storage when it started, so a game that has just been loaded is shown by
 * starting again: in the barn, with word of what happened.
 */
export function startAgain(news: News): void {
  try {
    sessionStorage.setItem(NEWS_KEY, news);
    // Wherever the player was may not be open in the game that was loaded.
    history.replaceState(null, '', location.pathname + location.search);
  } catch {
    /* then without */
  }
  location.reload();
}

let news: News | null | undefined;

/** What just happened, if anything. It stays for as long as nobody has been told. */
export function takeNews(): News | null {
  if (news !== undefined) return news;
  try {
    const kept = sessionStorage.getItem(NEWS_KEY);
    sessionStorage.removeItem(NEWS_KEY);
    return (news = kept === 'add' || kept === 'replace' || kept === 'undo' ? kept : null);
  } catch {
    return (news = null);
  }
}

export const newsTold = (): void => void (news = null);

// Another tab of the game still holds what it read before the load, and would save that over it at the next win.
// The note is the last thing a load writes and the last an undo takes away, so by then it is all there to be read.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === BEFORE_KEY && e.storageArea === localStorage && !e.newValue?.includes('"pending":true')) location.reload();
  });
}
