import { useCallback, useEffect, useRef, useState } from 'react';
import { CRACK_AT } from '../game/eggs';
import { subscribeOutfit } from '../game/flock';
import { paintStatic } from '../game/render/backdrop';
import { LivePainter } from '../game/render/live';
import { BOARD_ASPECT, MAX_DPR, makeView, type Overlay } from '../game/render/theme';
import { quietly, sfx } from '../game/sound';
import type { Result, Status } from '../game/types';
import type { Attempt } from '../game/undo';
import { spentWriter } from './Bonus';
import { gaugeWriter } from './InkGauge';

/** How long the board must be still before we suggest another shape or a restart. */
const SETTLED_AFTER = 1.4;

/** Only what changes rarely lives in React state. Per-frame values are written straight to the DOM. */
interface Hud {
  status: Status;
  shapes: number;
  settled: boolean;
  /** Pins in the board right now. */
  pins: number;
  /** Held still after an undo. */
  waiting: boolean;
  /** Whether the extra challenge is out of reach, or already done, in this attempt. */
  bonus: 'missed' | 'done' | null;
}

const hudOf = (game: Attempt): Hud => ({
  status: game.status,
  shapes: game.drawn.length,
  settled: game.status === 'running' && !game.waiting && game.held === 0 && game.settledFor > SETTLED_AFTER,
  pins: game.pins.length,
  waiting: game.waiting,
  bonus: game.bonus?.missed ? 'missed' : game.bonus?.done ? 'done' : null,
});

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
  /** Cached position of the board on screen; cleared whenever it may have changed. */
  const boardRect = useRef<DOMRect | null>(null);

  const [hud, setHud] = useState<Hud>(() => hudOf(game));
  const [result, setResult] = useState<Result | null>(null);

  /** Set the readouts for the attempt that is about to take over. */
  const reset = useCallback((next: Attempt) => {
    setResult(null);
    setHud(hudOf(next));
  }, []);

  useEffect(() => {
    const { level } = game;
    const stage = stageRef.current!;
    const board = boardRef.current!;
    const mat = matRef.current!;
    const live = liveRef.current!;
    let painter: LivePainter | null = null;
    let dirty = true;
    let cssWidth = 0;

    const resize = (force = false) => {
      const w = Math.floor(Math.min(stage.clientWidth, stage.clientHeight * BOARD_ASPECT));
      if (w <= 0 || (w === cssWidth && !force)) return;
      cssWidth = w;
      board.style.width = `${w}px`;
      board.style.height = `${w / BOARD_ASPECT}px`;
      const view = makeView(w, Math.min(window.devicePixelRatio || 1, MAX_DPR));
      paintStatic(mat, game, view);
      painter = new LivePainter(live, view);
      boardRect.current = null;
      dirty = true;
    };
    resize(true);
    const ro = new ResizeObserver(() => resize());
    ro.observe(stage);
    // A new outfit can be put on from the result sheet: repaint both layers, as fixed hens wear it too.
    const unsubscribe = subscribeOutfit(() => resize(true));

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    overlayRef.current = { clock: 0 };

    let raf = 0;
    let last = performance.now();
    let sent = hudOf(game);
    let reported = false;
    let lastTenths = -1;
    let lastHoldTenths = -2;
    let lastSig = '';
    let coast = 0;
    const writeGauge = gaugeWriter(gaugeRef.current, game);
    const writeSpent = spentWriter(spentRef.current, game);
    let splashes = 0;
    let chipped = false;
    let clanks = 0;
    let splits = 0;
    let smashed = 0;
    const heard = { ...game.gates?.count };

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      game.advance(dt);
      if (game.pond && game.pond.splashCount !== splashes) {
        splashes = game.pond.splashCount;
        sfx.splash(game.pond.splashes[game.pond.splashes.length - 1].size);
      }
      if (game.magnets && game.magnets.clankCount !== clanks) {
        clanks = game.magnets.clankCount;
        sfx.clank(game.magnets.clankSize);
      }

      if (game.gates) {
        const { count } = game.gates;
        if (count.press !== heard.press) sfx.press();
        else if (count.release !== heard.release) sfx.release();
        if (count.open !== heard.open) sfx.gate(true);
        else if (count.close !== heard.close) sfx.gate(false);
        if (count.shut !== heard.shut) sfx.shut();
        Object.assign(heard, count);
      }

      const overlay = overlayRef.current;
      if (!reduceMotion) overlay.clock += dt;
      const deny = overlay.deny;
      const fading = Boolean(deny && deny.fade > 0);
      if (deny) deny.fade = Math.max(0, deny.fade - dt * 2.2);

      // Repaint only when something on the board changed. An idle or settled board costs nothing.
      const pacing = game.status === 'running' && !game.waiting && Boolean(game.yard?.patrolled);
      const moving = pacing || Boolean(game.eggs?.spilling || game.crates?.bursting) || (game.status !== 'ready' && game.isMoving());
      if (moving) coast = 2;
      const guiding = Boolean(level.guide) && game.status === 'ready' && game.pins.length === 0 && !reduceMotion;
      // Fans blow and ponds ripple until the board has settled, then rest along with everything else.
      const blowing =
        Boolean(game.yard?.winds.length || game.pond) &&
        !reduceMotion &&
        !game.waiting &&
        (game.status === 'ready' || (game.status === 'running' && game.settledFor < SETTLED_AFTER));
      const sig = `${game.status}|${game.drawn.length}|${game.stroke?.length ?? -1}|${game.blockedAt?.[0] ?? ''},${game.blockedAt?.[1] ?? ''}|${game.held}|${game.pins.length}`;
      if (painter && (dirty || moving || coast > 0 || fading || guiding || blowing || sig !== lastSig)) {
        painter.paint(game, overlay);
        dirty = false;
        lastSig = sig;
        if (!moving && coast > 0) coast--;
      }

      if (!chipped && game.status === 'running' && game.eggs?.eggs.some((e) => e.worst >= CRACK_AT)) {
        chipped = true;
        sfx.chip();
      }

      if (game.crates && game.crates.smashed !== smashed) {
        smashed = game.crates.smashed;
        splits = game.crates.splits;
        sfx.smash();
      } else if (game.crates && game.crates.splits !== splits) {
        splits = game.crates.splits;
        sfx.split();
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
      if (
        next.status !== sent.status ||
        next.shapes !== sent.shapes ||
        next.settled !== sent.settled ||
        next.pins !== sent.pins ||
        next.waiting !== sent.waiting ||
        next.bonus !== sent.bonus
      ) {
        if (next.status === 'lost' && sent.status !== 'lost') {
          if (game.eggs?.spill) sfx.crack();
          else sfx.lose();
        }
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
    // After an undo, whatever has already happened on this board has been heard.
    raf = requestAnimationFrame((now) => quietly(() => frame(now)));

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      unsubscribe();
    };
  }, [game, onSolved]);

  return { stageRef, boardRef, matRef, liveRef, timeRef, holdRef, gaugeRef, spentRef, overlayRef, boardRect, hud, result, reset };
}
