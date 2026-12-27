import type { Game, Pose } from '../engine';
import { dist, pathLength } from '../geometry';
import { courseOf, type Course } from '../glider';
import { bodiesOf } from '../stroke';
import type { Vec } from '../types';
import { TAU, inkLook } from './theme';

/**
 * Glider ink: folded paper. A dart at the end that flies first, arrows along the line that point to it, and before it is let go, dots where it
 * will fly and an outline of where it comes down.
 */
type Ctx = CanvasRenderingContext2D;

const EDGE = inkLook('glider').edge;
const WING = '#ffffff';
const FOLD = '#a9b9d8';

/** From the tip of the dart to its tail, and from wing to wing (m). It sticks out of the line a little, as a hat does. */
const LONG = 0.42;
const WIDE = 0.34;
/** An arrow about every so many metres. */
const EVERY = 0.55;
const ARROW = 0.055;

/** Whether this line is one that could fly at all, whichever way it is turned. The dart says so. */
const isDart = (points: Vec[]): boolean => {
  const far = dist(points[0], points[points.length - 1]);
  return points.length > 1 && far >= 0.6 && far >= 0.5 * pathLength(points);
};

/** The dart, and the arrows on the way to it. `line` ends at the nose. */
export function paintDart(ctx: Ctx, line: Vec[]): void {
  if (!isDart(line)) return;
  const total = pathLength(line);
  const arrows = Math.max(1, Math.floor((total - LONG) / EVERY));
  ctx.beginPath();
  let [walked, next] = [0, 1];
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    const long = dist(p, q);
    for (; next <= arrows && ((next - 0.4) * (total - LONG)) / arrows <= walked + long; next++) {
      const t = (((next - 0.4) * (total - LONG)) / arrows - walked) / long;
      const [ux, uy] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
      const [x, y] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      ctx.moveTo(x - (ux + uy) * ARROW, y - (uy - ux) * ARROW);
      ctx.lineTo(x, y);
      ctx.lineTo(x - (ux - uy) * ARROW, y - (uy + ux) * ARROW);
    }
    walked += long;
  }
  ctx.setLineDash([]);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 0.035;
  ctx.stroke();

  // Which way it ends, over the length of the dart: the last bit of a shaky hand says nothing.
  const tip = line[line.length - 1];
  let back = line.length - 1;
  while (back > 0 && dist(line[back], tip) < LONG * 0.8) back--;
  const from = line[back];
  const far = dist(from, tip);
  ctx.save();
  ctx.translate(...tip);
  ctx.transform((tip[0] - from[0]) / far, (tip[1] - from[1]) / far, -(tip[1] - from[1]) / far, (tip[0] - from[0]) / far, 0, 0);
  const [nose, tail] = [0.1, 0.1 - LONG];
  const wing = (side: number, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(nose, 0);
    ctx.lineTo(tail, (side * WIDE) / 2);
    ctx.lineTo(tail + 0.09, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 0.035;
    ctx.stroke();
  };
  // The light comes from above, whichever way it flies.
  const up = tip[0] >= from[0] ? 1 : -1;
  wing(-up, FOLD);
  wing(up, WING);
  ctx.restore();
}

/** The darts of all that is on the board. */
export function paintDarts(ctx: Ctx, game: Game, pose: Pose): void {
  const { gliders } = game;
  if (!gliders) return;
  for (const d of game.drawn) {
    // What fire has been at is no glider any more.
    if (d.ink !== 'glider' || d.gone || d.points.length < 2 || bodiesOf(d).length > 1 || game.fires?.fuseOf(d)) continue;
    const p = game.pose(d, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    paintDart(ctx, gliders.noseOf(d) ? d.points : [...d.points].reverse());
    ctx.restore();
  }
}

/** Worked out once for a line that isn't changing on a board that isn't either. */
const known = new WeakMap<object, { count: number; time: number; course: Course | null }>();

function courseFor(game: Game, of: object, line: Vec[], self?: Game['drawn'][number]): Course | null {
  const was = known.get(of);
  // On a board that moves, ten times a second is enough.
  const time = Math.floor(game.time * 10);
  if (was && was.count === line.length && was.time === time) return was.course;
  const course = courseOf(game, line, self?.body);
  known.set(of, { count: line.length, time, course });
  return course;
}

/** Where the line in hand will fly, and its reflection, and on levels where they are held until the player lets go, those that are up already. */
export function paintCourses(ctx: Ctx, game: Game): void {
  if (!game.gliders || game.status === 'won' || game.status === 'lost') return;
  if (game.status === 'ready') {
    for (const d of game.drawn) {
      if (d.ink !== 'glider' || d.points.length < 2 || game.pins.some((pin) => pin.shape === d)) continue;
      const { x, y } = d.body.getPosition();
      const line = d.points.map(([px, py]): Vec => [x + px, y + py]);
      paintCourse(ctx, line, courseFor(game, d, line, d), 0.6);
    }
  }
  if (!game.stroke || game.strokeInk !== 'glider') return;
  paintDart(ctx, game.stroke);
  paintCourse(ctx, game.stroke, courseFor(game, game.stroke, game.stroke), 0.9);
  const { reflection } = game;
  if (reflection) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    paintDart(ctx, reflection.line);
    ctx.restore();
    paintCourse(ctx, reflection.line, game.mirror!.forTwin(() => courseOf(game, reflection.line)), 0.5);
  }
}

/** The same for a ready-made shape that is held over the board. */
export function paintHeldGlider(ctx: Ctx, game: Game, line: Vec[]): void {
  paintDart(ctx, line);
  if (line.length > 1) paintCourse(ctx, line, courseOf(game, line), 0.9);
}

function paintCourse(ctx: Ctx, line: Vec[], course: Course | null, alpha: number): void {
  if (!course) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (course.lands) {
    ctx.beginPath();
    line.forEach(([x, y], i) => (i ? ctx.lineTo(x + course.end[0], y + course.end[1]) : ctx.moveTo(x + course.end[0], y + course.end[1])));
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [color, width] of [[EDGE, 0.11], [WING, 0.05]] as const) {
      ctx.setLineDash([0.16, 0.16]);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  course.nose.forEach(([x, y], i) => {
    ctx.beginPath();
    // As far as can be told, and no further: there they fade.
    ctx.globalAlpha = alpha * (course.lands ? 1 : Math.min(1, (course.nose.length - i) / 4));
    ctx.arc(x, y, 0.06, 0, TAU);
    ctx.fillStyle = WING;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 0.045;
    ctx.stroke();
  });
  ctx.restore();
}
