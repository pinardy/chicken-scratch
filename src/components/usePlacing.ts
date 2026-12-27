import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { dist } from '../game/geometry';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';

/** How far the arrow keys move it, and with Shift (metres). */
const STEP = 0.25;
const FINE_STEP = 0.05;
/** A press that travels no further than this is a tap (pixels). */
const TAP = 8;
/** A press this close to it takes hold of it (pixels, beyond its own size): together it is a target of 44 px and more. */
const REACH = 14;
/** A tap this far outside the area still counts as one at its edge (metres). */
const OUTSIDE = 0.8;
/** Screen readers hear where it has got to once the keys have been still for this long (ms). */
const QUIET = 500;

interface Options {
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** Called whenever something is moved. */
  onStart: () => void;
}

interface Press {
  pointer: number;
  px: Vec;
  /** Where the press was, and the piece at the time. */
  from: Vec;
  at: Vec;
  on: boolean;
  moved: boolean;
}

const pxOf = (e: { clientX: number; clientY: number }): Vec => [e.clientX, e.clientY];
const ARROWS: Record<string, Vec> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/**
 * Putting the hen (or whatever it is) where she starts, on levels with `placing`: dragged, by a finger from anywhere on the board, or tapped to a
 * spot, or with the arrow keys. While she is dragged it is only for show, and dropping her is what goes on record (`Attempt.place`).
 */
export function usePlacing(game: Attempt, { overlayRef, boardRect, onStart, ready }: Options & { ready: boolean }) {
  const { placing } = game;
  const on = ready && placing !== null && !game.playback;
  const press = useRef<Press | null>(null);
  /** Where the keys have it, whether there is room there or not. */
  const want = useRef<{ game: Attempt; at: Vec; is: Vec } | null>(null);
  const [told, setTold] = useState('');
  const quiet = useRef(0);
  useEffect(() => () => clearTimeout(quiet.current), []);

  const say = useCallback(() => {
    clearTimeout(quiet.current);
    quiet.current = window.setTimeout(() => {
      const [x, y] = game.placing!.at.map((v) => String(Math.round(v * 10) / 10));
      const news = `${x} across, ${y} up`;
      setTold((was) => (was === news ? `${news}\u00a0` : news));
    }, QUIET);
  }, [game]);

  const put = useCallback(
    (at: Vec): boolean => {
      const was = game.placing!.at;
      if (!game.place(at)) {
        overlayRef.current.deny = { at, fade: 1 };
        sfx.deny();
        return false;
      }
      if (dist(was, game.placing!.at) > 0.001) onStart();
      say();
      return true;
    },
    [game, overlayRef, onStart, say],
  );

  // Ahead of the game's own keys, as the arrows also tip boards and look around on tall ones.
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      const arrow = ARROWS[e.key];
      if (!arrow || inDialog(e) || e.metaKey || e.ctrlKey || e.altKey || press.current) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      e.preventDefault();
      e.stopPropagation();
      const { at } = game.placing!;
      const by = e.shiftKey ? FINE_STEP : STEP;
      // Not from where it is seen to be, or it could never be taken past what it is up against.
      const w = want.current;
      const from = w && w.game === game && dist(w.is, at) < 0.001 ? w.at : at;
      const next = game.placing!.within([from[0] + arrow[0] * by, from[1] + arrow[1] * by]);
      if (put(next)) want.current = { game, at: next, is: game.placing!.at };
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [on, game, put]);

  const toWorld = ([x, y]: Vec, el: HTMLElement): Vec => {
    const r = (boardRect.current ??= el.getBoundingClientRect());
    const [u, v] = pointOn(r, x, y, overlayRef.current.lean);
    return [u * BOARD_W, BOARD_H + (overlayRef.current.low ?? 0) - v * (BOARD_H + FLOOR_BAND)];
  };
  const isOn = (p: Vec, el: HTMLElement): boolean => {
    const { left, right, up, down } = placing!.extent;
    const { at } = placing!;
    const slack = (REACH * BOARD_W) / (boardRect.current ??= el.getBoundingClientRect()).width;
    return p[0] > at[0] - left - slack && p[0] < at[0] + right + slack && p[1] > at[1] - down - slack && p[1] < at[1] + up + slack;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (press.current || game.status !== 'ready' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    boardRect.current = null;
    const p = toWorld(pxOf(e), e.currentTarget);
    press.current = { pointer: e.pointerId, px: pxOf(e), from: p, at: placing!.at, on: isOn(p, e.currentTarget), moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!press.current.on) return;
    placing!.held = true;
    sfx.lift();
    e.currentTarget.style.cursor = 'grabbing';
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const now = press.current;
    if (!now) {
      if (e.pointerType === 'mouse') e.currentTarget.style.cursor = isOn(toWorld(pxOf(e), e.currentTarget), e.currentTarget) ? 'grab' : 'pointer';
      return;
    }
    if (now.pointer !== e.pointerId || game.status !== 'ready') return;
    if (!now.moved && dist(pxOf(e), now.px) <= TAP) return;
    if (!now.moved && !now.on) {
      placing!.held = true;
      sfx.lift();
    }
    now.moved = true;
    const p = toWorld(pxOf(e), e.currentTarget);
    // With no room around there it stays where it was.
    placing!.put([now.at[0] + p[0] - now.from[0], now.at[1] + p[1] - now.from[1]]);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const now = press.current;
    if (now?.pointer !== e.pointerId) return;
    press.current = null;
    e.currentTarget.style.cursor = '';
    placing!.held = false;
    // They have let go of everything meanwhile, with a key.
    if (game.status !== 'ready') return;
    if (e.type === 'pointercancel') return void placing!.put(now.at);
    if (now.moved) return void (put(placing!.at) && sfx.setDown());
    if (now.on) return;
    const p = toWorld(pxOf(e), e.currentTarget);
    if (dist(p, placing!.nearest(p)) > OUTSIDE) {
      overlayRef.current.deny = { at: p, fade: 1 };
      return sfx.deny();
    }
    if (put(p)) sfx.setDown();
  };

  return {
    told: on ? told : '',
    /** For the canvas, for as long as it can be put somewhere. */
    board: on && { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave: undefined },
  };
}
