import { useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { DrawnShape, Game, PinAim } from '../game/engine';
import { dist, lerp } from '../game/geometry';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Vec } from '../game/types';
import { usePlayClock } from './stats/usePlayClock';

/** A press that travels no further than this is a tap (metres; about 11 px on a phone). */
const TAP_SLOP = 0.3;
/** How far from the ink a tap can land and still pin it. Fingers need more help than a mouse. */
const TOUCH_REACH = 0.5;
const MOUSE_REACH = 0.25;
/** With the eraser in hand nothing else can be meant, so it reaches further, except on the way across the board. */
const TOUCH_WIPE = 0.8;
const MOUSE_WIPE = 0.4;
const WIPE = 0.2;

/** A press on a loaded slingshot reaches at least this far, in pixels: it is a target of 44 px. */
const THUMB = 22;
/** The bands creak this many times on the way to full stretch. */
const CREAKS = 8;

/** A press that will pin or unpin a shape, or rub one out, unless it turns into a drag. */
interface Tap {
  at: Vec;
  aim?: PinAim;
  /** Whatever it does until the finger lifts, this is the one that goes. */
  rub?: DrawnShape;
}

interface Options {
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** Called each time a line is successfully started. */
  onStart: () => void;
  /** The eraser is in hand: presses and strokes rub out the first shape they meet, and nothing is drawn. */
  erasing?: boolean;
  /** Called when a shape has been rubbed out. */
  onRub?: () => void;
  /** The knife is in hand: a swipe cuts what it crosses, once the finger comes up. */
  cutting?: boolean;
  /** Called when something has been cut. */
  onCut?: () => void;
}

/**
 * Turns pointer events on the board into strokes, and taps on ink into pins or, on levels with an eraser, into
 * rubbing that shape out. A press on the pouch of a loaded slingshot takes hold of that instead, and letting go shoots. A tap only counts when the finger lifts close to where it came down, so that a line
 * begun too near a shape does it no harm.
 * Spread the result onto the live canvas.
 */
