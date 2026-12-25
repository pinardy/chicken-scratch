import { useEffect, useRef } from 'react';
import { loadClimb, saveClimb } from '../../fair/climb/best';
import type { ClimbGame } from '../../fair/climb/climbGame';
import { ClimbPainter } from '../../fair/climb/paint';
import { Sky } from '../../fair/climb/sky';
import { subscribeOutfit } from '../../game/flock';
import { lessMotion, subscribeMotion } from '../../game/motion';
import { BOARD_ASPECT, MAX_DPR, makeView, type Overlay } from '../../game/render/theme';
import { sfx } from '../../game/sound';
import { gameSounds } from '../gameSounds';
import { gaugeWriter } from '../InkGauge';
import { isPaused } from '../modal';

/** After a fall the player gets this long (s) to see what happened, and to lift the finger. */
const AFTERMATH = 0.75;

export interface Told {
  /** The attempt is over, and there has been time to see how. */
  onOver: () => void;
  /** She has got past the best height so far. */
  onRecord: () => void;
  /** Something came up that the climb has to wait for. */
  onPause: () => void;
}

/**
 * Sizes the board, runs the climb and paints it. Like useGameLoop, but the board has no end, and time doesn't wait
 * for the first line. What changes all the time is written straight to the page.
 */
export function useClimbLoop(game: ClimbGame, paused: boolean, told: Told) {
  const stageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const gaugeRef = useRef<HTMLDivElement>(null);
  const heightRef = useRef<HTMLElement>(null);
  const cornRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<Overlay>({ clock: 0 });
  const boardRect = useRef<DOMRect | null>(null);
  const latest = useRef({ paused, told });
  latest.current = { paused, told };

  useEffect(() => {
    const stage = stageRef.current!;
    const board = boardRef.current!;
    const best = loadClimb().height;
    const overlay = overlayRef.current;
    overlay.clock = 0;
    overlay.deny = undefined;
    let painter: ClimbPainter | null = null;
    let sky: Sky | null = null;
    let scale = 1;
    let cssWidth = 0;
    let dirty = true;

    const resize = (force = false) => {
      const w = Math.floor(Math.min(stage.clientWidth, stage.clientHeight * BOARD_ASPECT));
      if (w <= 0 || (w === cssWidth && !force)) return;
      cssWidth = w;
      board.style.width = `${w}px`;
      board.style.height = `${w / BOARD_ASPECT}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const view = makeView(w, dpr);
      scale = view.scale;
      sky = new Sky(skyRef.current!, view, dpr);
      painter = new ClimbPainter(liveRef.current!, view);
      boardRect.current = null;
      dirty = true;
    };
    resize(true);
    const ro = new ResizeObserver(() => resize());
    ro.observe(stage);
    let still = lessMotion();
    const unsubscribe = [
      subscribeOutfit(() => (dirty = true)),
      subscribeMotion(() => {
        still = lessMotion();
        if (still) overlay.clock = 0;
        dirty = true;
      }),
    ];
    // The words on the wall are painted, so they have to wait for their letters.
    let gone = false;
    void document.fonts?.load("600 32px 'Fredoka Variable'").then(() => !gone && resize(true));

    /** Whatever is on top of the game, once the climb has begun the player has to say when to go on. */
    const interrupt = () => {
      if (game.status !== 'running' || latest.current.paused) return;
      game.cancelStroke();
      if (game.count.lines) latest.current.told.onPause();
    };
    const keep = () => void (game.metres > 0 && saveClimb(game.metres, game.corn));
    const onHide = () => {
      if (!document.hidden) return;
      keep();
      interrupt();
    };
    document.addEventListener('visibilitychange', onHide);

    const playSounds = gameSounds(game);
    const writeGauge = gaugeWriter(gaugeRef.current, game);
    let before = { ...game.count };
    let shown = -1;
    let corn = -1;
    let beaten = false;
    let over = 0;
    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const covered = isPaused();
      if (covered) interrupt();
      const waits = covered || latest.current.paused;
      const dt = waits ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      const done = game.status !== 'running' && over >= AFTERMATH;
      if ((waits || done) && !dirty) return;

      if (dt && !done) {
        game.advance(dt);
        if (!still) overlay.clock += dt;
      }
      playSounds();
      const { count } = game;
      if (count.springs !== before.springs) sfx.spring();
      else if (count.hops !== before.hops) sfx.hop();
      if (count.corn !== before.corn) sfx.peck();
      before = { ...count };

      const { deny } = overlay;
      const refused = Boolean(deny && deny.fade > 0);
      if (deny) deny.fade = Math.max(0, deny.fade - dt * 2.2);

      // The very same picture for as long as a line is being drawn, or the line would come out next to the finger.
      if (!game.stroke || overlay.low === undefined || dirty) overlay.low = Math.round(game.lowNow * scale) / scale;
      sky?.show(overlay.low);
      painter?.paint(game, overlay, best, still);
      dirty = false;

      writeGauge(refused);
      if (game.metres !== shown && heightRef.current) {
        shown = game.metres;
        heightRef.current.textContent = `${shown} m`;
      }
      if (game.corn !== corn && cornRef.current) {
        corn = game.corn;
        cornRef.current.textContent = `${corn}`;
      }
      if (!beaten && best > 0 && game.metres > best) {
        beaten = true;
        sfx.feather();
        latest.current.told.onRecord();
      }
      if (game.status !== 'running' && over < AFTERMATH) {
        over += dt;
        if (over >= AFTERMATH) latest.current.told.onOver();
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      unsubscribe.forEach((fn) => fn());
      document.removeEventListener('visibilitychange', onHide);
      // Also for a climb that is given up half-way.
      keep();
    };
  }, [game]);

  return { stageRef, boardRef, skyRef, liveRef, gaugeRef, heightRef, cornRef, overlayRef, boardRect };
}
