import type { Game } from '../engine';
import { BOARD_H, BOARD_W, type Season } from '../types';
import { FLOOR_BAND, TAU } from './theme';

/**
 * Petals, thistledown, leaves and snowflakes, behind everything that is in play and much smaller than any of it.
 *
 * The air holds its breath along with the rest of the board: it only stirs once the first shape has landed, and dies
 * down as the board comes to rest. So it never asks for a frame on a board that is still.
 */
interface Weather {
  count: number;
  /** Metres a second, down and to the right. */
  fall: number;
  drift: number;
  /** How far one swings from side to side, in metres, and how often (radians per second). */
  sway: number;
  swing: number;
  colors: string[];
  /** Adds one of size 1 to the path. */
  shape: (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) => void;
  size: [number, number];
}

const oval = (flat: number) => (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) => {
  ctx.moveTo(x + r * Math.cos(turn), y + r * Math.sin(turn));
  ctx.ellipse(x, y, r, r * flat, turn, 0, TAU);
};
/** Pointed at both ends. */
const leaf = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) => {
  const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r];
  ctx.moveTo(x + c, y + s);
  ctx.quadraticCurveTo(x - s * 0.9, y + c * 0.9, x - c, y - s);
  ctx.quadraticCurveTo(x + s * 0.9, y - c * 0.9, x + c, y + s);
};

const WEATHER: Record<Season, Weather> = {
  spring: { count: 16, fall: 0.45, drift: 0.4, sway: 0.3, swing: 1.5, colors: ['rgba(247, 176, 198, 0.8)', 'rgba(255, 226, 234, 0.9)'], shape: oval(0.55), size: [0.055, 0.085] },
  summer: { count: 9, fall: 0.12, drift: 0.35, sway: 0.25, swing: 0.8, colors: ['rgba(255, 255, 255, 0.75)'], shape: oval(1), size: [0.035, 0.055] },
  autumn: { count: 13, fall: 0.7, drift: 0.5, sway: 0.45, swing: 1.7, colors: ['rgba(208, 112, 48, 0.75)', 'rgba(222, 165, 62, 0.8)'], shape: leaf, size: [0.08, 0.12] },
  winter: { count: 34, fall: 0.6, drift: 0.12, sway: 0.2, swing: 1.1, colors: ['rgba(255, 255, 255, 0.9)'], shape: oval(1), size: [0.03, 0.065] },
};

/** They come round again after this many metres, a little more than a screenful. */
const ROUND = BOARD_H + FLOOR_BAND + 0.5;
/** Seconds that it takes to get up, and to die down once the board is still. The latter is within the time that the board is still being painted. */
const RISE = 0.8;
const CALM = 1.2;

/** A number from 0 to 1 that always goes with i. */
const some = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const wrap = (v: number, round: number) => ((v % round) + round) % round;

/** Seconds of weather so far. One for all boards, so that nothing jumps at an undo or a restart. */
let air = 0;

export class WeatherPainter {
  /** The attempt's time when this was last painted. */
  private last = 0;

  /** `still` is for people who prefer less movement. `top` is what is at the top edge of the canvas, in metres. */
  paint(ctx: CanvasRenderingContext2D, game: Game, still: boolean, top: number): void {
    const { season, water, moon } = game.level;
    if (!season || moon) return;
    const passed = Math.min(0.1, Math.max(0, game.time - this.last));
    this.last = game.time;
    if (!still) air += passed * Math.min(1, game.time / RISE) * Math.max(0, 1 - game.settledFor / CALM);
    const { count, fall, drift, sway, swing, colors, shape, size } = WEATHER[season];
    const t = air;
    const bottom = top - BOARD_H - FLOOR_BAND;
    colors.forEach((color, c) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = c; i < count; i += colors.length) {
        const pace = 0.75 + 0.5 * some(i, 1);
        const beat = t * swing * pace + some(i, 2) * TAU;
        const x = wrap(some(i, 3) * BOARD_W + drift * pace * t + sway * Math.sin(beat), BOARD_W + 0.4) - 0.2;
        const y = bottom + wrap(((i + some(i, 4)) / count) * ROUND - fall * pace * t - bottom, ROUND);
        // It has landed, or melted.
        if (y < 0.05 || water?.some((w) => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h)) continue;
        shape(ctx, x, y, size[0] + (size[1] - size[0]) * some(i, 5), some(i, 6) * TAU + Math.sin(beat) * 0.9);
      }
      ctx.fill();
    });
  }
}
