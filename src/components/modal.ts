import { useEffect } from 'react';

/** How many sheets are open over the game right now. */
let open = 0;

/** Whether a sheet covers the game. The board waits until it is gone (see useGameLoop). */
export const isPaused = (): boolean => open > 0;

/** For anything that is modal, while it is on screen: the game waits, and its keyboard shortcuts are out of reach. */
export function useModal(): void {
  useEffect(() => {
    open++;
    // Caught on the way down, so it doesn't matter what has the focus. What keys do by themselves (Tab, Esc
    // closing a dialog, Space pressing a button) still happens.
    const hush = (e: KeyboardEvent) => e.stopPropagation();
    window.addEventListener('keydown', hush, true);
    return () => {
      open--;
      window.removeEventListener('keydown', hush, true);
    };
  }, []);
}
