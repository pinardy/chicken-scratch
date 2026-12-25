import type { Game } from '../engine';
import { RAISE_TIME, isHen, type Flag, type Flags } from '../flags';
import { BOARD_H, BOARD_W, type Vec } from '../types';
import { COLORS, FLOOR_BAND, P, SH, TAU } from './theme';

/**
 * What only boards taller than the screen have: flags to get to, more sky to fill, and a strip along the side that shows
 * how far up the board one is looking.
 */

const POLE_H = 1.75;
/** How far down the pole goes behind whatever it stands on. */
const FOOT = 0.4;
/** Where the pennant hangs while it is down and when it is up, above the bottom of its area. */
const DOWN = 0.55;
const UP = POLE_H - 0.3;

/** In the middle of its area, but clear of the edges of the board. */
const poleAt = ({ area }: Flag): Vec => [Math.min(BOARD_W - 1, Math.max(0.3, area.x + area.w / 2)), area.y];

/** The poles, on the static layer. */
export function paintPoles(ctx: CanvasRenderingContext2D, { flags }: Flags): void {
  for (const flag of flags) {
    const [x, y] = poleAt(flag);
    for (const [ox, oy, style] of [
      [SH[0], SH[1], COLORS.shadow],
      [0, 0, P.timberEdge],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x + ox, y - FOOT + oy);
      ctx.lineTo(x + ox, y + POLE_H + oy);
      ctx.lineWidth = 0.13;
      ctx.strokeStyle = style;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x, y - FOOT);
    ctx.lineTo(x, y + POLE_H);
    ctx.lineWidth = 0.07;
    ctx.strokeStyle = P.wickerRim;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y + POLE_H + 0.05, 0.11, 0, TAU);
    ctx.fillStyle = COLORS.mark;
    ctx.fill();
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = P.timberEdge;
    ctx.stroke();
  }
}

/** The pennants: pale and down until a hen gets there, then red and up. */
export function paintFlags(ctx: CanvasRenderingContext2D, { flags, time }: Flags, atOnce: boolean): void {
  for (const flag of flags) {
    const [x, y] = poleAt(flag);
    const { raisedAt } = flag;
    const t = raisedAt === null ? 0 : atOnce ? 1 : Math.min(1, (time - raisedAt) / RAISE_TIME);
    const at = y + DOWN + (UP - DOWN) * (1 - (1 - t) ** 2);
    const up = raisedAt !== null;
    for (const [ox, oy] of [SH, [0, 0]]) {
      const shadow = ox !== 0;
      ctx.beginPath();
      ctx.moveTo(x + ox, at + 0.27 + oy);
      ctx.lineTo(x + 0.85 + ox, at + 0.14 + oy);
      ctx.lineTo(x + 0.64 + ox, at + oy);
      ctx.lineTo(x + 0.85 + ox, at - 0.14 + oy);
      ctx.lineTo(x + ox, at - 0.27 + oy);
      ctx.closePath();
      ctx.fillStyle = shadow ? COLORS.shadow : up ? P.barn : P.creamDeep;
      ctx.fill();
    }
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = P.timberEdge;
    ctx.stroke();
    if (!up) continue;
    // An egg on it.
    ctx.beginPath();
    ctx.ellipse(x + 0.3, at, 0.1, 0.13, 0, 0, TAU);
    ctx.fillStyle = P.cream;
    ctx.fill();
  }
}

