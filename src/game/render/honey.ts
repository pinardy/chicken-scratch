import type { Game, Pose } from '../engine';
import type { Spot } from '../honey';
import { STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, INK_INSET, INK_LOOKS, TAU } from './theme';

/** Size of the blob where something is stuck: wider than the line, so that it can be told from one lying loose. */
const BLOB_R = 0.16;
/** How far the drip under it hangs down. */
const DRIP = 0.15;

const { edge, fill, shine } = INK_LOOKS.honey;

/** Where honey has taken hold. The blobs go with it, but their drips always hang straight down. */
export function paintSpots(ctx: CanvasRenderingContext2D, game: Game, pose: Pose): void {
  const { honey } = game;
  if (!honey) return;
  for (const shape of game.drawn) {
    // Burnt in two, it has more than one body, and no shine left.
    const fuse = game.fires?.fuseOf(shape);
    for (const part of fuse?.parts ?? [shape]) {
      const spots = honey.welds.flatMap((w) => (w.honey === part.body ? w.spots : []));
      if (!spots.length) continue;
      const { x, y, a } = game.pose(part, pose);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const at = ([px, py]: Vec): Vec => [x + px * c - py * s, y + px * s + py * c];
      paintBlobs(ctx, spots.map(({ line, edge: on }) => ({ line: at(line), edge: at(on) })), fuse ? [] : shape.points.map(at));
    }
  }
}

/** The blobs run into each other and into the line they are on, so its middle is painted again over their edges. */
function paintBlobs(ctx: CanvasRenderingContext2D, spots: Spot[], line: Vec[]): void {
  for (const [color, inset] of [[edge, 0], [fill, INK_INSET / 2 + 0.01]] as const) {
    ctx.strokeStyle = ctx.fillStyle = color;
    for (const { line: from, edge: to } of spots) {
      // The neck, from the middle of the line to what it holds.
      ctx.lineWidth = STROKE_W - 2 * inset;
      path(ctx, [from, to]);
      blobPath(ctx, to, BLOB_R - inset, DRIP);
      ctx.fill();
    }
  }
  if (line.length > 1) {
    ctx.lineWidth = STROKE_W - INK_INSET;
    path(ctx, line);
    ctx.strokeStyle = shine!.color;
    ctx.lineWidth = shine!.width;
    ctx.setLineDash(shine!.dash);
    path(ctx, line);
    ctx.setLineDash([]);
  }
  ctx.fillStyle = shine!.color;
  for (const { edge: at } of spots) {
    ctx.beginPath();
    ctx.ellipse(at[0] - 0.05, at[1] + 0.055, 0.05, 0.03, 0.6, 0, TAU);
    ctx.fill();
  }
}

function path(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** Round on top, with a drop on its way down on the right. */
function blobPath(ctx: CanvasRenderingContext2D, [x, y]: Vec, r: number, drip: number): void {
  const k = r * 0.42;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.closePath();
  ctx.moveTo(x + 0.03 - k, y - r * 0.7);
  ctx.lineTo(x + 0.03 - k, y - r - drip + k);
  ctx.arc(x + 0.03, y - r - drip + k, k, Math.PI, TAU);
  ctx.lineTo(x + 0.03 + k, y - r * 0.7);
  ctx.closePath();
}

/** Where the line being drawn would stick if it ended here. Says so before the finger lifts. */
export function paintWetSpots(ctx: CanvasRenderingContext2D, spots: Spot[], line: Vec[]): void {
  if (!spots.length) return;
  paintBlobs(ctx, spots, line);
  for (const { edge: at } of spots) {
    ctx.beginPath();
    ctx.arc(at[0], at[1], BLOB_R + 0.13, 0, TAU);
    ctx.strokeStyle = COLORS.inkEdge;
    ctx.lineWidth = 0.1;
    ctx.stroke();
    ctx.strokeStyle = COLORS.mark;
    ctx.lineWidth = 0.055;
    ctx.stroke();
  }
}
