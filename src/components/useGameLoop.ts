import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera } from '../game/camera';
import { subscribeOutfit } from '../game/flock';
import { fogOf } from '../game/fog';
import { lessMotion, subscribeMotion } from '../game/motion';
import { paintStatic } from '../game/render/backdrop';
import { LivePainter } from '../game/render/live';
import { backdropDpr } from '../game/render/tall';
import { leanOf } from '../game/render/tilt';
import { stagesOf } from '../game/render/vanish';
import { BOARD_ASPECT, FLOOR_BAND, MAX_DPR, makeView, type Overlay } from '../game/render/theme';
import { sfx } from '../game/sound';
import { FAST, canHurry, hurry } from '../game/speed';
import { BOARD_H, type Result, type Status } from '../game/types';
import { isAct } from '../game/marks';
import type { Attempt } from '../game/undo';
import { spentWriter } from './Bonus';
import { gameSounds } from './gameSounds';
import { gaugeWriter } from './InkGauge';
import { isPaused } from './modal';

/** How long the board must be still before we suggest another shape or a restart. */
const SETTLED_AFTER = 1.4;
/** How long (ms) the view of a tall board has to stay put before anything is laid out by it. */
const VIEW_RESTS = 200;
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
  /** The golden egg has been found in this attempt. */
  golden: boolean;
  /** Flags that are up. */
  flags: number;
  /** How often the player has tipped the board. */
  tips: number;
  /** Cuts, whistles, hops, swaps, frosts and scarecrows so far (see ACTS in marks.ts), and where the player has put the piece that can be put somewhere. */
  acts: number;
  placed: string;
  /** The star that hangs on a level like that has been touched. */
  star: boolean;
  /** What the high water is up to. */
  flood: 'coming' | 'rising' | 'full' | null;
  /** Notes of the tune that have been played, and how many were wrong. */
  tune: number;
  slips: number;
  /** Dominoes that have fallen, of those that are to. */
  tiles: number;
  /** Fog: whole seconds left to look, and whether the player has to go by memory now. */
  look: number | null;
  fogged: boolean;
  /** Whether it is day or night, where they take turns. */
  sky: 'day' | 'night' | null;
}

/** The part of a tall board that is on screen: its bottom edge in metres, and whether there is more either way. */
export interface ViewState {
  low: number;
  up: boolean;
  down: boolean;
}

const placeOf = ({ inputs }: Attempt): string => {
  const last = inputs.findLast((input) => input.type === 'place');
  return last ? last.at.join(' ') : '';
};

const hudOf = (game: Attempt): Hud => ({
  status: game.status,
  shapes: game.shapes.length,
  settled: game.status === 'running' && !game.waiting && !game.playback && game.held === 0 && game.settledFor > SETTLED_AFTER,
  pins: (game.level.pins ?? 0) - game.pinsLeft,
  rubs: game.eraser?.rubbed.length ?? 0,
  shots: game.slings?.count ?? 0,
  loaded: game.slings?.loaded ?? false,
  waiting: game.waiting,
  bonus: game.bonus?.missed ? 'missed' : game.bonus?.done ? 'done' : null,
  golden: game.golden != null && game.golden.foundAt !== null,
  flags: game.flags?.reached ?? 0,
  tips: game.tilt?.count ?? 0,
  acts: game.inputs.filter((input) => isAct(input.type)).length,
  placed: placeOf(game),
  star: game.placing?.caught ?? false,
  flood: game.flood?.state ?? null,
  tune: game.bells?.played ?? 0,
  slips: game.bells?.slips ?? 0,
  tiles: game.dominoes?.down ?? 0,
  look: fogOf(game)?.seconds ?? null,
  fogged: fogOf(game)?.isIn ?? false,
  sky: game.daynight?.turns ? game.daynight.now : null,
});

const sameHud = (a: Hud, b: Hud) => (Object.keys(a) as Array<keyof Hud>).every((k) => a[k] === b[k]);

/**
 * Sizes the board, runs the frame loop and paints both canvases for one attempt.
 * Attach the returned refs to the elements they are named after.
 */
