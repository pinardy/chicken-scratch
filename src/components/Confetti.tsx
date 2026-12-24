import { useEffect, useRef, useState } from 'react';
import { CHEER_MS, scrapAt, throwConfetti } from '../game/cheer';
import { lessMotion } from '../game/motion';
import { paintScrap } from '../game/render/confetti';
import { MAX_DPR, makeView, toWorldSpace } from '../game/render/theme';
import { BOARD_W } from '../game/types';
import type { Attempt } from '../game/undo';

/** When each won attempt was first cheered. If its card is put away and comes back it is still the same win. */
const since = new WeakMap<Attempt, number>();

/** True for the first moments of a win, and never again for that one. */
export function useCheering(attempt: Attempt, won: boolean): boolean {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!won) return;
    const start = since.get(attempt) ?? performance.now();
    since.set(attempt, start);
    const timer = window.setTimeout(() => refresh((n) => n + 1), Math.max(0, start + CHEER_MS - performance.now()));
    return () => window.clearTimeout(timer);
  }, [attempt, won]);
  return won && performance.now() < (since.get(attempt) ?? Infinity) + CHEER_MS;
}

/**
 * Paper confetti over the board, on a canvas of its own that is only there while it flies. It lets every tap through.
 */
export function Confetti({ cheer, layer }: { cheer: 'burst' | 'puff'; layer: 'behind' | 'front' }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (lessMotion()) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const view = makeView(canvas.clientWidth, Math.min(window.devicePixelRatio || 1, MAX_DPR));
    canvas.width = view.width;
    canvas.height = view.height;
    const scraps = throwConfetti(cheer, layer, BOARD_W);
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = Math.max(0, now - start) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      if (t * 1000 >= CHEER_MS) return;
      toWorldSpace(ctx, view);
      for (const scrap of scraps) paintScrap(ctx, scrap, scrapAt(scrap, t));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cheer, layer]);

  return <canvas ref={ref} className="board-layer confetti" aria-hidden />;
}
