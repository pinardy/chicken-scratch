import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera } from '../game/camera';
import { subscribeOutfit } from '../game/flock';
import { lessMotion, subscribeMotion } from '../game/motion';
import { paintStatic } from '../game/render/backdrop';
import { LivePainter } from '../game/render/live';
import { BOARD_ASPECT, FLOOR_BAND, MAX_DPR, makeView, type Overlay } from '../game/render/theme';
import { sfx } from '../game/sound';
import { canHurry, hurry } from '../game/speed';
import { BOARD_H, type Result, type Status } from '../game/types';
import type { Attempt } from '../game/undo';
import { spentWriter } from './Bonus';
import { gameSounds } from './gameSounds';
import { gaugeWriter } from './InkGauge';
import { isPaused } from './modal';

/** How long the board must be still before we suggest another shape or a restart. */
const SETTLED_AFTER = 1.4;
/** While time flies, sounds come at most this often (ms), or a busy board would rattle. */
const FAST_SOUNDS = 150;

/** Only what changes rarely lives in React state. Per-frame values are written straight to the DOM. */
interface Hud {
  status: Status;
  shapes: number;
  settled: boolean;
  /** Pins in the board right now. */
  pins: number;
  /** Shapes rubbed out. */
  rubs: number;
  /** Slingshots let go, and whether one has something in its pouch. */
  shots: number;
  loaded: boolean;
  /** Held still after an undo. */
  waiting: boolean;
  /** Whether the extra challenge is out of reach, or already done, in this attempt. */
  bonus: 'missed' | 'done' | null;
}

const hudOf = (game: Attempt): Hud => ({
  status: game.status,
  shapes: game.shapes.length,
  settled: game.status === 'running' && !game.waiting && !game.playback && game.held === 0 && game.settledFor > SETTLED_AFTER,
  pins: game.pins.length,
  rubs: game.eraser?.rubbed.length ?? 0,
  shots: game.slings?.count ?? 0,
  loaded: game.slings?.loaded ?? false,
  waiting: game.waiting,
  bonus: game.bonus?.missed ? 'missed' : game.bonus?.done ? 'done' : null,
});

const sameHud = (a: Hud, b: Hud) => (Object.keys(a) as Array<keyof Hud>).every((k) => a[k] === b[k]);

/**
 * Sizes the board, runs the frame loop and paints both canvases for one attempt.
 * Attach the returned refs to the elements they are named after.
 */
