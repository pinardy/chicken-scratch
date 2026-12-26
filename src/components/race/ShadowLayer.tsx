import { useEffect, useRef, useState, type RefObject } from 'react';
import { lessMotion } from '../../game/motion';
import { runToRace } from '../../game/race/keep';
import { Pace } from '../../game/race/pace';
import type { Run } from '../../game/race/runs';
import { ShadowPainter } from '../../game/render/shadow';
import { MAX_DPR, makeView, type Overlay } from '../../game/render/theme';
import { BOARD_H } from '../../game/types';
import type { Attempt } from '../../game/undo';

export { keep } from '../../game/race/keep';

/** How the race is going, for whoever shows the switch. */
export type RaceNews = 'on' | 'gone' | 'slow' | 'home';

/** Levels that have turned out too busy for a shadow on this device, until the page is opened again. */
const tooBusy = new Set<string>();

interface Props {
  game: Attempt;
  overlayRef: RefObject<Overlay>;
  onNews: (news: RaceNews) => void;
}

/**
 * The canvas that the shadow is painted on, and the loop that keeps it in step with the attempt on the board. It only
 * reads from that one: what step it is at, and how far the frame is between two steps.
 */
export default function ShadowLayer({ game, overlayRef, onNews }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState<Run | null>(null);
  const paceRef = useRef<Pace | null>(null);
  const { level } = game;

  // Which run to race is settled before anything moves. One that beats it is raced from the next attempt on.
  const asked = useRef(0);
  useEffect(() => {
    if (game.status !== 'ready' || game.steps > 0) return;
    const mine = ++asked.current;
    // It may take a while to see that a kept run still wins. If the player has begun by then, the shadow catches up.
    void runToRace(level, game).then((found) => {
      if (mine !== asked.current) return;
      setRun(found);
      onNews(!found ? 'gone' : tooBusy.has(level.id) ? 'slow' : 'on');
    });
  }, [game, level, onNews]);
  useEffect(
    () => () => {
      asked.current = -1;
    },
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current!;
    let painter: ShadowPainter | null = null;
    let width = 0;
    let dirty = true;
    const resize = () => {
      const w = canvas.clientWidth;
      if (!w || w === width) return;
      width = w;
      painter = new ShadowPainter(canvas, makeView(w, Math.min(window.devicePixelRatio || 1, MAX_DPR)));
      dirty = true;
    };
    resize();
    const seen = new ResizeObserver(resize);
    seen.observe(canvas);
    if (!run || game.playback || tooBusy.has(level.id)) {
      return () => seen.disconnect();
    }

    // The same one through an undo, so that it knows what this board costs.
    const pace = paceRef.current?.run === run ? paceRef.current : (paceRef.current = new Pace(run));
    let raf = 0;
    let last = '';
    let home = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!painter) return;
      const shadow = pace.follow(game, now);
      if (pace.slow) {
        tooBusy.add(level.id);
        painter.wipe();
        cancelAnimationFrame(raf);
        onNews('slow');
        return;
      }
      if (!shadow) {
        if (painter.shown) painter.wipe();
        last = '';
        return;
      }
      if (shadow.done && !home) {
        home = true;
        if (game.status === 'running') onNews('home');
      }
      const still = lessMotion() && !shadow.done;
      const top = BOARD_H + (overlayRef.current.low ?? 0);
      // Like the board itself, it is only painted again when there is something new to see: between two steps that
      // is while the shadow is on the move, and for those who prefer less movement only when a shape lands.
      const moving = !still && !shadow.done && shadow.isMoving();
      const gone = shadow.drawn.reduce((n, d) => n + (d.gone ? 1 : 0), 0);
      const sig = `${moving ? `${shadow.steps} ${game.alpha}` : ''}|${top}|${still}|${shadow.done}|${shadow.drawn.length}|${gone}`;
      if (sig === last && !dirty) return;
      last = sig;
      dirty = false;
      shadow.alpha = moving ? game.alpha : 1;
      painter.paint(shadow, top, still);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      painter?.wipe();
    };
  }, [game, level, run, overlayRef, onNews]);

  // Behind what moves on the real board, so that it never hides any of it. In the dark it would be lost there.
  return <canvas ref={canvasRef} className={`board-layer board-shadow${level.dark ? ' board-shadow-over' : ''}`} aria-hidden />;
}
