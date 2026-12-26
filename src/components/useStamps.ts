import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { DEG, dist } from '../game/geometry';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { sfx } from '../game/sound';
import { onBoard, stampName, stampReach, turnText, type StampPose } from '../game/stamps';
import { BOARD_H, BOARD_W, type InkChoice, type StampId, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';

/** The buttons, the keys and a notch of the wheel turn it this far. The knob goes in finer steps, and so do the keys with Shift. */
const TURN = 15;
const FINE_TURN = 5;
/** How far the arrow keys move it, and with Shift (metres). */
const STEP = 0.25;
const FINE_STEP = 0.05;
/** A press that travels no further than this is a tap (pixels). */
const TAP = 8;
/** Held under a finger, its lowest point is this far above it (pixels). */
const LIFT = 44;
/** The knob is this far out from the shape, and a press this close to it takes hold of it (pixels). */
const KNOB_OUT = 30;
const KNOB_REACH = 26;
/** Room to leave between the knob and the edge of the board (metres). */
const KNOB_EDGE = 0.45;
/** Scrolling this far is one notch of a wheel (pixels). */
const NOTCH = 100;
/** Screen readers hear where it has got to once the keys have been still for this long (ms). */
const QUIET = 500;

/** A click that comes this soon after the press it belongs to has been dealt with (ms). */
export const ECHO = 500;

/** What is moving it about. A mouse has it in tow; a finger pushes it from anywhere on the board, so as not to cover it. */
export type Grip = 'mouse' | 'touch' | 'keys';

interface Hand {
  /** An undo or a restart takes away what was in it. */
  game: Attempt;
  id: StampId;
  grip: Grip;
  /** On its way from the tray, in one go. */
  dragging: boolean;
  /** It has been moved, so they know how. */
  moved: boolean;
}

interface Options {
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** The canvas, which has the focus while the keys move something about on it. */
  liveRef: RefObject<HTMLCanvasElement | null>;
  /** What the shape will be made of. */
  ink: InkChoice;
  /** Nothing more can be put on the board. */
  over: boolean;
  /** Called whenever something is picked up. */
  onStart: () => void;
}

/** What is being done with a finger or the mouse button down. */
type Press = { pointer: number; from: Vec; px: Vec; tapping: boolean } & ({ type: 'move'; at: Vec } | { type: 'turn'; turn: number; angle: number });

const kindsOf = (tray: readonly StampId[] = []) => [...new Set(tray)];
const pxOf = (e: { clientX: number; clientY: number }): Vec => [e.clientX, e.clientY];
const angleOf = ([x, y]: Vec, [cx, cy]: Vec) => Math.atan2(y - cy, x - cx) / DEG;

/**
 * Picking a ready-made shape from the tray, moving and turning it over the board, and letting it go there. Until then it is only shown
 * (`Overlay.stamp`), and the board takes no notice of it. Nothing but `drop` puts it in the game.
 */
export function useStamps(game: Attempt, { overlayRef, boardRect, liveRef, ink, over, onStart }: Options) {
  const tray = game.level.stamps;
  const kinds = kindsOf(tray);
  const [hand, setHand] = useState<Hand | null>(null);
  const held = hand?.game === game && !over ? hand : null;
  const [fits, setFits] = useState(true);
  const [told, setTold] = useState('');

  /** Where it is held, whether there is room or not. What is shown, and dropped, is the nearest place where it fits. */
  const want = useRef<StampPose | null>(null);
  /** The direction the knob is in, in degrees. */
  const arm = useRef(-90);
  const press = useRef<Press | null>(null);
  const rolled = useRef(0);
  /** Where each was dropped last, in order for those there are two of: a second try begins with that. */
  const before = useRef(new Map<StampId, StampPose[]>());
  const quiet = useRef(0);

  const usedOf = useCallback((id: StampId) => game.stamps?.used.filter((k) => k === id).length ?? 0, [game]);

  const rectOf = useCallback(() => (boardRect.current ??= liveRef.current!.getBoundingClientRect()), [boardRect, liveRef]);
  const toWorld = useCallback(
    ([x, y]: Vec): Vec => {
      const [u, v] = pointOn(rectOf(), x, y, overlayRef.current.lean);
      return [u * BOARD_W, BOARD_H + (overlayRef.current.low ?? 0) - v * (BOARD_H + FLOOR_BAND)];
    },
    [overlayRef, rectOf],
  );

  /** Work out where it would go, and have that painted. */
  const show = useCallback(
    (grip: Grip) => {
      const { stamps } = game;
      if (!stamps || !want.current) return;
      const room = stamps.settle(want.current);
      const pose = room ?? onBoard(want.current, game.height);
      const { id, at, turn } = pose;
      let knob: Vec | undefined;
      if (grip !== 'mouse' && turnText(id, 0)) {
        const far = stampReach(id) + (KNOB_OUT * BOARD_W) / rectOf().width;
        const [low, high] = [overlayRef.current.low ?? 0, BOARD_H + (overlayRef.current.low ?? 0)];
        const spot = (deg: number): Vec => [at[0] + far * Math.cos(deg * DEG), at[1] + far * Math.sin(deg * DEG)];
        const inView = ([x, y]: Vec) => x > KNOB_EDGE && x < BOARD_W - KNOB_EDGE && y > low + KNOB_EDGE && y < high - KNOB_EDGE;
        // A finger that is turning it takes it anywhere.
        if (press.current?.type !== 'turn') arm.current = [arm.current, -90, 90, 0, 180, 45, 135, -45, -135].find((deg) => inView(spot(deg))) ?? arm.current;
        knob = spot(arm.current);
      }
      const { stamp: was } = overlayRef.current;
      const now = { id, at, turn, ink, fits: room !== null, knob };
      if (!was || JSON.stringify(was) !== JSON.stringify(now)) overlayRef.current.stamp = now;
      setFits(room !== null);
    },
    [game, ink, overlayRef, rectOf],
  );

  // Things go on moving while the player takes aim, and may get in the way or out of it.
  const grip = held?.grip;
  useEffect(() => {
    if (!grip) {
      overlayRef.current.stamp = undefined;
      want.current = press.current = null;
      return;
    }
    let raf = 0;
    let seen = -1;
    const look = () => {
      if (game.steps !== seen || !overlayRef.current.stamp) show(grip);
      seen = game.steps;
      raf = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(raf);
  }, [game, grip, show, overlayRef]);

  const say = useCallback((text: string) => {
    clearTimeout(quiet.current);
    // The same words twice over are only read out once, unless something about them is different.
    setTold((was) => (was === text ? `${text}\u00a0` : text));
  }, []);
  useEffect(() => () => clearTimeout(quiet.current), []);
  /** Tell where it has got to, but only once it is there. */
  const sayWhere = useCallback(() => {
    clearTimeout(quiet.current);
    quiet.current = window.setTimeout(() => {
      const { stamp } = overlayRef.current;
      if (!stamp) return;
      const [x, y] = stamp.at.map((v) => String(Math.round(v * 10) / 10));
      say([`${x} across, ${y} up`, turnText(stamp.id, stamp.turn), stamp.fits ? 'fits' : 'no room there'].filter(Boolean).join(', '));
    }, QUIET);
  }, [overlayRef, say]);

  /** The nearest spot to the middle of the board where there is room for it. */
  const freeSpot = useCallback(
    (id: StampId): StampPose => {
      const low = overlayRef.current.low ?? 0;
      for (let r = 0; r < 6; r += 0.75) {
        for (let k = 0; k < (r ? 12 : 1); k++) {
          const pose = onBoard({ id, at: [5 + r * Math.cos(k * 30 * DEG), low + 8 + r * Math.sin(k * 30 * DEG)], turn: 0 }, game.height);
          if (game.stamps!.fits(pose)) return pose;
        }
      }
      return { id, at: [5, low + 8], turn: 0 };
    },
    [game, overlayRef],
  );

  const pick = useCallback(
    (id: StampId, by: Grip, dragging = false) => {
      if (over || !game.stamps?.left.includes(id)) return sfx.deny();
      boardRect.current = null;
      arm.current = -90;
      const last = before.current.get(id)?.[usedOf(id)];
      want.current = last ?? freeSpot(id);
      overlayRef.current.stamp = undefined;
      setHand({ game, id, grip: by, dragging, moved: false });
      sfx.lift();
      onStart();
      if (by === 'keys') {
        // The keys belong to the shape now, and not to the button it came from.
        liveRef.current?.focus({ preventScroll: true });
        const [x, y] = want.current.at.map((v) => String(Math.round(v * 10) / 10));
        say(`${stampName(id)} in hand, ${x} across and ${y} up.`);
      }
    },
    [over, game, boardRect, usedOf, freeSpot, overlayRef, onStart, liveRef, say],
  );

  /** Whatever had the focus may be about to go. */
  const letGoOf = useCallback(() => {
    if (document.activeElement?.closest('.stamp-tools')) liveRef.current?.focus({ preventScroll: true });
    setHand(null);
  }, [liveRef]);

  const putBack = useCallback(() => {
    if (!held) return;
    say(`${stampName(held.id)} back in the tray.`);
    letGoOf();
  }, [held, letGoOf, say]);

  const drop = useCallback(() => {
    if (!held || !want.current) return;
    const pose = game.stamps!.settle(want.current);
    const nth = usedOf(held.id);
    if (!pose || !game.placeStamp(pose)) {
      overlayRef.current.deny = { at: onBoard(want.current, game.height).at, fade: 1 };
      sfx.deny();
      return say('There is no room for it there.');
    }
    const places = before.current.get(held.id) ?? [];
    places[nth] = pose;
    before.current.set(held.id, places);
    sfx.stamp();
    const { length } = game.stamps!.left;
    say(`${stampName(held.id)} dropped. ${length ? `${length} left in the tray.` : 'The tray is empty.'}`);
    letGoOf();
  }, [held, game, usedOf, overlayRef, say, letGoOf]);

  const moved = useCallback(() => setHand((was) => (was && !was.moved ? { ...was, moved: true } : was)), []);

  const moveTo = useCallback(
    (at: Vec, by: Grip) => {
      if (!want.current) return;
      want.current = onBoard({ ...want.current, at }, game.height);
      show(by);
      moved();
    },
    [game, show, moved],
  );

  const turnTo = useCallback(
    (turn: number, by: Grip) => {
      if (!want.current || want.current.turn === turn) return;
      want.current = { ...want.current, turn: ((turn % 360) + 360) % 360 };
      sfx.notch();
      show(by);
    },
    [show],
  );
  /** To the next whole step that way, wherever it was. */
  const turnBy = useCallback(
    (way: 1 | -1, step = TURN) => {
      if (!held || !want.current) return;
      const at = want.current.turn / step;
      turnTo((way > 0 ? Math.floor(at + 0.01) + 1 : Math.ceil(at - 0.01) - 1) * step, held.grip);
      sayWhere();
    },
    [held, turnTo, sayWhere],
  );

  // ---- keys. Ahead of the game's own, as Esc puts the shape back before it leaves the level.
  const { inks } = game;
  useEffect(() => {
    if (!tray || over) return;
    const onKey = (e: KeyboardEvent) => {
      const on = (what: string) => e.target instanceof Element && e.target.closest(what) !== null;
      if (inDialog(e) || e.metaKey || e.ctrlKey || e.altKey || on('input:not([type=radio]), textarea, select')) return;
      const key = e.key.toLowerCase();
      const left = kinds.filter((id) => game.stamps!.left.includes(id));
      const nth = inks.length > 1 ? 0 : Number(key);
      const arrow = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] } as Record<string, Vec>)[key];
      if (nth >= 1 && nth <= kinds.length) {
        if (!e.repeat && held?.id !== kinds[nth - 1]) pick(kinds[nth - 1], 'keys');
      } else if (key === 't' && left.length) {
        const at = held ? left.indexOf(held.id) : -1;
        if (!e.repeat) pick(left[(at + (e.shiftKey ? (at < 0 ? 0 : -1) : 1) + left.length) % left.length], 'keys');
      } else if (!held || !want.current) return;
      else if (arrow) {
        // The pots of ink are gone through with those as well.
        if (on('input')) return;
        const by = e.shiftKey ? FINE_STEP : STEP;
        if (held.grip !== 'keys') setHand({ ...held, grip: 'keys' });
        // Not from where it is seen to be, or it could never be taken past whatever it is pushed up against.
        const { at } = want.current;
        moveTo([at[0] + arrow[0] * by, at[1] + arrow[1] * by], 'keys');
        sayWhere();
      } else if (key === 'q') turnBy(1, e.shiftKey ? FINE_TURN : TURN);
      else if (key === 'e') turnBy(-1, e.shiftKey ? FINE_TURN : TURN);
      else if (key === 'escape') putBack();
      else if (key === 'enter' && !on('button, a')) {
        if (!e.repeat) drop();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // ---- from the tray to the board in one go
  /**
   * When a press was last dealt with, by the tray or by the buttons that take its place while there is something in hand. The click
   * of a tap goes to whatever is under the finger by then, so what one of them has dealt with none of the others may take for its own.
   */
  const dealt = useRef(-ECHO);
  const onTrayDown = (id: StampId, e: ReactPointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || over || !game.stamps?.left.includes(id)) return;
    const { pointerId } = e;
    const from = pxOf(e);
    const by: Grip = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    let out = false;
    const follow = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const px = pxOf(ev);
      if (!out) {
        if (dist(px, from) <= TAP) return;
        out = true;
        pick(id, by, true);
      }
      const at = toWorld(px);
      // Clear of the finger, whichever way it is turned.
      const lift = by === 'mouse' ? 0 : stampReach(id) + (LIFT * BOARD_W) / rectOf().width;
      moveTo([at[0], at[1] + lift], by);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', follow);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      // Not left to the click, which some browsers leave out for a tap that comes close on another.
      dealt.current = ev.timeStamp;
      if (!out) return void (ev.type === 'pointerup' && tap(id, by));
      // Let go over the tray, or called off, it goes back in.
      const home = ev.clientX > box.left && ev.clientX < box.right && ev.clientY > box.top && ev.clientY < box.bottom;
      setHand((was) => (was?.game !== game || home || ev.type === 'pointercancel' ? null : { ...was, dragging: false }));
    };
    window.addEventListener('pointermove', follow);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  /** Once to pick it, and again to put it back. */
  const tap = (id: StampId, by: Grip) => (held?.id === id ? putBack() : pick(id, by));
  /** From the keyboard or a screen reader, and anything there is nothing left of. */
  const onTrayClick = (id: StampId, when: number) => {
    if (when - dealt.current > ECHO) tap(id, 'keys');
  };

  // ---- on the board
  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!held || !want.current || press.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    boardRect.current = null;
    const px = pxOf(e);
    const p = toWorld(px);
    const { stamp } = overlayRef.current;
    const at = stamp?.at ?? want.current.at;
    const start = { pointer: e.pointerId, from: p, px, tapping: true };
    const near = stamp?.knob && (dist(p, stamp.knob) * rectOf().width) / BOARD_W <= KNOB_REACH;
    if (e.pointerType !== 'mouse' && held.grip !== 'touch') setHand({ ...held, grip: 'touch' });
    press.current = near ? { ...start, type: 'turn', turn: want.current.turn, angle: angleOf(p, at) } : { ...start, type: 'move', at };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse' && !near) moveTo(p, 'mouse');
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!held || !want.current) return;
    const px = pxOf(e);
    const now = press.current;
    if (e.pointerType === 'mouse' && now?.type !== 'turn') {
      if (now && dist(px, now.px) > TAP) now.tapping = false;
      // A mouse that only trembles, as when the hand is on the keys, doesn't take it back from them.
      if (held.grip !== 'mouse') {
        if (Math.hypot(e.movementX, e.movementY) < 3) return;
        setHand({ ...held, grip: 'mouse' });
      }
      return moveTo(toWorld(px), 'mouse');
    }
    if (now?.pointer !== e.pointerId) return;
    if (now.tapping && dist(px, now.px) <= TAP) return;
    now.tapping = false;
    const p = toWorld(px);
    if (now.type === 'move') return moveTo([now.at[0] + p[0] - now.from[0], now.at[1] + p[1] - now.from[1]], 'touch');
    arm.current = angleOf(p, overlayRef.current.stamp?.at ?? want.current.at);
    const turn = Math.round((now.turn + arm.current - now.angle) / FINE_TURN) * FINE_TURN;
    turnTo(((turn % 360) + 360) % 360, 'touch');
    show('touch');
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const now = press.current;
    if (now?.pointer !== e.pointerId) return;
    press.current = null;
    if (!held || !want.current || e.type === 'pointercancel') return;
    if (now.type === 'turn') return show('touch');
    if (!now.tapping) return;
    if (e.pointerType === 'mouse') return drop();
    // A tap somewhere else brings it there. One on the shape itself does nothing: that is how a finger comes down to take hold of it.
    const p = toWorld(pxOf(e));
    if (dist(p, now.at) > stampReach(held.id)) moveTo(p, 'touch');
  };

  // Listened to directly, as on tall boards the wheel is for looking up and down otherwise.
  const inHand = held !== null;
  const wheel = useRef(turnBy);
  wheel.current = turnBy;
  useEffect(() => {
    const canvas = liveRef.current;
    if (!inHand || !canvas) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      // Some browsers count lines, or pages: a notch is a notch.
      rolled.current += e.deltaMode ? Math.sign(e.deltaY) * NOTCH : e.deltaY;
      if (Math.abs(rolled.current) < NOTCH * 0.6) return;
      wheel.current(rolled.current > 0 ? -1 : 1);
      rolled.current = 0;
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [inHand, liveRef]);

  return {
    /** Null on levels without. */
    kinds: tray ? kinds : null,
    dealt,
    held,
    fits,
    told,
    disabled: over,
    turnBy,
    drop,
    putBack,
    onTrayDown,
    onTrayClick,
    /** For the canvas, while there is something in hand. */
    board: held && { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave: undefined },
  };
}

export type StampsInHand = ReturnType<typeof useStamps>;
