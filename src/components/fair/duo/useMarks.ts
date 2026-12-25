import { useEffect, useRef, type RefObject } from 'react';
import type { DuoGame } from '../../../fair/duo/duoGame';
import { paintMarks } from '../../../fair/duo/paint';
import type { Pen } from '../../../fair/duo/pens';
import { BOARD_H, BOARD_W } from '../../../game/types';

/** Keeps the pens' marks on what they have drawn, on a canvas of its own over the board. It repaints only when something there has moved. */
export function useMarks(game: DuoGame, pens: readonly [Pen, Pen], live: RefObject<HTMLCanvasElement | null>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [first, second] = pens;
  useEffect(() => {
    const canvas = ref.current!;
    let raf = 0;
    let last = '';
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const { width, height } = live.current!;
      let sig = `${width}|${height}|${game.drawn.length}|${game.status}`;
      if (game.status !== 'ready' && game.drawn.length) {
        const { body } = game.drawn[0];
        sig += game.isMoving() ? `|${game.steps}|${game.alpha}` : `|${body.getPosition().x}`;
      }
      if (sig === last || !width) return;
      last = sig;
      if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
      paintMarks(canvas, game, { scale: width / BOARD_W, width, height, top: BOARD_H }, (hand) => (hand ? second : first));
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game, first, second, live]);
  return ref;
}
