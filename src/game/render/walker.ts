import type { Game, Pose } from '../engine';
import { currentOutfit } from '../flock';
import { upOn } from '../planets';
import { turnOf } from '../turns';
import { BOARD_W } from '../types';
import { TURN_TIME, type Walker } from '../walkers';
import { paintLid, paintPlumage } from './hen';
import { paintZs } from './hush';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Hens that walk in their sleep. They wear a nightcap in place of any other hat, their eyes are shut, and they stand on their own feet.
 * Until things start to move an arrow on the ground says which way each of them will go.
 */
type Ctx = CanvasRenderingContext2D;

const CAP = '#5b7fc4';
const CAP_DARK = '#33508c';
/** Radians of her step per metre walked. */
const STRIDE = 9;

/** `clock` is 0 for people who prefer less movement: then she keeps her feet together, and turns round in one go. */
export function paintWalkers(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  if (!game.walkers) return;
  const still = clock === 0;
  for (const pass of ['shadow', 'way', 'body', 'zs'] as const) {
    if (pass === 'way' && game.status !== 'ready') continue;
    for (const w of game.walkers.walkers) {
      if (!w.body.isActive() || game.eggs?.isBroken(w.body) || game.fires?.isBurnt(w.body)) continue;
      const p = game.pose(game.pieces.find((q) => q.body === w.body)!, pose);
      ctx.save();
      ctx.translate(p.x, p.y);
      if (pass === 'shadow') {
        ctx.beginPath();
        ctx.arc(SH[0], SH[1], w.r, 0, TAU);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
        ctx.restore();
        continue;
      }
      // Feet towards the ground, wherever that is: on a little planet, or on the ceiling where things fall up.
      const up = upOn(w.body);
      if (up) ctx.rotate(Math.atan2(-up[0], up[1]));
      const over = turnOf(w.body) < 0 ? -1 : 1;
      if (pass === 'zs') {
        // Behind her, unless that is off the board.
        const way = (w.dir > 0 ? p.x : BOARD_W - p.x) < 1 ? w.dir : -w.dir;
        if (w.aloft < 0.3) paintZs(ctx, [way * w.r * 0.5, over * w.r * 1.05 + (over < 0 ? -0.5 : 0)], way, 2, clock, 0.62);
      } else {
        const t = still ? 1 : 1 - w.turning / TURN_TIME;
        // Never quite edge on, or there would be nothing of her to see.
        const wide = 2 * t - 1;
        ctx.scale(w.dir * (Math.abs(wide) < 0.2 ? 0.2 * (wide < 0 ? -1 : 1) : wide), over);
        if (pass === 'way') paintWay(ctx, w.r);
        else paintSleepwalker(ctx, w, still);
      }
      ctx.restore();
    }
  }
}

/** An arrow along the ground in front of her. She always faces right in here. */
function paintWay(ctx: Ctx, r: number): void {
  const y = -r + 0.2;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(r + 0.16, y);
  ctx.lineTo(r + 0.62, y);
  ctx.moveTo(r + 0.44, y + 0.17);
  ctx.lineTo(r + 0.64, y);
  ctx.lineTo(r + 0.44, y - 0.17);
  for (const [color, width] of [[P.eye, 0.17], [P.cream, 0.09]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function paintSleepwalker(ctx: Ctx, w: Walker, still: boolean): void {
  const { breed } = currentOutfit();
  const { r } = w;
  const circle = () => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
  };
  ctx.save();
  circle();
  // With any hat but none she has no comb, and the cap goes where that would be.
  const edge = paintPlumage(ctx, r, { breed, hat: 'straw' });
  paintLid(ctx, breed);
  // Feet, one going back along the ground while the other swings forward.
  const step = still ? 0 : w.walked * STRIDE;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [side, phase] of [[-1, 0], [1, Math.PI]] as const) {
    const x = side * 0.26 + (still ? 0 : 0.16 * Math.sin(step + phase));
    const lift = still ? 0 : 0.14 * Math.max(0, Math.cos(step + phase)) * Math.min(1, w.walked * 4);
    ctx.beginPath();
    ctx.moveTo(x - 0.06, -0.5);
    ctx.lineTo(x, -0.8 + lift);
    ctx.moveTo(x - 0.14, -0.84 + lift);
    ctx.lineTo(x + 0.2, -0.82 + lift);
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.2;
    ctx.stroke();
    ctx.strokeStyle = P.straw;
    ctx.lineWidth = 0.11;
    ctx.stroke();
  }
  ctx.restore();
  circle();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.save();
  ctx.scale(r, r);
  paintCap(ctx);
  ctx.restore();
}

/** In units of her radius. It hangs down behind her, and sticks out no further than other hats do. */
function paintCap(ctx: Ctx): void {
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = CAP_DARK;
  ctx.lineWidth = 0.075;
  ctx.beginPath();
  ctx.moveTo(0.56, 0.74);
  ctx.quadraticCurveTo(0.3, 1.32, -0.3, 1.18);
  ctx.quadraticCurveTo(-0.92, 1.0, -1.02, 0.42);
  ctx.quadraticCurveTo(-0.72, 0.72, -0.5, 0.74);
  ctx.closePath();
  ctx.fillStyle = CAP;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  for (const x of [-0.72, -0.28, 0.16]) {
    ctx.moveTo(x + 0.1, 1.4);
    ctx.lineTo(x - 0.06, 0.4);
  }
  ctx.strokeStyle = P.cream;
  ctx.lineWidth = 0.12;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(0.56, 0.74);
  ctx.quadraticCurveTo(0.3, 1.32, -0.3, 1.18);
  ctx.quadraticCurveTo(-0.92, 1.0, -1.02, 0.42);
  ctx.quadraticCurveTo(-0.72, 0.72, -0.5, 0.74);
  ctx.strokeStyle = CAP_DARK;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  // The brim, and a bobble at the end.
  ctx.beginPath();
  ctx.moveTo(-0.52, 0.72);
  ctx.quadraticCurveTo(0.05, 0.86, 0.6, 0.72);
  ctx.lineWidth = 0.27;
  ctx.stroke();
  ctx.strokeStyle = P.cream;
  ctx.lineWidth = 0.15;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-1.02, 0.36, 0.17, 0, TAU);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.strokeStyle = CAP_DARK;
  ctx.lineWidth = 0.075;
  ctx.stroke();
}
