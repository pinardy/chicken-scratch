import type { Game, Pose } from '../engine';
import { PUDDLE_TIME } from '../melt';
import type { PieceDef } from '../types';
import { JELLY_DROP } from './jelly';
import { TAU } from './theme';

/**
 * Blocks of ice: a pale, clear cube with a bright rim all round, bubbles frozen into it and one broad glint. A roof or a shelf with
 * ice ON it is deep blue under a crust with icicles (ice.ts), and glass is see-through and has no body to it.
 */
const B = {
  rim: '#e9f9ff',
  face: '#a9def3',
  core: '#86c8e6',
  glint: 'rgba(255, 255, 255, 0.92)',
  bubble: 'rgba(255, 255, 255, 0.75)',
  edge: '#2c6f98',
  drop: '#5fb4dc',
};

type Ctx = CanvasRenderingContext2D;

/** Called in the piece's own frame. */
export function paintBlock(ctx: Ctx, def: PieceDef): void {
  const { w, h } = def.shape.kind === 'box' ? def.shape : { w: 1, h: 1 };
  const s = Math.min(w, h);
  const rim = Math.min(0.13, s * 0.17);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = B.rim;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = B.face;
  ctx.fillRect(-w / 2 + rim, -h / 2 + rim, w - 2 * rim, h - 2 * rim);
  // The corners of the cube run in from those of the rim.
  ctx.beginPath();
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.moveTo((sx * w) / 2, (sy * h) / 2);
      ctx.lineTo(sx * (w / 2 - rim), sy * (h / 2 - rim));
    }
  }
  ctx.rect(-w / 2 + rim, -h / 2 + rim, w - 2 * rim, h - 2 * rim);
  ctx.strokeStyle = B.core;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  // A darker heart, so that it looks solid.
  ctx.beginPath();
  ctx.ellipse(w * 0.08, -h * 0.1, w * 0.26, h * 0.22, 0.3, 0, TAU);
  ctx.fillStyle = B.core;
  ctx.fill();
  const n = Math.max(1, Math.round((w * h) / (s * s)));
  const reach = s * 0.26;
  ctx.lineCap = 'round';
  ctx.strokeStyle = B.glint;
  for (const [off, width, long] of [[0, 0.1, 1], [0.17, 0.05, 0.6]]) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const c = (i + 0.32) / n - 0.5;
      const [x, y] = w >= h ? [c * w + off * s, 0.08 * h] : [-0.1 * w + off * s, -c * h];
      ctx.moveTo(x - reach * long, y - reach * long);
      ctx.lineTo(x + reach * long, y + reach * long);
    }
    ctx.lineWidth = width * Math.min(1, s);
    ctx.stroke();
  }
  ctx.fillStyle = B.bubble;
  for (const [x, y, r] of [[0.24, -0.2, 0.05], [0.31, 0.02, 0.032], [0.12, -0.3, 0.03], [-0.28, -0.28, 0.035]]) {
    ctx.beginPath();
    ctx.arc(x * w, y * h, r * Math.min(1.4, s), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.045;
  ctx.strokeRect(-w / 2 + 0.015, -h / 2 + 0.015, w - 0.03, h - 0.03);
}

function drop(ctx: Ctx, x: number, y: number, r: number, def: PieceDef): void {
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.85, Math.PI * 0.15);
  ctx.lineTo(x, y + r * 2.3);
  ctx.closePath();
  ctx.fillStyle = def.jelly ? JELLY_DROP : B.drop;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.018;
  ctx.stroke();
}

/** Drops off the ones that are melting, and the splash of the last of one. `still` is for people who prefer reduced motion. */
export function paintDrips(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  if (!game.ice) return;
  const { blocks, time } = game.ice;
  for (const b of blocks) {
    const { x, y } = b.body.getPosition();
    if (b.goneAt !== null) {
      const age = time - b.goneAt;
      if (age >= PUDDLE_TIME) continue;
      const t = still ? 0.12 : age;
      ctx.save();
      ctx.globalAlpha = 1 - age / PUDDLE_TIME;
      for (let i = 0; i < 9; i++) {
        const a = ((i + 0.5) / 9) * Math.PI;
        const v = 1.3 + 0.9 * ((i * 0.61) % 1);
        drop(ctx, x + Math.cos(a) * v * t, y + Math.sin(a) * v * 1.5 * t - 5 * t * t, 0.055, b.def);
      }
      ctx.restore();
      continue;
    }
    if (!b.melting || b.now.shape.kind !== 'box') continue;
    const p = game.pose(game.pieces.find((q) => q.body === b.body)!, pose);
    const { w, h } = b.now.shape;
    const [cos, sin] = [Math.abs(Math.cos(p.a)), Math.abs(Math.sin(p.a))];
    const [wide, deep] = [(w * cos + h * sin) / 2, (w * sin + h * cos) / 2];
    for (let i = 0; i < 4; i++) {
      // They run down it: in at the top, out at the bottom.
      const t = still ? 0.2 + 0.2 * i : (b.thawed * 1.1 + i * 0.27) % 1;
      drop(ctx, p.x + wide * [-0.96, 0.55, -0.35, 0.96][i], p.y + deep * (0.9 - 1.8 * t), 0.05, b.def);
    }
  }
}