export function useGameLoop(game: Attempt, onSolved: (levelId: string, result: Result, game: Attempt) => void) {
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
  /** Whether the picture of a board that can be tipped has to stay straight. */
  const straightRef = useRef(false);
  /** Cached position of the board on screen; cleared whenever it may have changed. */
  const boardRect = useRef<DOMRect | null>(null);

  const [hud, setHud] = useState<Hud>(() => hudOf(game));
  const [result, setResult] = useState<Result | null>(null);

  /** What part of a tall board is on screen. It outlives the attempt, so that an undo doesn't take it away. */
  const cameraRef = useRef<Camera | null>(null);
  const [view, setView] = useState<ViewState>({ low: 0, up: false, down: false });
  /** Whether the attempt that is about to take over begins anew. */
  const anew = useRef(true);

  /** Set the readouts for the attempt that is about to take over. `stay` if it carries on from this one. */
  const reset = useCallback((next: Attempt, stay = false) => {
    anew.current = !stay;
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
    const camera = game.height > BOARD_H ? (cameraRef.current ?? new Camera(game.height)) : null;
    cameraRef.current = camera;
    if (anew.current) camera?.snap(game);
    else camera?.meet(game);
    anew.current = false;
    /** Tell the screen what it needs to know about that. How far up it is can wait until the view has come to rest. */
    const tellView = (atRest: boolean) => {
      const { low = 0 } = overlayRef.current;
      const [up, down] = [camera!.low < camera!.most - 0.05, camera!.low > 0.05];
      setView((v) => {
        const next = { low: atRest ? low : v.low, up, down };
        return next.low === v.low && next.up === v.up && next.down === v.down ? v : next;
      });
    };
    /** Put the part of the board on screen that the camera looks at. */
    const look = () => {
      if (!camera) return;
      // In whole pixels, or the backdrop would shimmer as it goes by.
      const low = Math.round(camera.low * scale) / scale;
      overlayRef.current.low = low;
      tellView(false);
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
      paintStatic(mat, game, makeView(w, camera ? backdropDpr(w, dpr, game.height) : dpr, game.height));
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
    if (camera) camera.calm = reduceMotion;
    // What is there to help with drawing outlives the attempt, but a replay has no use for it.
    const { hint, lean } = overlayRef.current;
    overlayRef.current = game.playback ? { clock: 0, lean } : { clock: 0, lean, hint };
    look();
    const unsubscribeMotion = subscribeMotion(() => {
      reduceMotion = lessMotion();
      if (camera) camera.calm = reduceMotion;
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
    let lastStamp = overlayRef.current.stamp;
    let lastKeyed = overlayRef.current.keyed;
    let coast = 0;
    let lastLow = camera?.low ?? 0;
    let restAt = camera ? 0 : Infinity;
    const writeGauge = gaugeWriter(gaugeRef.current, game);
    const writeSpent = spentWriter(spentRef.current, game);
    const playSounds = gameSounds(game);
    const fog = fogOf(game);

    const frame = (now: number) => {
      const paused = isPaused();
      const dt = paused ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      if (paused && fog?.cover()) dirty = true;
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
      if (!paused) fog?.step(dt, { denied: deny?.at, held: overlay.stamp !== undefined, still: reduceMotion });
      overlay.fog = fog?.look;

      if (camera && (camera.follow(game, fast ? dt * FAST : dt) || camera.low !== lastLow)) {
        lastLow = camera.low;
        restAt = now + VIEW_RESTS;
        look();
        dirty = true;
      }
      if (now >= restAt) {
        restAt = Infinity;
        tellView(true);
      }

      if (game.tilt) {
        const lean = leanOf(game, overlay.lean ?? 0, reduceMotion || straightRef.current, dt);
        if (lean !== (overlay.lean ?? 0)) {
          overlay.lean = lean;
          board.style.transform = lean ? `rotate(${lean.toFixed(3)}deg)` : '';
          // So that a line in progress stays under the finger.
          boardRect.current = null;
        }
      }

      // Repaint only when something on the board changed. An idle or settled board costs nothing.
      const pacing = game.status === 'running' && !game.waiting && game.pacing;
      const moving = pacing || Boolean(game.tilt?.turning || game.flags?.rising || game.eggs?.spilling || game.crates?.bursting || game.ice?.splashing || game.eraser?.crumbling || game.vanish?.puffing || game.rubbing || game.burrows?.puffing || game.cannons?.smoking || game.mushrooms?.puffing || game.paint?.stirring || game.keys?.stirring || game.drops?.stirring || game.fires?.smoking || game.rockets?.sparkling || game.hatching?.bursting || game.popcorn?.bursting || game.slings?.twanging || game.snips?.scattering || (game.status !== 'ready' && game.knife?.blade.scattering) || game.cutting || game.vines?.stirring || game.cans?.splashing || (game.storm && game.storm.flash !== null)) || (game.status !== 'ready' && game.isMoving()) || game.stirring;
      if (moving) coast = 2;
      const guiding = Boolean(level.guide) && game.status === 'ready' && game.pins.length === 0 && !reduceMotion;
      // Fans blow, fires flicker, ponds ripple and a sleeping dog breathes until the board has settled, then rest along with everything else.
      const blowing =
        Boolean(game.yard?.winds.some((w) => !w.off) || game.circuits?.flowing || game.pond?.water.length || game.fires?.flickering || game.hush?.dozing || game.whirls) &&
        !reduceMotion &&
        !game.waiting &&
        (game.status === 'ready' || (game.status === 'running' && game.settledFor < SETTLED_AFTER));
      // A belt's surface goes by for as long as there is anything on the board to carry, and so does the paint out of a pot.
      // So does the weather (see weather.ts), which has died down by the time the board counts as settled.
      const running = Boolean(game.belts?.belts.some((b) => !b.off) || game.paint?.pots.length || level.season) && !reduceMotion && !game.waiting && game.status === 'running' && game.settledFor < SETTLED_AFTER;
      if (overlay.keyed !== lastKeyed) dirty = true;
      lastKeyed = overlay.keyed;
      const sig = `${game.notch}|${game.status}|${game.drawn.length}|${game.stroke?.length ?? -1}|${game.blockedAt?.[0] ?? ''},${game.blockedAt?.[1] ?? ''}|${game.held}|${game.pins.length}|${game.pull?.to ?? ''}|${stagesOf(game)}|${game.geysers?.notch ?? ''}|${game.bubbles?.notch ?? ''}|${game.daynight?.notch ?? ''}|${fog?.notch(overlay.clock)}|${game.placing?.notch ?? ''}|${overlay.slice?.to ?? ''}|${overlay.whistling ?? ''}`;
      if (painter && (dirty || moving || coast > 0 || fading || guiding || blowing || running || sig !== lastSig || overlay.hint !== lastHint || overlay.rub !== lastRub || overlay.stamp !== lastStamp)) {
        painter.paint(game, overlay);
        dirty = false;
        lastSig = sig;
        lastHint = overlay.hint;
        lastRub = overlay.rub;
        lastStamp = overlay.stamp;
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
        onSolved(level.id, r, game);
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

  return { stageRef, boardRef, matRef, liveRef, timeRef, holdRef, gaugeRef, spentRef, overlayRef, fastRef, straightRef, boardRect, cameraRef, view, hud, result, reset };
}
