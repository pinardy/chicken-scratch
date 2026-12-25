import { useCallback, useEffect, type RefObject } from 'react';
import type { Camera } from '../game/camera';
import { dist } from '../game/geometry';
import { BOARD_W } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';

/** How far the keys and the buttons go (m). The screen is 14 m tall, so there is always some of it left to go by. */
const NUDGE = 2;
export const PAGE = 9;
const KEYS: Record<string, number> = { ArrowUp: NUDGE, ArrowDown: -NUDGE, PageUp: PAGE, PageDown: -PAGE, Home: Infinity, End: -Infinity };
/** A wheel that counts in lines goes this many pixels for each. */
const LINE = 32;
/** A second finger that comes down before the first has drawn more than this (m) means to move the view, not to draw. */
const NOT_YET_A_LINE = 0.6;

/** Whether the keys that go up and down do something of their own there. */
const takesArrows = (el: EventTarget | null) => el instanceof Element && el.closest('input, select, textarea, [role="radiogroup"], [contenteditable]') !== null;

/**
 * Looking around on a board that is taller than the screen: with two fingers, the mouse wheel or the keys. `on` is
 * whether there is anything to look at beyond what is on screen.
 */
export function useLookAround(game: Attempt, on: boolean, cameraRef: RefObject<Camera | null>, boardRef: RefObject<HTMLElement | null>) {
  const look = useCallback((by: number) => cameraRef.current?.move(game, Math.max(-1e4, Math.min(1e4, by))), [game, cameraRef]);

  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      const by = KEYS[e.key];
      if (by === undefined || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || inDialog(e) || takesArrows(e.target)) return;
      e.preventDefault();
      look(by);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on, look]);

  useEffect(() => {
    const board = boardRef.current;
    if (!on || !board) return;
    const metres = (px: number) => (px / board.clientWidth) * BOARD_W;
    const slide = (px: number) => cameraRef.current?.move(game, metres(px), true);

    const onWheel = (e: WheelEvent) => {
      // With Ctrl it is the page that is being zoomed.
      if (e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      slide(-e.deltaY * [1, LINE, board.clientHeight][e.deltaMode]);
    };

    /** Where each finger on the board is. */
    const fingers = new Map<number, number>();
    /** From when there are two until the last one has gone. */
    let sliding = false;
    /** While the line of the first one is being called off. That finger is still down. */
    let dropping = false;
    const middle = () => [...fingers.values()].reduce((a, b) => a + b, 0) / fingers.size;
    // All of it before the board itself gets to hear of it.
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !(e.target instanceof HTMLCanvasElement)) return;
      if (fingers.size === 1 && !sliding && (!game.stroke || Math.max(...game.stroke.map((p) => dist(p, game.stroke![0]))) < NOT_YET_A_LINE)) {
        sliding = true;
        // Whatever the first one began, it wasn't meant.
        const [first] = fingers.keys();
        dropping = true;
        e.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: first, pointerType: 'touch', bubbles: true }));
        dropping = false;
      }
      fingers.set(e.pointerId, e.clientY);
      if (sliding) e.stopPropagation();
    };
    const onMove = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      const before = middle();
      fingers.set(e.pointerId, e.clientY);
      if (!sliding) return;
      e.stopPropagation();
      // The board goes along with the fingers. One that is left over does nothing more.
      if (fingers.size > 1) slide(middle() - before);
    };
    const onUp = (e: PointerEvent) => {
      if (dropping || !fingers.delete(e.pointerId)) return;
      if (sliding) e.stopPropagation();
      if (!fingers.size) sliding = false;
    };

    board.addEventListener('wheel', onWheel, { passive: false });
    board.addEventListener('pointerdown', onDown, true);
    board.addEventListener('pointermove', onMove, true);
    board.addEventListener('pointerup', onUp, true);
    board.addEventListener('pointercancel', onUp, true);
    return () => {
      board.removeEventListener('wheel', onWheel);
      board.removeEventListener('pointerdown', onDown, true);
      board.removeEventListener('pointermove', onMove, true);
      board.removeEventListener('pointerup', onUp, true);
      board.removeEventListener('pointercancel', onUp, true);
    };
  }, [on, game, cameraRef, boardRef]);

  return look;
}
