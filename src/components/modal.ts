import { useEffect, useSyncExternalStore } from 'react';

/** How many sheets are open over the game right now. */
let open = 0;
const listeners = new Set<() => void>();

/** Whether a sheet covers the game. The board waits until it is gone (see useGameLoop). */
export const isPaused = (): boolean => open > 0;

function count(by: number): void {
  open += by;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The same, for what goes by timers instead of the frame loop. */
export const usePaused = (): boolean => useSyncExternalStore(subscribe, isPaused);

/** For anything that is modal, while it is on screen: the game waits, and its keyboard shortcuts are out of reach. */
export function useModal(): void {
  useEffect(() => {
    count(1);
    // Caught on the way down, so it doesn't matter what has the focus. What keys do by themselves (Tab, Esc
    // closing a dialog, Space pressing a button) still happens.
    const hush = (e: KeyboardEvent) => e.stopPropagation();
    window.addEventListener('keydown', hush, true);
    return () => {
      count(-1);
      window.removeEventListener('keydown', hush, true);
    };
  }, []);
}