/** The sky above the usual fourteen metres, with clouds in it and a silo to look up at. */
export function paintHeights(ctx: CanvasRenderingContext2D, rnd: () => number, height: number, { cloud, silo }: { cloud: string; silo: string }): void {
  const w = 3.6;
  const x = 0.8 + rnd() * (BOARD_W - w - 1.6);
  const top = height - 4.5;
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = silo;
  ctx.fillRect(x, 0, w, top);
  ctx.beginPath();
  ctx.ellipse(x + w / 2, top, w / 2, 1.3, 0, 0, Math.PI);
  ctx.fill();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  for (let y = 2.5; y < top; y += 2.5) ctx.fillRect(x, y, w, 0.09);
  // A ladder.
  for (let y = 1; y < top; y += 0.5) ctx.fillRect(x + w - 0.95, y, 0.5, 0.05);
  ctx.fillRect(x + w - 0.98, 0, 0.05, top);
  ctx.fillRect(x + w - 0.47, 0, 0.05, top);
  ctx.restore();

  ctx.fillStyle = cloud;
  for (let y = BOARD_H + 1; y < height - 1; y += 2.6 + rnd() * 2.2) {
    const cx = rnd() * BOARD_W;
    const k = 0.6 + rnd() * 0.7;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    for (const [ox, oy, rx, ry] of [
      [0, 0, 1.05, 0.3],
      [-0.42, 0.2, 0.46, 0.34],
      [0.16, 0.34, 0.56, 0.42],
      [0.62, 0.14, 0.4, 0.27],
    ]) {
      ctx.moveTo(cx + (ox + rx) * k, y + oy * k);
      ctx.ellipse(cx + ox * k, y + oy * k, rx * k, ry * k, 0, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
  }
}

/** How high up the goal is, going by the first thing that has to be true. */
function goalAt(game: Game): number | null {
  const win = game.level.win.at(0);
  if (!win) return null;
  if (win.type === 'inZone') {
    const zone = game.zones.get(win.zone);
    if (!zone) return null;
    return zone.on ? game.body(zone.on)!.getPosition().y : zone.y;
  }
  if (win.type === 'above' || win.type === 'below') return win.y;
  if (win.type !== 'touch') return null;
  return game.pieces.find((p) => p.def.id === win.b)?.body.getPosition().y ?? null;
}

/** The whole board as a thin strip along the right-hand edge: the part on screen, the flags, the goal and the hen. */
export function paintMap(ctx: CanvasRenderingContext2D, game: Game, low: number): void {
  const x = BOARD_W - 0.2;
  const [from, to] = [low + 0.35, low + BOARD_H - 0.75];
  const on = (y: number) => from + ((to - from) * Math.min(game.height, Math.max(0, y))) / game.height;
  const bar = (y0: number, y1: number, w: number, style: string) => {
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
    ctx.lineWidth = w;
    ctx.strokeStyle = style;
    ctx.stroke();
  };
  ctx.save();
  bar(from, to, 0.2, 'rgba(43, 26, 18, 0.4)');
  bar(on(low), on(low + BOARD_H), 0.12, 'rgba(255, 246, 227, 0.6)');
  for (const { area, raisedAt } of game.flags?.flags ?? []) {
    const y = on(area.y + area.h / 2);
    ctx.beginPath();
    ctx.moveTo(x + 0.13, y + 0.17);
    ctx.lineTo(x - 0.17, y);
    ctx.lineTo(x + 0.13, y - 0.17);
    ctx.closePath();
    ctx.fillStyle = raisedAt === null ? P.creamDeep : P.barn;
    ctx.fill();
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = P.timberEdge;
    ctx.stroke();
  }
  const goal = goalAt(game);
  if (goal !== null) star(ctx, x, on(goal), 0.19);
  const hen = game.pieces.find((p) => isHen(p.def));
  if (hen) {
    ctx.beginPath();
    ctx.arc(x, on(hen.body.getPosition().y), 0.13, 0, TAU);
    ctx.fillStyle = P.cream;
    ctx.fill();
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = P.timberEdge;
    ctx.stroke();
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.lineWidth = 0.07;
  ctx.strokeStyle = P.timberEdge;
  ctx.stroke();
  ctx.fillStyle = COLORS.mark;
  ctx.fill();
}

/** The most pixels (width times height) in one canvas. Beyond this some phones run out of memory, or paint nothing at all. */
const MOST_PIXELS = 12e6;

/** How sharp the backdrop of a board can be, given its width on screen. It is all in one canvas, however tall it is. */
export function backdropDpr(cssWidth: number, dpr: number, height: number): number {
  const area = cssWidth * cssWidth * ((height + FLOOR_BAND) / BOARD_W);
  return Math.min(dpr, Math.sqrt(MOST_PIXELS / area));
}
