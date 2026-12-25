import { Vec2 } from 'planck';
import { pathLength } from '../../game/geometry';
import { toWorldSpace, type View } from '../../game/render/theme';
import type { Vec } from '../../game/types';
import type { DuoGame, Hand } from './duoGame';
import { PENS, type Pen } from './pens';

/** Radius of the badge with a pen's mark (metres). About ten pixels on a phone. */
const BADGE = 0.27;

/** Where on a line its badge goes: not quite halfway, as that is where a wedge has its point, and what it is there to touch. */
const SPOT = 0.36;

export function badgeSpot(points: Vec[]): Vec {
  let left = pathLength(points) * SPOT;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d >= left && d > 0) return [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d];
    left -= d;
  }
  return points[points.length - 1];
}

const marks = new Map<Pen, Path2D>();
const markOf = (pen: Pen): Path2D => {
  if (!marks.has(pen)) marks.set(pen, new Path2D(PENS[pen].mark));
  return marks.get(pen)!;
};

/** Over the board: who drew what. A badge on every shape, and down the middle of plain ink a line in the pen's own rhythm. */
export function paintMarks(canvas: HTMLCanvasElement, game: DuoGame, view: View, penOf: (hand: Hand) => Pen): void {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  toWorldSpace(ctx, view);
  const pose = { x: 0, y: 0, a: 0 };
  game.drawn.forEach((shape, i) => {
    const stroke = game.strokes[i];
    if (!stroke || shape.gone) return;
    const pen = penOf(stroke.hand);
    const look = PENS[pen];
    const { points } = shape;
    let at: Vec;
    if (shape.rope) {
      // A rope bends, and any of its links will do.
      const { x, y } = shape.body.getWorldPoint(new Vec2(0, 0));
      at = [x, y];
    } else {
      const { x, y, a } = game.pose(shape, pose);
      const [mx, my] = badgeSpot(points);
      at = [x + mx * Math.cos(a) - my * Math.sin(a), y + mx * Math.sin(a) + my * Math.cos(a)];
      if (stroke.ink === 'normal' && points.length > 1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.beginPath();
        points.forEach(([px, py], n) => (n ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.setLineDash(look.dash);
        ctx.strokeStyle = look.color;
        ctx.lineWidth = pen ? 0.09 : 0.055;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(at[0], at[1]);
    ctx.beginPath();
    ctx.arc(0, 0, BADGE, 0, Math.PI * 2);
    ctx.fillStyle = look.pale;
    ctx.fill();
    ctx.strokeStyle = look.color;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    const s = (BADGE * 1.5) / 24;
    ctx.scale(s, -s);
    ctx.translate(-12, -12);
    ctx.fillStyle = look.color;
    ctx.fill(markOf(pen));
    ctx.restore();
  });
}
