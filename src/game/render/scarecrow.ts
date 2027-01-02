import type { Game, Pose } from '../engine';
import { POST, REACH, scarecrowOutline, type Scarecrow } from '../scarecrows';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark, trace, type Overlay } from './theme';

/*
 * How scarecrows look, and how far they scare: a dotted ring round each one that stands. The one in the player's hand has a bolder ring,
 * and is crossed out in red where it can't go.
 */

type Ctx = CanvasRenderingContext2D;

const S = {
  coat: P.barn,
  coatEdge: '#7a2219',
  patch: '#e9d9b8',
  sack: '#e6cf9f',
  sackEdge: '#8a6a34',
  hat: P.timber,
  hatEdge: P.timberEdge,
  ring: '#fffaf0',
  ringEdge: '#3a2418',
};

/** Round the whole of one that is POST.w by POST.h: the edge of what things bump into. */
const OUTLINE: Vec[] = scarecrowOutline({ shape: { kind: 'box', ...POST } });

/** Its own frame, whatever size a level has made it. */
function sized(ctx: Ctx, { shape }: Pick<PieceDef, 'shape'>): void {
  if (shape.kind === 'box') ctx.scale(shape.w / POST.w, shape.h / POST.h);
}

const rect = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, fill: string, edge: string) => {
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.stroke();
};

/** One that is POST.w by POST.h, with its middle at the origin. Everything stays inside OUTLINE. */
function paintFigure(ctx: Ctx, fallen: boolean): void {
  ctx.save();
  ctx.beginPath();
  trace(ctx, OUTLINE);
  ctx.clip();
  ctx.lineWidth = 0.03;
  ctx.lineJoin = 'round';
  // The pole and its foot.
  rect(ctx, -0.06, -0.68, 0.06, 0.12, P.wood, P.woodEdge);
  rect(ctx, -0.22, -0.8, 0.22, -0.66, P.wood, P.woodEdge);
  // Straw at the cuffs, and the sleeves over it.
  rect(ctx, -0.25, 0.1, 0.25, 0.3, P.straw, P.strawDeep);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (const y of [0.15, 0.2, 0.25]) {
      ctx.moveTo(side * 0.17, y);
      ctx.lineTo(side * 0.25, y + (y - 0.2) * 0.5);
    }
  }
  ctx.lineWidth = 0.018;
  ctx.stroke();
  ctx.lineWidth = 0.03;
  rect(ctx, -0.175, 0.1, 0.175, 0.3, S.coat, S.coatEdge);
  // The coat, with straw hanging out below and a patch on it.
  ctx.beginPath();
  trace(ctx, [[-0.145, -0.32], [0.145, -0.32], [0.12, 0.1], [-0.12, 0.1]]);
  ctx.fillStyle = S.coat;
  ctx.fill();
  ctx.strokeStyle = S.coatEdge;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.145, -0.32);
  for (let i = 0; i < 5; i++) {
    ctx.lineTo(-0.116 + i * 0.058, -0.24);
    ctx.lineTo(-0.087 + i * 0.058, -0.32);
  }
  ctx.closePath();
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.018;
  ctx.stroke();
  ctx.fillStyle = S.patch;
  ctx.fillRect(0.01, -0.13, 0.075, 0.09);
  ctx.strokeStyle = S.coatEdge;
  ctx.setLineDash([0.02, 0.018]);
  ctx.strokeRect(0.01, -0.13, 0.075, 0.09);
  ctx.setLineDash([]);
  // A sack for a head.
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.ellipse(0, 0.432, 0.135, 0.15, 0, 0, TAU);
  ctx.fillStyle = S.sack;
  ctx.fill();
  ctx.strokeStyle = S.sackEdge;
  ctx.stroke();
  ctx.strokeStyle = P.eye;
  ctx.fillStyle = P.eye;
  ctx.lineWidth = 0.022;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (fallen) {
      // Out cold.
      ctx.moveTo(side * 0.055 - 0.025, 0.475);
      ctx.lineTo(side * 0.055 + 0.025, 0.425);
      ctx.moveTo(side * 0.055 - 0.025, 0.425);
      ctx.lineTo(side * 0.055 + 0.025, 0.475);
      ctx.stroke();
    } else {
      ctx.arc(side * 0.055, 0.45, 0.026, 0, TAU);
      ctx.fill();
    }
  }
  // A stitched grin.
  ctx.beginPath();
  ctx.moveTo(-0.065, 0.375);
  ctx.quadraticCurveTo(0, fallen ? 0.39 : 0.335, 0.065, 0.375);
  ctx.lineWidth = 0.018;
  ctx.stroke();
  // The hat: a wide brim, and a band of straw round the crown.
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  trace(ctx, [[-0.16, 0.6], [0.16, 0.6], [0.095, 0.8], [-0.095, 0.8]]);
  ctx.fillStyle = S.hat;
  ctx.fill();
  ctx.strokeStyle = S.hatEdge;
  ctx.stroke();
  ctx.fillStyle = P.straw;
  ctx.fillRect(-0.15, 0.624, 0.3, 0.045);
  rect(ctx, -0.25, 0.536, 0.25, 0.624, S.hat, S.hatEdge);
  ctx.restore();
  // Its edge, so that it reads against anything.
  ctx.beginPath();
  trace(ctx, OUTLINE);
  ctx.strokeStyle = P.timberEdge;
  ctx.lineWidth = 0.028;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** One of them, and its shadow first. */
