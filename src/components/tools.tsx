import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { BOARD_H, BOARD_W, type Status, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { useClone } from './Clone';
import { useFrost } from './Frost';
import { useGust } from './Gust';
import { useHop } from './Hop';
import { useLever } from './Lever';
import { useRewind } from './Rewind';
import { usePickByKeys } from './pickByKeys';
import { useScarecrow } from './Scarecrow';
import { useSwap } from './Swap';
import type { Hand, HandTool, Screen, ToolId } from './toolKit';

interface Handlers {
  onPointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
}

/** A swipe shorter than this (pixels) is a tap. */
const STAYED = 16;

interface Options {
  status: Status;
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** The tools that have their own ways: the eraser, the knife and the whistle. Taking one of these in hand puts those away, and the other way round. */
  older: ReadonlyArray<{ on: boolean; toggle: () => void }>;
  /** On a board taller than the screen: bring this height into view. */
  show?: (y: number) => void;
}

/**
 * The tools that are taken in hand and used with a tap on the board (see toolKit.tsx). THE LIST IS HERE, a line a tool: a new tool is
 * a file of its own with a hook, and one more line below. The game screen asks this hook only.
 */
export function useTools(game: Attempt, { status, overlayRef, boardRect, older, show }: Options) {
  const [held, setHeld] = useState<{ game: Attempt; id: ToolId } | null>(null);
  const olderOn = older.some((t) => t.on);
  const put = useRef(older);
  useEffect(() => {
    put.current = older;
  });
  const take = useCallback(
    (id: ToolId | null) => {
      if (id) for (const t of put.current) if (t.on) t.toggle();
      setHeld(id ? { game, id } : null);
    },
    [game],
  );
  // One tool in the hand at a time.
  useEffect(() => {
    if (olderOn) setHeld(null);
  }, [olderOn]);
  const now = held?.game === game && !olderOn ? held.id : null;
  const hand: Hand = useMemo(() => ({ held: now, take }), [now, take]);
  const screen: Screen = { status, overlayRef, boardRect, hand };

  // ---- the list: a line a tool. Each is a hook, so every one of them is asked every time, whether the level has it or not.
  const hop = useHop(game, screen);
  const swap = useSwap(game, screen);
  const frost = useFrost(game, screen);
  const scarecrow = useScarecrow(game, screen);
  const rewind = useRewind(game, screen);
  const gust = useGust(game, screen);
  const lever = useLever(game, screen);
  const clone = useClone(game, screen);
  const every: HandTool[] = [hop, swap, frost, scarecrow, rewind, gust, lever, clone];

  const all = every.filter((t) => t.total > 0);
  const inHand = all.find((t) => t.on) ?? null;
  const down = useRef<number | null>(null);
  /** Where a swipe began: on the board, and on the screen. */
  const began = useRef<{ at: Vec; x: number; y: number } | null>(null);
  const started = useRef(() => {});
  const byKeys = usePickByKeys(game, { tool: inHand, overlayRef, onStart: () => started.current(), show });

  /** `draw` is what the pointer does on the board otherwise. With a tool in hand none of that happens: the tap is the tool's. */
  const around = <T extends Handlers>(draw: T, onStart: () => void): T => {
    // The keys have it from here as well.
    started.current = onStart;
    // Taps that need no tool in hand (the hop's, on a hen). With the eraser, the knife or the whistle in hand the tap is theirs.
    if (!inHand) return olderOn ? draw : all.reduce((d, t) => t.around?.(d, onStart) ?? d, draw);
    const toWorld = (e: ReactPointerEvent<HTMLCanvasElement>): Vec => {
      const r = (boardRect.current = e.currentTarget.getBoundingClientRect());
      const [x, y] = pointOn(r, e.clientX, e.clientY, overlayRef.current.lean);
      return [x * BOARD_W, BOARD_H + (overlayRef.current.low ?? 0) - y * (BOARD_H + FLOOR_BAND)];
    };
    const swiped = (e: ReactPointerEvent<HTMLCanvasElement>) => began.current !== null && Math.hypot(e.clientX - began.current.x, e.clientY - began.current.y) >= STAYED;
    return {
      ...draw,
      onPointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        onStart();
        if (inHand.swipe) {
          down.current = e.pointerId;
          began.current = { at: toWorld(e), x: e.clientX, y: e.clientY };
          // A swipe may well end beside the board.
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        if (!inHand.aim) return inHand.tap(toWorld(e));
        down.current = e.pointerId;
        inHand.aim(toWorld(e));
      },
      onPointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (down.current !== e.pointerId) return;
        if (inHand.swipe) return inHand.swiping?.(swiped(e) ? { from: began.current!.at, to: toWorld(e) } : null);
        inHand.aim?.(toWorld(e));
      },
      onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (down.current !== e.pointerId) return;
        down.current = null;
        if (inHand.swipe && began.current) {
          inHand.swiping?.(null);
          return swiped(e) ? inHand.swipe(began.current.at, toWorld(e)) : inHand.tap(began.current.at);
        }
        inHand.aim?.(null);
        inHand.tap(toWorld(e));
      },
      onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (down.current !== e.pointerId) return;
        down.current = null;
        inHand.aim?.(null);
        inHand.swiping?.(null);
      },
    };
  };

  const stats: ReactNode = all.length > 0 && all.map((t) => <Fragment key={t.id}>{t.stat}</Fragment>);
  return {
    /** The ones this level has. */
    all,
    inHand,
    on: inHand !== null,
    /** Put away whatever is in hand. */
    drop: () => take(null),
    around,
    /** Their buttons, for among the readouts. */
    stats,
    /** Over the board while one is in hand. */
    note: inHand?.note ?? null,
    told: all.map((t) => t.told).filter(Boolean).join(' '),
    /** What the arrow keys have got to, with one in hand. */
    byKeys,
    /** For the class of the page, so that a style sheet can change the pointer. */
    className: inHand ? ` play-tool play-${inHand.id}` : '',
    about: all.map((t) => t.about),
    /** "or hop", for the note that says what can be done while everything is held still. */
    usable: all.find((t) => t.usable) ?? null,
  };
}
