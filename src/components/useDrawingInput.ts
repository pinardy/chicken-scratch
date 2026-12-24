import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { Game, PinAim } from '../game/engine';
import { dist } from '../game/geometry';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Vec } from '../game/types';

/** A press that travels no further than this is a tap (metres; about 11 px on a phone). */
const TAP_SLOP = 0.3;
/** How far from the ink a tap can land and still pin it. Fingers need more help than a mouse. */
const TOUCH_REACH = 0.5;
const MOUSE_REACH = 0.25;

/** A press that will pin or unpin a shape, unless it turns into a drag. */
interface Tap {
  at: Vec;
  aim: PinAim;
}

interface Options {
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** Called each time a line is successfully started. */
  onStart: () => void;
}

/**
 * Turns pointer events on the board into strokes, and on pin levels taps on ink into pins.
 * Spread the result onto the live canvas.
 */
export function useDrawingInput(game: Game, { overlayRef, boardRect, onStart }: Options) {
  const drawingPointer = useRef<number | null>(null);
  const tap = useRef<Tap | null>(null);

  const toWorld = (clientX: number, clientY: number, el: HTMLElement): Vec => {
    // Measuring layout on every pointer event is wasteful; the rect only changes on resize or scroll.
    const r = (boardRect.current ??= el.getBoundingClientRect());
    return [
      ((clientX - r.left) / r.width) * BOARD_W,
      BOARD_H - ((clientY - r.top) / r.height) * (BOARD_H + FLOOR_BAND),
    ];
  };

  const deny = (at: Vec) => {
    overlayRef.current.deny = { at, fade: 1 };
    sfx.deny();
  };

  const commitTap = ({ at, aim }: Tap) => {
    const done = game.togglePin(aim);
    if (done === 'pinned') sfx.pin();
    else if (done === 'unpinned') sfx.unpin();
    else if (done === 'denied') deny(at);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    boardRect.current = null;
    const p = toWorld(e.clientX, e.clientY, e.currentTarget);
    const aim = game.aimPin(p, e.pointerType === 'mouse' ? MOUSE_REACH : TOUCH_REACH);
    tap.current = aim && { at: p, aim };
    // Close to a shape it could be a tap or a line, so begin the line and let the release decide.
    const drawing = game.beginStroke(p);
    if (!drawing && aim && game.status === 'running') {
      // A direct hit on a shape in motion can't be a line. Pin it now, before it gets away.
      tap.current = null;
      commitTap({ at: p, aim });
    } else if (drawing || aim) {
      drawingPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      onStart();
    } else if (game.status === 'ready' || game.status === 'running') {
      deny(p);
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== e.pointerId) return;
    // Coalesced events keep fast strokes smooth on high-rate touch screens.
    const native = e.nativeEvent;
    const batch = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    for (const ev of batch.length ? batch : [native]) {
      const p = toWorld(ev.clientX, ev.clientY, e.currentTarget);
      if (tap.current && dist(tap.current.at, p) > TAP_SLOP) {
        // It is a drag after all. A line still can't start on top of a shape.
        if (!game.stroke) deny(tap.current.at);
        tap.current = null;
      }
      game.extendStroke(p);
    }
  };

  const finish = (e: ReactPointerEvent<HTMLCanvasElement>, commit: boolean) => {
    if (drawingPointer.current !== e.pointerId) return;
    drawingPointer.current = null;
    const tapped = tap.current;
    tap.current = null;
    if (!commit) game.cancelStroke();
    else if (tapped) {
      game.cancelStroke();
      commitTap(tapped);
    } else if (game.endStroke()) {
      if (game.drawn[game.drawn.length - 1].rope?.ties.some(Boolean)) sfx.tie();
      else sfx.draw();
    }
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => finish(e, true),
    onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => finish(e, false),
  };
}
