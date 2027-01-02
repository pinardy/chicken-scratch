import { SPLIT_AT } from '../crates';
import type { Game, Pose } from '../engine';
import { lessMotion } from '../motion';
import { widthOf } from '../nibs';
import type { PenId } from '../types';
import { COLORS, INK_INSET, P, inkLook, type Overlay } from './theme';

/*
 * Thick and thin lines. The lines themselves are painted with all the others (live.ts), as wide as their pen. Here is what only a
 * thin one shows: where it has been knocked, and the chips when it breaks.
 */

type Ctx = CanvasRenderingContext2D;

/** How much narrower the colour of a line is than its dark edge. A thin line has less of an edge, or there would be no colour left. */
export const insetOf = (d: { pen?: PenId } | PenId | undefined): number => (widthOf(d) < 0.12 ? 0.034 : INK_INSET);

/** In the picture of a win: how much wider than usual the trace of a shape drawn with this pen is. */
export const penTrace = (pen?: PenId): number => (pen === 'thick' ? 1.7 : pen === 'thin' ? 0.6 : 1);

/** On the backdrop, which is painted once: what never moves. */
export function paintPensStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces. */
export function paintPensBack(_ctx: Ctx, _game: Game, _overlay: Overlay, _pose: Pose): void {}

/** In front of the pieces and of what has been drawn. */
export function paintPens(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  const { pens } = game;
  if (!pens) return;
  // A nick where a thin line was hit, but not hard enough: it won't take much more there.
  for (const d of game.drawn) {
    const wear = d.pen === 'thin' ? pens.wearOf(d) : null;
    if (!wear || wear.worst < SPLIT_AT[0] || wear.worst > 1 || !pens.brittle(d)) continue;
    const p = game.pose(d, pose);
    const deep = wear.worst < SPLIT_AT[1] ? 0.07 : 0.11;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.translate(wear.scar[0], wear.scar[1]);
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(-deep * 0.7, side * deep);
      ctx.lineTo(0, side * 0.01);
      ctx.lineTo(deep * 0.7, side * deep);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.075;
    ctx.stroke();
    ctx.strokeStyle = COLORS.mark;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.restore();
  }
  const still = lessMotion();
  for (const b of pens.breaks) {
    const t = pens.flightOf(b);
    if (t === null) continue;
    const { fill, edge } = inkLook(b.ink);
    const [x, y] = b.at;
    const [ux, uy] = b.along;
    ctx.globalAlpha = Math.min(1, 2 - 2 * t);
    // A jagged gap, across the line.
    ctx.beginPath();
    for (const side of [-1, 1]) {
      const from = still ? 0.12 : 0.1 + 0.25 * t;
      for (const lean of [-0.5, 0, 0.5]) {
        const [nx, ny] = [-uy * side + ux * lean, ux * side + uy * lean];
        ctx.moveTo(x + nx * from, y + ny * from);
        ctx.lineTo(x + nx * (from + 0.13), y + ny * (from + 0.13));
      }
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.085;
    ctx.stroke();
    ctx.strokeStyle = COLORS.mark;
    ctx.lineWidth = 0.04;
    ctx.stroke();
    if (still) continue;
    // And chips of it, which fly off both ways.
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const k = chance(i, 1);
      ctx.save();
      ctx.translate(x + (ux * side * (0.3 + 1.3 * k) - uy * (k - 0.5)) * t, y + (uy * side * (0.3 + 1.3 * k) + ux * (k - 0.5)) * t + (0.8 + chance(i, 2)) * t - 2.4 * t * t);
      ctx.rotate(chance(i, 3) * 6.28 + side * 8 * t);
      const long = 0.08 + 0.06 * chance(i, 4);
      ctx.fillStyle = edge;
      ctx.fillRect(-long / 2 - 0.015, -0.035, long + 0.03, 0.07);
      ctx.fillStyle = fill;
      ctx.fillRect(-long / 2, -0.018, long, 0.036);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/** A number from 0 to 1 that is always the same for the same two. */
const chance = (i: number, k: number): number => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
