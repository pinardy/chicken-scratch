import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { Game } from '../game/engine';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Vec } from '../game/types';

interface Options {
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** Called each time a line is successfully started. */
  onStart: () => void;
}

/** Turns pointer events on the board into strokes. Spread the result onto the live canvas. */
export function useDrawingInput(game: Game, { overlayRef, boardRect, onStart }: Options) {
  const drawingPointer = useRef<number | null>(null);

  const toWorld = (clientX: number, clientY: number, el: HTMLElement): Vec => {
    // Measuring layout on every pointer event is wasteful; the rect only changes on resize or scroll.
    const r = (boardRect.current ??= el.getBoundingClientRect());
    return [
      ((clientX - r.left) / r.width) * BOARD_W,
      BOARD_H - ((clientY - r.top) / r.height) * (BOARD_H + FLOOR_BAND),
    ];
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    boardRect.current = null;
    const p = toWorld(e.clientX, e.clientY, e.currentTarget);
    if (game.beginStroke(p)) {
      drawingPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      onStart();
    } else if (game.status === 'ready' || game.status === 'running') {
      overlayRef.current.deny = { at: p, fade: 1 };
      sfx.deny();
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== e.pointerId) return;
    // Coalesced events keep fast strokes smooth on high-rate touch screens.
    const native = e.nativeEvent;
    const batch = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    for (const ev of batch.length ? batch : [native]) {
      game.extendStroke(toWorld(ev.clientX, ev.clientY, e.currentTarget));
    }
  };

  const finish = (e: ReactPointerEvent<HTMLCanvasElement>, commit: boolean) => {
    if (drawingPointer.current !== e.pointerId) return;
    drawingPointer.current = null;
    if (!commit) game.cancelStroke();
    else if (game.endStroke()) sfx.draw();
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => finish(e, true),
    onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => finish(e, false),
  };
}