export function useGameLoop(game: Attempt, onSolved: (levelId: string, result: Result) => void) {
  const stageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const matRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef<HTMLElement>(null);
  const holdRef = useRef<HTMLParagraphElement>(null);
  const gaugeRef = useRef<HTMLDivElement>(null);
  const spentRef = useRef<HTMLSpanElement>(null);

  const overlayRef = useRef<Overlay>({ clock: 0 });
  /** Whether the player has things hurry along. */
  const fastRef = useRef(false);
  /** Cached position of the board on screen; cleared whenever it may have changed. */
  const boardRect = useRef<DOMRect | null>(null);

  const [hud, setHud] = useState<Hud>(() => hudOf(game));
  const [result, setResult] = useState<Result | null>(null);

  /** Set the readouts for the attempt that is about to take over. */
  const reset = useCallback((next: Attempt) => {
    // Only the end of a replay goes back to an attempt that is already won.
    setResult(next.status === 'won' ? next.result() : null);
    setHud(hudOf(next));
  }, []);

  useEffect(() => {
    const { level } = game;
    const stage = stageRef.current!;
    const board = boardRef.current!;
    const mat = matRef.current!;
    const live = liveRef.current!;
    let painter: LivePainter | null = null;
    let scale = 1;
    const camera = game.height > BOARD_H ? new Camera(game.height) : null;
    camera?.snap(game);
    /** Put the part of the board on screen that the camera looks at. */
    const look = () => {
      if (!camera) return;
      // In whole pixels, or the backdrop would shimmer as it goes by.
      const low = Math.round(camera.low * scale) / scale;
      overlayRef.current.low = low;
      mat.style.transform = `translateY(${(100 * low) / (game.height + FLOOR_BAND)}%)`;
    };
    let dirty = true;
    let cssWidth = 0;

    const resize = (force = false) => {
      const w = Math.floor(Math.min(stage.clientWidth, stage.clientHeight * BOARD_ASPECT));
      if (w <= 0 || (w === cssWidth && !force)) return;
      cssWidth = w;
      board.style.width = `${w}px`;
      board.style.height = `${w / BOARD_ASPECT}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const view = makeView(w, dpr);
      scale = view.scale;
      // The backdrop is painted whole, stands on the floor and is moved along behind what is on the live layer.
      paintStatic(mat, game, makeView(w, dpr, game.height));
      mat.style.cssText = camera ? `top: auto; height: ${(100 * (game.height + FLOOR_BAND)) / (BOARD_H + FLOOR_BAND)}%` : '';
      look();
      painter = new LivePainter(live, view);
      boardRect.current = null;
      dirty = true;
    };
    resize(true);
    const ro = new ResizeObserver(() => resize());
    ro.observe(stage);
    // A new outfit can be put on from the result sheet: repaint both layers, as fixed hens wear it too.
    const unsubscribe = subscribeOutfit(() => resize(true));

    let reduceMotion = lessMotion();
    // What is there to help with drawing outlives the attempt, but a replay has no use for it.
    const { ghost, hint } = overlayRef.current;
    overlayRef.current = game.playback ? { clock: 0 } : { clock: 0, ghost, hint };
    look();
    const unsubscribeMotion = subscribeMotion(() => {
      reduceMotion = lessMotion();
      // At zero the painters show things at rest.
      if (reduceMotion) overlayRef.current.clock = 0;
      dirty = true;
    });

    let raf = 0;
    let last = performance.now();
    let sent = hudOf(game);
    // A win counts once: not when it is replayed, nor when its replay is over.
    let reported = game.playback || game.status === 'won';
    let heard = 0;
    let lastTenths = -1;
    let lastHoldTenths = -2;
    let lastSig = '';
    let lastHint = overlayRef.current.hint;
    let lastRub = overlayRef.current.rub;
    let coast = 0;
    const writeGauge = gaugeWriter(gaugeRef.current, game);
    const writeSpent = spentWriter(spentRef.current, game);
    const playSounds = gameSounds(game);

    const frame = (now: number) => {
      const paused = isPaused();
      const dt = paused ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      if (paused && !dirty) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const fast = fastRef.current && canHurry(game);
      if (fast) hurry(game, dt);
      else game.advance(dt);
      if (!fast || now - heard >= FAST_SOUNDS) {
        playSounds();
        heard = now;
      }

      const overlay = overlayRef.current;
      if (!reduceMotion) overlay.clock += dt;
      const deny = overlay.deny;
      const fading = Boolean(deny && deny.fade > 0);
      if (deny) deny.fade = Math.max(0, deny.fade - dt * 2.2);

      if (camera?.follow(game, dt)) {
        look();
        dirty = true;
      }

      // Repaint only when something on the board changed. An idle or settled board costs nothing.
      const pacing = game.status === 'running' && !game.waiting && game.restless;
      const moving = pacing || Boolean(game.eggs?.spilling || game.crates?.bursting || game.eraser?.crumbling || game.rubbing || game.burrows?.puffing || game.fires?.smoking || game.slings?.twanging || game.snips?.scattering) || (game.status !== 'ready' && game.isMoving());
      if (moving) coast = 2;
      const guiding = Boolean(level.guide) && game.status === 'ready' && game.pins.length === 0 && !reduceMotion;
      // Fans blow, fires flicker and ponds ripple until the board has settled, then rest along with everything else.
      const blowing =
        Boolean(game.yard?.winds.length || game.pond || game.fires?.flickering) &&
        !reduceMotion &&
        !game.waiting &&
        (game.status === 'ready' || (game.status === 'running' && game.settledFor < SETTLED_AFTER));
      // A belt's surface goes by for as long as there is anything on the board to carry.
      // So does the weather (see weather.ts), which has died down by the time the board counts as settled.
      const running = Boolean(game.belts || level.season) && !reduceMotion && !game.waiting && game.status === 'running' && game.settledFor < SETTLED_AFTER;
      const sig = `${game.status}|${game.drawn.length}|${game.stroke?.length ?? -1}|${game.blockedAt?.[0] ?? ''},${game.blockedAt?.[1] ?? ''}|${game.held}|${game.pins.length}|${game.pull?.to ?? ''}`;
      if (painter && (dirty || moving || coast > 0 || fading || guiding || blowing || running || sig !== lastSig || overlay.hint !== lastHint || overlay.rub !== lastRub)) {
        painter.paint(game, overlay);
        dirty = false;
        lastSig = sig;
        lastHint = overlay.hint;
        lastRub = overlay.rub;
        if (!moving && coast > 0) coast--;
      }

      // Clock and hold countdown: plain text writes, no React render.
      const tenths = Math.floor(game.time * 10);
      if (tenths !== lastTenths && timeRef.current) {
        lastTenths = tenths;
        timeRef.current.textContent = `${(tenths / 10).toFixed(1)} s`;
      }
      const holding = game.status === 'running' && !game.waiting && game.held > 0 && level.hold >= 0.5;
      const holdTenths = holding ? Math.ceil(game.holdRemaining * 10) : -1;
      if (holdTenths !== lastHoldTenths && holdRef.current) {
        lastHoldTenths = holdTenths;
        holdRef.current.hidden = !holding;
        if (holding) holdRef.current.textContent = `Hold it… ${(holdTenths / 10).toFixed(1)} s`;
      }

      writeGauge(fading);
      writeSpent();

      const next = hudOf(game);
      if (!sameHud(next, sent)) {
        sent = next;
        setHud(next);
      }
      if (game.status === 'won' && !reported) {
        reported = true;
        const r = game.result();
        sfx.win(r.stars);
        if (r.bonus) sfx.feather();
        setResult(r);
        onSolved(level.id, r);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      unsubscribe();
      unsubscribeMotion();
    };
  }, [game, onSolved]);

  return { stageRef, boardRef, matRef, liveRef, timeRef, holdRef, gaugeRef, spentRef, overlayRef, fastRef, boardRect, hud, result, reset };
}
