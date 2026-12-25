import type { Game } from '../engine';
import { BREATH, type Flood } from '../flood';
import { BOARD_H, BOARD_W, type Vec } from '../types';
import { snuff } from './lantern';
import { P, TAU, type Overlay } from './theme';

/**
 * High water. The surface and the thin sheet over everything are the pond's (pond.ts). This adds what a pond has on the static layer:
 * the deep water behind things, which has to be on the live one here as it moves. So it is a sheet that the farm shows through.
 * And it adds what the player has to know: how far the water will come, and when it sets off.
 */
const F = {
  deepTop: 'rgba(95, 176, 207, 0.46)',
  deepLow: 'rgba(45, 108, 151, 0.62)',
  mark: '#1f6d96',
  halo: 'rgba(255, 250, 240, 0.85)',
  soon: 'rgba(95, 176, 207, 0.2)',
  sheet: '#e9fbff',
  bubble: 'rgba(233, 251, 255, 0.9)',
};

/** Metres from the surface down to where the water is darkest. */
const GLOOM = 6;
/** How far the badge is from the edge of the board, and its size. */
const EDGE = 0.55;
const BADGE = 0.42;

type Ctx = CanvasRenderingContext2D;

/** Which side has more room for the badge: the one with less on it near the floor, where it starts. */
function sideOf({ level, pieces }: Game): 1 | -1 {
  const taken = (x0: number, x1: number) =>
    pieces.filter(({ def: { x, y, shape: s } }) => {
      const half = 'r' in s ? s.r : 'w' in s ? s.w / 2 : 1;
      return x + half > x0 && x - half < x1 && y < Math.min(3, level.flood!.to + 1);
    }).length;
  return taken(0, 1) <= taken(BOARD_W - 1, BOARD_W) ? -1 : 1;
}

/** How far the water will come: a wavy dashed line right across, over the fixed pieces too. On the static layer. */
export function paintFloodMark(ctx: Ctx, { to }: { to: number }): void {
  ctx.save();
  ctx.beginPath();
  for (let x = 0.12; x < BOARD_W; x += 0.62) {
    ctx.moveTo(x, to - 0.02);
    ctx.quadraticCurveTo(x + 0.1, to + 0.1, x + 0.2, to);
    ctx.quadraticCurveTo(x + 0.3, to - 0.1, x + 0.4, to + 0.02);
  }
  ctx.strokeStyle = F.halo;
  ctx.lineWidth = 0.17;
  ctx.stroke();
  ctx.strokeStyle = F.mark;
  ctx.lineWidth = 0.08;
  ctx.stroke();
  ctx.restore();
}

/** The deep water, behind everything that moves. In the editor also where it will come to. */
export function paintFloodBack(ctx: Ctx, game: Game, dim: boolean): void {
  const { flood } = game;
  if (!flood) return;
  if (dim) {
    ctx.fillStyle = F.soon;
    ctx.fillRect(0, 0, BOARD_W, flood.to);
  }
  const top = flood.surface(game.alpha);
  if (top <= 0) return;
  const deep = ctx.createLinearGradient(0, top, 0, top - GLOOM);
  deep.addColorStop(0, F.deepTop);
  deep.addColorStop(1, F.deepLow);
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, BOARD_W, top);
}

/** Over everything: lanterns that are out, the breath a bird has left, and the badge. `still` is for people who prefer less motion. */
export function paintFloodFront(ctx: Ctx, game: Game, overlay: Overlay): void {
  const { flood } = game;
  if (!flood) return;
  for (const { def, body } of game.pieces) if (def.lamp && flood.isOut(body)) paintOut(ctx, game, body);
  if (game.level.dark) {
    // The surface can be made out in the dark, like the edge of everything else.
    const top = flood.surface(game.alpha);
    ctx.beginPath();
    if (top > 0) ctx.moveTo(0, top);
    ctx.lineTo(BOARD_W, top);
    ctx.strokeStyle = 'rgba(120, 196, 255, 0.7)';
    ctx.lineWidth = 0.07;
    if (top > 0) ctx.stroke();
  }
  paintBreath(ctx, game, flood, overlay.clock === 0);
  if (flood.state !== 'full') paintBadge(ctx, game, flood, overlay.low ?? 0);
}

