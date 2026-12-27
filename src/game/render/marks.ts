import type { Game } from '../engine';
import { dist, nearestOnPath, pathLength } from '../geometry';
import { scribbled, type Mark } from '../marks';
import { pairOf } from '../mirror';
import { DOT_R, STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { paintDart } from './glider';
import { pennant } from './herd';
import { paintPullGhost, paintPullHint } from './sling';
import { P, TAU, inkLook, strokeMark, toWorldSpace, type View } from './theme';

/** Shapes that are shown without being there: the ghost of the last try, and the outlines of hints. */

/** How much of the ghost shows through: the shape whose turn it is, and those that come after it. */
const NEXT = 0.6;
const LATER = 0.4;
/** Its outline is this wide (metres), and what is inside it only a breath of the ink. */
const RIM = 0.045;
const TINT = 0.3;
/** What the mirror will add to it is this much paler. */
const TWIN = 0.5;
/** Close enough to a shape for a pin of the last try to be of use to it. */
const PIN_NEAR = 0.3;

/**
 * The last try, as hollow outlines where its shapes were drawn. The dashes of the guide say "draw here" and full
 * ink is solid; this is neither. It never moves, so each part is painted once and then copied, like drawn shapes.
 */
export class GhostPainter {
  private readonly pictures = new WeakMap<Mark, { canvas: HTMLCanvasElement; x: number; top: number }>();

  constructor(private readonly view: View) {}

  paint(ctx: CanvasRenderingContext2D, game: Game, ghost: readonly Mark[] = []): void {
    if (game.status !== 'ready' && game.status !== 'running') return;
    const done = game.shapes.length + (game.slings?.count ?? 0);
    for (let i = ghost.length - 1; i >= done; i--) {
      if (ghost[i].pull) {
        paintPullGhost(ctx, ghost[i], i === done ? NEXT : LATER);
        continue;
      }
      const { canvas, x, top } = this.pictureOf(ghost[i], Boolean(game.level.dark));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, x, this.pixelsTo(top));
      ctx.globalAlpha = i === done ? NEXT : LATER;
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }
  }

  /** Over the shapes: once they are up again and held still, the pins they had last time that are not in yet. */
  paintPins(ctx: CanvasRenderingContext2D, game: Game, ghost: readonly Mark[] = []): void {
    if (game.status !== 'ready' || game.level.pinGuide) return;
    ctx.globalAlpha = NEXT;
    game.shapes.forEach((shape, i) => {
      const lines = pairOf(shape, game.drawn).map(({ body, points }) => points.map(([x, y]): Vec => [x + body.getPosition().x, y + body.getPosition().y]));
      for (const at of ghost[i]?.pins ?? []) {
        if (lines.every((line) => dist(at, nearestOnPath(at, line)) > PIN_NEAR) || game.pins.some((pin) => dist(pin.at, at) < PIN_NEAR)) continue;
        hollowPin(ctx, at);
      }
    });
    ctx.globalAlpha = 1;
  }

  /** From the top of the canvas down to that height, in whole pixels, so that copying doesn't blur. */
  private pixelsTo(top: number): number {
    return Math.floor(this.view.top * this.view.scale - top * this.view.scale);
  }

  private pictureOf(mark: Mark, dark: boolean): { canvas: HTMLCanvasElement; x: number; top: number } {
    let picture = this.pictures.get(mark);
    if (picture) return picture;
    const { view } = this;
    const { points, twin, ink, pins } = mark;
    const pad = 0.35;
    const xs = [...points, ...(twin ?? [])].map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const x = Math.floor((Math.min(...xs) - pad) * view.scale);
    const top = Math.max(...ys) + pad;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    canvas.width = Math.ceil((Math.max(...xs) + pad) * view.scale) - x;
    canvas.height = Math.ceil((top - Math.min(...ys) + pad) * view.scale);
    toWorldSpace(ctx, view);
    const { f } = ctx.getTransform();
    ctx.setTransform(view.scale, 0, 0, -view.scale, -x, f - this.pixelsTo(top));

    const { edge, fill, shine } = inkLook(ink);
    // A dark rim is lost at night.
    const both = (alpha: number, color: string, width: number) => {
      for (const [line, share] of [[points, 1], [twin, TWIN]] as const) {
        ctx.globalAlpha = alpha * share;
        if (line) trace(ctx, line, color, width);
      }
    };
    both(1, dark ? fill : edge, STROKE_W + 0.02);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    for (const line of twin ? [points, twin] : [points]) trace(ctx, line, '#000', STROKE_W + 0.02 - 2 * RIM);
    ctx.globalCompositeOperation = 'destination-over';
    both(TINT, fill, STROKE_W);
    // The rhythm that each special ink has down its middle, so they differ here too by more than colour.
    if (shine && points.length > 1) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.setLineDash(shine.dash);
      both(0.9, shine.color, shine.width);
      ctx.setLineDash([]);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (ink === 'glider') paintDart(ctx, points);
    for (const at of pins) hollowPin(ctx, at);
    picture = { canvas, x, top };
    this.pictures.set(mark, picture);
    return picture;
  }
}

