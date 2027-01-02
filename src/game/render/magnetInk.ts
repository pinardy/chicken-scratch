import type { Game, Pose } from '../engine';
import { simplify } from '../geometry';
import { REACH, isIron, liftsTo, pullOf, type InkField } from '../magnetInk';
import { fieldAt } from '../magnets';
import { DOT_INK } from '../stroke';
import type { PieceDef, Vec } from '../types';
import { TAU, type Overlay } from './theme';

/*
 * The pull of magnet ink, painted as a magnet's is (magnet.ts): a dotted line where it ends, a solid one where it beats a fall, and
 * arrows that point the way iron goes. Here all of that is the shape of the line, and moves with it.
 */

const C = {
  field: '#3c4a7a',
  halo: 'rgba(255, 255, 255, 0.75)',
  glow: 'rgba(255, 255, 255, 0.09)',
  iron: '#4b5661',
  ironLight: '#8b98a3',
  ironDark: '#343d46',
  ironEdge: '#1d242a',
  bolt: '#c3ccd3',
};

/** Metres between the points that an outline is worked out at, and between one arrow and the next. */
const GRAIN = 0.2;
const ARROW_GAP = 1.5;
/** How far from the line the arrows are. */
const ARROW_AT = 1.15;

/** What is painted round one line, in the line's own frame. Worked out once, as it never changes. */
interface Picture {
  reach: Vec[][];
  lifts: Vec[][];
  /** Four numbers an arrow: where its middle is, and which way it points. */
  arrows: number[];
}

const pictures = new WeakMap<InkField, Picture>();

function awayFrom(segs: number[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i < segs.length; i += 4) {
    const ax = segs[i];
    const ay = segs[i + 1];
    const ex = segs[i + 2] - ax;
    const ey = segs[i + 3] - ay;
    const len2 = ex * ex + ey * ey;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / len2)) : 0;
    best = Math.min(best, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2);
  }
  return Math.sqrt(best);
}

/**
 * Every point that is `r` away from a line, as stretches to stroke. Each stretch of the line gives a side on its left and one on its
 * right, and each end a circle, and of all those only what isn't nearer to another part of the line is kept.
 */
export function contour(segs: number[], r: number): Vec[][] {
  const runs: Vec[][] = [];
  let run: Vec[] | null = null;
  const put = (x: number, y: number) => {
    if (awayFrom(segs, x, y) < r - 1e-3) run = null;
    else if (run) run.push([x, y]);
    else runs.push((run = [[x, y]]));
  };
  const seen = new Set<string>();
  const round = (x: number, y: number) => {
    const key = `${x.toFixed(3)},${y.toFixed(3)}`;
    if (seen.has(key)) return;
    seen.add(key);
    const n = Math.max(8, Math.ceil((TAU * r) / GRAIN));
    run = null;
    for (let i = 0; i <= n; i++) put(x + r * Math.cos((i / n) * TAU), y + r * Math.sin((i / n) * TAU));
  };
  for (let i = 0; i < segs.length; i += 4) {
    const [ax, ay, bx, by] = [segs[i], segs[i + 1], segs[i + 2], segs[i + 3]];
    const len = Math.hypot(bx - ax, by - ay);
    if (len > 1e-6) {
      const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
      const n = Math.max(1, Math.ceil(len / GRAIN));
      for (const side of [1, -1]) {
        run = null;
        for (let j = 0; j <= n; j++) put(ax + (ux * len * j) / n - uy * r * side, ay + (uy * len * j) / n + ux * r * side);
      }
    }
    round(ax, ay);
    round(bx, by);
  }
  return runs.filter((s) => s.length > 1);
}

/** Which way the line is from there: the way to the nearest point of it is the way the distance falls fastest. */
function toLine(segs: number[], x: number, y: number): Vec {
  const e = 0.01;
  const dx = awayFrom(segs, x - e, y) - awayFrom(segs, x + e, y);
  const dy = awayFrom(segs, x, y - e) - awayFrom(segs, x, y + e);
  const d = Math.hypot(dx, dy) || 1;
  return [dx / d, dy / d];
}