function paintOut(ctx: Ctx, game: Game, body: Game['pieces'][number]['body']): void {
  const piece = game.pieces.find((p) => p.body === body)!;
  const { x, y, a } = game.pose(piece, { x: 0, y: 0, a: 0 });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  snuff(ctx, piece.def);
  ctx.restore();
}

/** Three bubbles over a bird that is under water. They pop one after another, and with the last her breath is gone. */
function paintBreath(ctx: Ctx, game: Game, flood: Flood, still: boolean): void {
  for (const l of flood.lungs) {
    if (l.held === 0 || flood.drowned === l) continue;
    const piece = game.pieces.find((p) => p.body === l.body)!;
    const { x, y } = game.pose(piece, { x: 0, y: 0, a: 0 });
    const r = piece.def.shape.kind === 'ball' ? piece.def.shape.r : 0.4;
    for (let i = 0; i < 3; i++) {
      // The one on the right goes first.
      const left = (1 - l.held / BREATH) * 3 - i;
      if (left <= 0) continue;
      const size = 0.15 * (still ? 1 : Math.min(1, 0.55 + left * 0.45));
      const at: Vec = [x + (i - 1) * 0.38, y + r + 0.32 + (i === 1 ? 0.08 : 0)];
      ctx.beginPath();
      ctx.arc(at[0], at[1], size, 0, TAU);
      ctx.fillStyle = F.bubble;
      ctx.fill();
      ctx.strokeStyle = F.mark;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(at[0] - size * 0.3, at[1] + size * 0.3, size * 0.22, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  }
}

/**
 * A paper disc at the side, on the surface: seconds to go until the water comes, with a rim that runs out along with them, and an
 * arrow once it does. If the surface is off the screen it stays at the edge, and says how far away the water is.
 */
function paintBadge(ctx: Ctx, game: Game, flood: Flood, low: number): void {
  const x = sideOf(game) < 0 ? EDGE : BOARD_W - EDGE;
  const top = flood.surface(game.alpha);
  const lowest = low + BADGE + 0.12;
  const y = Math.min(low + BOARD_H - BADGE - 0.3, Math.max(lowest, top));
  const { wait } = flood;
  const coming = flood.state === 'coming' && flood.after > 0;
  const away = low - top;

  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0.05, -0.05, BADGE, 0, TAU);
  ctx.fillStyle = 'rgba(43, 26, 18, 0.25)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, BADGE, 0, TAU);
  ctx.fillStyle = F.sheet;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  if (coming) {
    ctx.beginPath();
    ctx.arc(0, 0, BADGE - 0.075, Math.PI / 2, Math.PI / 2 + TAU * (wait / flood.after));
    ctx.strokeStyle = F.mark;
    ctx.lineWidth = 0.09;
    ctx.stroke();
    // A little wave under the number says what it is the number of.
    wave(ctx, -0.17);
    write(ctx, String(Math.ceil(wait - 1e-6)), 0.42, 0.06);
  } else if (away > 0.5) {
    arrow(ctx, 0.12, 0.7, -1);
    write(ctx, `${Math.round(away)} m`, 0.28, -0.16);
  } else {
    arrow(ctx, 0.07, 1, 1);
    wave(ctx, -0.21);
  }
  ctx.restore();
}

function wave(ctx: Ctx, y: number): void {
  ctx.beginPath();
  ctx.moveTo(-0.2, y);
  ctx.quadraticCurveTo(-0.1, y + 0.11, 0, y);
  ctx.quadraticCurveTo(0.1, y - 0.11, 0.2, y);
  ctx.strokeStyle = F.mark;
  ctx.lineWidth = 0.065;
  ctx.stroke();
}

function arrow(ctx: Ctx, y: number, k: number, up: 1 | -1): void {
  ctx.beginPath();
  for (const [px, py] of [[0, 0.2], [0.2, -0.02], [0.08, -0.02], [0.08, -0.17], [-0.08, -0.17], [-0.08, -0.02], [-0.2, -0.02]]) ctx.lineTo(px * k, y + py * k * up);
  ctx.closePath();
  ctx.fillStyle = F.mark;
  ctx.fill();
}

function write(ctx: Ctx, text: string, size: number, y: number): void {
  ctx.save();
  ctx.translate(0, y);
  // Text is the one thing that must not be drawn y-up.
  ctx.scale(size, -size);
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.eye;
  ctx.fillText(text, 0, 0.05);
  ctx.restore();
}
