import type { Scrap, ScrapPose } from '../cheer';
import { kernelPath } from './live';
import { P } from './theme';

/** The shapes of the star and feather icons (components/icons.tsx), on their 20 by 20 grid. */
export const STAR_SHAPE = 'M10 1.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L10 14.4l-5.1 2.8 1.1-5.6L1.8 7.7l5.7-.7z';
export const FEATHER_SHAPE = {
  vane: 'M5 15C3.2 9.6 7.4 3.2 17.6 1.8 18 6 17 9 15 11l-2.6.2 1.2 1.3C11.3 15 8 16 5 15z',
  quill: 'M2 18.3 12.3 7.2',
};
export const FEATHER_BLUE = { vane: '#4fa9cf', quill: '#17445c' };

/** Fill and edge of each paper. */
const PAPERS: Record<Scrap['kind'], Array<[string, string]>> = {
  feather: [
    [P.cream, P.creamEdge],
    [FEATHER_BLUE.vane, FEATHER_BLUE.quill],
    ['#d9705f', '#7d231a'],
  ],
  kernel: [
    [P.straw, P.strawDeep],
    [P.chick, P.strawDeep],
    [P.chickBeak, '#9a5210'],
  ],
  straw: [
    ['#e9c876', P.strawDeep],
    [P.wood, P.woodEdge],
    [P.nail, P.creamEdge],
  ],
  star: [
    [P.barn, '#6f1d14'],
    [P.straw, P.strawDeep],
    [P.cream, P.creamEdge],
  ],
};

let shapes: { star: Path2D; vane: Path2D; quill: Path2D } | null = null;

/** Paint one scrap. The context is in metres with y up, as for the rest of the board. */
export function paintScrap(ctx: CanvasRenderingContext2D, scrap: Scrap, pose: ScrapPose): void {
  shapes ??= { star: new Path2D(STAR_SHAPE), vane: new Path2D(FEATHER_SHAPE.vane), quill: new Path2D(FEATHER_SHAPE.quill) };
  const { kind, size } = scrap;
  const [fill, edge] = PAPERS[kind][scrap.tint];
  ctx.save();
  ctx.globalAlpha = pose.alpha;
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  // Seen edge on, paper would vanish for a frame. It never gets quite that thin.
  ctx.scale(1, Math.sign(pose.face || 1) * Math.max(0.18, Math.abs(pose.face)));
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  if (kind === 'straw') {
    ctx.fillRect(-size * 1.3, -size * 0.2, size * 2.6, size * 0.4);
  } else if (kind === 'kernel') {
    kernelPath(ctx, size * 1.15);
    ctx.fill();
    ctx.lineWidth = 0.04;
    ctx.stroke();
  } else {
    const s = (size * (kind === 'feather' ? 3.4 : 2.3)) / 20;
    ctx.scale(s, s);
    ctx.translate(-10, -10);
    ctx.lineWidth = 0.05 / s;
    ctx.fill(kind === 'star' ? shapes.star : shapes.vane);
    ctx.stroke(kind === 'star' ? shapes.star : shapes.vane);
    if (kind === 'feather') ctx.stroke(shapes.quill);
  }
  ctx.restore();
}
