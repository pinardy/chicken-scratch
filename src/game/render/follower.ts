import type { Game, Pose } from '../engine';
import type { Follower } from '../followers';
import { turnOf } from '../turns';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Chicks that follow the hen. They stand up on big feet and look where they are going, and a heart says how it is:
 * an empty one with a tail pointing at her until things start to move, a full one while they are together.
 */

const HEART = '#d8402f';
const HEART_EDGE = '#7d1f16';
/** Radians of its step per metre walked. */
const STRIDE = 11;

/** `still` keeps the feet together, for people who prefer less movement. */
export function paintFollowers(ctx: CanvasRenderingContext2D, game: Game, still: boolean, pose: Pose): void {
  const { followers: all, eggs } = game;
  if (!all) return;
  for (const pass of ['shadow', 'body', 'heart'] as const) {
    for (const f of all.followers) {
      if (!f.body.isActive() || eggs?.isBroken(f.body)) continue;
      const p = game.pose(game.pieces.find((q) => q.body === f.body)!, pose);
      ctx.save();
      ctx.translate(p.x, p.y);
      if (pass === 'heart') paintHeart(ctx, f, game.status === 'ready', p);
      else if (pass === 'shadow') {
        ctx.beginPath();
        ctx.arc(SH[0], SH[1], f.r, 0, TAU);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else {
        // One unit is its radius, and it always faces right. Leaving out the turn is no lie: it never rolls.
        // Where things fall up its feet are on the ceiling.
        const over = turnOf(f.body) < 0 ? -1 : 1;
        ctx.scale(f.dir * f.r, over * f.r);
        paintChick(ctx, f, still, p, over);
      }
      ctx.restore();
    }
  }
}

function paintChick(ctx: CanvasRenderingContext2D, f: Follower, still: boolean, at: Pose, over: 1 | -1): void {
  const blob = (x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fillStyle = P.chick;
  ctx.fill();
  ctx.clip();
  blob(0.05, -0.62, 0.86, 0.5, P.chickBelly);

  // Feet: three toes each, one going back along the ground while the other swings forward.
  const step = still ? 0 : f.walked * STRIDE;
  for (const [side, phase] of [[-1, 0], [1, Math.PI]] as const) {
    const swing = still ? 0 : Math.sin(step + phase);
    const lift = still ? 0 : Math.max(0, Math.cos(step + phase)) * 0.16 * Math.min(1, f.walked * 4);
    const x = side * 0.3 + swing * 0.16;
    ctx.beginPath();
    ctx.moveTo(x - 0.1, -0.42);
    ctx.lineTo(x - 0.02, -0.72 + lift);
    for (const dx of [-0.17, 0.05, 0.27]) {
      ctx.moveTo(x - 0.02, -0.7 + lift);
      ctx.lineTo(x + dx, -0.85 + lift + 0.2 * Math.abs(dx - 0.05) * (side * dx > 0 ? 1 : 0.4));
    }
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.24;
    ctx.stroke();
    ctx.strokeStyle = P.chickBeak;
    ctx.lineWidth = 0.14;
    ctx.stroke();
  }

  // A tuft of down, blown back.
  ctx.beginPath();
  for (const [x, y] of [[-0.24, 0.98], [0.02, 1.02]]) {
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 0.02, 0.8, x + 0.16, 0.68);
  }
  // A stub of a wing.
  ctx.moveTo(-0.72, 0.06);
  ctx.quadraticCurveTo(-0.6, -0.36, -0.2, -0.16);
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.09;
  ctx.stroke();

  // Beak.
  ctx.beginPath();
  ctx.moveTo(0.62, 0.2);
  ctx.lineTo(0.99, 0.02);
  ctx.lineTo(0.6, -0.14);
  ctx.closePath();
  ctx.fillStyle = P.chickBeak;
  ctx.fill();
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.05;
  ctx.stroke();

  // One big eye, and it is on her.
  let look = 0;
  if (f.hen) {
    const q = f.hen.body.getPosition();
    look = Math.atan2(over * (q.y - at.y), Math.max(0.01, (q.x - at.x) * f.dir));
  }
  blob(0.3, 0.32, 0.3, 0.32, P.eye);
  blob(0.3, 0.32, 0.24, 0.26, '#fff');
  const reach = f.hen ? 0.1 : 0;
  const [ex, ey] = [0.3 + reach * Math.cos(look), 0.32 + reach * Math.sin(look)];
  blob(ex, ey, 0.145, 0.16, P.eye);
  blob(ex + 0.05, ey + 0.06, 0.05, 0.05, '#fff');
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.045 / f.r;
  ctx.stroke();
}

function paintHeart(ctx: CanvasRenderingContext2D, f: Follower, ready: boolean, at: Pose): void {
  const together = f.happy && f.there;
  if (!f.hen || !(ready || together)) return;
  const size = 0.17;
  if (together) ctx.translate(0, f.r + 0.27);
  else {
    // On its way to her: up and out, with two dots trailing back to the chick.
    const q = f.hen.body.getPosition();
    const a = Math.min(1.2, Math.max(0.5, Math.atan2(q.y - at.y, Math.abs(q.x - at.x))));
    const [ux, uy] = [f.dir * Math.cos(a), Math.sin(a)];
    for (const [d, r] of [[0.1, 0.035], [0.21, 0.05]]) {
      ctx.beginPath();
      ctx.arc(ux * (f.r + d), uy * (f.r + d), r, 0, TAU);
      ctx.fillStyle = HEART_EDGE;
      ctx.fill();
    }
    ctx.translate(ux * (f.r + 0.44), uy * (f.r + 0.44));
  }
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.bezierCurveTo(-1.5 * size, -0.1 * size, -1.1 * size, 1.15 * size, 0, 0.5 * size);
  ctx.bezierCurveTo(1.1 * size, 1.15 * size, 1.5 * size, -0.1 * size, 0, -size);
  ctx.closePath();
  ctx.strokeStyle = HEART_EDGE;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fillStyle = together ? HEART : P.cream;
  ctx.fill();
}