/** The line, or a dot as big as a tap makes one that is `STROKE_W` wide. */
function trace(ctx: CanvasRenderingContext2D, points: Vec[], color: string, width: number): void {
  ctx.beginPath();
  if (points.length === 1) {
    ctx.arc(points[0][0], points[0][1], DOT_R + (width - STROKE_W) / 2, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function hollowPin(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.beginPath();
  ctx.arc(x, y, 0.18, 0, TAU);
  ctx.fillStyle = 'rgba(224, 67, 44, 0.7)';
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.04;
  ctx.stroke();
}

/** Where a shape of a known solution goes, dashed like the guide on the first level, and rings where its pins go. */
export function paintHint(ctx: CanvasRenderingContext2D, game: Game, mark: Mark): void {
  if (game.status !== 'ready' && game.status !== 'running') return;
  if (mark.pull) return paintPullHint(ctx, mark);
  const { points, twin, ink, pins } = mark;
  const { edge, fill } = inkLook(ink);
  ctx.save();
  if (twin) {
    // Thin and pale: this is what comes of it, and not another line to draw.
    ctx.globalAlpha = TWIN;
    ctx.setLineDash(twin.length > 1 ? [0.1, 0.18] : []);
    trace(ctx, twin, edge, twin.length > 1 ? 0.12 : STROKE_W);
    trace(ctx, twin, fill, twin.length > 1 ? 0.06 : STROKE_W - 0.07);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  if (points.length > 1) {
    // The rows of a scribble are close together. A thinner line, with a dash in every corner, keeps them apart.
    const dense = scribbled(points);
    const width = dense ? 0.05 : STROKE_W * 0.55;
    const runs = dense ? points.slice(1).map((p, i): Vec[] => [points[i], p]) : [points];
    for (const [color, w] of [[edge, width + 0.07], [fill, width]] as const) {
      for (const run of runs) {
        ctx.setLineDash(dashes(pathLength(run), dense ? 0.16 : 0.22));
        trace(ctx, run, color, w);
      }
    }
    ctx.setLineDash([]);
  } else if (points.length) {
    ctx.beginPath();
    ctx.arc(points[0][0], points[0][1], 0.3, 0, TAU);
    strokeMark(ctx, 0.06, 'ink');
  }
  if (mark.ends && ink === 'glider') paintDart(ctx, points);
  else if (mark.ends) pennant(ctx, ...mark.ends);
  for (const [x, y] of pins) {
    ctx.beginPath();
    ctx.arc(x, y, 0.32, 0, TAU);
    strokeMark(ctx, 0.07);
  }
  ctx.restore();
}

/** Dashes and gaps of about this size, fitted so that the line has a dash at both of its ends. */
function dashes(length: number, size: number): number[] {
  const dash = Math.min(size, length * 0.3);
  const gaps = Math.max(1, Math.round((length - dash) / (2 * size)));
  return [dash, (length - dash) / gaps - dash];
}