export function useDrawingInput(game: Game, { overlayRef, boardRect, onStart, erasing, onRub, cutting, onCut }: Options) {
  // Whoever can draw is playing, whichever board it is.
  usePlayClock();
  const drawingPointer = useRef<number | null>(null);
  const tap = useRef<Tap | null>(null);
  /** Where the eraser is on its way across the board, until it has met a shape. */
  const wipe = useRef<Vec | null>(null);

  /** Where a slingshot was taken hold of, until the pointer has gone far enough for that to be a pull. */
  const held = useRef<Vec | null>(null);
  const creak = useRef(0);

  const toWorld = (clientX: number, clientY: number, el: HTMLElement): Vec => {
    // Measuring layout on every pointer event is wasteful; the rect only changes on resize or scroll.
    const r = (boardRect.current ??= el.getBoundingClientRect());
    const [x, y] = pointOn(r, clientX, clientY, overlayRef.current.lean);
    return [x * BOARD_W, BOARD_H + (overlayRef.current.low ?? 0) - y * (BOARD_H + FLOOR_BAND)];
  };

  const deny = (at: Vec, across = false) => {
    overlayRef.current.deny = { at, fade: 1, across };
    sfx.deny();
  };

  /** Have the painter show what a tap here would rub out. It works that out anew every time, as shapes move. */
  const show = (at: Vec, reach: number, shape = game.aimRub(at, reach)) => {
    const { rub } = overlayRef.current;
    const was = rub && (rub.shape ?? game.aimRub(rub.at, rub.reach));
    if (shape && was === shape && !rub!.shape) rub!.at = at;
    else overlayRef.current.rub = shape ? { at, reach } : undefined;
  };

  const rubOut = (shape: DrawnShape) => {
    overlayRef.current.rub = undefined;
    if (!game.rubOut(shape)) return;
    sfx.rub();
    onRub?.();
  };

  /** Move the eraser to p. It takes the first shape in its way, and no more until the next press. */
  const wipeTo = (p: Vec, reach = WIPE) => {
    const from = wipe.current;
    if (!from) return;
    const n = Math.max(1, Math.ceil(dist(from, p) / 0.1));
    for (let i = 1; i <= n; i++) {
      const shape = game.aimRub(lerp(from, p, i / n), reach);
      if (!shape) continue;
      wipe.current = null;
      return rubOut(shape);
    }
    wipe.current = p;
  };

  /** Pull the slingshot in hand back to p. It has no need of the board to be there: the pointer can go past its edge. */
  const pullTo = (p: Vec) => {
    if (!game.pull) return;
    if (held.current && dist(held.current, p) <= TAP_SLOP) return;
    held.current = null;
    game.pull = { ...game.pull, to: p };
    const now = Math.floor((game.slings?.aim(game.pull)?.power ?? 0) * CREAKS);
    if (now > creak.current) sfx.stretch(now / CREAKS);
    creak.current = now;
  };

  const commitTap = ({ at, aim, rub }: Tap) => {
    if (rub) rubOut(rub);
    if (!aim) return;
    const done = game.togglePin(aim);
    if (done === 'pinned') sfx.pin();
    else if (done === 'unpinned') sfx.unpin();
    else if (done === 'denied') deny(at);
  };

  /** The knife comes up. A swipe that went through nothing is as good as none. */
  const slash = ({ from, to }: { from: Vec; to: Vec }, commit: boolean) => {
    overlayRef.current.slice = undefined;
    if (!commit) return;
    if (game.cut(from, to)) {
      sfx.cut();
      onCut?.();
    } else if (game.canCut) deny(to);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    boardRect.current = null;
    const p = toWorld(e.clientX, e.clientY, e.currentTarget);
    const mouse = e.pointerType === 'mouse';
    if (cutting) {
      drawingPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      onStart();
      overlayRef.current.slice = { from: p, to: p };
      return;
    }
    if (erasing) {
      drawingPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      onStart();
      wipe.current = p;
      wipeTo(p, mouse ? MOUSE_WIPE : TOUCH_WIPE);
      return;
    }
    const reach = mouse ? MOUSE_REACH : TOUCH_REACH;
    const aim = game.aimPin(p, reach) ?? undefined;
    const rub = game.aimRub(p, reach) ?? undefined;
    tap.current = aim || rub ? { at: p, aim, rub } : null;
    overlayRef.current.rub = rub && { at: p, reach, shape: rub };
    // A slingshot comes first. Then, close to a shape it could be a tap or a line, so begin the line and let the release decide.
    const pulling = game.beginPull(p, mouse ? 0 : (THUMB * BOARD_W) / boardRect.current!.width);
    held.current = pulling ? p : null;
    creak.current = 0;
    const drawing = pulling || game.beginStroke(p);
    if (!drawing && aim && game.status === 'running') {
      // A direct hit on a shape in motion can't be a line. Pin it now, before it gets away.
      tap.current = null;
      commitTap({ at: p, aim });
    } else if (drawing || tap.current) {
      drawingPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      onStart();
    } else if (game.status === 'ready' || game.status === 'running') {
      deny(p, game.isBlockedAcross(p));
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current === null && e.pointerType === 'mouse' && game.slings) {
      const cursor = !erasing && !cutting && game.slings.gripAt(toWorld(e.clientX, e.clientY, e.currentTarget)) >= 0 ? 'grab' : '';
      if (e.currentTarget.style.cursor !== cursor) e.currentTarget.style.cursor = cursor;
    }
    if (drawingPointer.current === null && e.pointerType !== 'touch' && game.eraser && !cutting) {
      show(toWorld(e.clientX, e.clientY, e.currentTarget), erasing ? MOUSE_WIPE : MOUSE_REACH);
    }
    if (drawingPointer.current !== e.pointerId) return;
    const { slice } = overlayRef.current;
    if (slice) {
      overlayRef.current.slice = { from: slice.from, to: toWorld(e.clientX, e.clientY, e.currentTarget) };
      return;
    }
    // Coalesced events keep fast strokes smooth on high-rate touch screens.
    const native = e.nativeEvent;
    const batch = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    for (const ev of batch.length ? batch : [native]) {
      const p = toWorld(ev.clientX, ev.clientY, e.currentTarget);
      if (tap.current && dist(tap.current.at, p) > TAP_SLOP) {
        // It is a drag after all. A line still can't start on top of a shape.
        if (!game.stroke && !game.pull) deny(tap.current.at, game.isBlockedAcross(tap.current.at));
        tap.current = null;
        overlayRef.current.rub = undefined;
      }
      wipeTo(p);
      game.extendStroke(p);
      pullTo(p);
    }
  };

  const finish = (e: ReactPointerEvent<HTMLCanvasElement>, commit: boolean) => {
    if (drawingPointer.current !== e.pointerId) return;
    drawingPointer.current = null;
    const { slice } = overlayRef.current;
    if (slice) return slash(slice, commit);
    const tapped = tap.current;
    tap.current = null;
    // A tap with the eraser that met nothing at all.
    if (wipe.current && commit && game.status === 'running') deny(wipe.current);
    wipe.current = null;
    overlayRef.current.rub = undefined;
    if (!commit) game.cancelStroke();
    else if (tapped) {
      game.cancelStroke();
      commitTap(tapped);
    } else if (game.pull) {
      const power = game.slings?.aim(game.pull)?.power ?? 0;
      if (game.endPull()) sfx.twang(power);
    } else if (game.endStroke()) {
      // The last one, or on levels with a mirror the last two.
      if (game.drawn.slice(game.mirror ? -2 : -1).some((d) => d.rope?.ties.some(Boolean))) sfx.tie();
      else sfx.draw();
      if (game.mirror) sfx.reflect();
    } else if (game.strokeInk === 'portal' && (game.status === 'ready' || game.status === 'running')) {
      // Too short to be a portal. Nothing landed, and nothing is used up.
      deny(toWorld(e.clientX, e.clientY, e.currentTarget));
    }
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => finish(e, true),
    onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => finish(e, false),
    onPointerLeave: () => {
      if (drawingPointer.current === null) overlayRef.current.rub = undefined;
    },
  };
}