/** Arrows along an outline, none too close to another. Even the shortest line has one. */
function arrowsOn(segs: number[], runs: Vec[][]): number[] {
  const arrows: number[] = [];
  const add = (x: number, y: number) => arrows.push(x, y, ...toLine(segs, x, y));
  for (const points of runs) {
    let gone = ARROW_GAP / 2;
    for (let i = 1; i < points.length; i++) {
      gone += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      if (gone < ARROW_GAP) continue;
      gone = 0;
      const [x, y] = points[i];
      if (!arrows.some((_, k) => k % 4 === 0 && Math.hypot(arrows[k] - x, arrows[k + 1] - y) < ARROW_GAP / 2)) add(x, y);
    }
  }
  if (!arrows.length && runs.length) add(...runs[0][0]);
  return arrows;
}

function pictureOf(segs: number[], pull: number, gravity: number): Picture {
  const lifts = liftsTo(pull, gravity);
  return { reach: contour(segs, REACH), lifts: lifts ? contour(segs, lifts) : [], arrows: arrowsOn(segs, contour(segs, ARROW_AT)) };
}

function two(ctx: CanvasRenderingContext2D, width: number): void {
  ctx.strokeStyle = C.halo;
  ctx.lineWidth = width + 0.06;
  ctx.stroke();
  ctx.strokeStyle = C.field;
  ctx.lineWidth = width;
  ctx.stroke();
}

function trace(ctx: CanvasRenderingContext2D, runs: Vec[][]): void {
  ctx.beginPath();
  for (const points of runs) points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function paintPicture(ctx: CanvasRenderingContext2D, segs: number[], { reach, lifts, arrows }: Picture, pull: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < segs.length; i += 4) {
    ctx.moveTo(segs[i], segs[i + 1]);
    // A dot has no length, and a line of none is not painted.
    ctx.lineTo(segs[i + 2] + 1e-4, segs[i + 3]);
  }
  ctx.strokeStyle = C.glow;
  ctx.lineWidth = 2 * REACH;
  ctx.stroke();
  trace(ctx, reach);
  ctx.setLineDash([0.02, 0.24]);
  two(ctx, 0.07);
  ctx.setLineDash([]);
  if (lifts.length) {
    trace(ctx, lifts);
    two(ctx, 0.035);
  }
  // Longer for a line that pulls harder, as a magnet's are longer where it is stronger.
  const share = (fieldAt(ARROW_AT, REACH) * pull) / pullOf(Infinity);
  const len = 0.16 + 0.34 * share;
  const head = 0.07 + 0.08 * share;
  ctx.beginPath();
  for (let i = 0; i < arrows.length; i += 4) {
    const [x, y, c, s] = [arrows[i], arrows[i + 1], arrows[i + 2], arrows[i + 3]];
    const at = (along: number, side: number): [number, number] => [x + c * along - s * side, y + s * along + c * side];
    ctx.moveTo(...at(-len / 2, 0));
    ctx.lineTo(...at(len / 2, 0));
    ctx.moveTo(...at(len / 2 - head, head));
    ctx.lineTo(...at(len / 2, 0));
    ctx.lineTo(...at(len / 2 - head, -head));
  }
  two(ctx, 0.045);
}

/** On the backdrop, which is painted once: what never moves. Nothing of this does. */
export function paintMagnetInkStatic(_ctx: CanvasRenderingContext2D, _game: Game): void {}

/** Behind the pieces: how far each line pulls. */
export function paintMagnetInkBack(ctx: CanvasRenderingContext2D, game: Game, _overlay: Overlay, pose: Pose): void {
  if (!game.magnetInk) return;
  const gravity = game.world.getGravity().length();
  for (const field of game.magnetInk.fields()) {
    let picture = pictures.get(field);
    if (!picture) pictures.set(field, (picture = pictureOf(field.segs, field.pull, gravity)));
    ctx.save();
    if (field.body === field.shape.body) {
      const p = game.pose(field.shape, pose);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
    } else {
      // What fire has parted from the rest of a line.
      ctx.translate(field.body.getPosition().x, field.body.getPosition().y);
      ctx.rotate(field.body.getAngle());
    }
    paintPicture(ctx, field.segs, picture, field.pull);
    ctx.restore();
  }
}