function paintOne(ctx: Ctx, def: PieceDef, p: Pose, fallen: boolean): void {
  for (const shadow of [true, false]) {
    ctx.save();
    if (shadow) ctx.translate(SH[0], SH[1]);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    sized(ctx, def);
    if (shadow) {
      ctx.beginPath();
      trace(ctx, OUTLINE);
      ctx.fillStyle = COLORS.shadow;
      ctx.fill();
    } else paintFigure(ctx, fallen);
    ctx.restore();
  }
}

/** As far as it scares: dots, so that it is no line to draw along. */
function ring(ctx: Ctx, x: number, y: number, reach: number, how: 'faint' | 'held' | 'no'): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, reach, 0, TAU);
  ctx.lineCap = 'round';
  // A whole number of dots, so that the ring closes evenly.
  const gap = (TAU * reach) / Math.max(8, Math.round((TAU * reach) / (how === 'faint' ? 0.3 : 0.24)));
  ctx.setLineDash([0, gap]);
  if (how === 'no') strokeMark(ctx, 0.08, 'goal');
  else {
    ctx.globalAlpha = how === 'faint' ? 0.75 : 1;
    ctx.strokeStyle = S.ringEdge;
    ctx.lineWidth = how === 'faint' ? 0.12 : 0.16;
    ctx.stroke();
    ctx.strokeStyle = S.ring;
    ctx.lineWidth = how === 'faint' ? 0.065 : 0.095;
    ctx.stroke();
  }
  ctx.restore();
}

const middle = ({ body }: Scarecrow, game: Game, s: Scarecrow, pose: Pose): Pose => (body.isStatic() ? { x: body.getPosition().x, y: body.getPosition().y, a: body.getAngle() } : game.pose(s, pose));

/** On the backdrop, which is painted once: the ones that are nailed to the board, and their rings. */
export function paintScarecrowsStatic(ctx: Ctx, game: Game): void {
  const pose: Pose = { x: 0, y: 0, a: 0 };
  for (const s of game.scarecrows?.all ?? []) {
    if (!s.body.isStatic()) continue;
    const p = middle(s, game, s, pose);
    ring(ctx, p.x, p.y, s.reach, 'faint');
    paintOne(ctx, s.def, p, false);
  }
}

/** Behind the pieces: the ones that can fall over, and the rings of those that haven't. */
export function paintScarecrowsBack(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  for (const s of game.scarecrows?.all ?? []) {
    if (s.body.isStatic() || !s.body.isActive()) continue;
    const p = game.pose(s, pose);
    if (!s.fallen) ring(ctx, p.x, p.y, s.reach, 'faint');
    paintOne(ctx, s.def, p, s.fallen);
  }
}

/** In front of the pieces and of what has been drawn: the one in the player's hand, where it would stand. */
export function paintScarecrows(ctx: Ctx, game: Game, _overlay: Overlay, _pose: Pose): void {
  const { scarecrows } = game;
  if (!scarecrows?.aim || !scarecrows.left) return;
  const { x, y, angle, ok } = scarecrows.spot(scarecrows.aim);
  ring(ctx, x, y, REACH, ok ? 'held' : 'no');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = ok ? 0.8 : 0.45;
  paintFigure(ctx, false);
  ctx.globalAlpha = 1;
  if (!ok) {
    // Never by colour alone: crossed out as well.
    ctx.beginPath();
    ctx.moveTo(-0.3, -0.3);
    ctx.lineTo(0.3, 0.3);
    ctx.moveTo(-0.3, 0.3);
    ctx.lineTo(0.3, -0.3);
    strokeMark(ctx, 0.09, 'goal');
  }
  ctx.restore();
}

/** A hint: put a scarecrow here, with its feet at this spot. */
export function paintScareHint(ctx: Ctx, [x, y]: Vec): void {
  ctx.save();
  ctx.translate(x, y + POST.h / 2);
  ctx.beginPath();
  trace(ctx, OUTLINE);
  ctx.setLineDash([0.16, 0.12]);
  strokeMark(ctx, 0.06, 'ink');
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y + POST.h / 2, REACH, 0, TAU);
  ctx.setLineDash([0.12, 0.3]);
  ctx.globalAlpha = 0.6;
  strokeMark(ctx, 0.04, 'ink');
  ctx.restore();
}

/** In the picture to share: where the player put one. Only the path. */
export function scareTrace(ctx: Ctx, [x, y]: Vec): void {
  OUTLINE.forEach(([px, py], i) => (i ? ctx.lineTo(x + px, y + POST.h / 2 + py) : ctx.moveTo(x + px, y + POST.h / 2 + py)));
  ctx.closePath();
}
