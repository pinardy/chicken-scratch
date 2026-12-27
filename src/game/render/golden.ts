import type { Game } from '../engine';
import { EGG_R } from '../golden';
import { lessMotion } from '../motion';
import { eggPath } from './egg';
import { TAU } from './theme';

const G = { shell: '#f2b632', light: '#ffe07a', shade: '#cf8a14', edge: '#7d4a05', straw: '#d9ad52', strawEdge: '#8c6420', ray: '#ffd23f', night: 0.75 };

/** For how long it jumps for joy (s). */
const JOY = 0.5;

/**
 * The golden egg, tucked into a wisp of straw. It keeps to the background until it is found, and then it shines: whoever
 * found it can see that at any time in the attempt.
 */
export function paintGolden(ctx: CanvasRenderingContext2D, game: Game, night = false): void {
  const egg = game.golden;
  if (!egg || (egg.secret && egg.foundAt === null)) return;
  const found = egg.foundAt !== null;
  const t = found ? Math.min(1, (game.time - egg.foundAt!) / JOY) : 1;
  const grown = found && !lessMotion() ? 1.15 + 0.45 * Math.sin(Math.PI * t) : found ? 1.15 : 1;
  const r = 0.8 * EGG_R * grown;
  ctx.save();
  ctx.translate(...egg.at);
  if (night && !found) ctx.globalAlpha = G.night;
  if (found) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const [c, s] = [Math.cos((i / 8) * TAU + 0.39), Math.sin((i / 8) * TAU + 0.39)];
      ctx.moveTo(c * 1.45 * r, s * 1.45 * r);
      ctx.lineTo(c * 1.95 * r, s * 1.95 * r);
    }
    ctx.lineCap = 'round';
    for (const [color, w] of [[G.edge, 0.12], [G.ray, 0.07]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }
  ctx.save();
  eggPath(ctx, r);
  ctx.fillStyle = G.shell;
  ctx.fill();
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = G.edge;
  ctx.stroke();
  ctx.clip();
  ctx.scale(r, r);
  ctx.beginPath();
  ctx.rect(-1, -1, 2, 2);
  ctx.ellipse(-0.2, 0.2, 0.84, 1.02, 0.1, 0, TAU, true);
  ctx.fillStyle = G.shade;
  ctx.fill('evenodd');
  ctx.beginPath();
  ctx.ellipse(-0.3, 0.4, 0.15, 0.3, -0.4, 0, TAU);
  ctx.fillStyle = G.light;
  ctx.fill();
  ctx.restore();
  // The straw goes over its foot, so that it looks tucked away.
  ctx.lineCap = 'round';
  for (const [color, w] of [[G.strawEdge, 0.1], [G.straw, 0.05]] as const) {
    ctx.beginPath();
    for (const [x, y, u, v] of STRAWS) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo((x + u) / 2, Math.min(y, v) - 0.05, u, v);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ctx.restore();
}

/** From one end to the other, sagging in between. All of it stays within the egg's reach. */
const STRAWS = [
  [-0.3, -0.04, 0.24, -0.2],
  [-0.27, -0.2, 0.3, -0.03],
  [-0.2, -0.24, 0.2, -0.24],
] as const;