/** In front of the pieces and of what has been drawn: how far the line in hand is going to pull, and which iron it gets. */
export function paintMagnetInk(ctx: CanvasRenderingContext2D, game: Game, _overlay: Overlay, _pose: Pose): void {
  if (!game.magnetInk || !game.stroke || game.strokeInk !== 'magnet') return;
  const line = game.stroke.length > 1 ? simplify(game.stroke, 0.05) : game.stroke;
  const segs: number[] = [];
  let length = 0;
  for (let i = 1; i < line.length; i++) {
    segs.push(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]);
    length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  }
  if (!segs.length) segs.push(line[0][0], line[0][1], line[0][0], line[0][1]);
  const pull = pullOf(Math.max(DOT_INK, length));
  ctx.save();
  paintPicture(ctx, segs, { ...pictureOf(segs, pull, game.world.getGravity().length()), arrows: [] }, pull);
  // A ring round whatever it is going to pull.
  ctx.beginPath();
  for (const { def, body } of game.pieces) {
    if (!isIron(def) || !body.isActive()) continue;
    const c = body.getWorldCenter();
    if (awayFrom(segs, c.x, c.y) >= REACH) continue;
    const r = sizeOf(def) + 0.14;
    ctx.moveTo(c.x + r, c.y);
    ctx.arc(c.x, c.y, r, 0, TAU);
  }
  two(ctx, 0.05);
  ctx.restore();
}

function sizeOf({ shape }: PieceDef): number {
  switch (shape.kind) {
    case 'ball':
      return shape.r;
    case 'box':
    case 'cup':
      return Math.hypot(shape.w, shape.h) / 2;
    default:
      return 0.5;
  }
}

/**
 * Iron that is nailed down, with the silhouette as the current path, like `paintIron` in magnet.ts: a plate with a bolt at each end, or the
 * head of one big bolt. It is what magnet ink holds on to, and no magnet moves it. Returns the edge colour.
 */
export function paintBolted(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = C.iron;
  ctx.fill();
  ctx.clip();
  const bolt = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = C.bolt;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.7, y - r * 0.7);
    ctx.lineTo(x + r * 0.7, y + r * 0.7);
    ctx.strokeStyle = C.ironEdge;
    ctx.lineWidth = r * 0.45;
    ctx.stroke();
  };
  if (def.shape.kind === 'ball') {
    const { r } = def.shape;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0.2, Math.PI + 0.2);
    ctx.strokeStyle = C.ironLight;
    ctx.lineWidth = r * 0.2;
    ctx.stroke();
    bolt(0, 0, r * 0.45);
    return C.ironEdge;
  }
  if (def.shape.kind !== 'box' && def.shape.kind !== 'cup') return C.ironEdge;
  const { w, h } = def.shape;
  const u = Math.min(w, h);
  const b = 0.11 * u;
  ctx.fillStyle = C.ironLight;
  ctx.fillRect(-w / 2, h / 2 - b, w, b);
  ctx.fillRect(-w / 2, -h / 2, b * 0.7, h);
  ctx.fillStyle = C.ironDark;
  ctx.fillRect(-w / 2, -h / 2, w, b);
  ctx.fillRect(w / 2 - b * 0.7, -h / 2, b * 0.7, h);
  if (def.shape.kind === 'cup') return C.ironEdge;
  const r = Math.max(0.045, Math.min(0.09, u * 0.16));
  const inset = Math.max(r + b * 0.6, u * 0.24);
  if (Math.max(w, h) < 4 * inset) bolt(0, 0, r);
  else if (w >= h) for (const x of [-w / 2 + inset, w / 2 - inset]) bolt(x, 0, r);
  else for (const y of [-h / 2 + inset, h / 2 - inset]) bolt(0, y, r);
  return C.ironEdge;
}
