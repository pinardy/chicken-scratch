import type { DrawnShape, PieceInstance, Pose } from '../engine';
import type { Shadow } from '../race/shadow';
import { upOn } from '../planets';
import { DOT_R, STROKE_W } from '../stroke';
import type { InkChoice, PieceDef, Vec } from '../types';
import { drawPiece } from './pieces';
import { INK_INSET, TAU, inkLook, toWorldSpace, type View } from './theme';

/**
 * The best run as it plays alongside (race/shadow.ts): its hens and its shapes, and nothing else of its board.
 *
 * It must never be taken for the real thing, by anybody: everything is see-through, lines have lost their solid
 * middle to a row of dots, and each bird has a ring of dots around it. The ghost of the last try (marks.ts) is a
 * hollow outline that stays put, and a hint is dashed: this is neither.
 */

/** How much of a bird shows, and of a line. */
const BIRD = 0.42;
const LINE = 0.75;
/** A line is a pale band of its ink, with a breath of its dark edge... */
const BAND = 0.55;
const RIM = 0.3;
/** ...with dots this far apart down the middle, and around a bird. */
const DOTS = 0.2;
const DOT = 0.06;
/** Room around a bird for its ring, and for a hat that sticks out. */
const ROOM = 0.38;
const RING = 0.12;
const EDGE = '#2b1a12';
const PALE = '#fffaf0';

interface Sprite {
  canvas: HTMLCanvasElement;
  /** Bottom-left corner and size of the picture in its own frame (metres). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** What it is a picture of. */
  of: unknown;
}

const isBird = ({ shape, metal, fire, planet, key, firefly, skin }: PieceDef): boolean => shape.kind === 'ball' && !metal && !fire && !planet && !key && !firefly && ['hen', 'chick', 'egg'].includes(skin ?? 'hen');

/** Paints the shadow on a canvas of its own, over the board. One instance per canvas size. */
export class ShadowPainter {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites = new WeakMap<object, Sprite>();
  private readonly pose: Pose = { x: 0, y: 0, a: 0 };
  /** The part of the canvas that has paint on it, in pixels: all that needs wiping before the next picture. */
  private used: [number, number, number, number] | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly view: View,
  ) {
    canvas.width = view.width;
    canvas.height = view.height;
    this.ctx = canvas.getContext('2d')!;
  }

  /** True if there is anything of it on the canvas. */
  get shown(): boolean {
    return this.used !== null;
  }

  wipe(): void {
    const { ctx, used } = this;
    if (!used) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(used[0] - 2, used[1] - 2, used[2] - used[0] + 4, used[3] - used[1] + 4);
    this.used = null;
  }

  /**
   * `top` is the height that is at the top edge of the canvas. `still` is for players who prefer less movement: each
   * shape where it landed, and the rest only once it has all come to rest at the end.
   */
  paint(shadow: Shadow, top: number, still: boolean): void {
    const { ctx, view } = this;
    this.wipe();
    view.top = top;
    toWorldSpace(ctx, view);
    if (still && !shadow.done) {
      ctx.globalAlpha = LINE;
      for (const [{ ink, gone }, lines] of shadow.landed) if (!gone) for (const line of lines) this.stroke(line, ink);
      ctx.globalAlpha = 1;
      return;
    }
    ctx.globalAlpha = LINE;
    for (const d of shadow.drawn) {
      if (d.gone) continue;
      const fuse = shadow.fires?.fuseOf(d);
      const ropes = fuse?.ropes ?? d.ropes ?? (d.rope ? [d.rope] : null);
      // Rope is never the same shape twice. What is left of a line that burnt through is not shown.
      if (ropes) for (const { links } of ropes) this.stroke([...links.map((l) => this.at(shadow.pose(l, this.pose), l.a)), this.at(this.pose, links[links.length - 1].b)], d.ink);
      else this.blit(this.lineSprite(d), shadow.pose(d, this.pose));
    }
    ctx.globalAlpha = BIRD;
    for (const piece of shadow.pieces) if (this.isThere(shadow, piece)) this.blit(this.birdSprite(piece.def), this.standing(piece, shadow.pose(piece, this.pose)));
    ctx.globalAlpha = 1;
  }

  private isThere(shadow: Shadow, { def, body }: PieceInstance): boolean {
    return isBird(def) && body.isDynamic() && body.isActive() && !shadow.eggs?.isBroken(body) && !shadow.fires?.isBurnt(body);
  }

  private at({ x, y, a }: Pose, [px, py]: Vec): Vec {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [x + px * c - py * s, y + px * s + py * c];
  }

  /** Note that so much of the canvas is painted on: a circle, in metres. */
  private mark(x: number, y: number, r: number): void {
    const { scale, top } = this.view;
    const box = [(x - r) * scale, (top - y - r) * scale, (x + r) * scale, (top - y + r) * scale];
    const u = (this.used ??= [Infinity, Infinity, -Infinity, -Infinity]);
    u[0] = Math.min(u[0], Math.floor(box[0]));
    u[1] = Math.min(u[1], Math.floor(box[1]));
    u[2] = Math.max(u[2], Math.ceil(box[2]));
    u[3] = Math.max(u[3], Math.ceil(box[3]));
  }

  /** A chick that walks stands upright whichever way its body has turned. On a planet up is away from it. */
  private standing({ def, body }: PieceInstance, p: Pose): Pose {
    if (def.follows) {
      const up = upOn(body);
      p.a = up ? Math.atan2(up[1], up[0]) - Math.PI / 2 : 0;
    }
    return p;
  }

  private blit(sp: Sprite, p: Pose): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.drawImage(sp.canvas, sp.x, sp.y, sp.w, sp.h);
    ctx.restore();
    this.mark(p.x, p.y, Math.hypot(Math.max(-sp.x, sp.x + sp.w), Math.max(-sp.y, sp.y + sp.h)));
  }

  /** A line that is where it says, straight on to the canvas. */
  private stroke(line: Vec[], ink: InkChoice): void {
    faintLine(this.ctx, line, ink);
    for (const [x, y] of line) this.mark(x, y, STROKE_W);
  }

  private sprite(of: object, key: unknown, box: [number, number, number, number], paint: (ctx: CanvasRenderingContext2D) => void): Sprite {
    let sp = this.sprites.get(of);
    if (sp && sp.of === key) return sp;
    const s = this.view.scale;
    const [x, y, w, h] = box;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w * s));
    canvas.height = Math.max(1, Math.ceil(h * s));
    const ctx = canvas.getContext('2d')!;
    // Row 0 of the bitmap is the lowest y, because the board is drawn y-up.
    ctx.setTransform(s, 0, 0, s, -x * s, -y * s);
    ctx.lineJoin = ctx.lineCap = 'round';
    paint(ctx);
    sp = { canvas, x, y, w: canvas.width / s, h: canvas.height / s, of: key };
    this.sprites.set(of, sp);
    return sp;
  }

  private lineSprite(d: DrawnShape): Sprite {
    const pad = STROKE_W + 2 / this.view.scale;
    const xs = d.points.map((p) => p[0]);
    const ys = d.points.map((p) => p[1]);
    const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
    // Scissors can leave a shape with another line.
    return this.sprite(d, d.points, [x, y, Math.max(...xs) + pad - x, Math.max(...ys) + pad - y], (ctx) => faintLine(ctx, d.points, d.ink));
  }

  private birdSprite(def: PieceDef): Sprite {
    const r = def.shape.kind === 'ball' ? def.shape.r : 0.4;
    const far = r + ROOM;
    return this.sprite(def, def, [-far, -far, 2 * far, 2 * far], (ctx) => {
      drawPiece(ctx, { id: def.id, shape: def.shape, x: 0, y: 0, skin: def.skin }, { x: 0, y: 0, a: 0 }, 'body');
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r + RING, 0, TAU);
      dotted(ctx, TAU * (r + RING), PALE, EDGE);
    });
  }
}

