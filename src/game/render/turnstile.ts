import type { Game, Pose } from '../engine';
import { sailsOf, wheelRadius } from '../mills';
import { TEETH, type Turnstile, type Turnstiles } from '../turnstile';
import type { PieceDef } from '../types';
import { COLORS, SH, TAU, trace } from './theme';

/**
 * Turnstiles. Everything that is solid is iron, from hub to tip: plain bars with round brass caps, on a wheel with the slanting teeth of a
 * ratchet. Behind it, on the wall, are arrows for the way it turns. A windmill has red sails and a tower.
 */
const T = {
  plate: 'rgba(255, 252, 240, 0.42)',
  ring: 'rgba(38, 50, 60, 0.4)',
  bar: '#5d7482',
  shine: '#9db3bf',
  edge: '#22303a',
  brass: '#e8b84a',
  wheel: '#41535f',
  arrow: '#fffaf0',
};

type Ctx = CanvasRenderingContext2D;

/** What never moves: a pale disc as far as the arms come, with an arrow either side of the hub. */
export function paintTurnstileWalls(ctx: Ctx, { turnstiles }: Turnstiles): void {
  for (const { def, way } of turnstiles) {
    if (def.shape.kind !== 'mill') continue;
    const { r } = def.shape;
    ctx.beginPath();
    ctx.arc(def.x, def.y, r, 0, TAU);
    ctx.fillStyle = T.plate;
    ctx.fill();
    ctx.strokeStyle = T.ring;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    paintArrows(ctx, def.x, def.y, (wheelRadius(r) + r) * 0.52, way);
  }
}

function paintArrows(ctx: Ctx, x: number, y: number, at: number, way: 1 | -1): void {
  const head = Math.min(0.24, 0.12 + 0.09 * at);
  ctx.lineCap = 'round';
  for (const [width, color] of [[0.2, T.edge], [0.1, T.arrow]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const side of [0, Math.PI]) {
      // Over the top and under the bottom, where they read as "round this way".
      const from = Math.PI / 2 + side - way * 1.05;
      const to = from + way * 2.1;
      ctx.moveTo(x + at * Math.cos(from), y + at * Math.sin(from));
      ctx.arc(x, y, at, from, to, way < 0);
      const [tx, ty] = [x + at * Math.cos(to), y + at * Math.sin(to)];
      for (const lean of [-0.7, 0.7]) {
        // Barbs lean back from the tip, which is further round than it looks from its tangent.
        const back = to - way * (Math.PI / 2) - way * 0.18 + lean;
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + head * Math.cos(back), ty + head * Math.sin(back));
      }
    }
    ctx.stroke();
  }
}

export function paintTurnstiles(ctx: Ctx, game: Game, pose: Pose): void {
  if (!game.turnstiles) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const t of game.turnstiles.turnstiles) {
      const p = game.pose(game.pieces.find((q) => q.body === t.body)!, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (pass === 'shadow') paintShadow(ctx, t.def);
      else paintArms(ctx, t);
      ctx.restore();
    }
  }
}

function paintShadow(ctx: Ctx, def: PieceDef): void {
  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  for (const arm of sailsOf(def)) trace(ctx, arm);
  ctx.fill('nonzero');
}

function paintArms(ctx: Ctx, { def, way }: Turnstile): void {
  if (def.shape.kind !== 'mill') return;
  const { r } = def.shape;
  for (const arm of sailsOf(def)) {
    // Painted inside the outline, so that what is seen is what is solid.
    ctx.save();
    ctx.beginPath();
    trace(ctx, arm);
    ctx.fillStyle = T.bar;
    ctx.fill();
    ctx.clip();
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = arm;
    ctx.strokeStyle = T.shine;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo((ax + dx) / 2, (ay + dy) / 2);
    ctx.lineTo((bx + cx) / 2, (by + cy) / 2);
    ctx.stroke();
    // The cap at the tip.
    ctx.fillStyle = T.brass;
    ctx.beginPath();
    ctx.arc((bx + cx) / 2, (by + cy) / 2, Math.hypot(cx - bx, cy - by) * 0.95, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = T.edge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    trace(ctx, arm);
    ctx.stroke();
    ctx.restore();
  }
  paintWheel(ctx, wheelRadius(r), way);
}

/** The teeth lean the way it turns, so that they slip past a catch that way and hook on it the other. */
function paintWheel(ctx: Ctx, r: number, way: 1 | -1): void {
  const n = TEETH / 2;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU * way;
    const b = ((i + 0.92) / n) * TAU * way;
    ctx.lineTo(r * 0.72 * Math.cos(a), r * 0.72 * Math.sin(a));
    ctx.lineTo(r * 0.98 * Math.cos(b), r * 0.98 * Math.sin(b));
  }
  ctx.closePath();
  ctx.fillStyle = T.wheel;
  ctx.fill();
  ctx.strokeStyle = T.edge;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, TAU);
  ctx.fillStyle = T.brass;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, TAU);
  ctx.fillStyle = T.edge;
  ctx.fill();
}
