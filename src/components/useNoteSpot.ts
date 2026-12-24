import { useLayoutEffect, type RefObject } from 'react';
import type { Game } from '../game/engine';
import { clearTop } from '../game/noteSpot';
import { FLOOR_BAND } from '../game/render/theme';
import { BOARD_H, BOARD_W } from '../game/types';

/**
 * Moves the note that is on the board before anything has happened off the pieces there. It has its place at the top,
 * and what CSS says about that still holds if it is in nobody's way. `text` is what it says, or null if it isn't up.
 */
export function useNoteSpot(note: RefObject<HTMLElement | null>, game: Game, text: string | null): void {
  useLayoutEffect(() => {
    const el = note.current;
    const board = el?.offsetParent;
    if (!el || !board || text === null) return;
    const place = () => {
      el.style.top = '';
      const { clientWidth, clientHeight } = board;
      if (!clientWidth || !clientHeight) return;
      const metre = clientWidth / BOARD_W;
      const down = clientHeight / (BOARD_H + FLOOR_BAND);
      const top = BOARD_H - el.offsetTop / down;
      const clear = clearTop(game, BOARD_W / 2, { top, w: el.offsetWidth / metre, h: el.offsetHeight / down });
      if (clear < Math.min(top, BOARD_H)) el.style.top = `${(BOARD_H - clear) * down}px`;
    };
    place();
    // Turning the phone changes how much of the board it covers, and so does the font when it arrives.
    const seen = new ResizeObserver(place);
    seen.observe(board);
    seen.observe(el);
    return () => {
      seen.disconnect();
      el.style.top = '';
    };
  }, [note, game, text]);
}
