import type { Game } from '../engine';
import { pathLength } from '../geometry';
import { scribbled, type Mark } from '../marks';
import { widthOf } from '../nibs';
import { DOT_R, STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { paintDart } from './glider';
import { pennant } from './herd';
import { paintPlaceHint } from './placing';
import { paintCutHint } from './knife';
import { paintPullHint } from './sling';
import { TAU, inkLook, strokeMark } from './theme';
import { paintWhistleHint } from './whistle';
import { paintHopHint } from './hop';
import { paintSwapHint } from './swap';
import { paintFrostHint } from './frost';
import { paintScareHint } from './scarecrow';
import { paintRewindHint } from './rewind';
import { paintGustHint } from './gusts';
import { paintCloneHint } from './clones';
import { paintFlipHint } from './levers';
import { paintSproutHint } from './sprout';
import { paintPortalHint } from './portals';
import { paintMotorHint } from './motorInk';

/** What the mirror will add to it is this much paler. */
const TWIN = 0.5;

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

/** Where a shape of a known solution goes, dashed like the guide on the first level, and rings where its pins go. */
export function paintHint(ctx: CanvasRenderingContext2D, game: Game, mark: Mark): void {
  if (game.status !== 'ready' && game.status !== 'running') return;
  if (mark.pull) return paintPullHint(ctx, mark);
  if (mark.place) return paintPlaceHint(ctx, game, mark.place);
  if (mark.cut) return paintCutHint(ctx, mark.cut);
  if (mark.whistle) return paintWhistleHint(ctx, mark.whistle);
  if (mark.hop) return paintHopHint(ctx, mark.hop);
  if (mark.swap) return paintSwapHint(ctx, mark.swap);
  if (mark.frost) return paintFrostHint(ctx, mark.frost);
  if (mark.scare) return paintScareHint(ctx, mark.scare);
  if (mark.rewind) return paintRewindHint(ctx, mark.rewind);
  if (mark.gust) return paintGustHint(ctx, mark.gust);
  if (mark.clone) return paintCloneHint(ctx, mark.clone);
  if (mark.flip) return paintFlipHint(ctx, mark.flip);
  const { points, ink, pins } = mark;
  const { edge, fill } = inkLook(ink);
  ctx.save();
  // The reflection in a mirror, or the same line on the other small boards.
  for (const twin of [...(mark.twin ? [mark.twin] : []), ...(mark.copies ?? [])]) {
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
    // Wider for a thick pen and narrower for a thin one, so that the outline says which to take.
    const width = dense ? 0.05 : Math.max(0.045, widthOf(mark.pen) * 0.55);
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
  else if (mark.ends && ink === 'sprout') paintSproutHint(ctx, game, points);
  else if (mark.ends && ink === 'portal') paintPortalHint(ctx, points);
  else if (mark.ends && ink === 'motor') paintMotorHint(ctx, points);
  else if (mark.ends) pennant(ctx, ...mark.ends);
  for (const [x, y] of pins) {
    ctx.beginPath();
    ctx.arc(x, y, 0.32, 0, TAU);
    strokeMark(ctx, 0.07);
  }
  ctx.restore();
}

/** Dashes and gaps of about this size, fitted so that the line has a dash at both of its ends. */
export function dashes(length: number, size: number): number[] {
  const dash = Math.min(size, length * 0.3);
  const gaps = Math.max(1, Math.round((length - dash) / (2 * size)));
  return [dash, (length - dash) / gaps - dash];
}
