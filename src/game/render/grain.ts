import type { Game } from '../engine';
import { GRAIN_R, mouthOf, rowsOf, type Fill, type Silo } from '../grain';
import { BOARD_W, type Vec } from '../types';
import { paintCable } from './belts';
import { sign } from './gates';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Silos and their grain. A silo is a tin drum with a window in it, which shows how much is left and says so in figures, and a red spout where
 * it comes out. Everything about it is inside its box, which is what the rest bumps into.
 *
 * There can be more than a hundred grains, so all of one colour go into one path. A basket or zone that has to be filled, or must not be,
 * says how many lie in it.
 */
const G = {
  tin: '#c3ccd2',
  tinLight: '#e3e9ec',
  tinDark: '#96a3ac',
  tinEdge: '#37434c',
  window: '#4a3a2a',
  spout: '#b5392c',
  spoutEdge: '#5f1b12',
  grains: ['#f2bf45', '#e2a32c'],
  edge: '#7d5210',
  seam: 'rgba(125, 82, 16, 0.75)',
  tag: '#fff6e3',
  full: '#2e7d32',
  mind: '#b5392c',
};

type Ctx = CanvasRenderingContext2D;

/** Behind everything that moves. */
export function paintSilos(ctx: Ctx, game: Game): void {
  if (!game.silos) return;
  const { silos } = game.silos;
  for (const s of silos) for (const b of s.buttons) paintCable(ctx, s, b.body.getPosition(), b.sunk);
  for (const s of silos) {
    const { shape } = s.def;
    if (shape.kind !== 'box') continue;
    const { x, y } = s.body.getPosition();
    for (const pass of ['shadow', 'body'] as const) {
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y);
      ctx.rotate(s.body.getAngle());
      if (pass === 'shadow') {
        ctx.fillStyle = COLORS.shadow;
        ctx.fillRect(-shape.w / 2, -shape.h / 2, shape.w, shape.h);
      } else paintSilo(ctx, s, shape.w, shape.h);
      ctx.restore();
    }
  }
}

function paintSilo(ctx: Ctx, s: Silo, w: number, h: number): void {
  const spout = Math.min(0.3, h * 0.22);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.fillStyle = G.tin;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = G.tinLight;
  ctx.fillRect(-w * 0.36, -h / 2, w * 0.16, h);
  ctx.fillStyle = G.tinDark;
  ctx.fillRect(w * 0.36, -h / 2, w * 0.14, h);
  // The ribs of the drum.
  ctx.beginPath();
  const ribs = Math.max(2, Math.round((h - spout) / 0.32));
  for (let i = 1; i <= ribs; i++) {
    const y = h / 2 - (i * (h - spout)) / ribs;
    ctx.moveTo(-w / 2, y);
    ctx.lineTo(w / 2, y);
  }
  ctx.strokeStyle = G.tinDark;
  ctx.lineWidth = 0.04;
  ctx.stroke();

  // The window, and behind it what is left.
  const [ww, wh] = [Math.max(0.24, w * 0.5), h - spout - 0.3 * Math.min(1, h)];
  const low = -h / 2 + spout + (h - spout - wh) / 2;
  const share = s.left / s.def.silo!.grains;
  ctx.fillStyle = G.window;
  ctx.fillRect(-ww / 2, low, ww, wh);
  ctx.fillStyle = G.grains[0];
  ctx.fillRect(-ww / 2, low, ww, wh * share);
  if (share > 0) {
    ctx.fillStyle = G.grains[1];
    for (let i = 0; i < 40 * h; i++) {
      const y = low + (((i * 0.7549) % 1) * wh);
      if (y > low + wh * share - 0.05) continue;
      disc(ctx, -ww / 2 + 0.05 + (((i * 0.5698) % 1) * (ww - 0.1)), y, 0.04);
    }
  }
  ctx.strokeStyle = G.tinEdge;
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-ww / 2, low, ww, wh);

  // The spout is as wide as what comes out of it.
  const mouth = mouthOf(s.def);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2 + spout);
  ctx.lineTo(w / 2, -h / 2 + spout);
  ctx.lineTo(Math.min(w / 2, mouth + 0.1), -h / 2);
  ctx.lineTo(-Math.min(w / 2, mouth + 0.1), -h / 2);
  ctx.closePath();
  ctx.fillStyle = G.spout;
  ctx.fill();
  ctx.strokeStyle = G.spoutEdge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  // One hole for every row.
  const rows = rowsOf(s.def);
  ctx.fillStyle = G.spoutEdge;
  for (let i = 0; i < rows; i++) ctx.fillRect((i - (rows - 1) / 2) * 0.26 - 0.1, -h / 2, 0.2, 0.09);
  ctx.restore();

  ctx.strokeStyle = G.tinEdge;
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-w / 2 + 0.025, -h / 2 + 0.025, w - 0.05, h - 0.05);

  // Upright, however it hangs.
  const middle = low + wh / 2;
  const [a, tall] = [s.body.getAngle(), Math.min(0.42, wh * 0.4)];
  ctx.translate(0, middle);
  ctx.rotate(-a);
  const signed = s.sign !== null;
  if (signed) sign(ctx, s.sign!, [0, tall * 0.62], Math.min(0.3, tall * 0.62), s.buttons.some((b) => b.down));
  label(ctx, [0, signed ? -tall * 0.68 : 0], String(s.left), tall, null);
}