/** Dots along the current path, which is `length` long, each with a rim so that it shows on anything. They come out even at both ends. */
function dotted(ctx: CanvasRenderingContext2D, length: number, rim: string, fill: string): void {
  const gaps = Math.max(1, Math.round(length / DOTS));
  ctx.setLineDash([0, length / gaps]);
  ctx.strokeStyle = rim;
  ctx.lineWidth = DOT + 0.055;
  ctx.stroke();
  ctx.strokeStyle = fill;
  ctx.lineWidth = DOT;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** A shape of the shadow: a see-through band as wide as the line was, and its dots. A single point is a dot of ink. */
function faintLine(ctx: CanvasRenderingContext2D, line: Vec[], ink: InkChoice): void {
  const { edge, fill } = inkLook(ink);
  const alpha = ctx.globalAlpha;
  ctx.beginPath();
  if (line.length === 1) {
    ctx.arc(line[0][0], line[0][1], DOT_R, 0, TAU);
    ctx.globalAlpha = alpha * RIM;
    ctx.fillStyle = edge;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(line[0][0], line[0][1], DOT_R - INK_INSET / 2, 0, TAU);
    ctx.globalAlpha = alpha * BAND;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(line[0][0], line[0][1], DOT_R - 0.045, 0, TAU);
    dotted(ctx, TAU * (DOT_R - 0.045), fill, edge);
    return;
  }
  let length = 0;
  line.forEach(([x, y], i) => {
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    if (i) length += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
  });
  ctx.globalAlpha = alpha * RIM;
  ctx.strokeStyle = edge;
  ctx.lineWidth = STROKE_W;
  ctx.stroke();
  ctx.globalAlpha = alpha * BAND;
  ctx.strokeStyle = fill;
  ctx.lineWidth = STROKE_W - INK_INSET;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  dotted(ctx, length, fill, edge);
}
