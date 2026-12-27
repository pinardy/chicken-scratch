import { GULP_TIME, isDrop, metresOf } from '../drops';
import type { Game } from '../engine';
import { SH, TAU, inkLook, type InkLook } from './theme';

/**
 * Drops of ink: a drop in the colours of the ink that comes out of it, with the metres of line on it in figures, inside a dashed ring. The ring is
 * where it can be touched. Unlike a goal's it is the colour of ink, and not of the barn.
 */
type Ctx = CanvasRenderingContext2D;

/** On top of the pieces, or on top of the dark. `still` for people who prefer less motion. */
export function paintInkDrops(ctx: Ctx, game: Game, still: boolean): void {
  // Out of a pot for several inks comes any of them.
  const look = inkLook(game.inks.length === 1 ? game.inks[0] : 'normal');
  for (const { def, body } of game.pieces) {
    if (!isDrop(def) || def.shape.kind !== 'ball') continue;
    const taken = game.drops?.drops.find((d) => d.body === body)?.takenAt ?? null;
    ctx.save();
    ctx.translate(def.x, def.y);
    if (taken === null) paintDrop(ctx, def.shape.r, def.inkDrop!, look);
    else paintGulp(ctx, def.shape.r, def.inkDrop!, look, (game.drops!.time - taken) / GULP_TIME, still);
    ctx.restore();
  }
}

/** Round below and pointed above, as tall as the ring is wide. */
function dropPath(ctx: Ctx, r: number): void {
  const [low, b] = [-0.18 * r, 0.7 * r];
  ctx.beginPath();
  ctx.moveTo(0, 0.94 * r);
  ctx.bezierCurveTo(0.12 * r, 0.66 * r, b, 0.4 * r, b, low);
  ctx.arc(0, low, b, 0, Math.PI, true);
  ctx.bezierCurveTo(-b, 0.4 * r, -0.12 * r, 0.66 * r, 0, 0.94 * r);
  ctx.closePath();
}

function paintDrop(ctx: Ctx, r: number, ink: number, look: InkLook): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.35)';
  ctx.fill();
  ctx.lineCap = 'butt';
  // Dark on pale, so that it shows on the sky, on the hills and at night.
  for (const [color, width] of [['rgba(255, 250, 240, 0.85)', 0.085], [look.edge, 0.04]] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.045, 0, TAU);
    ctx.setLineDash(color === look.edge ? [(r * TAU) / 20, (r * TAU) / 24] : []);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(SH[0] / 2, SH[1] / 2);
  dropPath(ctx, r);
  ctx.fillStyle = 'rgba(43, 26, 18, 0.28)';
  ctx.fill();
  ctx.restore();
  dropPath(ctx, r);
  ctx.fillStyle = look.fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // A glint on its shoulder, out of the way of the figures.
  ctx.beginPath();
  ctx.ellipse(-0.24 * r, 0.42 * r, 0.05 * r, 0.16 * r, -0.5, 0, TAU);
  ctx.fillStyle = look.shine?.color ?? '#e9d9b8';
  ctx.fill();
  dropPath(ctx, r);
  ctx.strokeStyle = look.edge;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.restore();
  const text = metresOf(ink);
  write(ctx, text, 0, -0.16 * r, r * (text.length > 2 ? 0.66 : text.length > 1 ? 0.84 : 1), look.edge, 'rgba(255, 250, 240, 0.95)');
}

/** Taken: it bursts into a few small ones, and what it was worth goes up. */
function paintGulp(ctx: Ctx, r: number, ink: number, look: InkLook, t: number, still: boolean): void {
  if (t >= 1) return;
  if (!still && t < 0.5) {
    const k = t / 0.5;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4;
      const far = r * (0.5 + 1.1 * Math.sqrt(k));
      ctx.beginPath();
      ctx.arc(Math.cos(a) * far, Math.sin(a) * far - 0.5 * k * k * r, (i % 2 ? 0.16 : 0.24) * r * (1 - k), 0, TAU);
      ctx.fillStyle = look.fill;
      ctx.fill();
      ctx.strokeStyle = look.edge;
      ctx.lineWidth = 0.05;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = Math.min(1, 3 * (1 - t));
  write(ctx, `+${metresOf(ink)} m`, 0, still ? 0.3 : 0.2 + 0.9 * Math.sqrt(t), 0.5, look.edge, 'rgba(255, 250, 240, 0.95)');
}

/** Words the right way up, with their middle here. The board is painted upside down. */
function write(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, halo?: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 32, -size / 32);
  ctx.font = "700 32px 'Fredoka Variable', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (halo) {
    ctx.strokeStyle = halo;
    ctx.lineWidth = 9;
    ctx.strokeText(text, 0, 2);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 2);
  ctx.restore();
}