/** After the pieces, and the baskets among them. */
export function paintGrain(ctx: Ctx, game: Game): void {
  const all = game.silos?.grains;
  if (!all?.length) return;
  const t = game.alpha;
  const at = all.map(({ body, prev }): Vec => {
    const { x, y } = body.getPosition();
    return [prev.x + (x - prev.x) * t, prev.y + (y - prev.y) * t];
  });
  const dots = (r: number, which: (i: number) => boolean, dx = 0, dy = 0) => {
    ctx.beginPath();
    at.forEach(([x, y], i) => {
      if (!which(i)) return;
      ctx.moveTo(x + dx + r, y + dy);
      ctx.arc(x + dx, y + dy, r, 0, TAU);
    });
  };
  dots(GRAIN_R, () => true, SH[0], SH[1]);
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  dots(GRAIN_R, () => true);
  ctx.fillStyle = G.edge;
  ctx.fill();
  G.grains.forEach((color, k) => {
    dots(GRAIN_R - 0.03, (i) => i % 2 === k);
    ctx.fillStyle = color;
    ctx.fill();
  });
  // The seam that every grain of wheat has, no two of them the same way.
  ctx.beginPath();
  at.forEach(([x, y], i) => {
    const [c, s] = [0.055 * Math.cos(i * 2.4), 0.055 * Math.sin(i * 2.4)];
    ctx.moveTo(x - c, y - s);
    ctx.lineTo(x + c, y + s);
  });
  ctx.strokeStyle = G.seam;
  ctx.lineWidth = 0.03;
  ctx.stroke();
}

/** At night they have an outline, like all that can move. */
export function outlineGrain(ctx: Ctx, game: Game, color: string): void {
  ctx.beginPath();
  for (const { body } of game.silos?.grains ?? []) {
    const { x, y } = body.getPosition();
    ctx.moveTo(x + GRAIN_R, y);
    ctx.arc(x, y, GRAIN_R, 0, TAU);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.03;
  ctx.stroke();
}

/** How full things are, over everything else: a line where that many would come to, and a tag with the figures. */
export function paintFills(ctx: Ctx, game: Game): void {
  const { silos } = game;
  if (!silos) return;
  silos.fills.forEach((f, i) => {
    const n = silos.grainsIn(f.zone, f.on);
    const piece = f.on && game.pieces.find((p) => p.body === f.on);
    ctx.save();
    if (piece) {
      const p = game.pose(piece, { x: 0, y: 0, a: 0 });
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
    }
    paintLevel(ctx, f);
    ctx.restore();
    const [x, y] = tagAt(game, f, silos.fills.slice(0, i).filter((o) => o.zone === f.zone).length);
    const full = n >= f.wanted;
    label(ctx, [x, y], f.spare ? `${n} < ${f.wanted}` : `${n}/${f.wanted}`, 0.36, full === f.spare ? (full ? G.mind : COLORS.inkEdge) : f.spare ? G.mind : G.full, full && !f.spare);
  });
}

/** How high that many grains come if they lie level. Not above the rim, since a heap goes on from there. */
export function levelOf({ zone, wanted }: Fill): number {
  return Math.min(zone.h, (wanted * Math.PI * GRAIN_R ** 2) / 0.82 / zone.w);
}

function paintLevel(ctx: Ctx, f: Fill): void {
  const { x, y, w, h } = f.zone;
  const at = y - h / 2 + levelOf(f);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, at);
  ctx.lineTo(x + w / 2, at);
  ctx.setLineDash(f.spare ? [0.06, 0.13] : [0.2, 0.13]);
  ctx.strokeStyle = COLORS.goalHalo;
  ctx.lineWidth = 0.1;
  ctx.stroke();
  ctx.strokeStyle = f.spare ? G.mind : COLORS.inkEdge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Below the basket or zone, on the soil if that stands on the ground, and always on the board. */
function tagAt(game: Game, { zone, on }: Fill, nth: number): Vec {
  const middle = on ? on.getWorldPoint({ x: zone.x, y: zone.y }) : zone;
  const a = on?.getAngle() ?? 0;
  const drop = Math.abs(Math.cos(a)) * (zone.h / 2 + (on ? 0.2 : 0.24)) + Math.abs(Math.sin(a)) * (zone.w / 2 + 0.2);
  return [Math.min(BOARD_W - 0.6, Math.max(0.6, middle.x)), Math.min(game.height - 0.3, Math.max(-0.2, middle.y - drop) + nth * 0.42)];
}

/** Figures on a tag, upright. `edge` is left out inside a silo, and `done` puts a tick behind them. */
function label(ctx: Ctx, [x, y]: Vec, text: string, size: number, edge: string | null, done = false): void {
  ctx.save();
  ctx.translate(x, y);
  // A font of less than a pixel is asking for trouble.
  ctx.scale(size / 100, -size / 100);
  ctx.font = "700 100px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const wide = ctx.measureText(text).width + (done ? 135 : 60);
  ctx.beginPath();
  ctx.roundRect(-wide / 2, -58, wide, 116, 30);
  ctx.fillStyle = G.tag;
  ctx.fill();
  ctx.strokeStyle = edge ?? G.tinEdge;
  ctx.lineWidth = edge ? 14 : 8;
  ctx.stroke();
  ctx.fillStyle = edge && edge !== COLORS.inkEdge ? edge : P.eye;
  ctx.fillText(text, done ? -36 : 0, 5);
  if (done) {
    const at = wide / 2 - 62;
    ctx.beginPath();
    ctx.moveTo(at - 24, 0);
    ctx.lineTo(at - 5, 20);
    ctx.lineTo(at + 28, -24);
    ctx.strokeStyle = G.full;
    ctx.lineWidth = 15;
    ctx.stroke();
  }
  ctx.restore();
}

function disc(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
